-- Separate books per login on one site: the owner's real books, and a test book with dummy data.
-- Every business row carries book_id. RLS shows and changes only the rows of the caller's book,
-- and every SECURITY DEFINER function (which bypasses RLS) filters by current_book() itself.

create table book (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  created_at timestamptz not null default now()
);
alter table book enable row level security;
-- The real books: everything that exists today belongs here.
insert into book (id, name, created_at) values ('00000000-0000-0000-0000-00000000b001', 'Shree Hari (real)', '2026-01-01');

alter table app_owner add column book_id uuid references book (id);
update app_owner set book_id = '00000000-0000-0000-0000-00000000b001';

create function current_book() returns uuid
language sql stable security definer set search_path = public as $$
  select book_id from app_owner where user_id = auth.uid()
$$;

-- Column default: the caller's book. Without a logged-in user (migrations, admin) the first book.
create function _book_default() returns uuid
language sql stable security definer set search_path = public as $$
  select coalesce(current_book(), (select id from book order by created_at, id limit 1))
$$;

alter table app_owner alter column book_id set default _book_default();
alter table app_owner alter column book_id set not null;

create or replace function is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select current_book() is not null
$$;

grant select on book to authenticated;
create policy own_book on book for select to authenticated using (id = (select current_book()));
grant execute on function current_book() to authenticated;
revoke execute on function _book_default() from public, anon;
grant execute on function _book_default() to authenticated;

-- ---------- book_id on every business table ----------
do $$
declare t text;
begin
  foreach t in array array['business_settings', 'party', 'item', 'doc_counter', 'invoice', 'invoice_line', 'purchase', 'purchase_line',
                           'stock_movement', 'payment', 'expense', 'audit_log', 'app_pin', 'worker', 'worker_day', 'worker_payment'] loop
    execute format('alter table %I add column book_id uuid references book (id)', t);
    execute format('update %I set book_id = %L', t, '00000000-0000-0000-0000-00000000b001');
    execute format('alter table %I alter column book_id set default _book_default()', t);
    execute format('alter table %I alter column book_id set not null', t);
    execute format('create index %I on %I (book_id)', t || '_book_idx', t);
  end loop;
end $$;

-- ---------- keys that were unique across the whole database are now unique per book ----------
alter table invoice drop constraint invoice_shop_id_fkey;
alter table purchase drop constraint purchase_shop_id_fkey;
alter table payment drop constraint payment_shop_id_fkey;
alter table expense drop constraint expense_shop_id_fkey;
alter table business_settings drop constraint business_settings_pkey;
alter table business_settings add primary key (book_id, id);
alter table invoice add constraint invoice_shop_fkey foreign key (book_id, shop_id) references business_settings (book_id, id);
alter table purchase add constraint purchase_shop_fkey foreign key (book_id, shop_id) references business_settings (book_id, id);
alter table payment add constraint payment_shop_fkey foreign key (book_id, shop_id) references business_settings (book_id, id);
alter table expense add constraint expense_shop_fkey foreign key (book_id, shop_id) references business_settings (book_id, id);
drop index business_settings_prefix_uq;
create unique index business_settings_prefix_uq on business_settings (book_id, upper(invoice_prefix));

alter table doc_counter drop constraint doc_counter_pkey;
alter table doc_counter add primary key (book_id, kind, fy);

alter table app_pin drop constraint app_pin_pkey;
alter table app_pin drop constraint app_pin_id_check;
alter table app_pin add primary key (book_id);

alter table invoice drop constraint invoice_doc_no_key;
alter table invoice add constraint invoice_book_doc_no_key unique (book_id, doc_no);
alter table invoice drop constraint invoice_shop_fy_seq_key;
alter table invoice add constraint invoice_shop_fy_seq_key unique (book_id, shop_id, fy, seq);

drop index party_gstin_uq;
create unique index party_gstin_uq on party (book_id, gstin) where gstin is not null and deleted_at is null;
drop index item_name_uq;
create unique index item_name_uq on item (book_id, lower(name)) where deleted_at is null;

