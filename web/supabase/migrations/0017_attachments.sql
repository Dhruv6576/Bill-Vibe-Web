-- Proof photos (cheque, UPI screenshot, bank slip, bill) attached to any entry.
-- The file lives in the private "assets" bucket under <book id>/proofs/; this table says which entry it belongs to.
create table attachment (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null default _book_default() references book (id),
  kind text not null check (kind in ('invoice', 'purchase', 'payment', 'expense', 'worker_payment')),
  source_id uuid not null,
  path text not null check (btrim(path) <> ''),
  size_bytes int not null check (size_bytes > 0 and size_bytes <= 1048576),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  -- a photo can only point into its own book's folder
  check (split_part(path, '/', 1) = book_id::text)
);
create index attachment_source_idx on attachment (kind, source_id);
create index attachment_book_idx on attachment (book_id);

alter table attachment enable row level security;
grant select, insert, update on attachment to authenticated;
create policy book_all on attachment for all to authenticated
  using (book_id = (select current_book())) with check (book_id = (select current_book()));
create trigger attachment_audit after insert or update or delete on attachment for each row execute function audit_trigger();
create trigger attachment_updated_at before update on attachment for each row execute function set_updated_at();
