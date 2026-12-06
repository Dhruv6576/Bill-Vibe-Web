-- Worker salary and advances are paid from one shop's money (H&D unless chosen otherwise).
alter table worker_payment add column shop_id int not null default 2;
alter table worker_payment add constraint worker_payment_shop_fkey foreign key (book_id, shop_id) references business_settings (book_id, id);

-- A cash sale can name what was sold: one item and how many. Money only: stock does not change.
alter table cash_sale add column item_id uuid references item (id);
alter table cash_sale add column qty numeric(12, 3) check (qty is null or qty > 0);
alter table cash_sale add constraint cash_sale_item_qty check ((item_id is null) = (qty is null));
