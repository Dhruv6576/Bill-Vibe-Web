-- Admin site: a separate login that controls the app key and sees the backups. It owns no book, so the shop
-- pages and every table stay closed to it; it works only through the admin_ functions below.
-- It opens with its email and password alone, by the owner's choice: no tap in the phone app.
-- To make someone admin: create the login in Supabase, then insert its id into app_admin.

create table app_admin (user_id uuid primary key);
create table admin_session (
  session_id text primary key,
  user_id uuid not null,
  entered_at timestamptz not null default now(),
  seen_at timestamptz not null default now()
);
-- One row per nightly backup, written by .github/workflows/backup.yml.
create table backup_run (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  ok boolean not null,
  account text,    -- Google account whose Drive got the files
  folder_id text   -- "Munim backups" in that Drive
);

do $$
declare t text;
begin
  foreach t in array array['app_admin', 'admin_session', 'backup_run'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from public, anon, authenticated', t);
  end loop;
end $$;

-- Ends every shop login of a book, so each device must log in again with the password.
create function _key_lock_all(p_book uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  delete from key_window where book_id = p_book and used_at is null;
  update key_session set ended = true, all_shops = false where book_id = p_book;
  insert into key_session (session_id, user_id, book_id, ended)
    select s.id::text, s.user_id, p_book, true from auth.sessions s join app_owner o on o.user_id = s.user_id where o.book_id = p_book
    on conflict (session_id) do update set ended = true, all_shops = false;
  delete from key_handover where user_id in (select user_id from app_owner where book_id = p_book);
end $$;

-- ---------- logging in ----------
-- After the password. False: this login is not an admin.
create function admin_enter() returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if _key_session_id() is null or not exists (select 1 from app_admin where user_id = auth.uid()) then return false; end if;
  delete from admin_session where entered_at < now() - interval '12 hours';
  insert into admin_session (session_id, user_id) values (_key_session_id(), auth.uid())
    on conflict (session_id) do update set entered_at = now(), seen_at = now();
  return true;
end $$;

create function admin_leave() returns void language sql security definer set search_path = public as $$
  delete from admin_session where session_id = _key_session_id() and user_id = auth.uid()
$$;

-- Top of every admin function. Ends after 10 minutes without use, and after 12 hours in any case.
create function _admin_check(p_book uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update admin_session s set seen_at = now()
    where s.session_id = _key_session_id() and s.user_id = auth.uid()
      and s.seen_at > now() - interval '10 minutes' and s.entered_at > now() - interval '12 hours'
      and exists (select 1 from app_admin a where a.user_id = s.user_id);
  if not found then raise exception 'log in again'; end if;
  if not exists (select 1 from book where id = p_book) then raise exception 'no such book'; end if;
end $$;

-- ---------- the dashboard ----------
-- Everything the page shows. Without a book: the first real one.
create function admin_page(p_book uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v uuid := coalesce(p_book, (select id from book order by is_test, id limit 1));
begin
  perform _admin_check(v);
  return jsonb_build_object(
    'book', v,
    'books', (select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'is_test', is_test) order by is_test, id) from book),
    'shop', coalesce((select coalesce(nullif(short_name, ''), name) from business_settings where book_id = v and id = 1), 'the first shop'),
    'key', jsonb_build_object(
      'enabled', _key_on(v),
      'tested', exists (select 1 from key_setting where book_id = v and tested_at is not null),
      'codes', (select count(*) from key_backup_code where book_id = v and used_at is null),
      'phones', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'last_used_at', last_used_at) order by created_at), '[]')
                 from key_phone where book_id = v and removed_at is null)),
    'photos', (select jsonb_build_object('count', count(*), 'bytes', coalesce(sum(size_bytes), 0)) from attachment where deleted_at is null),
    'runs', (select coalesce(jsonb_agg(to_jsonb(r) order by r.at desc), '[]') from (select * from backup_run order by at desc limit 7) r));
