-- Replacements: a customer brings back faulty items and gets good ones. Stock does not change (one out, one in).
-- The amount (can be 0) is credit to the party: it lowers what they owe, like a payment received.
-- lines: [{"item_id": uuid, "name": text, "unit": text, "qty": number}], kept on the row so the record never changes.
create table replacement (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null default _book_default() references book (id),
  shop_id int not null default 1,
  party_id uuid not null references party (id),
  date date not null,
  amount_paise bigint not null default 0 check (amount_paise >= 0),
  lines jsonb not null check (jsonb_typeof(lines) = 'array' and jsonb_array_length(lines) > 0),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  foreign key (book_id, shop_id) references business_settings (book_id, id)
);
create index replacement_book_date_idx on replacement (book_id, date) where deleted_at is null;
create index replacement_party_idx on replacement (party_id);

alter table replacement enable row level security;
grant select, insert, update on replacement to authenticated;
create policy book_all on replacement for all to authenticated
  using (book_id = (select current_book())) with check (book_id = (select current_book()));
create trigger replacement_audit after insert or update or delete on replacement for each row execute function audit_trigger();
create trigger replacement_updated_at before update on replacement for each row execute function set_updated_at();

-- party_ledger: same as 0025 plus replacement rows (credit).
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
  where pm.deleted_at is null
  union all
  select r.party_id, r.date, 'replacement', r.id, 'Replacement' || coalesce(' · ' || r.note, ''), 0, r.amount_paise, r.created_at, r.shop_id,
         'Replacement' || coalesce(' · ' || r.note, ''),
         (select string_agg((l->>'name') || ' × ' || (l->>'qty') || ' ' || (l->>'unit'), ', ' order by o) from jsonb_array_elements(r.lines) with ordinality as x(l, o))
  from replacement r where r.deleted_at is null;
