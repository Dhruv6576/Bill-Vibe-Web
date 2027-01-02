-- Shop 1 only: what a login sees when the app key (0029) is on and it was unlocked without a tap.
-- all_shops() is true in every other case, so with the key off nothing here changes anything.
-- Restrictive policies narrow the existing book rules; they never add access.
-- Parties, items and workers are shared by both shops and stay visible, with shop 1's money only.

-- ---------- reading ----------
do $$
declare t text;
begin
  foreach t in array array['invoice', 'purchase', 'payment', 'expense', 'cash_sale', 'replacement'] loop
    execute format('create policy one_shop on %I as restrictive for all to authenticated
      using (shop_id = 1 or (select all_shops())) with check (shop_id = 1 or (select all_shops()))', t);
  end loop;
end $$;
create policy one_shop on business_settings as restrictive for all to authenticated
  using (id = 1 or (select all_shops())) with check (id = 1 or (select all_shops()));
create policy one_shop on doc_counter as restrictive for all to authenticated
  using (kind <> 'invoice-2' or (select all_shops()));
-- The inner selects obey the rules above, so they list shop 1's documents only.
create policy one_shop on invoice_line as restrictive for all to authenticated
  using ((select all_shops()) or invoice_id in (select id from invoice));
create policy one_shop on purchase_line as restrictive for all to authenticated
  using ((select all_shops()) or purchase_id in (select id from purchase));
create policy one_shop on purchase_parcel as restrictive for all to authenticated
  using ((select all_shops()) or purchase_id in (select id from purchase));
create policy one_shop on stock_movement as restrictive for all to authenticated
  using ((select all_shops()) or source_kind = 'manual'
         or source_id in (select id from invoice) or source_id in (select id from purchase));
create policy one_shop on attachment as restrictive for all to authenticated
  using ((select all_shops()) or case kind
    when 'invoice' then source_id in (select id from invoice)
    when 'purchase' then source_id in (select id from purchase)
    when 'payment' then source_id in (select id from payment)
    when 'expense' then source_id in (select id from expense)
    when 'cash_sale' then source_id in (select id from cash_sale)
    else kind = 'worker_payment' end);
create policy one_shop on audit_log as restrictive for all to authenticated
  using ((select all_shops()) or case
    when table_name in ('invoice', 'purchase', 'payment', 'expense', 'cash_sale', 'replacement') then coalesce(new, old) ->> 'shop_id' = '1'
    when table_name = 'business_settings' then row_id = '1'
    when table_name = 'stock_movement' then coalesce(new, old) ->> 'source_kind' = 'manual'
    when table_name = 'party' then coalesce(new ->> 'opening_balance_2_paise', '0') = '0' and coalesce(old ->> 'opening_balance_2_paise', '0') = '0'
    else table_name in ('item', 'worker', 'worker_day', 'worker_payment') end);
-- worker_payment has no reading rule on purpose: hiding shop 2's salary payments would show a paid worker as unpaid.

-- Stock is one pile for both shops, so the quantity counts every movement even when the list hides some.
create function _stock_totals() returns table (item_id uuid, qty numeric)
language sql stable security definer set search_path = public as $$
  select m.item_id, sum(m.qty) from stock_movement m where m.book_id = current_book() and not m.voided group by m.item_id
$$;
revoke execute on function _stock_totals() from public, anon;
grant execute on function _stock_totals() to authenticated;
create or replace view item_stock with (security_invoker = true) as
  select i.id as item_id, coalesce(t.qty, 0)::numeric(12, 3) as qty
  from item i left join _stock_totals() t on t.item_id = i.id;

-- ---------- writing ----------
-- Triggers, because the save functions run with full rights and skip the policies above.
create function _one_shop_guard() returns trigger language plpgsql set search_path = public as $$
begin
  if not all_shops() and ((tg_op <> 'INSERT' and to_jsonb(old) ->> tg_argv[0] <> '1') or (tg_op <> 'DELETE' and to_jsonb(new) ->> tg_argv[0] <> '1')) then
    raise exception 'This entry cannot be changed here.';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
do $$
declare t text;
begin
  foreach t in array array['invoice', 'purchase', 'payment', 'expense', 'cash_sale', 'replacement', 'worker_payment'] loop
    execute format('create trigger one_shop_guard before insert or update or delete on %I for each row execute function _one_shop_guard(''shop_id'')', t);
  end loop;
end $$;
create trigger one_shop_guard before insert or update or delete on business_settings for each row execute function _one_shop_guard('id');

-- The party form without shop 2 sends 0 for shop 2's opening balance: keep what is saved.
create function _one_shop_party() returns trigger language plpgsql set search_path = public as $$
begin
  if all_shops() then return new; end if;
  if tg_op = 'INSERT' then
    new.opening_balance_2_paise := 0;
    return new;
  end if;
  new.opening_balance_2_paise := old.opening_balance_2_paise;
  new.opening_date_2 := old.opening_date_2;
  if new.deleted_at is not null and old.deleted_at is null and old.opening_balance_2_paise <> 0 then raise exception 'party is in use'; end if;
  return new;
end $$;
create trigger one_shop_party before insert or update on party for each row execute function _one_shop_party();

-- ---------- party_ledger: same as 0028, without shop 2's opening balance while only shop 1 is open ----------
create or replace view party_ledger with (security_invoker = true) as
  select p.id as party_id, p.opening_date as date, 'opening'::text as kind, null::uuid as source_id,
         'Opening balance'::text as ref,
         greatest(p.opening_balance_paise, 0) as debit_paise, greatest(-p.opening_balance_paise, 0) as credit_paise,
         p.created_at, 1 as shop_id, 'Opening balance'::text as ref_shared, null::text as items
  from party p
  union all
  select p.id, p.opening_date_2, 'opening', null, 'Opening balance',
         greatest(p.opening_balance_2_paise, 0), greatest(-p.opening_balance_2_paise, 0), p.created_at, 2, 'Opening balance', null
  from party p where p.opening_balance_2_paise <> 0 and (select all_shops())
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
