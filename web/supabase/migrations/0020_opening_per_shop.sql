-- Opening balance per shop: opening_balance_paise stays Shree Hari's (shop 1); H&D (shop 2) gets its own.
alter table party add column opening_balance_2_paise bigint not null default 0; -- positive = they owe us

create or replace view party_ledger with (security_invoker = true) as
  select p.id as party_id, p.created_at::date as date, 'opening'::text as kind, null::uuid as source_id,
         'Opening balance'::text as ref,
         greatest(p.opening_balance_paise, 0) as debit_paise, greatest(-p.opening_balance_paise, 0) as credit_paise,
         p.created_at, 1 as shop_id
  from party p
  union all
  select p.id, p.created_at::date, 'opening', null, 'Opening balance',
         greatest(p.opening_balance_2_paise, 0), greatest(-p.opening_balance_2_paise, 0), p.created_at, 2
  from party p where p.opening_balance_2_paise <> 0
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
