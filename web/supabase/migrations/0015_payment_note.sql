-- Notes on payments and party transfers. Invoices, purchases, expenses and worker payments already have one.
alter table payment add column note text;

-- The party page shows the note next to the payment.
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
         initcap(pm.mode) || coalesce(' ' || pm.reference, '') || coalesce(' · ' || pm.note, ''),
         case when pm.direction = 'out' then pm.amount_paise else 0 end,
         case when pm.direction = 'in' then pm.amount_paise else 0 end,
         pm.created_at, pm.shop_id
  from payment pm where pm.deleted_at is null;

drop function save_transfer(uuid, date, uuid, uuid, bigint, text, int);
create function save_transfer(p_id uuid, p_date date, p_from uuid, p_to uuid, p_amount_paise bigint, p_reference text,
                              p_shop int default 1, p_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_book uuid := current_book();
  v_from text;
  v_to text;
  v_ref text := nullif(btrim(coalesce(p_reference, '')), '');
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  perform _assert_owner();
  perform _assert_unlocked(p_date);
  if p_from = p_to then raise exception 'choose two different parties'; end if;
  if p_amount_paise is null or p_amount_paise <= 0 then raise exception 'amount must be more than 0'; end if;
  if exists (select 1 from payment where transfer_id = p_id and book_id = v_book) then return p_id; end if; -- retried save
  select name into v_from from party where id = p_from and deleted_at is null and book_id = v_book;
  select name into v_to from party where id = p_to and deleted_at is null and book_id = v_book;
  if v_from is null or v_to is null then raise exception 'party not found'; end if;

  insert into payment (book_id, party_id, shop_id, date, direction, mode, amount_paise, reference, note, transfer_id) values
    (v_book, p_from, p_shop, p_date, 'in', 'transfer', p_amount_paise, 'to ' || v_to || coalesce(', ' || v_ref, ''), v_note, p_id),
    (v_book, p_to, p_shop, p_date, 'out', 'transfer', p_amount_paise, 'from ' || v_from || coalesce(', ' || v_ref, ''), v_note, p_id);
  return p_id;
end $$;
revoke execute on function save_transfer(uuid, date, uuid, uuid, bigint, text, int, text) from public, anon;
grant execute on function save_transfer(uuid, date, uuid, uuid, bigint, text, int, text) to authenticated;