end $$;

create function admin_pair_start(p_book uuid) returns text
language plpgsql security definer set search_path = public as $$
declare v_code text := _key_code(8);
begin
  perform _admin_check(p_book);
  if (select count(*) from key_phone where book_id = p_book and removed_at is null) >= 5 then raise exception 'at most 5 phones'; end if;
  insert into key_pairing values (p_book, _key_hash(v_code), now() + interval '10 minutes')
    on conflict (book_id) do update set code_hash = excluded.code_hash, expires_at = excluded.expires_at;
  return v_code;
end $$;

create function admin_phone_remove(p_book uuid, p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform _admin_check(p_book);
  if _key_on(p_book) and not exists (select 1 from key_phone where book_id = p_book and removed_at is null and id <> p_id) then
    raise exception 'last phone';
  end if;
  update key_phone set removed_at = now() where id = p_id and book_id = p_book;
  delete from key_window where phone_id = p_id and book_id = p_book and used_at is null;
end $$;

-- Ten new single-use codes; the old ones stop working. Shown once, only hashes are kept.
create function admin_codes_new(p_book uuid) returns text[]
language plpgsql security definer set search_path = public as $$
declare
  c text;
  r text[] := '{}';
begin
  perform _admin_check(p_book);
  delete from key_backup_code where book_id = p_book;
  for i in 1 .. 10 loop
    c := _key_code(10);
    insert into key_backup_code (code_hash, book_id) values (_key_hash(c), p_book);
    r := r || c;
  end loop;
  return r;
end $$;

create function admin_key_test(p_book uuid) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  perform _admin_check(p_book);
  if not _key_take(p_book, 'Test in Admin') then return false; end if;
  insert into key_setting (book_id, tested_at) values (p_book, now()) on conflict (book_id) do update set tested_at = now();
  return true;
end $$;

create function admin_key_enable(p_book uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform _admin_check(p_book);
  if not p_on then
    update key_setting set enabled = false where book_id = p_book;
    return;
  end if;
  if not exists (select 1 from key_phone where book_id = p_book and removed_at is null) then raise exception 'no phone'; end if;
  if not exists (select 1 from key_setting where book_id = p_book and tested_at is not null) then raise exception 'not tested'; end if;
  if not exists (select 1 from key_backup_code where book_id = p_book and used_at is null) then raise exception 'no codes'; end if;
  -- Every shop login starts in shop 1 until it is unlocked after a tap.
  delete from key_session where book_id = p_book;
  update key_setting set enabled = true where book_id = p_book;
end $$;

create function admin_lock_all(p_book uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform _admin_check(p_book);
  perform _key_lock_all(p_book);
end $$;

-- One table of a book, both shops, with deleted and cancelled rows, for the Excel backup.
create function admin_export(p_book uuid, p_table text) returns json
language plpgsql security definer set search_path = public as $$
declare r json;
begin
  perform _admin_check(p_book);
  if p_table <> all (array['business_settings', 'party', 'item', 'stock_movement', 'invoice', 'invoice_line', 'purchase', 'purchase_line', 'purchase_parcel',
                           'payment', 'expense', 'cash_sale', 'replacement', 'worker', 'worker_day', 'worker_payment', 'audit_log']) then
    raise exception 'not allowed';
  end if;
  execute format('select coalesce(json_agg(row_to_json(x)), ''[]'') from (select * from %I where book_id = $1 order by id) x', p_table) into r using p_book;
  return r;
end $$;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and (p.proname like 'admin\_%' or p.proname in ('_admin_check', '_key_lock_all')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end $$;
grant execute on function admin_enter(), admin_leave(), admin_page(uuid), admin_pair_start(uuid), admin_phone_remove(uuid, uuid),
  admin_codes_new(uuid), admin_key_test(uuid), admin_key_enable(uuid, boolean), admin_lock_all(uuid), admin_export(uuid, text) to authenticated;
