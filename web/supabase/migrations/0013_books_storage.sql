-- Logo and signature images: each book keeps its own files under a folder named after the book id.
-- (Skipped by the PGlite test harness: needs Supabase's storage schema.)
drop policy "owner assets" on storage.objects;
create policy "book assets" on storage.objects for all to authenticated
  using (bucket_id = 'assets' and (storage.foldername(name))[1] = public.current_book()::text)
  with check (bucket_id = 'assets' and (storage.foldername(name))[1] = public.current_book()::text);
