-- 4-digit PIN that unlocks the app after 15 minutes idle.
-- The hash lives in a table the app cannot read; only these functions touch it.
-- Five wrong PINs in a row lock the PIN out until the owner logs in again with the password.
create extension if not exists pgcrypto with schema extensions;

create table app_pin (
  id int primary key default 1 check (id = 1),
  pin_hash text not null,
  failed int not null default 0,
  updated_at timestamptz not null default now()
);
alter table app_pin enable row level security;
revoke all on app_pin from anon, authenticated;

create function has_pin() returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  perform _assert_owner();
  return exists (select 1 from app_pin);
end $$;

create function set_pin(p_old text, p_new text) returns void
language plpgsql security definer set search_path = public as $$
declare
  v app_pin;
begin
  perform _assert_owner();
  if p_new is null or p_new !~ '^[0-9]{4}$' then raise exception 'PIN must be 4 digits'; end if;
  select * into v from app_pin where id = 1 for update;
  if found and (p_old is null or extensions.crypt(p_old, v.pin_hash) <> v.pin_hash) then
    raise exception 'current PIN is wrong';
  end if;
  insert into app_pin (id, pin_hash) values (1, extensions.crypt(p_new, extensions.gen_salt('bf')))
    on conflict (id) do update set pin_hash = excluded.pin_hash, failed = 0, updated_at = now();
end $$;

-- Returns 'ok', 'wrong', 'locked_out' or 'no_pin'.
create function check_pin(p_pin text) returns text
language plpgsql security definer set search_path = public as $$
declare
  v app_pin;
begin
  perform _assert_owner();
  select * into v from app_pin where id = 1 for update;
  if not found then return 'no_pin'; end if;
  if v.failed >= 5 then return 'locked_out'; end if;
  if p_pin ~ '^[0-9]{4}$' and extensions.crypt(p_pin, v.pin_hash) = v.pin_hash then
    update app_pin set failed = 0 where id = 1;
    return 'ok';
  end if;
  update app_pin set failed = failed + 1 where id = 1;
  return case when v.failed + 1 >= 5 then 'locked_out' else 'wrong' end;
end $$;

-- Called after a successful password login.
create function reset_pin_failures() returns void
language plpgsql security definer set search_path = public as $$
begin
  perform _assert_owner();
  update app_pin set failed = 0 where id = 1;
end $$;

revoke execute on function has_pin(), set_pin(text, text), check_pin(text), reset_pin_failures() from public, anon;
grant execute on function has_pin(), set_pin(text, text), check_pin(text), reset_pin_failures() to authenticated;
