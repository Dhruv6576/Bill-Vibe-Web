# Two shops in one app — design

Approved in chat on 2026-12-03.

## Why
The business bills under two names:
- **Shree Hari Electronic**, which has a GSTIN.
- **H&D SMPS**, which has no GSTIN.

Customers and products are the same for both. Each bill is made under one of the two. The owner wants to see everything in one place, with every entry clearly marked by shop. There is no shop switch to flip.

## Decisions (from the owner)
- **Balances:** separate per shop (option A). A customer can owe Shree Hari ₹X and H&D ₹Y, and the app shows the total too.
- **No global switch:** every list shows both shops, with a coloured shop tag on each row and an optional filter (All / Shree Hari / H&D).
- **Second shop:** named "H&D SMPS". It starts with Shree Hari's address and phone, and both can be edited in Settings.

## Builder's calls
- **Data model:** `business_settings` becomes the shops table. Row 1 is Shree Hari (GST) and row 2 is H&D (no GST, own prefix `HD`). It gains `gst_registered` and `short_name`.
- **Shop field on records:** `shop_id` (default 1) is added to invoice, purchase, payment and expense.
- **Numbering:** each shop has its own invoice number series.
- **H&D invoices:** carry no GST. Every line is 0%, the server checks this, and the PDF title reads "INVOICE" without tax columns.
- **Party opening balance:** counts under Shree Hari.
- **Stock and items:** shared by both shops.
- **Payment form:**
  - When the customer owes both shops, one amount per shop is shown.
  - Typing a total fills the oldest dues first, and the figures stay editable.
  - When the payment is made from an invoice, only that invoice's shop is shown.
- **Party-to-party transfer:** belongs to one shop, chosen on the form.
- **Month lock:** stays a single lock, read from row 1.
- **GST reports (GSTR-1, GSTR-3B):** count only GST-registered shops. The sales register, purchase register and expenses get a Shop column.
- **Dashboard and Collect money:** show totals with a per-shop breakdown.

## Not doing
- Separate stock per shop.
- Separate logins per shop.
- Moving a saved invoice to the other shop. Cancel it and copy it to a new invoice instead.
