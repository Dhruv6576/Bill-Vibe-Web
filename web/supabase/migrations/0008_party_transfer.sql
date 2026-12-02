-- Party to party transfer: Party 1 pays Party 2 directly on our behalf
-- (a customer pays our supplier, for example). No money passes through our cash or bank.
-- Stored as two payment rows sharing one transfer_id:
--   'in'  from Party 1 (what Party 1 owes us goes down)
--   'out' to   Party 2 (what we owe Party 2 goes down)
-- Both are written, deleted and restored together.
alter table payment drop constraint payment_mode_check;
alter table payment add constraint payment_mode_check check (mode in ('cash', 'bank', 'upi', 'cheque', 'transfer'));
alter table payment add column transfer_id uuid;
alter table payment add constraint payment_transfer_check check ((mode = 'transfer') = (transfer_id is not null));
create index payment_transfer_idx on payment (transfer_id) where transfer_id is not null;

create function save_transfer(p_id uuid, p_date date, p_from uuid, p_to uuid, p_amount_paise bigint, p_reference text)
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

  insert into payment (party_id, date, direction, mode, amount_paise, reference, transfer_id) values
    (p_from, p_date, 'in', 'transfer', p_amount_paise, 'to ' || v_to || coalesce(', ' || v_ref, ''), p_id),
    (p_to, p_date, 'out', 'transfer', p_amount_paise, 'from ' || v_from || coalesce(', ' || v_ref, ''), p_id);
  return p_id;
end $$;

-- Same as 0002, plus: deleting or restoring one side of a transfer does both, and payments respect the month lock.
create or replace function set_deleted(p_table text, p_id uuid, p_deleted boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_date date;
  v_transfer uuid;
begin
  perform _assert_owner();
  if p_table not in ('purchase', 'payment', 'expense', 'party', 'item') then
    raise exception 'cannot delete from %', p_table;
  end if;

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
    select date into v_date from purchase where id = p_id for update;
    perform _assert_unlocked(v_date);
    update stock_movement set voided = p_deleted where source_kind = 'purchase' and source_id = p_id;
  end if;

  if p_table = 'payment' then
    select date, transfer_id into v_date, v_transfer from payment where id = p_id for update;
    perform _assert_unlocked(v_date);
    if v_transfer is not null then
      update payment set deleted_at = case when p_deleted then now() end where transfer_id = v_transfer;
      return;
    end if;
  end if;

  execute format('update %I set deleted_at = case when $1 then now() end where id = $2', p_table)
    using p_deleted, p_id;
  if not found then raise exception '% not found', p_table; end if;
end $$;

revoke execute on function save_transfer(uuid, date, uuid, uuid, bigint, text) from public, anon;
grant execute on function save_transfer(uuid, date, uuid, uuid, bigint, text) to authenticated;
