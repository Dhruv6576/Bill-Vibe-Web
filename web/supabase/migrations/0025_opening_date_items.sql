-- 1. Opening balance date, one per shop. New parties: today (India time). Old parties: the day they were added,
--    which is the date the ledger used before. The party form sets it to today when the opening amount changes.
alter table party add column opening_date date not null default (now() at time zone 'Asia/Kolkata')::date,
                  add column opening_date_2 date not null default (now() at time zone 'Asia/Kolkata')::date;
update party set opening_date = (created_at at time zone 'Asia/Kolkata')::date,
                 opening_date_2 = (created_at at time zone 'Asia/Kolkata')::date;

-- 2. party_ledger: opening rows use the opening dates; new column `items` gives a short list of what a
--    bill holds ("SMPS 12V 2A × 10 Nos, Adapter × 5 Pcs") for invoices and purchases, null for the rest.
--    Same columns as 0024 otherwise, with `items` added at the end.
create or replace view party_ledger with (security_invoker = true) as
  select p.id as party_id, p.opening_date as date, 'opening'::text as kind, null::uuid as source_id,
         'Opening balance'::text as ref,
         greatest(p.opening_balance_paise, 0) as debit_paise, greatest(-p.opening_balance_paise, 0) as credit_paise,
         p.created_at, 1 as shop_id, 'Opening balance'::text as ref_shared, null::text as items
  from party p
  union all
  select p.id, p.opening_date_2, 'opening', null, 'Opening balance',
         greatest(p.opening_balance_2_paise, 0), greatest(-p.opening_balance_2_paise, 0), p.created_at, 2, 'Opening balance', null
  from party p where p.opening_balance_2_paise <> 0
  union all
  select i.party_id, i.date, 'invoice', i.id, i.doc_no, i.total_paise, 0, i.created_at, i.shop_id, i.doc_no,
         (select string_agg(l.description || ' × ' || trim_scale(l.qty) || ' ' || l.unit, ', ' order by l.position)
          from invoice_line l where l.invoice_id = i.id)
  from invoice i where i.status = 'active'
  union all
  select pu.party_id, pu.date, 'purchase', pu.id, coalesce('Bill ' || pu.supplier_bill_no, 'Purchase'), 0, pu.total_paise, pu.created_at, pu.shop_id,
         coalesce('Bill ' || pu.supplier_bill_no, 'Purchase'),
         (select string_agg(l.description || ' × ' || trim_scale(l.qty) || ' ' || l.unit, ', ' order by l.position)
          from purchase_line l where l.purchase_id = pu.id)
  from purchase pu where pu.deleted_at is null
  union all
  select pm.party_id, pm.date, 'payment_' || pm.direction, pm.id,
         case when tr.name is null
           then initcap(pm.mode) || coalesce(' ' || pm.reference, '') || coalesce(' · ' || pm.note, '')
           else 'Transfer ' || tr.dir || ' ' || tr.name || coalesce(' (shown as ' || tr.nickname || ')', '')
                || coalesce(', ' || tr.user_ref, '') || coalesce(' · ' || pm.note, '') end,
         case when pm.direction = 'out' then pm.amount_paise else 0 end,
         case when pm.direction = 'in' then pm.amount_paise else 0 end,
         pm.created_at, pm.shop_id,
         case when tr.name is null
           then initcap(pm.mode) || coalesce(' ' || pm.reference, '') || coalesce(' · ' || pm.note, '')
           else 'Transfer ' || tr.dir || ' ' || coalesce(tr.nickname, tr.name)
                || coalesce(', ' || tr.user_ref, '') || coalesce(' · ' || pm.note, '') end,
         null
  from payment pm
  left join lateral (
    select o.name, o.nickname, x.dir,
           case when pm.reference = x.dir || ' ' || o.name then null
                when starts_with(pm.reference, x.dir || ' ' || o.name || ', ') then substr(pm.reference, length(x.dir || ' ' || o.name) + 3)
                else substring(pm.reference from '^(?:to|from) [^,]*, (.*)$') end as user_ref
    from payment p2
    join party o on o.id = p2.party_id
    cross join (select case when pm.direction = 'in' then 'to' else 'from' end as dir) x
    where p2.transfer_id = pm.transfer_id and p2.id <> pm.id
    limit 1
  ) tr on pm.transfer_id is not null
  where pm.deleted_at is null;
