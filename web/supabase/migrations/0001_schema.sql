-- BillVibe schema. Single owner. Money = bigint paise. Quantities = numeric(12,3).
-- Rules: no hard deletes of business rows (soft delete via deleted_at, invoices are cancelled);
-- documents (invoice/purchase) are written only through RPCs in 0002_rpc.sql.

-- ---------- owner ----------
create table app_owner (
  user_id uuid primary key references auth.users (id)
);

create function is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from app_owner where user_id = auth.uid())
$$;

-- ---------- helpers ----------
create function set_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create function fy_label(d date) returns text language sql immutable as $$
  select s::text || '-' || lpad(((s + 1) % 100)::text, 2, '0')
  from (select case when extract(month from d) >= 4 then extract(year from d)::int
                    else extract(year from d)::int - 1 end as s) x
$$;

-- ---------- tables ----------
create table business_settings (
  id int primary key default 1 check (id = 1),
  name text not null check (btrim(name) <> ''),
  address text,
  city text,
  state_code text not null check (state_code ~ '^[0-9]{2}$'),
  pincode text,
  gstin text,
  pan text,
  phone text,
  email text,
  bank_name text,
  account_name text,
  account_number text,
  ifsc text,
  upi_id text,
  logo_path text,
  signature_path text,
  invoice_prefix text not null default 'INV' check (invoice_prefix ~ '^[A-Za-z0-9-]{1,10}$'),
  terms text,
  locked_until date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table party (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  kind text not null default 'customer' check (kind in ('customer', 'supplier', 'both')),
  gstin text check (gstin is null or gstin ~ '^[0-9]{2}[A-Z0-9]{13}$'),
  state_code text not null check (state_code ~ '^[0-9]{2}$'),
  phone text,
  address text,
  opening_balance_paise bigint not null default 0, -- positive = they owe us
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index party_gstin_uq on party (gstin) where gstin is not null and deleted_at is null;

create table item (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  kind text not null check (kind in ('component', 'product')),
  unit text not null default 'pcs' check (btrim(unit) <> ''),
  hsn text,
  gst_rate smallint not null default 18 check (gst_rate in (0, 5, 12, 18, 28)),
  sale_rate_paise bigint not null default 0 check (sale_rate_paise >= 0),
  purchase_rate_paise bigint not null default 0 check (purchase_rate_paise >= 0),
  low_stock_qty numeric(12, 3) not null default 0 check (low_stock_qty >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index item_name_uq on item (lower(name)) where deleted_at is null;

create table doc_counter (
  kind text not null,
  fy text not null,
  last_seq int not null default 0,
  primary key (kind, fy)
);

create table invoice (
  id uuid primary key default gen_random_uuid(),
  doc_no text not null unique,
  fy text not null,
  seq int not null check (seq > 0),
  date date not null,
  party_id uuid not null references party (id),
  place_of_supply text not null check (place_of_supply ~ '^[0-9]{2}$'),
  inter_state boolean not null,
  freight_paise bigint not null default 0 check (freight_paise >= 0),
  packing_paise bigint not null default 0 check (packing_paise >= 0),
  bill_discount_paise bigint not null default 0 check (bill_discount_paise >= 0),
  taxable_paise bigint not null check (taxable_paise >= 0),
  cgst_paise bigint not null default 0 check (cgst_paise >= 0),
  sgst_paise bigint not null default 0 check (sgst_paise >= 0),
  igst_paise bigint not null default 0 check (igst_paise >= 0),
  round_off_paise bigint not null default 0 check (round_off_paise between -50 and 50),
  total_paise bigint not null check (total_paise >= 0),
  notes text,
  status text not null default 'active' check (status in ('active', 'cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (fy, seq),
  check (total_paise = taxable_paise + cgst_paise + sgst_paise + igst_paise + round_off_paise),
  check (inter_state or igst_paise = 0),
  check (not inter_state or (cgst_paise = 0 and sgst_paise = 0))
);

create table invoice_line (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references invoice (id) on delete cascade,
  position int not null,
  item_id uuid not null references item (id),
  description text not null,
  hsn text,
  qty numeric(12, 3) not null check (qty > 0),
  unit text not null,
  rate_paise bigint not null check (rate_paise >= 0),
  discount_pct numeric(5, 2) not null default 0 check (discount_pct between 0 and 100),
  gst_rate smallint not null check (gst_rate in (0, 5, 12, 18, 28)),
  taxable_paise bigint not null check (taxable_paise >= 0),
  cgst_paise bigint not null default 0 check (cgst_paise >= 0),
  sgst_paise bigint not null default 0 check (sgst_paise >= 0),
  igst_paise bigint not null default 0 check (igst_paise >= 0),
  unique (invoice_id, position)
);

create table purchase (
  id uuid primary key default gen_random_uuid(),
  supplier_bill_no text,
  date date not null,
  party_id uuid not null references party (id),
  inter_state boolean not null,
  freight_paise bigint not null default 0 check (freight_paise >= 0),
  packing_paise bigint not null default 0 check (packing_paise >= 0),
  bill_discount_paise bigint not null default 0 check (bill_discount_paise >= 0),
  taxable_paise bigint not null check (taxable_paise >= 0),
  cgst_paise bigint not null default 0 check (cgst_paise >= 0),
  sgst_paise bigint not null default 0 check (sgst_paise >= 0),
  igst_paise bigint not null default 0 check (igst_paise >= 0),
  round_off_paise bigint not null default 0 check (round_off_paise between -50 and 50),
  total_paise bigint not null check (total_paise >= 0),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (total_paise = taxable_paise + cgst_paise + sgst_paise + igst_paise + round_off_paise),
  check (inter_state or igst_paise = 0),
  check (not inter_state or (cgst_paise = 0 and sgst_paise = 0))
);

create table purchase_line (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references purchase (id) on delete cascade,
  position int not null,
  item_id uuid not null references item (id),
  description text not null,
  hsn text,
  qty numeric(12, 3) not null check (qty > 0),
  unit text not null,
  rate_paise bigint not null check (rate_paise >= 0),
  discount_pct numeric(5, 2) not null default 0 check (discount_pct between 0 and 100),
  gst_rate smallint not null check (gst_rate in (0, 5, 12, 18, 28)),
  taxable_paise bigint not null check (taxable_paise >= 0),
  cgst_paise bigint not null default 0 check (cgst_paise >= 0),
  sgst_paise bigint not null default 0 check (sgst_paise >= 0),
  igst_paise bigint not null default 0 check (igst_paise >= 0),
  itc_eligible boolean not null default true,
  unique (purchase_id, position)
);

create table stock_movement (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references item (id),
  date date not null,
  qty numeric(12, 3) not null check (qty <> 0),
  kind text not null check (kind in ('opening', 'purchase', 'sale', 'made', 'used', 'adjust')),
  source_kind text not null check (source_kind in ('invoice', 'purchase', 'manual')),
  source_id uuid,
  reason text,
  voided boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((source_kind = 'manual') = (source_id is null)),
  check ((kind = 'sale') = (source_kind = 'invoice')),
  check ((kind = 'purchase') = (source_kind = 'purchase')),
  check (kind <> 'adjust' or coalesce(btrim(reason), '') <> ''),
  check ((kind in ('opening', 'purchase', 'made') and qty > 0) or (kind in ('sale', 'used') and qty < 0) or kind = 'adjust')
);
create index stock_movement_item_idx on stock_movement (item_id);
create index stock_movement_source_idx on stock_movement (source_kind, source_id);

create table payment (
  id uuid primary key default gen_random_uuid(),
  party_id uuid not null references party (id),
  date date not null,
  direction text not null check (direction in ('in', 'out')),
  mode text not null check (mode in ('cash', 'bank', 'upi', 'cheque')),
  amount_paise bigint not null check (amount_paise > 0),
  reference text,
  invoice_id uuid references invoice (id),
  purchase_id uuid references purchase (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (invoice_id is null or purchase_id is null)
);

create table expense (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  category text not null check (btrim(category) <> ''),
  amount_paise bigint not null check (amount_paise > 0),
  mode text not null check (mode in ('cash', 'bank', 'upi', 'cheque')),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table audit_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  table_name text not null,
  row_id text,
  action text not null,
  old jsonb,
  new jsonb,
  actor uuid
);

-- ---------- triggers ----------
create function audit_trigger() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
  insert into audit_log (table_name, row_id, action, old, new, actor)
  values (tg_table_name, r->>'id', tg_op,
          case when tg_op <> 'INSERT' then to_jsonb(old) end,
          case when tg_op <> 'DELETE' then to_jsonb(new) end,
          auth.uid());
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['app_owner', 'business_settings', 'party', 'item', 'invoice', 'invoice_line',
                           'purchase', 'purchase_line', 'stock_movement', 'payment', 'expense'] loop
    execute format('create trigger %I_audit after insert or update or delete on %I for each row execute function audit_trigger()', t, t);
  end loop;
  foreach t in array array['business_settings', 'party', 'item', 'invoice', 'purchase', 'stock_movement', 'payment', 'expense'] loop
    execute format('create trigger %I_updated_at before update on %I for each row execute function set_updated_at()', t, t);
  end loop;
end $$;

-- ---------- security ----------
-- Start from nothing, then grant exactly what the app needs. No DELETE anywhere.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['app_owner', 'business_settings', 'party', 'item', 'doc_counter', 'invoice', 'invoice_line',
                           'purchase', 'purchase_line', 'stock_movement', 'payment', 'expense', 'audit_log'] loop
    execute format('alter table %I enable row level security', t);
  end loop;
  -- read-only for the app (written by RPCs / triggers / admin)
  foreach t in array array['doc_counter', 'invoice', 'invoice_line', 'purchase', 'purchase_line', 'audit_log'] loop
    execute format('grant select on %I to authenticated', t);
    execute format('create policy owner_read on %I for select to authenticated using (is_owner())', t);
  end loop;
  -- plain CRUD (minus delete) for the app
  foreach t in array array['business_settings', 'party', 'item', 'payment', 'expense'] loop
    execute format('grant select, insert, update on %I to authenticated', t);
    execute format('create policy owner_all on %I for all to authenticated using (is_owner()) with check (is_owner())', t);
  end loop;
end $$;

grant select on app_owner to authenticated;
create policy self_read on app_owner for select to authenticated using (user_id = auth.uid());

-- stock movements: app may only add manual entries; document movements come from RPCs
grant select, insert on stock_movement to authenticated;
create policy owner_read on stock_movement for select to authenticated using (is_owner());
create policy owner_manual_insert on stock_movement for insert to authenticated
  with check (is_owner() and source_kind = 'manual' and not voided);

-- ---------- views (RLS of base tables applies via security_invoker) ----------
create view item_stock with (security_invoker = true) as
  select i.id as item_id,
         coalesce(sum(m.qty) filter (where not m.voided), 0)::numeric(12, 3) as qty
  from item i
  left join stock_movement m on m.item_id = i.id
  group by i.id;

create view party_ledger with (security_invoker = true) as
  select p.id as party_id, p.created_at::date as date, 'opening'::text as kind, null::uuid as source_id,
         'Opening balance'::text as ref,
         greatest(p.opening_balance_paise, 0) as debit_paise, greatest(-p.opening_balance_paise, 0) as credit_paise,
         p.created_at
  from party p
  union all
  select i.party_id, i.date, 'invoice', i.id, i.doc_no, i.total_paise, 0, i.created_at
  from invoice i where i.status = 'active'
  union all
  select pu.party_id, pu.date, 'purchase', pu.id, coalesce('Bill ' || pu.supplier_bill_no, 'Purchase'), 0, pu.total_paise, pu.created_at
  from purchase pu where pu.deleted_at is null
  union all
  select pm.party_id, pm.date, 'payment_' || pm.direction, pm.id,
         initcap(pm.mode) || coalesce(' ' || pm.reference, ''),
         case when pm.direction = 'out' then pm.amount_paise else 0 end,
         case when pm.direction = 'in' then pm.amount_paise else 0 end,
         pm.created_at
  from payment pm where pm.deleted_at is null;

create view party_balance with (security_invoker = true) as
  select party_id, sum(debit_paise - credit_paise)::bigint as balance_paise
  from party_ledger
  group by party_id;

grant select on item_stock, party_ledger, party_balance to authenticated;
