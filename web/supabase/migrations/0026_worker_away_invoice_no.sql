-- 1. Worker came back after leaving: keep the gap. Each entry {left, back}: he left after `left` and came back on `back`;
--    days in between are unpaid and show as Left.
alter table worker add column away jsonb not null default '[]'::jsonb check (jsonb_typeof(away) = 'array');

-- 2. Invoice number typed by hand (header.seq). Blank = next number as before. A number already used in that shop
--    and financial year is refused with a clear message. The counter moves past typed numbers, so the next
--    suggestion is the highest number + 1. Editing an invoice with a different number renumbers it.
-- Next number the form suggests, per shop, for a financial year.
create or replace function next_invoice_seq(p_shop int, p_fy text)
returns int language sql stable security invoker set search_path = public as $$
  select greatest(
    coalesce((select last_seq from doc_counter where book_id = current_book() and fy = p_fy
              and kind = case when p_shop = 1 then 'invoice' else 'invoice-' || p_shop end), 0),
    coalesce((select max(seq) from invoice where book_id = current_book() and shop_id = p_shop and fy = p_fy), 0)) + 1
$$;
grant execute on function next_invoice_seq(int, text) to authenticated;

create or replace function save_invoice(p_id uuid, p_header jsonb, p_lines jsonb)
returns table (id uuid, doc_no text)
language plpgsql security definer set search_path = public as $$
declare
  h invoice := jsonb_populate_record(null::invoice, p_header);
  v_book uuid := current_book();
  v_shop int := coalesce(h.shop_id, 1);
  v_fy text := fy_label(h.date);
  v_old invoice;
  v_prefix text;
  v_gst boolean;
  v_seq int;
  v_no text;
  v_lines_taxable bigint;
