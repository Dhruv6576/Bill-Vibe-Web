-- Document write functions. Each runs in one transaction: document + lines + stock movements
-- commit together or not at all. SECURITY DEFINER because the app role cannot write these
-- tables directly; every function checks is_owner() first.

create function _assert_owner() returns void language plpgsql stable security definer set search_path = public as $$
begin
  if not is_owner() then raise exception 'not allowed'; end if;
end $$;

create function _assert_unlocked(d date) returns void language plpgsql stable security definer set search_path = public as $$
begin
  if d <= (select locked_until from business_settings where id = 1) then
    raise exception 'month locked';
  end if;
end $$;

-- ---------- invoices ----------
create function save_invoice(p_id uuid, p_header jsonb, p_lines jsonb)
returns table (id uuid, doc_no text)
language plpgsql security definer set search_path = public as $$
declare
  h invoice := jsonb_populate_record(null::invoice, p_header);
  v_fy text := fy_label(h.date);
  v_old invoice;
  v_prefix text;
  v_seq int;
  v_no text;
  v_lines_taxable bigint;
begin
  perform _assert_owner();
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'invoice needs at least one line';
  end if;
  perform _assert_unlocked(h.date);

  select * into v_old from invoice where invoice.id = p_id for update;
  if found then
    perform _assert_unlocked(v_old.date);
    if v_old.status = 'cancelled' then raise exception 'cancelled invoice cannot be edited'; end if;
    if v_old.fy <> v_fy then raise exception 'cannot move invoice to another financial year'; end if;
    update invoice set
      date = h.date, party_id = h.party_id, place_of_supply = h.place_of_supply, inter_state = h.inter_state,
      freight_paise = h.freight_paise, packing_paise = h.packing_paise, bill_discount_paise = h.bill_discount_paise,
      taxable_paise = h.taxable_paise, cgst_paise = h.cgst_paise, sgst_paise = h.sgst_paise, igst_paise = h.igst_paise,
      round_off_paise = h.round_off_paise, total_paise = h.total_paise, notes = h.notes
    where invoice.id = p_id;
    delete from invoice_line where invoice_id = p_id;
    delete from stock_movement where source_kind = 'invoice' and source_id = p_id;
    v_no := v_old.doc_no;
  else
    select invoice_prefix into v_prefix from business_settings where business_settings.id = 1;
    if v_prefix is null then raise exception 'fill business settings first'; end if;
    insert into doc_counter as c (kind, fy, last_seq) values ('invoice', v_fy, 1)
      on conflict (kind, fy) do update set last_seq = c.last_seq + 1
      returning c.last_seq into v_seq;
    v_no := v_prefix || '/' || v_fy || '/' || lpad(v_seq::text, greatest(4, length(v_seq::text)), '0');
    insert into invoice (id, doc_no, fy, seq, date, party_id, place_of_supply, inter_state, freight_paise, packing_paise,
                         bill_discount_paise, taxable_paise, cgst_paise, sgst_paise, igst_paise, round_off_paise, total_paise, notes)
    values (p_id, v_no, v_fy, v_seq, h.date, h.party_id, h.place_of_supply, h.inter_state, h.freight_paise, h.packing_paise,
            h.bill_discount_paise, h.taxable_paise, h.cgst_paise, h.sgst_paise, h.igst_paise, h.round_off_paise, h.total_paise, h.notes);
  end if;

  insert into invoice_line (invoice_id, position, item_id, description, hsn, qty, unit, rate_paise, discount_pct, gst_rate,
                            taxable_paise, cgst_paise, sgst_paise, igst_paise)
  select p_id, t.ord, l.item_id, l.description, l.hsn, l.qty, l.unit, l.rate_paise, l.discount_pct, l.gst_rate,
         l.taxable_paise, l.cgst_paise, l.sgst_paise, l.igst_paise
  from jsonb_array_elements(p_lines) with ordinality as t(j, ord),
       lateral jsonb_populate_record(null::invoice_line, t.j) as l;

  select sum(taxable_paise) into v_lines_taxable from invoice_line where invoice_id = p_id;
  if v_lines_taxable + h.freight_paise + h.packing_paise <> h.taxable_paise then
    raise exception 'invoice taxable value does not match its lines';
  end if;

  insert into stock_movement (item_id, date, qty, kind, source_kind, source_id)
  select item_id, h.date, -qty, 'sale', 'invoice', p_id from invoice_line where invoice_id = p_id;

  return query select p_id, v_no;
end $$;