-- ---------- row security: own book only ----------
do $$
declare t text; p record;
begin
  for p in select policyname, tablename from pg_policies
           where schemaname = 'public' and tablename in ('business_settings', 'party', 'item', 'doc_counter', 'invoice', 'invoice_line',
             'purchase', 'purchase_line', 'stock_movement', 'payment', 'expense', 'audit_log', 'worker', 'worker_day', 'worker_payment') loop
    execute format('drop policy %I on %I', p.policyname, p.tablename);
  end loop;
  -- read-only for the app (written by functions and triggers)
  foreach t in array array['doc_counter', 'invoice', 'invoice_line', 'purchase', 'purchase_line', 'audit_log'] loop
    execute format('create policy book_read on %I for select to authenticated using (book_id = (select current_book()))', t);
  end loop;
  -- plain create / edit (no delete anywhere)
  foreach t in array array['business_settings', 'party', 'item', 'payment', 'expense', 'worker', 'worker_day', 'worker_payment'] loop
    execute format('create policy book_all on %I for all to authenticated using (book_id = (select current_book())) with check (book_id = (select current_book()))', t);
  end loop;
end $$;
create policy book_read on stock_movement for select to authenticated using (book_id = (select current_book()));
create policy book_manual_insert on stock_movement for insert to authenticated
  with check (book_id = (select current_book()) and source_kind = 'manual' and not voided);

-- ---------- audit rows go to the book of the changed row ----------
create or replace function audit_trigger() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
  insert into audit_log (table_name, row_id, action, old, new, actor, book_id)
  values (tg_table_name, r->>'id', tg_op,
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end,
          auth.uid(), coalesce((r->>'book_id')::uuid, _book_default()));
  return null;
end $$;

-- ---------- functions: every lookup limited to the caller's book ----------
create or replace function _assert_unlocked(d date) returns void language plpgsql stable security definer set search_path = public as $$
begin
  if d <= (select locked_until from business_settings where id = 1 and book_id = current_book()) then
    raise exception 'month locked';
  end if;
end $$;

create or replace function save_invoice(p_id uuid, p_header jsonb, p_lines jsonb)
returns table (id uuid, doc_no text)
language plpgsql security definer set search_path = public as $$
declare
  h invoice := jsonb_populate_record(null::invoice, p_header);
  v_book uuid := current_book();
  v_shop int := coalesce(h.shop_id, 1);
  v_fy text := fy_label(h.date);
  v_old invoice;
  v_prefix text;
  v_gst boolean;
  v_seq int;
  v_no text;
  v_lines_taxable bigint;
