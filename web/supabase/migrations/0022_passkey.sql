-- Fingerprint (phone screen lock) unlock: one public key per phone, made by the phone's fingerprint sensor (WebAuthn).
-- Public keys are not secret, but like app_pin only these owner-checked functions touch the table.
create table app_passkey (
  id text primary key,            -- credential id (base64url)
  public_key text not null,       -- base64url
  counter bigint not null default 0,
  transports text[] not null default '{}',
  device text,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
alter table app_passkey enable row level security;
revoke all on app_passkey from anon, authenticated;

create function passkey_list()
returns table (id text, public_key text, counter bigint, transports text[], device text, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  perform _assert_owner();
  return query select p.id, p.public_key, p.counter, p.transports, p.device, p.created_at from app_passkey p order by p.created_at;
end $$;

create function passkey_add(p_id text, p_public_key text, p_counter bigint, p_transports text[], p_device text)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform _assert_owner();
  if (select count(*) from app_passkey) >= 10 then raise exception 'at most 10 fingerprint phones'; end if;
  insert into app_passkey (id, public_key, counter, transports, device)
    values (p_id, p_public_key, coalesce(p_counter, 0), coalesce(p_transports, '{}'), left(p_device, 80));
end $$;

create function passkey_used(p_id text, p_counter bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform _assert_owner();
  update app_passkey set counter = greatest(counter, p_counter), last_used_at = now() where id = p_id;
end $$;

create function passkey_remove_all()
returns void language plpgsql security definer set search_path = public as $$
begin
  perform _assert_owner();
  delete from app_passkey;
end $$;

revoke execute on function passkey_list(), passkey_add(text, text, bigint, text[], text), passkey_used(text, bigint), passkey_remove_all() from public, anon;
grant execute on function passkey_list(), passkey_add(text, text, bigint, text[], text), passkey_used(text, bigint), passkey_remove_all() to authenticated;
