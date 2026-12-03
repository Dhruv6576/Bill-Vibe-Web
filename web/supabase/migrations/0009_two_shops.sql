-- Two shops in one app: Shree Hari Electronic (GST, row 1) and H&D SMPS (no GST, row 2).
-- business_settings becomes the shops table. Every invoice, purchase, payment and expense
-- belongs to one shop; balances are kept per party per shop. Stock and items are shared.

alter table business_settings drop constraint business_settings_id_check;
alter table business_settings add constraint business_settings_id_check check (id in (1, 2));
alter table business_settings
  add column gst_registered boolean not null default true,
  add column short_name text;
create unique index business_settings_prefix_uq on business_settings (upper(invoice_prefix));

update business_settings set short_name = 'Shree Hari' where id = 1 and short_name is null;
insert into business_settings (id, name, short_name, gst_registered, invoice_prefix, tagline, contact_person,
                               address, city, state_code, pincode, phone, email, terms)
select 2, 'H&D SMPS', 'H&D', false, 'HD', tagline, contact_person, address, city, state_code, pincode, phone, email, terms
from business_settings where id = 1
on conflict (id) do nothing;

alter table invoice  add column shop_id int not null default 1 references business_settings (id);
alter table purchase add column shop_id int not null default 1 references business_settings (id);
alter table payment  add column shop_id int not null default 1 references business_settings (id);
alter table expense  add column shop_id int not null default 1 references business_settings (id);

-- Per invoice: print prices or not (a copy other customers may see), and how the goods are packed.
-- parcels: [[{"line": 1, "qty": 50}, ...], ...] — one array per parcel, line = invoice_line.position.
alter table invoice
  add column show_amounts boolean not null default true,
  add column parcels jsonb check (parcels is null or jsonb_typeof(parcels) = 'array');

-- Each shop has its own invoice number series.
alter table invoice drop constraint invoice_fy_seq_key;
alter table invoice add constraint invoice_shop_fy_seq_key unique (shop_id, fy, seq);

-- ---------- invoices: shop-aware numbering, no GST for unregistered shops ----------
create or replace function save_invoice(p_id uuid, p_header jsonb, p_lines jsonb)
returns table (id uuid, doc_no text)
language plpgsql security definer set search_path = public as $$
declare
  h invoice := jsonb_populate_record(null::invoice, p_header);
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

  select invoice_prefix, gst_registered into v_prefix, v_gst from business_settings where business_settings.id = v_shop;
  if v_prefix is null then raise exception 'fill business settings first'; end if;
  if not v_gst and (h.cgst_paise <> 0 or h.sgst_paise <> 0 or h.igst_paise <> 0
                    or exists (select 1 from jsonb_array_elements(p_lines) j where coalesce((j->>'gst_rate')::int, 0) <> 0)) then
    raise exception 'this shop has no GSTIN, so its bills cannot have GST';
  end if;

  select * into v_old from invoice where invoice.id = p_id for update;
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
    insert into doc_counter as c (kind, fy, last_seq)
      values (case when v_shop = 1 then 'invoice' else 'invoice-' || v_shop end, v_fy, 1)
      on conflict (kind, fy) do update set last_seq = c.last_seq + 1
      returning c.last_seq into v_seq;
    v_no := v_prefix || '/' || v_fy || '/' || lpad(v_seq::text, greatest(4, length(v_seq::text)), '0');
    insert into invoice (id, shop_id, doc_no, fy, seq, date, party_id, place_of_supply, inter_state, freight_paise, packing_paise,
                         bill_discount_paise, taxable_paise, cgst_paise, sgst_paise, igst_paise, round_off_paise, total_paise, notes,
                         show_amounts, parcels)
    values (p_id, v_shop, v_no, v_fy, v_seq, h.date, h.party_id, h.place_of_supply, h.inter_state, h.freight_paise, h.packing_paise,
            h.bill_discount_paise, h.taxable_paise, h.cgst_paise, h.sgst_paise, h.igst_paise, h.round_off_paise, h.total_paise, h.notes,
            coalesce(h.show_amounts, true), h.parcels);
  end if;

  insert into invoice_line (invoice_id, position, item_id, description, hsn, qty, unit, rate_paise, discount_pct, gst_rate,
                            taxable_paise, cgst_paise, sgst_paise, igst_paise)
  select p_id, t.ord, l.item_id, l.description, l.hsn, l.qty, l.unit, l.rate_paise, l.discount_pct, l.gst_rate,
         l.taxable_paise, l.cgst_paise, l.sgst_paise, l.igst_paise
  from jsonb_array_elements(p_lines) with ordinality as t(j, ord),
       lateral jsonb_populate_record(null::invoice_line, t.j) as l;

  select sum(taxable_paise) into v_lines_taxable from invoice_line where invoice_id = p_id;
  if v_lines_taxable + h.freight_paise + h.packing_paise <> h.taxable_paise then
    raise exception 'invoice taxable value does not match its lines';
  end if;

  insert into stock_movement (item_id, date, qty, kind, source_kind, source_id)
  select item_id, h.date, -qty, 'sale', 'invoice', p_id from invoice_line where invoice_id = p_id;

  return query select p_id, v_no;
