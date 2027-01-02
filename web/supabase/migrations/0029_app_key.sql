-- App key: a second step that opens both shops. The owner taps a button in his phone app, which opens a
-- one-minute window; the next correct PIN, password or fingerprint uses it up and sees everything.
-- Without a tap the same PIN, password or fingerprint opens shop 1 only (rules in 0030_one_shop.sql).
-- Off by default, per book. While it is off, every login sees both shops, as before.
-- The tables are reachable only through the functions below. Setting it up is done from the admin site (0032_admin.sql).

create table key_setting (
  book_id uuid primary key references book (id),
  enabled boolean not null default false,
  tested_at timestamptz
);
create table key_phone (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references book (id),
  name text not null,
  secret_hash text not null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  removed_at timestamptz
);
create index key_phone_book_idx on key_phone (book_id);
create table key_pairing (
  book_id uuid primary key references book (id),
  code_hash text not null unique,
  expires_at timestamptz not null
);
create table key_window (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references book (id),
  phone_id uuid references key_phone (id),   -- null: opened with a backup code
  opened_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  used_by text
);
create index key_window_book_idx on key_window (book_id, opened_at desc);
create table key_session (
  session_id text primary key,
  user_id uuid not null,
  book_id uuid not null references book (id),
  approved_at timestamptz not null default now(),
  all_shops boolean not null default false,  -- unlocked with a tap; no row at all also means shop 1 only
  ended boolean not null default false       -- "Lock everything": this login has to start again
);
create index key_session_book_idx on key_session (book_id);
create table key_handover (
  token_hash text primary key,
  user_id uuid not null,
  expires_at timestamptz not null
);
create table key_backup_code (
  code_hash text primary key,
  book_id uuid not null references book (id),
  used_at timestamptz
);
create index key_backup_code_book_idx on key_backup_code (book_id);