create function _set_invoice_status(p_id uuid, p_cancel boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_date date;
begin
  perform _assert_owner();
  select date into v_date from invoice where id = p_id for update;
  if not found then raise exception 'invoice not found'; end if;
  perform _assert_unlocked(v_date);
  update invoice set status = case when p_cancel then 'cancelled' else 'active' end where id = p_id;
  update stock_movement set voided = p_cancel where source_kind = 'invoice' and source_id = p_id;
end $$;

create function cancel_invoice(p_id uuid) returns void language sql security definer set search_path = public as $$
  select _set_invoice_status(p_id, true)
$$;

create function restore_invoice(p_id uuid) returns void language sql security definer set search_path = public as $$
  select _set_invoice_status(p_id, false)
$$;

-- ---------- purchases ----------
create function save_purchase(p_id uuid, p_header jsonb, p_lines jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  h purchase := jsonb_populate_record(null::purchase, p_header);
  v_old purchase;
  v_lines_taxable bigint;
begin
  perform _assert_owner();
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'purchase needs at least one line';
  end if;
  perform _assert_unlocked(h.date);

  select * into v_old from purchase where purchase.id = p_id for update;
  if found then
    perform _assert_unlocked(v_old.date);
    if v_old.deleted_at is not null then raise exception 'deleted purchase cannot be edited'; end if;
    update purchase set
      supplier_bill_no = h.supplier_bill_no, date = h.date, party_id = h.party_id, inter_state = h.inter_state,
      freight_paise = h.freight_paise, packing_paise = h.packing_paise, bill_discount_paise = h.bill_discount_paise,
      taxable_paise = h.taxable_paise, cgst_paise = h.cgst_paise, sgst_paise = h.sgst_paise, igst_paise = h.igst_paise,
      round_off_paise = h.round_off_paise, total_paise = h.total_paise, notes = h.notes
    where purchase.id = p_id;
    delete from purchase_line where purchase_id = p_id;
    delete from stock_movement where source_kind = 'purchase' and source_id = p_id;
  else
    insert into purchase (id, supplier_bill_no, date, party_id, inter_state, freight_paise, packing_paise, bill_discount_paise,
                          taxable_paise, cgst_paise, sgst_paise, igst_paise, round_off_paise, total_paise, notes)
    values (p_id, h.supplier_bill_no, h.date, h.party_id, h.inter_state, h.freight_paise, h.packing_paise, h.bill_discount_paise,
            h.taxable_paise, h.cgst_paise, h.sgst_paise, h.igst_paise, h.round_off_paise, h.total_paise, h.notes);
  end if;

  insert into purchase_line (purchase_id, position, item_id, description, hsn, qty, unit, rate_paise, discount_pct, gst_rate,
                             taxable_paise, cgst_paise, sgst_paise, igst_paise, itc_eligible)
  select p_id, t.ord, l.item_id, l.description, l.hsn, l.qty, l.unit, l.rate_paise, l.discount_pct, l.gst_rate,
         l.taxable_paise, l.cgst_paise, l.sgst_paise, l.igst_paise, coalesce((t.j->>'itc_eligible')::boolean, true)
  from jsonb_array_elements(p_lines) with ordinality as t(j, ord),
       lateral jsonb_populate_record(null::purchase_line, t.j) as l;

  select sum(taxable_paise) into v_lines_taxable from purchase_line where purchase_id = p_id;
  if v_lines_taxable + h.freight_paise + h.packing_paise <> h.taxable_paise then
    raise exception 'purchase taxable value does not match its lines';
  end if;

  insert into stock_movement (item_id, date, qty, kind, source_kind, source_id)
  select item_id, h.date, qty, 'purchase', 'purchase', p_id from purchase_line where purchase_id = p_id;

  return p_id;
end $$;

-- ---------- soft delete / restore ----------
create function set_deleted(p_table text, p_id uuid, p_deleted boolean) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_date date;
begin
  perform _assert_owner();
  if p_table not in ('purchase', 'payment', 'expense', 'party', 'item') then
    raise exception 'cannot delete from %', p_table;
  end if;

  if p_deleted and p_table = 'party' and (
       exists (select 1 from invoice where party_id = p_id and status = 'active')
    or exists (select 1 from purchase where party_id = p_id and deleted_at is null)
    or exists (select 1 from payment where party_id = p_id and deleted_at is null)) then
    raise exception 'party is in use';
  end if;

  if p_deleted and p_table = 'item' and (
       exists (select 1 from invoice_line l join invoice i on i.id = l.invoice_id where l.item_id = p_id and i.status = 'active')
    or exists (select 1 from purchase_line l join purchase p on p.id = l.purchase_id where l.item_id = p_id and p.deleted_at is null)) then
    raise exception 'item is in use';
  end if;

  if p_table = 'purchase' then
    select date into v_date from purchase where id = p_id for update;
    perform _assert_unlocked(v_date);
    update stock_movement set voided = p_deleted where source_kind = 'purchase' and source_id = p_id;
  end if;

  execute format('update %I set deleted_at = case when $1 then now() end where id = $2', p_table)
    using p_deleted, p_id;
  if not found then raise exception '% not found', p_table; end if;
end $$;

-- ---------- grants ----------
revoke execute on all functions in schema public from public, anon;
grant execute on function save_invoice(uuid, jsonb, jsonb), cancel_invoice(uuid), restore_invoice(uuid),
  save_purchase(uuid, jsonb, jsonb), set_deleted(text, uuid, boolean), is_owner(), fy_label(date) to authenticated;