begin
  perform _assert_owner();
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'invoice needs at least one line';
  end if;
  perform _assert_unlocked(h.date);

  select invoice_prefix, gst_registered into v_prefix, v_gst from business_settings where business_settings.id = v_shop and book_id = v_book;
  if v_prefix is null then raise exception 'fill business settings first'; end if;
  if not v_gst and (h.cgst_paise <> 0 or h.sgst_paise <> 0 or h.igst_paise <> 0
                    or exists (select 1 from jsonb_array_elements(p_lines) j where coalesce((j->>'gst_rate')::int, 0) <> 0)) then
    raise exception 'this shop has no GSTIN, so its bills cannot have GST';
  end if;

  select * into v_old from invoice where invoice.id = p_id for update;
  if found and v_old.book_id <> v_book then raise exception 'not allowed'; end if;
  if found then
    perform _assert_unlocked(v_old.date);
    if v_old.status = 'cancelled' then raise exception 'cancelled invoice cannot be edited'; end if;
    if v_old.fy <> v_fy then raise exception 'cannot move invoice to another financial year'; end if;
    if v_old.shop_id <> v_shop then raise exception 'cannot move invoice to the other shop'; end if;
    update invoice set
      date = h.date, party_id = h.party_id, place_of_supply = h.place_of_supply, inter_state = h.inter_state,
      freight_paise = h.freight_paise, packing_paise = h.packing_paise, bill_discount_paise = h.bill_discount_paise,
      taxable_paise = h.taxable_paise, cgst_paise = h.cgst_paise, sgst_paise = h.sgst_paise, igst_paise = h.igst_paise,
      round_off_paise = h.round_off_paise, total_paise = h.total_paise, notes = h.notes,
      show_amounts = coalesce(h.show_amounts, true), parcels = h.parcels
    where invoice.id = p_id;
    delete from invoice_line where invoice_id = p_id;
    delete from stock_movement where source_kind = 'invoice' and source_id = p_id;
    v_no := v_old.doc_no;
  else
    insert into doc_counter as c (book_id, kind, fy, last_seq)
      values (v_book, case when v_shop = 1 then 'invoice' else 'invoice-' || v_shop end, v_fy, 1)
      on conflict (book_id, kind, fy) do update set last_seq = c.last_seq + 1
      returning c.last_seq into v_seq;
    v_no := v_prefix || '/' || v_fy || '/' || lpad(v_seq::text, greatest(4, length(v_seq::text)), '0');
    insert into invoice (id, book_id, shop_id, doc_no, fy, seq, date, party_id, place_of_supply, inter_state, freight_paise, packing_paise,
                         bill_discount_paise, taxable_paise, cgst_paise, sgst_paise, igst_paise, round_off_paise, total_paise, notes,
                         show_amounts, parcels)
    values (p_id, v_book, v_shop, v_no, v_fy, v_seq, h.date, h.party_id, h.place_of_supply, h.inter_state, h.freight_paise, h.packing_paise,
            h.bill_discount_paise, h.taxable_paise, h.cgst_paise, h.sgst_paise, h.igst_paise, h.round_off_paise, h.total_paise, h.notes,
            coalesce(h.show_amounts, true), h.parcels);
  end if;

  insert into invoice_line (book_id, invoice_id, position, item_id, description, hsn, qty, unit, rate_paise, discount_pct, gst_rate,
                            taxable_paise, cgst_paise, sgst_paise, igst_paise)
  select v_book, p_id, t.ord, l.item_id, l.description, l.hsn, l.qty, l.unit, l.rate_paise, l.discount_pct, l.gst_rate,
         l.taxable_paise, l.cgst_paise, l.sgst_paise, l.igst_paise
  from jsonb_array_elements(p_lines) with ordinality as t(j, ord),
       lateral jsonb_populate_record(null::invoice_line, t.j) as l;

  select sum(taxable_paise) into v_lines_taxable from invoice_line where invoice_id = p_id;
  if v_lines_taxable + h.freight_paise + h.packing_paise <> h.taxable_paise then
    raise exception 'invoice taxable value does not match its lines';
  end if;

  insert into stock_movement (book_id, item_id, date, qty, kind, source_kind, source_id)
  select v_book, item_id, h.date, -qty, 'sale', 'invoice', p_id from invoice_line where invoice_id = p_id;

  return query select p_id, v_no;
end $$;

