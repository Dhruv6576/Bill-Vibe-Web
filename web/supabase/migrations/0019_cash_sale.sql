-- Cash sales: money from a one-time customer (not a party), written like an expense but coming in.
-- Only money: stock does not change and no invoice number is used.
create table cash_sale (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null default _book_default() references book (id),
  shop_id int not null default 1,
  date date not null,
  amount_paise bigint not null check (amount_paise > 0),
  mode text not null check (mode in ('cash', 'bank', 'upi', 'cheque')),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  foreign key (book_id, shop_id) references business_settings (book_id, id)
);
create index cash_sale_book_date_idx on cash_sale (book_id, date) where deleted_at is null;

alter table cash_sale enable row level security;
grant select, insert, update on cash_sale to authenticated;
create policy book_all on cash_sale for all to authenticated
  using (book_id = (select current_book())) with check (book_id = (select current_book()));
create trigger cash_sale_audit after insert or update or delete on cash_sale for each row execute function audit_trigger();
create trigger cash_sale_updated_at before update on cash_sale for each row execute function set_updated_at();

-- Proof photos can belong to a cash sale too.
alter table attachment drop constraint attachment_kind_check;
alter table attachment add constraint attachment_kind_check
  check (kind in ('invoice', 'purchase', 'payment', 'expense', 'worker_payment', 'cash_sale'));
