-- Shop 1 only: shop 2's proof photos, logo and signature cannot be opened or listed either.
create function _shop2_file(p_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from business_settings where id = 2 and p_path in (logo_path, signature_path))
      or exists (select 1 from attachment a where a.path = p_path and 2 = case a.kind
           when 'invoice' then (select shop_id from invoice where id = a.source_id)
           when 'purchase' then (select shop_id from purchase where id = a.source_id)
           when 'payment' then (select shop_id from payment where id = a.source_id)
           when 'expense' then (select shop_id from expense where id = a.source_id)
           when 'cash_sale' then (select shop_id from cash_sale where id = a.source_id) end)
$$;
revoke execute on function _shop2_file(text) from public, anon;
grant execute on function _shop2_file(text) to authenticated;
create policy "one shop assets" on storage.objects as restrictive for all to authenticated
  using (bucket_id <> 'assets' or (select all_shops()) or not _shop2_file(name));
