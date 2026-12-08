-- Nickname: the name other parties see. When a customer pays our supplier directly (party transfer),
-- the customer's statement says "paid to <supplier>". With a nickname set, shared statements show the
-- nickname instead of the real name; our own screens show both.
alter table party add column nickname text check (nickname is null or btrim(nickname) <> '');

-- Transfer lines are now built from the other party's current name and nickname (old transfers too),
-- instead of the name saved inside payment.reference ("to <name>, <ref>") when the transfer was made.
--   ref        = our screens: "Transfer to Mukesh Body (shown as M. Traders), UTR 123"
--   ref_shared = statements sent out: "Transfer to M. Traders, UTR 123"
create or replace view party_ledger with (security_invoker = true) as
  select p.id as party_id, p.created_at::date as date, 'opening'::text as kind, null::uuid as source_id,
         'Opening balance'::text as ref,
         greatest(p.opening_balance_paise, 0) as debit_paise, greatest(-p.opening_balance_paise, 0) as credit_paise,
         p.created_at, 1 as shop_id, 'Opening balance'::text as ref_shared
  from party p
  union all
  select p.id, p.created_at::date, 'opening', null, 'Opening balance',
         greatest(p.opening_balance_2_paise, 0), greatest(-p.opening_balance_2_paise, 0), p.created_at, 2, 'Opening balance'
  from party p where p.opening_balance_2_paise <> 0
  union all
  select i.party_id, i.date, 'invoice', i.id, i.doc_no, i.total_paise, 0, i.created_at, i.shop_id, i.doc_no
  from invoice i where i.status = 'active'
  union all
  select pu.party_id, pu.date, 'purchase', pu.id, coalesce('Bill ' || pu.supplier_bill_no, 'Purchase'), 0, pu.total_paise, pu.created_at, pu.shop_id,
         coalesce('Bill ' || pu.supplier_bill_no, 'Purchase')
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
                || coalesce(', ' || tr.user_ref, '') || coalesce(' · ' || pm.note, '') end
  from payment pm
  left join lateral (
    select o.name, o.nickname, x.dir,
           -- The typed reference (UTR etc.), without the name saved in front of it.
           case when pm.reference = x.dir || ' ' || o.name then null
                when starts_with(pm.reference, x.dir || ' ' || o.name || ', ') then substr(pm.reference, length(x.dir || ' ' || o.name) + 3)
                else substring(pm.reference from '^(?:to|from) [^,]*, (.*)$') end as user_ref -- party renamed since
    from payment p2
    join party o on o.id = p2.party_id
    cross join (select case when pm.direction = 'in' then 'to' else 'from' end as dir) x
    where p2.transfer_id = pm.transfer_id and p2.id <> pm.id
    limit 1
  ) tr on pm.transfer_id is not null
  where pm.deleted_at is null;