end $$;

-- ---------- purchases: remember the shop ----------
create or replace function save_purchase(p_id uuid, p_header jsonb, p_lines jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  h purchase := jsonb_populate_record(null::purchase, p_header);
  v_old purchase;
  v_lines_taxable bigint;
begin
  perform _assert_owner();
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'purchase needs at least one line';
  end if;
  perform _assert_unlocked(h.date);

  select * into v_old from purchase where purchase.id = p_id for update;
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
    insert into purchase (id, shop_id, supplier_bill_no, date, party_id, inter_state, freight_paise, packing_paise, bill_discount_paise,
                          taxable_paise, cgst_paise, sgst_paise, igst_paise, round_off_paise, total_paise, notes)
    values (p_id, coalesce(h.shop_id, 1), h.supplier_bill_no, h.date, h.party_id, h.inter_state, h.freight_paise, h.packing_paise, h.bill_discount_paise,
            h.taxable_paise, h.cgst_paise, h.sgst_paise, h.igst_paise, h.round_off_paise, h.total_paise, h.notes);
  end if;

  insert into purchase_line (purchase_id, position, item_id, description, hsn, qty, unit, rate_paise, discount_pct, gst_rate,
                             taxable_paise, cgst_paise, sgst_paise, igst_paise, itc_eligible)
  select p_id, t.ord, l.item_id, l.description, l.hsn, l.qty, l.unit, l.rate_paise, l.discount_pct, l.gst_rate,
         l.taxable_paise, l.cgst_paise, l.sgst_paise, l.igst_paise, coalesce((t.j->>'itc_eligible')::boolean, true)
  from jsonb_array_elements(p_lines) with ordinality as t(j, ord),
       lateral jsonb_populate_record(null::purchase_line, t.j) as l;

  select sum(taxable_paise) into v_lines_taxable from purchase_line where purchase_id = p_id;
  if v_lines_taxable + h.freight_paise + h.packing_paise <> h.taxable_paise then
    raise exception 'purchase taxable value does not match its lines';
  end if;

  insert into stock_movement (item_id, date, qty, kind, source_kind, source_id)
  select item_id, h.date, qty, 'purchase', 'purchase', p_id from purchase_line where purchase_id = p_id;

  return p_id;
end $$;

-- ---------- party to party transfer: belongs to one shop ----------
drop function save_transfer(uuid, date, uuid, uuid, bigint, text);
create function save_transfer(p_id uuid, p_date date, p_from uuid, p_to uuid, p_amount_paise bigint, p_reference text, p_shop int default 1)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_from text;
  v_to text;
  v_ref text := nullif(btrim(coalesce(p_reference, '')), '');
begin
  perform _assert_owner();
  perform _assert_unlocked(p_date);
  if p_from = p_to then raise exception 'choose two different parties'; end if;
  if p_amount_paise is null or p_amount_paise <= 0 then raise exception 'amount must be more than 0'; end if;
  if exists (select 1 from payment where transfer_id = p_id) then return p_id; end if; -- retried save
  select name into v_from from party where id = p_from and deleted_at is null;
  select name into v_to from party where id = p_to and deleted_at is null;
  if v_from is null or v_to is null then raise exception 'party not found'; end if;

  insert into payment (party_id, shop_id, date, direction, mode, amount_paise, reference, transfer_id) values
    (p_from, p_shop, p_date, 'in', 'transfer', p_amount_paise, 'to ' || v_to || coalesce(', ' || v_ref, ''), p_id),
    (p_to, p_shop, p_date, 'out', 'transfer', p_amount_paise, 'from ' || v_from || coalesce(', ' || v_ref, ''), p_id);
  return p_id;
end $$;
revoke execute on function save_transfer(uuid, date, uuid, uuid, bigint, text, int) from public, anon;
grant execute on function save_transfer(uuid, date, uuid, uuid, bigint, text, int) to authenticated;

-- ---------- ledger with shop; balances per party per shop ----------
-- The opening balance counts under shop 1.
create or replace view party_ledger with (security_invoker = true) as
  select p.id as party_id, p.created_at::date as date, 'opening'::text as kind, null::uuid as source_id,
         'Opening balance'::text as ref,
         greatest(p.opening_balance_paise, 0) as debit_paise, greatest(-p.opening_balance_paise, 0) as credit_paise,
         p.created_at, 1 as shop_id
  from party p
  union all
  select i.party_id, i.date, 'invoice', i.id, i.doc_no, i.total_paise, 0, i.created_at, i.shop_id
  from invoice i where i.status = 'active'
  union all
  select pu.party_id, pu.date, 'purchase', pu.id, coalesce('Bill ' || pu.supplier_bill_no, 'Purchase'), 0, pu.total_paise, pu.created_at, pu.shop_id
  from purchase pu where pu.deleted_at is null
  union all
  select pm.party_id, pm.date, 'payment_' || pm.direction, pm.id,
         initcap(pm.mode) || coalesce(' ' || pm.reference, ''),
         case when pm.direction = 'out' then pm.amount_paise else 0 end,
         case when pm.direction = 'in' then pm.amount_paise else 0 end,
         pm.created_at, pm.shop_id
  from payment pm where pm.deleted_at is null;

create view party_shop_balance with (security_invoker = true) as
  select party_id, shop_id, sum(debit_paise - credit_paise)::bigint as balance_paise
  from party_ledger
  group by party_id, shop_id;
grant select on party_shop_balance to authenticated;

-- ---------- dashboard: per-shop breakdown; receivable/payable counted per shop book ----------
create or replace function dashboard_summary(p_today date) returns json
language sql stable set search_path = public as $$
  with bal as (
    select b.shop_id, b.balance_paise from party_shop_balance b join party p on p.id = b.party_id where p.deleted_at is null
  ),
  sales as (
    select shop_id,
           coalesce(sum(total_paise) filter (where date = p_today), 0) as today,
           coalesce(sum(total_paise) filter (where date >= date_trunc('month', p_today)::date and date <= p_today), 0) as month
    from invoice where status = 'active' group by shop_id
  )
  select json_build_object(
    'today_sales_paise', coalesce((select sum(today) from sales), 0),
    'month_sales_paise', coalesce((select sum(month) from sales), 0),
    'to_receive_paise', coalesce((select sum(balance_paise) from bal where balance_paise > 0), 0),
    'to_pay_paise', coalesce((select -sum(balance_paise) from bal where balance_paise < 0), 0),
    'by_shop', coalesce((
      select json_agg(json_build_object(
        'shop_id', s.id,
        'today_sales_paise', coalesce((select today from sales where shop_id = s.id), 0),
        'month_sales_paise', coalesce((select month from sales where shop_id = s.id), 0),
        'to_receive_paise', coalesce((select sum(balance_paise) from bal where shop_id = s.id and balance_paise > 0), 0),
        'to_pay_paise', coalesce((select -sum(balance_paise) from bal where shop_id = s.id and balance_paise < 0), 0)
      ) order by s.id)
      from business_settings s
    ), '[]'::json),
    'low_stock', coalesce((
      select json_agg(json_build_object('item_id', i.id, 'name', i.name, 'qty', s.qty, 'unit', i.unit) order by i.name)
      from item i join item_stock s on s.item_id = i.id
      where i.deleted_at is null and (s.qty < 0 or (i.low_stock_qty > 0 and s.qty <= i.low_stock_qty))
    ), '[]'::json)
  )
$$;