do $$
declare t text;
begin
  foreach t in array array['key_setting', 'key_phone', 'key_pairing', 'key_window', 'key_session', 'key_handover', 'key_backup_code'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from public, anon, authenticated', t);
  end loop;
end $$;

-- ---------- helpers ----------
create function _key_hash(p text) returns text language sql immutable set search_path = public as $$
  select encode(extensions.digest(upper(regexp_replace(coalesce(p, ''), '[^A-Za-z0-9]', '', 'g')), 'sha256'), 'hex')
$$;

-- Random code from 32 easy-to-read characters (no I, O, 0, 1): 5 bits each.
create function _key_code(n int) returns text language plpgsql volatile set search_path = public as $$
declare
  b bytea := extensions.gen_random_bytes(n);
  s text := '';
begin
  for i in 0 .. n - 1 loop
    s := s || substr('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', get_byte(b, i) % 32 + 1, 1);
  end loop;
  return s;
end $$;

create function _key_session_id() returns text language sql stable set search_path = public as $$
  select nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'session_id'
$$;

-- The caller's book from the password login alone, before the second step.
create function _key_login_book() returns uuid language plpgsql stable security definer set search_path = public as $$
declare v uuid;
begin
  select book_id into v from app_owner where user_id = auth.uid();
  if v is null then raise exception 'not allowed'; end if;
  return v;
end $$;

create function _key_on(p_book uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from key_setting where book_id = p_book and enabled)
$$;

-- ---------- the gate ----------
-- Every access rule and function already asks current_book(). A login ended by "Lock everything" has no book,
-- so it reads and changes nothing until he logs in again.
create or replace function current_book() returns uuid
language sql stable security definer set search_path = public as $$
  select o.book_id from app_owner o
  where o.user_id = auth.uid()
    and (not exists (select 1 from key_setting s where s.book_id = o.book_id and s.enabled)
         or not exists (select 1 from key_session k where k.user_id = o.user_id and k.ended
                        and k.session_id = nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'session_id'))
$$;

-- False only when the key is on and this login was last unlocked without a tap: then it sees shop 1 alone.
create function all_shops() returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (
    select 1 from app_owner o join key_setting s on s.book_id = o.book_id and s.enabled
    where o.user_id = auth.uid()
      and not exists (select 1 from key_session k where k.user_id = o.user_id and k.all_shops and not k.ended
                      and k.session_id = nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'session_id'))
$$;
revoke execute on function all_shops() from public, anon;
grant execute on function all_shops() to authenticated;

-- Uses up the open window, if there is one. One statement, so two devices can never share a tap.
create function _key_take(p_book uuid, p_device text) returns boolean
language plpgsql security definer set search_path = public as $$
declare v_phone uuid;
begin
  update key_window set used_at = clock_timestamp(), used_by = left(p_device, 80)
    where id = (select w.id from key_window w where w.book_id = p_book and w.used_at is null and w.expires_at > clock_timestamp()
                order by w.opened_at desc limit 1 for update)
      and used_at is null
    returning phone_id into v_phone;
  if not found then return false; end if;
  update key_phone set last_used_at = now() where id = v_phone;
  return true;
end $$;

create function _key_open(p_book uuid, p_phone uuid, p_seconds int) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from key_window where book_id = p_book and (used_at is null or opened_at < now() - interval '90 days');
  insert into key_window (book_id, phone_id, expires_at) values (p_book, p_phone, clock_timestamp() + make_interval(secs => p_seconds));
end $$;

-- ---------- website, after the password ----------
create function key_gate() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v uuid := _key_login_book();
begin
  return jsonb_build_object(
    'enabled', _key_on(v),
    'approved', current_book() is not null,
    'all_shops', all_shops());
end $$;

-- Called after every correct PIN, password or fingerprint. Returns 'off'; 'ok' (tap used, both shops);
-- 'shop1' (no tap); 'dropped' (no tap, and this login had both shops until now); or 'ended' (log in again).
create function key_use(p_device text) returns text
language plpgsql security definer set search_path = public as $$
declare
  v uuid := _key_login_book();
  v_had boolean;
  v_all boolean;
begin
  if not _key_on(v) then return 'off'; end if;
  if _key_session_id() is null or current_book() is null then return 'ended'; end if;
  v_had := all_shops();
  v_all := _key_take(v, p_device);
  delete from key_session where approved_at < now() - interval '400 days';
  insert into key_session (session_id, user_id, book_id, all_shops) values (_key_session_id(), auth.uid(), v, v_all)
    on conflict (session_id) do update set approved_at = now(), all_shops = excluded.all_shops;
  return case when v_all then 'ok' when v_had then 'dropped' else 'shop1' end;
end $$;

-- "Forgot PIN" in Settings signs in again, which makes a new session. One that sees both shops passes that on.
-- Null: nothing to pass on.
create function key_handover_make() returns text
language plpgsql security definer set search_path = public as $$
declare v text := _key_code(40);
begin
  perform _assert_owner();
  if not all_shops() then return null; end if;
  delete from key_handover where expires_at < now() or user_id = auth.uid();
  insert into key_handover values (_key_hash(v), auth.uid(), now() + interval '1 minute');
  return v;
end $$;

create function key_handover_take(p_token text) returns boolean
language plpgsql security definer set search_path = public as $$
declare v uuid := _key_login_book();
begin
  delete from key_handover where token_hash = _key_hash(p_token) and user_id = auth.uid() and expires_at > now();
  if not found or _key_session_id() is null then return false; end if;
  insert into key_session (session_id, user_id, book_id, all_shops) values (_key_session_id(), auth.uid(), v, true) on conflict do nothing;
  return true;
end $$;

-- ---------- phone app: no login, only its own secret ----------
create function key_pair(p_code text, p_name text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v uuid;
  v_id uuid;
  v_secret text := _key_code(52);  -- 260 random bits
begin
  delete from key_pairing where code_hash = _key_hash(p_code) and expires_at > now() returning book_id into v;
  if v is null then raise exception 'wrong code'; end if;
  insert into key_phone (book_id, name, secret_hash) values (v, coalesce(nullif(left(btrim(p_name), 40), ''), 'Phone'), _key_hash(v_secret))
    returning id into v_id;
  return jsonb_build_object('id', v_id, 'secret', v_secret);
end $$;

create function _key_phone_book(p_id uuid, p_secret text) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare v uuid;
begin
  select book_id into v from key_phone where id = p_id and removed_at is null and secret_hash = _key_hash(p_secret);
  if v is null then raise exception 'phone not paired'; end if;
  return v;
end $$;

create function key_phone_status(p_id uuid, p_secret text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v uuid := _key_phone_book(p_id, p_secret);
begin
  return jsonb_build_object(
    'book', (select name from book where id = v),
    'enabled', _key_on(v),
    'seconds_left', coalesce((select ceil(extract(epoch from expires_at - clock_timestamp()))::int from key_window
                              where book_id = v and used_at is null and expires_at > clock_timestamp() order by opened_at desc limit 1), 0),
    'last', (select jsonb_build_object('by', used_by, 'at', used_at) from key_window
             where book_id = v and used_at is not null order by used_at desc limit 1));
end $$;

create function key_phone_open(p_id uuid, p_secret text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v uuid := _key_phone_book(p_id, p_secret);
begin
  perform _key_open(v, p_id, 60);
  return key_phone_status(p_id, p_secret);
end $$;

-- Ends every login, the admin's too (_key_lock_all and admin_session are in 0032_admin.sql).
create function key_phone_lock_all(p_id uuid, p_secret text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform _key_lock_all(_key_phone_book(p_id, p_secret));
  delete from admin_session where session_id is not null; -- Supabase refuses a delete without a condition
  return key_phone_status(p_id, p_secret);
end $$;

-- Phone not at hand: a printed code opens the window instead (3 minutes, as the code is then spent).
create function key_backup_open(p_code text) returns boolean
language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  update key_backup_code set used_at = now() where code_hash = _key_hash(p_code) and used_at is null returning book_id into v;
  if v is null then return false; end if;
  perform _key_open(v, null, 180);
  return true;
end $$;

-- ---------- who may call what ----------
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and (p.proname like 'key\_%' or p.proname like '\_key\_%') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end $$;
grant execute on function key_gate(), key_use(text), key_handover_make(), key_handover_take(text) to authenticated;
grant execute on function key_pair(text, text), key_phone_status(uuid, text), key_phone_open(uuid, text),
  key_phone_lock_all(uuid, text), key_backup_open(text) to anon, authenticated;
