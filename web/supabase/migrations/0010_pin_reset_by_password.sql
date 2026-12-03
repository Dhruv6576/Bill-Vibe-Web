-- Forgot the PIN: set a new one by typing the account password instead of the old PIN.
-- The app checks the password by signing in again; the database then only accepts a session
-- whose password sign-in happened in the last 5 minutes (the "amr" claim in the JWT).
create function reset_pin(p_new text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform _assert_owner();
  if p_new is null or p_new !~ '^[0-9]{4}$' then raise exception 'PIN must be 4 digits'; end if;
  if not exists (
    select 1 from jsonb_array_elements(coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb -> 'amr', '[]'::jsonb)) a
    where a ->> 'method' = 'password' and (a ->> 'timestamp')::bigint >= extract(epoch from now())::bigint - 300
  ) then
    raise exception 'type your password again';
  end if;
  insert into app_pin (id, pin_hash) values (1, extensions.crypt(p_new, extensions.gen_salt('bf')))
    on conflict (id) do update set pin_hash = excluded.pin_hash, failed = 0, updated_at = now();
end $$;

revoke execute on function reset_pin(text) from public, anon;
grant execute on function reset_pin(text) to authenticated;