begin
  perform _assert_owner();
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) = 0 then
    raise exception 'invoice needs at least one line';
  end if;
  perform _assert_unlocked(h.date);

  select invoice_prefix, gst_registered into v_prefix, v_gst from business_settings where business_settings.id = v_shop and book_id = v_book;
  if v_prefix is null then raise exception 'fill business settings first'; end if;
  if not v_gst and (h.cgst_paise <> 0 or h.sgst_paise <> 0 or h.igst_paise <> 0
                    or exists (select 1 from jsonb_array_elements(p_lines) j where coalesce((j->>'gst_rate')::int, 0) <> 0)) then
    raise exception 'this shop has no GSTIN, so its bills cannot have GST';
  end if;

  select * into v_old from invoice where invoice.id = p_id for update;
  if found and v_old.book_id <> v_book then raise exception 'not allowed'; end if;
  if found then
    perform _assert_unlocked(v_old.date);
    if v_old.status = 'cancelled' then raise exception 'cancelled invoice cannot be edited'; end if;
    if v_old.fy <> v_fy then raise exception 'cannot move invoice to another financial year'; end if;
    if v_old.shop_id <> v_shop then raise exception 'cannot move invoice to the other shop'; end if;
    -- A typed number different from the saved one renumbers this invoice.
    if h.seq is not null and h.seq <> v_old.seq then
      if exists (select 1 from invoice i where i.book_id = v_book and i.shop_id = v_shop and i.fy = v_fy and i.seq = h.seq) then
        raise exception 'Invoice number % already exists. Choose another number.', h.seq;
      end if;
      update invoice set seq = h.seq,
             doc_no = v_prefix || '/' || v_fy || '/' || lpad(h.seq::text, greatest(4, length(h.seq::text)), '0')
      where invoice.id = p_id;
      insert into doc_counter as c (book_id, kind, fy, last_seq)
        values (v_book, case when v_shop = 1 then 'invoice' else 'invoice-' || v_shop end, v_fy, h.seq)
        on conflict (book_id, kind, fy) do update set last_seq = greatest(c.last_seq, excluded.last_seq);
      select * into v_old from invoice where invoice.id = p_id;
    end if;
    update invoice set
      date = h.date, party_id = h.party_id, place_of_supply = h.place_of_supply, inter_state = h.inter_state,
      freight_paise = h.freight_paise, packing_paise = h.packing_paise, bill_discount_paise = h.bill_discount_paise,
      taxable_paise = h.taxable_paise, cgst_paise = h.cgst_paise, sgst_paise = h.sgst_paise, igst_paise = h.igst_paise,
      round_off_paise = h.round_off_paise, total_paise = h.total_paise, notes = h.notes,
      show_amounts = coalesce(h.show_amounts, true), show_bank = coalesce(h.show_bank, true), parcels = h.parcels, due_date = h.due_date
    where invoice.id = p_id;
    delete from invoice_line where invoice_id = p_id;
    delete from stock_movement where source_kind = 'invoice' and source_id = p_id;
    v_no := v_old.doc_no;
  else
    if h.seq is not null then
      -- Number typed by hand: must be free in this shop and year; the counter moves past it.
      if h.seq < 1 then raise exception 'Invoice number must be 1 or more'; end if;
      if exists (select 1 from invoice i where i.book_id = v_book and i.shop_id = v_shop and i.fy = v_fy and i.seq = h.seq) then
        raise exception 'Invoice number % already exists. Choose another number.', h.seq;
      end if;
      v_seq := h.seq;
      insert into doc_counter as c (book_id, kind, fy, last_seq)
        values (v_book, case when v_shop = 1 then 'invoice' else 'invoice-' || v_shop end, v_fy, v_seq)
        on conflict (book_id, kind, fy) do update set last_seq = greatest(c.last_seq, excluded.last_seq);
    else
      -- Next free number after the counter (skips numbers already typed by hand).
      insert into doc_counter as c (book_id, kind, fy, last_seq)
        values (v_book, case when v_shop = 1 then 'invoice' else 'invoice-' || v_shop end, v_fy, 1)
        on conflict (book_id, kind, fy) do update set last_seq = c.last_seq + 1
        returning c.last_seq into v_seq;
      while exists (select 1 from invoice i where i.book_id = v_book and i.shop_id = v_shop and i.fy = v_fy and i.seq = v_seq) loop
        v_seq := v_seq + 1;
        update doc_counter set last_seq = v_seq
          where doc_counter.book_id = v_book and kind = case when v_shop = 1 then 'invoice' else 'invoice-' || v_shop end and fy = v_fy;
      end loop;
    end if;
    v_no := v_prefix || '/' || v_fy || '/' || lpad(v_seq::text, greatest(4, length(v_seq::text)), '0');
    insert into invoice (id, book_id, shop_id, doc_no, fy, seq, date, party_id, place_of_supply, inter_state, freight_paise, packing_paise,
                         bill_discount_paise, taxable_paise, cgst_paise, sgst_paise, igst_paise, round_off_paise, total_paise, notes,
                         show_amounts, show_bank, parcels, due_date)
    values (p_id, v_book, v_shop, v_no, v_fy, v_seq, h.date, h.party_id, h.place_of_supply, h.inter_state, h.freight_paise, h.packing_paise,
            h.bill_discount_paise, h.taxable_paise, h.cgst_paise, h.sgst_paise, h.igst_paise, h.round_off_paise, h.total_paise, h.notes,
            coalesce(h.show_amounts, true), coalesce(h.show_bank, true), h.parcels, h.due_date);
  end if;

  insert into invoice_line (book_id, invoice_id, position, item_id, description, hsn, qty, unit, rate_paise, discount_pct, gst_rate,
                            taxable_paise, cgst_paise, sgst_paise, igst_paise)
  select v_book, p_id, t.ord, l.item_id, l.description, l.hsn, l.qty, l.unit, l.rate_paise, l.discount_pct, l.gst_rate,
         l.taxable_paise, l.cgst_paise, l.sgst_paise, l.igst_paise
  from jsonb_array_elements(p_lines) with ordinality as t(j, ord),
       lateral jsonb_populate_record(null::invoice_line, t.j) as l;

  select sum(taxable_paise) into v_lines_taxable from invoice_line where invoice_id = p_id;
  if v_lines_taxable + h.freight_paise + h.packing_paise <> h.taxable_paise then
    raise exception 'invoice taxable value does not match its lines';
  end if;

  insert into stock_movement (book_id, item_id, date, qty, kind, source_kind, source_id)
  select v_book, item_id, h.date, -qty, 'sale', 'invoice', p_id from invoice_line where invoice_id = p_id;

  return query select p_id, v_no;
end $$;
