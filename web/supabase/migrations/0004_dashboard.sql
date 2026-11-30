-- Home screen numbers in one call. SECURITY INVOKER: RLS still applies.
create function dashboard_summary(p_today date) returns json
language sql stable set search_path = public as $$
  with bal as (
    select b.balance_paise from party_balance b join party p on p.id = b.party_id where p.deleted_at is null
  )
  select json_build_object(
    'today_sales_paise', coalesce((select sum(total_paise) from invoice where status = 'active' and date = p_today), 0),
    'month_sales_paise', coalesce((select sum(total_paise) from invoice
                                   where status = 'active' and date >= date_trunc('month', p_today)::date and date <= p_today), 0),
    'to_receive_paise', coalesce((select sum(balance_paise) from bal where balance_paise > 0), 0),
    'to_pay_paise', coalesce((select -sum(balance_paise) from bal where balance_paise < 0), 0),
    'low_stock', coalesce((
      select json_agg(json_build_object('item_id', i.id, 'name', i.name, 'qty', s.qty, 'unit', i.unit) order by i.name)
      from item i join item_stock s on s.item_id = i.id
      where i.deleted_at is null and (s.qty < 0 or (i.low_stock_qty > 0 and s.qty <= i.low_stock_qty))
    ), '[]'::json)
  )
$$;

revoke execute on function dashboard_summary(date) from public, anon;
grant execute on function dashboard_summary(date) to authenticated;
