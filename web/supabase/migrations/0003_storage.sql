-- Private bucket for logo and signature images. Owner only.
-- (Skipped by the PGlite test harness: needs Supabase's storage schema.)
insert into storage.buckets (id, name, public) values ('assets', 'assets', false)
on conflict (id) do nothing;

create policy "owner assets" on storage.objects for all to authenticated
  using (bucket_id = 'assets' and public.is_owner())
  with check (bucket_id = 'assets' and public.is_owner());