create or replace function _set_invoice_status(p_id uuid, p_cancel boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_date date;
begin
  perform _assert_owner();
  select date into v_date from invoice where id = p_id and book_id = current_book() for update;
  if not found then raise exception 'invoice not found'; end if;
  perform _assert_unlocked(v_date);
  update invoice set status = case when p_cancel then 'cancelled' else 'active' end where id = p_id;
  update stock_movement set voided = p_cancel where source_kind = 'invoice' and source_id = p_id;
end $$;

create or replace function save_purchase(p_id uuid, p_header jsonb, p_lines jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  h purchase := jsonb_populate_record(null::purchase, p_header);
  v_book uuid := current_book();
  v_old purchase;
  v_lines_taxable bigint;
begin
  perform _assert_owner();
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'purchase needs at least one line';
  end if;
  perform _assert_unlocked(h.date);

  select * into v_old from purchase where purchase.id = p_id for update;
  if found and v_old.book_id <> v_book then raise exception 'not allowed'; end if;
  if found then
    perform _assert_unlocked(v_old.date);
    if v_old.deleted_at is not null then raise exception 'deleted purchase cannot be edited'; end if;
    update purchase set
      shop_id = coalesce(h.shop_id, v_old.shop_id),
      supplier_bill_no = h.supplier_bill_no, date = h.date, party_id = h.party_id, inter_state = h.inter_state,
      freight_paise = h.freight_paise, packing_paise = h.packing_paise, bill_discount_paise = h.bill_discount_paise,
      taxable_paise = h.taxable_paise, cgst_paise = h.cgst_paise, sgst_paise = h.sgst_paise, igst_paise = h.igst_paise,
      round_off_paise = h.round_off_paise, total_paise = h.total_paise, notes = h.notes
    where purchase.id = p_id;
    delete from purchase_line where purchase_id = p_id;
    delete from stock_movement where source_kind = 'purchase' and source_id = p_id;
  else
    insert into purchase (id, book_id, shop_id, supplier_bill_no, date, party_id, inter_state, freight_paise, packing_paise, bill_discount_paise,
                          taxable_paise, cgst_paise, sgst_paise, igst_paise, round_off_paise, total_paise, notes)
    values (p_id, v_book, coalesce(h.shop_id, 1), h.supplier_bill_no, h.date, h.party_id, h.inter_state, h.freight_paise, h.packing_paise, h.bill_discount_paise,
            h.taxable_paise, h.cgst_paise, h.sgst_paise, h.igst_paise, h.round_off_paise, h.total_paise, h.notes);
  end if;

  insert into purchase_line (book_id, purchase_id, position, item_id, description, hsn, qty, unit, rate_paise, discount_pct, gst_rate,
                             taxable_paise, cgst_paise, sgst_paise, igst_paise, itc_eligible)
  select v_book, p_id, t.ord, l.item_id, l.description, l.hsn, l.qty, l.unit, l.rate_paise, l.discount_pct, l.gst_rate,
         l.taxable_paise, l.cgst_paise, l.sgst_paise, l.igst_paise, coalesce((t.j->>'itc_eligible')::boolean, true)
  from jsonb_array_elements(p_lines) with ordinality as t(j, ord),
       lateral jsonb_populate_record(null::purchase_line, t.j) as l;

  select sum(taxable_paise) into v_lines_taxable from purchase_line where purchase_id = p_id;
  if v_lines_taxable + h.freight_paise + h.packing_paise <> h.taxable_paise then
    raise exception 'purchase taxable value does not match its lines';
  end if;

  insert into stock_movement (book_id, item_id, date, qty, kind, source_kind, source_id)
  select v_book, item_id, h.date, qty, 'purchase', 'purchase', p_id from purchase_line where purchase_id = p_id;

  return p_id;
end $$;

create or replace function set_deleted(p_table text, p_id uuid, p_deleted boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_book uuid := current_book();
  v_date date;
  v_transfer uuid;
  v_n int;
begin
  perform _assert_owner();
  if p_table not in ('purchase', 'payment', 'expense', 'party', 'item') then
    raise exception 'cannot delete from %', p_table;
  end if;
  -- (EXECUTE does not set FOUND, so read the row count.)
  execute format('select count(*) from %I where id = $1 and book_id = $2', p_table) into v_n using p_id, v_book;
  if v_n = 0 then raise exception '% not found', p_table; end if;

  if p_deleted and p_table = 'party' and (
       exists (select 1 from invoice where party_id = p_id and status = 'active')
    or exists (select 1 from purchase where party_id = p_id and deleted_at is null)
    or exists (select 1 from payment where party_id = p_id and deleted_at is null)) then
    raise exception 'party is in use';
  end if;

  if p_deleted and p_table = 'item' and (
       exists (select 1 from invoice_line l join invoice i on i.id = l.invoice_id where l.item_id = p_id and i.status = 'active')
    or exists (select 1 from purchase_line l join purchase p on p.id = l.purchase_id where l.item_id = p_id and p.deleted_at is null)) then
    raise exception 'item is in use';
  end if;

  if p_table = 'purchase' then
    select date into v_date from purchase where id = p_id and book_id = v_book for update;
    perform _assert_unlocked(v_date);
    update stock_movement set voided = p_deleted where source_kind = 'purchase' and source_id = p_id and book_id = v_book;
  end if;

  if p_table = 'payment' then
    select date, transfer_id into v_date, v_transfer from payment where id = p_id and book_id = v_book for update;
    perform _assert_unlocked(v_date);
    if v_transfer is not null then
      update payment set deleted_at = case when p_deleted then now() end where transfer_id = v_transfer and book_id = v_book;
      return;
    end if;
  end if;

  execute format('update %I set deleted_at = case when $1 then now() end where id = $2 and book_id = $3', p_table)
    using p_deleted, p_id, v_book;
end $$;

create or replace function save_transfer(p_id uuid, p_date date, p_from uuid, p_to uuid, p_amount_paise bigint, p_reference text, p_shop int default 1)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_book uuid := current_book();
  v_from text;
  v_to text;
  v_ref text := nullif(btrim(coalesce(p_reference, '')), '');
begin
  perform _assert_owner();
  perform _assert_unlocked(p_date);
  if p_from = p_to then raise exception 'choose two different parties'; end if;
  if p_amount_paise is null or p_amount_paise <= 0 then raise exception 'amount must be more than 0'; end if;
  if exists (select 1 from payment where transfer_id = p_id and book_id = v_book) then return p_id; end if; -- retried save
  select name into v_from from party where id = p_from and deleted_at is null and book_id = v_book;
  select name into v_to from party where id = p_to and deleted_at is null and book_id = v_book;
  if v_from is null or v_to is null then raise exception 'party not found'; end if;

  insert into payment (book_id, party_id, shop_id, date, direction, mode, amount_paise, reference, transfer_id) values
    (v_book, p_from, p_shop, p_date, 'in', 'transfer', p_amount_paise, 'to ' || v_to || coalesce(', ' || v_ref, ''), p_id),
    (v_book, p_to, p_shop, p_date, 'out', 'transfer', p_amount_paise, 'from ' || v_from || coalesce(', ' || v_ref, ''), p_id);
  return p_id;
end $$;

-- ---------- PIN: one per book ----------
create or replace function has_pin() returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  perform _assert_owner();
  return exists (select 1 from app_pin where book_id = current_book());
end $$;

create or replace function set_pin(p_old text, p_new text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v app_pin;
begin
  perform _assert_owner();
  if p_new is null or p_new !~ '^[0-9]{4}$' then raise exception 'PIN must be 4 digits'; end if;
  select * into v from app_pin where book_id = current_book() for update;
  if found and (p_old is null or extensions.crypt(p_old, v.pin_hash) <> v.pin_hash) then
    raise exception 'current PIN is wrong';
  end if;
  insert into app_pin (book_id, id, pin_hash) values (current_book(), 1, extensions.crypt(p_new, extensions.gen_salt('bf')))
    on conflict (book_id) do update set pin_hash = excluded.pin_hash, failed = 0, updated_at = now();
end $$;

create or replace function check_pin(p_pin text) returns text
language plpgsql security definer set search_path = public as $$
declare
  v app_pin;
begin
  perform _assert_owner();
  select * into v from app_pin where book_id = current_book() for update;
  if not found then return 'no_pin'; end if;
  if v.failed >= 5 then return 'locked_out'; end if;
  if p_pin ~ '^[0-9]{4}$' and extensions.crypt(p_pin, v.pin_hash) = v.pin_hash then
    update app_pin set failed = 0 where book_id = v.book_id;
    return 'ok';
  end if;
  update app_pin set failed = failed + 1 where book_id = v.book_id;
  return case when v.failed + 1 >= 5 then 'locked_out' else 'wrong' end;
end $$;

create or replace function reset_pin_failures() returns void
language plpgsql security definer set search_path = public as $$
begin
  perform _assert_owner();
  update app_pin set failed = 0 where book_id = current_book();
end $$;

create or replace function reset_pin(p_new text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform _assert_owner();
  if p_new is null or p_new !~ '^[0-9]{4}$' then raise exception 'PIN must be 4 digits'; end if;
  if not exists (
    select 1 from jsonb_array_elements(coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb -> 'amr', '[]'::jsonb)) a
    where a ->> 'method' = 'password' and (a ->> 'timestamp')::bigint >= extract(epoch from now())::bigint - 300
  ) then
    raise exception 'type your password again';
  end if;
  insert into app_pin (book_id, id, pin_hash) values (current_book(), 1, extensions.crypt(p_new, extensions.gen_salt('bf')))
    on conflict (book_id) do update set pin_hash = excluded.pin_hash, failed = 0, updated_at = now();
end $$;
