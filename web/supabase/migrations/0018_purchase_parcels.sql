-- Parcels on the way for a purchase: when each one should arrive, and the day it really came.
-- Only a reminder: stock still goes up when the purchase is saved.
create table purchase_parcel (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null default _book_default() references book (id),
  purchase_id uuid not null references purchase (id),
  position int not null check (position between 1 and 50),
  expected_date date not null,
  arrived_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (purchase_id, position)
);
create index purchase_parcel_due_idx on purchase_parcel (book_id, expected_date) where arrived_on is null and deleted_at is null;

alter table purchase_parcel enable row level security;
grant select, insert, update on purchase_parcel to authenticated;
create policy book_all on purchase_parcel for all to authenticated
  using (book_id = (select current_book())) with check (book_id = (select current_book()));
create trigger purchase_parcel_audit after insert or update or delete on purchase_parcel for each row execute function audit_trigger();
create trigger purchase_parcel_updated_at before update on purchase_parcel for each row execute function set_updated_at();

-- Set a purchase's parcels to these dates, one per parcel, in order. Parcels already ticked as arrived keep
-- their arrival day; parcels no longer wanted are hidden (soft delete). An empty list removes them all.
create function set_purchase_parcels(p_purchase uuid, p_dates date[])
returns void language plpgsql security invoker set search_path = public as $$
declare
  n int := coalesce(array_length(p_dates, 1), 0);
begin
  if n > 50 then raise exception 'at most 50 parcels'; end if;
  if not exists (select 1 from purchase where id = p_purchase and deleted_at is null) then raise exception 'purchase not found'; end if;
  insert into purchase_parcel (purchase_id, position, expected_date)
  select p_purchase, i, p_dates[i] from generate_series(1, n) i
  on conflict (purchase_id, position) do update
    set expected_date = excluded.expected_date, deleted_at = null
    where purchase_parcel.expected_date is distinct from excluded.expected_date or purchase_parcel.deleted_at is not null;
  update purchase_parcel set deleted_at = now() where purchase_id = p_purchase and position > n and deleted_at is null;
end $$;
revoke execute on function set_purchase_parcels(uuid, date[]) from public, anon;
grant execute on function set_purchase_parcels(uuid, date[]) to authenticated;
