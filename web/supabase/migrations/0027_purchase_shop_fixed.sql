-- A saved purchase stays in its shop (same rule as invoices). Guarded on the table, so every path is covered.
create or replace function purchase_shop_fixed() returns trigger language plpgsql as $$
begin
  if new.shop_id is distinct from old.shop_id then
    raise exception 'A saved purchase stays in its shop. Delete it and enter it again in the other shop.';
  end if;
  return new;
end $$;
create trigger purchase_shop_fixed before update of shop_id on purchase for each row execute function purchase_shop_fixed();
