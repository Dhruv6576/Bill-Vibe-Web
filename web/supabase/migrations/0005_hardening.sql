-- Fixes from the Supabase security advisor.

-- Internal helpers: only callable from inside the save functions, never through the API.
revoke execute on function _assert_owner(), _assert_unlocked(date), _set_invoice_status(uuid, boolean), audit_trigger()
  from public, anon, authenticated;

-- Pin search_path on the remaining functions.
alter function set_updated_at() set search_path = public;
alter function fy_label(date) set search_path = public;

-- Evaluate auth.uid() once per query, not once per row.
drop policy self_read on app_owner;
create policy self_read on app_owner for select to authenticated using (user_id = (select auth.uid()));
