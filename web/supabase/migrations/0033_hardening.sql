-- Security check of 2027-01-02. Row security already hides every row from strangers; this also takes away the rights
-- that Supabase gives by default to each new table and function, so a stranger is refused before any rule is read.

-- Logged-in users keep the functions that they could reach only through "everyone".
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p
           where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and has_function_privilege('authenticated', p.oid, 'execute')
             and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e') loop
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

revoke all on all tables in schema public from public, anon;
revoke all on all sequences in schema public from public, anon;
revoke execute on all functions in schema public from public, anon;
-- The only things that work without a login: the phone app's own calls and a printed backup code.
-- Each needs a secret of its own (see 0029_app_key.sql).
grant execute on function key_pair(text, text), key_phone_status(uuid, text), key_phone_open(uuid, text),
  key_phone_lock_all(uuid, text), key_backup_open(text) to anon;

-- Emptying a whole table skips row security, and no page needs it.
revoke truncate, references, trigger on all tables in schema public from authenticated;

-- The same for tables and functions added later.
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke execute on functions from anon;
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke truncate, references, trigger on tables from authenticated;
