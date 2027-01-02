import { expect, test } from '@playwright/test';

// One full day of work on a phone screen: item -> customer -> invoice -> stock -> payment -> balance -> PDF.
test('bill, stock and money flow end to end', async ({ page, request }) => {
  const email = process.env.E2E_EMAIL;
  const password = process.env.E2E_PASSWORD;
  test.skip(!email || !password, 'Set E2E_EMAIL and E2E_PASSWORD (owner of a scratch Supabase project)');
  const tag = Date.now().toString().slice(-6);

  await page.goto('/login');
  await page.getByLabel('Email').fill(email!);
  await page.getByLabel('Password').fill(password!);
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));

  // Business details (only needed on a fresh project)
  if (page.url().includes('/settings')) {
    await page.getByLabel('Business name').fill('E2E Electronics');
    await page.locator('select[name=state_code]').selectOption('24');
    await page.getByRole('button', { name: 'Save details' }).click();
    await expect(page.getByText('Saved ✓')).toBeVisible();
  }

  // Item with opening stock 20
  await page.goto('/items/new');
  await page.getByLabel('Item name').fill(`SMPS 12V 2A ${tag}`);
  await page.getByLabel('GST %').selectOption('18');
  await page.getByLabel('Sale rate ₹ (before GST)').fill('250');
  await page.getByRole('button', { name: 'Add item' }).click();
  await page.waitForURL(/\/items\/[0-9a-f-]{36}$/);
  const itemUrl = page.url();
  await page.getByRole('button', { name: 'Opening stock' }).click();
  await page.getByLabel(/Quantity/).fill('20');
  await page.getByRole('button', { name: 'Save Opening stock' }).click();
  await expect(page.getByText('Saved ✓')).toBeVisible();

  // Customer in the same state
  await page.goto('/parties/new');
  await page.getByLabel('Party name').fill(`Shah Traders ${tag}`);
  await page.locator('select[name=state_code]').selectOption('24');
  await page.getByRole('button', { name: 'Add party' }).click();
  await page.waitForURL(/\/parties\/[0-9a-f-]{36}$/);
  const partyUrl = page.url();

  // Invoice for 5 pcs: 5 x 250 = 1250 + 18% = 1475
  await page.goto(`/invoices/new?party=${partyUrl.split('/').pop()}`);
  await page.getByRole('combobox', { name: 'Add item' }).fill(`SMPS 12V 2A ${tag}`);
  await page.getByRole('option', { name: new RegExp(`SMPS 12V 2A ${tag}.*20 pcs in stock`) }).click();
  await page.getByLabel(/^Qty/).fill('5');
  await expect(page.getByText('₹1,475').first()).toBeVisible();
  await page.getByRole('button', { name: 'Save invoice' }).click();
  await page.waitForURL(/\/invoices\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { name: /Invoice [A-Z]+\/\d{4}-\d{2}\/\d{4}/ })).toBeVisible();
  const invoiceId = page.url().split('/').pop();

  // Stock went 20 -> 15
  await page.goto(itemUrl);
  await expect(page.getByText(/In stock:\s*15 pcs/)).toBeVisible();

  // Receive 475 -> balance 1000 to receive
  await page.goto(partyUrl);
  await page.getByRole('link', { name: 'Receive payment' }).click();
  await page.getByRole('textbox', { name: /Owes you ₹/ }).first().fill('475');
  await page.getByRole('button', { name: 'Save payment' }).click();
  await expect(page.getByText('Saved', { exact: true }).first()).toBeVisible();
  await page.goto(partyUrl);
  await expect(page.getByText('To receive ₹1,000').first()).toBeVisible();

  // PDF
  const pdf = await request.get(`/api/pdf/invoice/${invoiceId}`, { headers: { cookie: (await page.context().cookies()).map((c) => `${c.name}=${c.value}`).join('; ') } });
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()['content-type']).toBe('application/pdf');
});
