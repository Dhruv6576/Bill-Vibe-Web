import { type BrowserContext, expect, type Page, test } from '@playwright/test';
import ExcelJS from 'exceljs';
import { execFileSync } from 'node:child_process';

// App key from start to finish, set up on the admin site (same build, MUNIM_SITE=admin, port 3001): PIN, password or fingerprint alone opens shop 1; after a tap, both shops.
// ONLY for the local Supabase in Docker (npx supabase start): it creates users
// and resets the key tables. LOCAL_SUPABASE_URL / _ANON / _SERVICE come from `npx supabase status -o env`.
const API = process.env.LOCAL_SUPABASE_URL ?? '';
const ANON = process.env.LOCAL_SUPABASE_ANON ?? '';
const SERVICE = process.env.LOCAL_SUPABASE_SERVICE ?? '';
const EMAIL = 'owner@local.test';
let password = 'first-password-1';
const PIN = '4821';
// Another host name than the shop's, or the two sites would share cookies on this computer.
const ADMIN_URL = 'http://127.0.0.1:3001';
const ADMIN = { email: 'admin@local.test', password: 'admin-password-1' };
const BOOK = '00000000-0000-0000-0000-00000000b001';
/** Anything that would tell him about shop 2. */
const TRACES = ['Hidden Shop', 'HS/', '77,777', '7777700', 'both shops', 'All shops', 'other shop', 'Resistor Calc', 'Second shop', 'App key', 'backup'];

test.skip(!/^http:\/\/(127\.0\.0\.1|localhost):/.test(API), 'Needs the local Supabase');
test.describe.configure({ mode: 'serial', timeout: 60_000 });

const sql = (q: string) => execFileSync('docker', ['exec', 'supabase_db_web', 'psql', '-U', 'postgres', '-Atc', q], { encoding: 'utf8' }).trim();
async function rpc<T>(fn: string, body: object, token = ANON): Promise<T> {
  const r = await fetch(`${API}/rest/v1/rpc/${fn}`, { method: 'POST', body: JSON.stringify(body), headers: { apikey: ANON, 'Content-Type': 'application/json', ...(token !== ANON && { Authorization: `Bearer ${token}` }) } });
  const data = await r.json();
  if (!r.ok) throw new Error(data.message);
  return data;
}
let phone: { id: string; secret: string };
let codes: string[] = [];
let home: BrowserContext;
let page: Page;
let admin: Page;
const phoneArgs = () => ({ p_id: phone.id, p_secret: phone.secret });
const tap = () => rpc('key_phone_open', phoneArgs());
const inside = (p = page) => expect(p.getByRole('button', { name: 'Lock now' }).first()).toBeVisible({ timeout: 20_000 });
const lock = async () => { await page.goto('/lock/now?next=/settings'); await expect(page.locator('input[name=pin]')).toBeAttached(); };
/** What this page's login can see. */
const sees = async (shops: 'one' | 'both', p = page) => {
  await p.goto('/invoices');
  await expect(p.getByText('LT/2026-27/0001').first()).toBeVisible();
  await expect(p.getByText('HS/2026-27/0001').first()).toBeVisible({ visible: shops === 'both' });
};
const typePin = (v: string) => page.locator('input[name=pin]').pressSequentially(v);
const adminLogin = async (email = ADMIN.email, pass = ADMIN.password) => {
  await admin.getByLabel('Email').fill(email);
  await admin.getByLabel('Password').fill(pass);
  await admin.getByRole('button', { name: 'Log in' }).click();
};
const login = async (p: Page, pass = password) => {
  await p.getByLabel('Email').fill(EMAIL);
  await p.getByLabel('Password').fill(pass);
  await p.getByRole('button', { name: 'Log in' }).click();
};

test.beforeAll(async ({ browser }) => {
  sql('truncate key_window, key_session, key_phone, key_pairing, key_handover, key_backup_code, key_setting, app_pin, app_passkey cascade');
  sql(`truncate app_admin, admin_session, backup_run; delete from app_owner; delete from auth.users where email in ('${EMAIL}', '${ADMIN.email}')`);
  for (const user of [{ email: EMAIL, password }, ADMIN]) {
    const r = await fetch(`${API}/auth/v1/admin/users`, { method: 'POST', body: JSON.stringify({ ...user, email_confirm: true }),
      headers: { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, 'Content-Type': 'application/json' } });
    expect(r.ok).toBe(true);
  }
  sql(`insert into app_admin select id from auth.users where email = '${ADMIN.email}'`);
  sql(`insert into book (id, name, is_test) values ('00000000-0000-0000-0000-00000000b002', 'Practice book', true) on conflict do nothing`);
  sql(`insert into app_owner (user_id, book_id) select id, '00000000-0000-0000-0000-00000000b001' from auth.users where email = '${EMAIL}'`);
  sql(`insert into business_settings (id, book_id, name, state_code, invoice_prefix) values (1, '00000000-0000-0000-0000-00000000b001', 'Local Test', '24', 'LT') on conflict (book_id, id) do update set name = excluded.name, short_name = excluded.short_name, invoice_prefix = excluded.invoice_prefix`);
  sql(`insert into party (name, state_code, book_id) select 'Secret Customer', '24', '00000000-0000-0000-0000-00000000b001' where not exists (select 1 from party where name = 'Secret Customer')`);
  sql(`insert into business_settings (id, book_id, name, short_name, state_code, invoice_prefix, gst_registered) values (2, '${BOOK}', 'Hidden Shop', 'Hidden Shop', '24', 'HS', false) on conflict (book_id, id) do update set name = excluded.name, short_name = excluded.short_name, invoice_prefix = excluded.invoice_prefix`);
  sql(`insert into item (name, kind, gst_rate, book_id) select 'Shared Item', 'product', 18, '${BOOK}' where not exists (select 1 from item where name = 'Shared Item')`);
  sql(`insert into worker (name, monthly_salary_paise, start_time, end_time, joined_on, book_id) select 'Ramesh', 1000000, '09:00', '18:00', current_date - 60, '${BOOK}' where not exists (select 1 from worker)`);
  for (const [shop, no, paise] of [[1, 'LT', 1100000], [2, 'HS', 7777700]] as const) sql(`with i as (
    insert into invoice (book_id, shop_id, doc_no, fy, seq, date, party_id, place_of_supply, inter_state, taxable_paise, cgst_paise, sgst_paise, igst_paise, round_off_paise, total_paise)
      select '${BOOK}', ${shop}, '${no}/2026-27/0001', '2026-27', 1, current_date, id, '24', false, ${paise}, 0, 0, 0, 0, ${paise} from party where name = 'Secret Customer'
      and not exists (select 1 from invoice where doc_no = '${no}/2026-27/0001') returning id),
    l as (insert into invoice_line (book_id, invoice_id, position, item_id, description, qty, unit, rate_paise, discount_pct, gst_rate, taxable_paise, cgst_paise, sgst_paise, igst_paise)
      select '${BOOK}', i.id, 1, t.id, 'Shared Item', 1, 'pcs', ${paise}, 0, 0, ${paise}, 0, 0, 0 from i, item t where t.name = 'Shared Item'),
    w as (insert into worker_payment (book_id, worker_id, shop_id, date, month, kind, amount_paise, mode) select '${BOOK}', w.id, ${shop}, current_date, to_char(current_date, 'YYYY-MM'), 'advance', 300000, 'cash' from i, worker w)
    insert into stock_movement (book_id, item_id, date, qty, kind, source_kind, source_id) select '${BOOK}', t.id, current_date, -1, 'sale', 'invoice', i.id from i, item t where t.name = 'Shared Item'`);
  sql(`update party set opening_balance_2_paise = 123400 where name = 'Secret Customer'`);
  sql('delete from expense where amount_paise = 32100');
  home = await browser.newContext();
  page = await home.newPage();
  admin = await (await browser.newContext()).newPage();
});
test.afterAll(async () => { await home?.close(); await admin?.context().close(); });

test('off: password and PIN work exactly as before', async () => {
  await page.goto('/login');
  await login(page);
  await inside();
  await page.goto('/settings');
  await page.locator('#pin-new').fill(PIN);
  await page.locator('#pin-again').fill(PIN);
  await page.getByRole('button', { name: 'Set PIN' }).click();
  await expect(page.getByText('Your PIN unlocks it.')).toBeVisible();
  await lock();
  await typePin(PIN);
  await inside();
  await sees('both');
});

test('two sites: each address serves only its own pages and its own login', async () => {
  const get = async (url: string) => (await admin.request.get(url, { maxRedirects: 0 })).status();
  for (const p of ['/admin', '/admin/login', '/admin/backup']) expect(await get(`http://localhost:3000${p}`), p).toBe(404);
  for (const p of ['/invoices', '/settings', '/lock', '/login/reset', '/api/alive', '/admin']) expect(await get(`${ADMIN_URL}${p}`), p).toBe(404);
  await admin.goto(ADMIN_URL);
  await expect(admin).toHaveURL(`${ADMIN_URL}/login`);
  await adminLogin(EMAIL, password); // the shop login is no admin, and is not told that its password was right
  await expect(admin.getByText('Wrong email or password.')).toBeVisible();
  expect((await admin.request.get(`${ADMIN_URL}/backup?book=${BOOK}`, { maxRedirects: 0 })).status()).not.toBe(200);
  // The admin login opens no shop page.
  const t = await (await fetch(`${API}/auth/v1/token?grant_type=password`, { method: 'POST', body: JSON.stringify(ADMIN), headers: { apikey: ANON, 'Content-Type': 'application/json' } })).json();
  expect(await (await fetch(`${API}/rest/v1/invoice?select=id`, { headers: { apikey: ANON, Authorization: `Bearer ${t.access_token}` } })).json()).toEqual([]);
  await expect(rpc('admin_page', {}, t.access_token)).rejects.toThrow('log in again');
});

test('shop settings show nothing about the lock or backups, also with both shops open', async () => {
  for (const p of ['/settings', '/reports']) {
    await page.goto(p);
    await inside();
    const html = await page.content();
    for (const text of ['App key', 'Resistor Calc', 'backup', 'Proof photos:']) expect(html.includes(text), `${text} on ${p}`).toBe(false);
  }
});

test('admin: set up the lock: phone, test, codes, on', async () => {
  await admin.goto(ADMIN_URL);
  await adminLogin();
  const on = admin.getByRole('button', { name: 'Turn on app lock' });
  await expect(on).toBeDisabled();
  await admin.getByRole('button', { name: 'Connect a phone' }).click();
  const code = (await admin.getByTestId('pair-code').textContent())!;
  phone = await rpc('key_pair', { p_code: code.toLowerCase(), p_name: 'Test phone' });
  await admin.getByRole('button', { name: 'Done' }).click();
  await expect(admin.getByText('Test phone')).toBeVisible();
  await admin.getByRole('button', { name: 'Test now' }).click();
  await expect(admin.getByText('No tap found.')).toBeVisible();
  await tap();
  await admin.getByRole('button', { name: 'Test now' }).click();
  await expect(admin.getByText('The tap works.')).toBeVisible();
  await admin.getByRole('button', { name: 'Make new codes' }).click();
  await expect(admin.getByTestId('backup-codes').locator('li')).toHaveCount(10);
  codes = await admin.getByTestId('backup-codes').locator('li').allTextContents();
  await expect(on).toBeDisabled();
  await admin.getByLabel('I have printed or written down the codes').check();
  await on.click();
  await expect(admin.getByText('App lock is on.')).toBeVisible();
  await sees('one'); // at once, on every device
  await tap();
  await lock();
  await typePin(PIN);
  await inside();
  await sees('both');
});

test('admin: backups, and the test book apart from the real one', async () => {
  await expect(admin.getByText('No backup noted here yet.')).toBeVisible();
  sql(`insert into backup_run (ok, account, folder_id, at) values (true, 'drive@example.test', 'FOLDER1', now() - interval '2 hours')`);
  await admin.reload();
  await expect(admin.getByText('drive@example.test')).toBeVisible();
  await expect(admin.getByText('Working')).toBeVisible();
  await expect(admin.getByRole('link', { name: 'Open the folder' })).toHaveAttribute('href', 'https://drive.google.com/drive/folders/FOLDER1?authuser=drive%40example.test');
  sql(`update backup_run set at = now() - interval '31 hours'; insert into backup_run (ok) values (false)`);
  await admin.reload();
  await expect(admin.getByText('No good backup in the last 30 hours.')).toBeVisible();
  const file = await admin.request.get(`${ADMIN_URL}/backup?book=${BOOK}`);
  expect(file.status()).toBe(200);
  const book = new ExcelJS.Workbook();
  await book.xlsx.load((await file.body()) as unknown as ArrayBuffer);
  const names = book.getWorksheet('business_settings')!.getSheetValues().flat().map(String);
  expect(names).toEqual(expect.arrayContaining(['Local Test', 'Hidden Shop']));
  expect(book.getWorksheet('invoice')!.rowCount).toBeGreaterThanOrEqual(3);
  await admin.getByRole('link', { name: 'Practice book (test)' }).click();
  await expect(admin.getByText('Off', { exact: true })).toBeVisible();
  await admin.goto(ADMIN_URL);
  await expect(admin.getByText('On', { exact: true })).toBeVisible();
});

test('PIN alone opens shop 1; after a tap it opens both, once; a wrong PIN does not use the tap', async () => {
  await lock();
  for (const text of TRACES) await expect(page.locator('body')).not.toContainText(text); // the lock screen gives nothing away
  await typePin(PIN);
  await inside();
  expect(new URL(page.url()).pathname).toBe('/'); // had both shops until now: starts from Home
  await sees('one');
  await lock();
  await typePin(PIN);
  await expect(page).toHaveURL(/\/settings$/); // shop 1 before and after: stays on his page
  await tap();
  await lock();
  await typePin('0000');
  await expect(page.getByText('Wrong PIN. Try again.')).toBeVisible();
  await typePin(PIN);
  await inside();
  await sees('both');
  const s = await rpc<{ seconds_left: number; last: { by: string } }>('key_phone_status', phoneArgs());
  expect(s.seconds_left).toBe(0);
  expect(s.last.by).toMatch(/^Chrome on /);
  await lock();
  await typePin(PIN);
  await inside();
  await sees('one');
});

test('shop 1 only: no page, file or address shows a trace of shop 2', async () => {
  const party = sql(`select id from party where name = 'Secret Customer'`), item = sql(`select id from item where name = 'Shared Item'`), worker = sql('select id from worker limit 1');
  const [bill1, bill2] = [1, 2].map((n) => sql(`select id from invoice where shop_id = ${n} and seq = 1`));
  const paths = ['/', '/?shop=2', '/invoices', '/invoices?shop=2', `/invoices/${bill1}`, '/invoices/new', '/purchases', '/purchases/new', '/payments', `/payments?new=1&party=${party}`, `/payments?transfer=1`, '/payments?replace=1',
    '/expenses', '/expenses?shop=2', '/cash-sales', '/parties', '/parties?shop=2', `/parties/${party}`, `/parties/${party}?shop=2`, '/parties/new', '/items', `/items/${item}`, '/workers', `/workers/${worker}`, '/parcels',
    '/reminders', '/replacements', '/reports', '/settings', '/settings/bin', '/audit', '/more'];
  for (const path of paths) {
    await page.goto(path);
    await inside();
    const html = await page.content(); // also what the page carries but does not show
    for (const text of TRACES) expect(html.includes(text), `${text} on ${path}`).toBe(false);
  }
  await page.goto(`/invoices/${bill2}`);
  await expect(page.getByText('HS/')).toHaveCount(0);
  const get = (url: string) => home.request.get(url, { maxRedirects: 0 });
  expect((await get(`/api/pdf/invoice/${bill2}`)).status()).toBe(404);
  expect((await get(`/api/pdf/invoice/${bill1}`)).status()).toBe(200);
  expect((await get(`/api/pdf/statement/${party}`)).status()).toBe(200);
  expect((await get('/api/backup')).status()).toBe(404);
  // Figures: shop 1's bill only, real stock of both shops, and both shops' advances so he is not paid twice.
  await page.goto(`/parties/${party}`);
  await expect(page.getByText('₹11,000').first()).toBeVisible();
  await page.goto(`/items/${item}`);
  await expect(page.locator('strong').filter({ hasText: 'pcs' })).toContainText('-2');
  await page.goto(`/workers/${worker}`);
  await expect(page.getByText('₹6,000').first()).toBeVisible();
});

test('shop 1 only: saving works and never touches shop 2', async () => {
  const party = sql(`select id from party where name = 'Secret Customer'`);
  await page.goto('/expenses');
  await page.locator('main details summary').first().click();
  await page.getByLabel('Amount ₹').first().fill('321');
  const category = page.locator('[name=category]').first();
  if (await category.evaluate((e) => e.tagName) === 'INPUT') await category.fill('Tea');
  await page.getByRole('button', { name: /Save expense|Add expense/ }).first().click();
  await expect.poll(() => sql('select shop_id from expense where amount_paise = 32100')).toBe('1');
  await page.goto(`/parties/${party}`);
  await page.getByLabel('Phone').last().fill('9800000000');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect.poll(() => sql(`select phone, opening_balance_2_paise from party where id = '${party}'`)).toBe('9800000000|123400');
});

test('password alone: shop 1, also straight to the database; the owner stays logged in', async ({ browser }) => {
  const other = await browser.newContext();
  const p = await other.newPage();
  await p.goto('/login');
  await login(p);
  await inside(p);
  await sees('one', p);
  const t = await (await fetch(`${API}/auth/v1/token?grant_type=password`, { method: 'POST', body: JSON.stringify({ email: EMAIL, password }), headers: { apikey: ANON, 'Content-Type': 'application/json' } })).json();
  const rows = await (await fetch(`${API}/rest/v1/invoice?select=shop_id`, { headers: { apikey: ANON, Authorization: `Bearer ${t.access_token}` } })).json();
  expect(rows.length).toBeGreaterThan(0);
  expect(rows.every((r: { shop_id: number }) => r.shop_id === 1)).toBe(true);
  await tap();
  await p.goto('/login');
  await login(p);
  await inside(p);
  await sees('both', p);
  await sees('one');
  await other.close();
});

test('backup code instead of the phone, once', async ({ browser }) => {
  const other = await browser.newContext();
  const p = await other.newPage();
  await p.goto('/login/backup');
  await p.getByLabel('Backup code').fill(codes[0]);
  await p.getByRole('button', { name: 'Use this code' }).click();
  await p.getByRole('link', { name: 'Continue' }).click();
  await login(p);
  await inside(p);
  await sees('both', p);
  await p.goto('/login/backup');
  await p.getByLabel('Backup code').fill(codes[0]);
  await p.getByRole('button', { name: 'Use this code' }).click();
  await expect(p.getByText('Wrong code, or it was already used.')).toBeVisible();
  await other.close();
});

test('password on the lock screen, and "forgot PIN" in Settings, keep the owner in', async () => {
  await page.goto('/lock?use=password&next=/settings');
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: 'Unlock' }).click();
  await inside();
  await sees('one');
  await tap();
  await page.goto('/lock/now');
  await page.goto('/lock?use=password&next=/settings');
  await page.locator('#password').fill(password);
  await page.getByRole('button', { name: 'Unlock' }).click();
  await inside();
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Forgot your PIN? Use your password instead' }).click();
  await page.locator('#pin-password').fill(password);
  await page.locator('#pin-new').fill(PIN);
  await page.locator('#pin-again').fill(PIN);
  await page.getByRole('button', { name: 'Change PIN' }).click();
  await expect(page.getByText('Saved', { exact: true }).first()).toBeVisible();
  await sees('both');
});

test('fingerprint: shop 1 without a tap, both with one', async () => {
  const cdp = await home.newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } });
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Turn on for this phone' }).click();
  await expect(page.getByText('On for this phone', { exact: true })).toBeVisible();
  await lock();
  // The lock screen asks for the finger by itself, as it does today.
  await inside();
  await sees('one');
  await tap();
  await page.goto('/lock/now?next=/settings');
  await inside();
  await sees('both');
});

test('lock everything: an open page is sent to the login page', async () => {
  await rpc('key_phone_lock_all', phoneArgs());
  await page.goto('/parties');
  await expect(page).toHaveURL(/\/login\?reason=key/);
  await expect(page.getByText('Munim was locked on every device. Log in again.')).toBeVisible();
  await login(page);
  await inside();
  await sees('one');
});

test('password reset by email opens shop 1', async ({ browser }) => {
  const other = await browser.newContext();
  const p = await other.newPage();
  await fetch('http://127.0.0.1:54324/api/v1/messages', { method: 'DELETE' }); // local test mailbox: no older link
  await p.goto('/login/forgot');
  await p.getByLabel('Email').fill(EMAIL);
  await p.getByRole('button', { name: 'Send reset link' }).click();
  let link = '';
  await expect(async () => {
    const list = await (await fetch('http://127.0.0.1:54324/api/v1/messages')).json();
    const mail = await (await fetch(`http://127.0.0.1:54324/api/v1/message/${list.messages[0].ID}`)).json();
    link = /href="([^"]+)"/.exec(mail.HTML)![1].replaceAll('&amp;', '&');
  }).toPass({ timeout: 15_000 });
  expect(link).toContain('localhost%3A3000'.replace('%3A', link.includes('%3A') ? '%3A' : ':')); // never the live site
  await p.goto(link);
  await expect(p).toHaveURL(/\/login\/reset$/);
  const save = async () => { await p.locator('#password').fill('second-password-2'); await p.locator('#confirm').fill('second-password-2'); await p.getByRole('button', { name: 'Save and log in' }).click(); };
  await save();
  await inside(p);
  await sees('one', p);
  password = 'second-password-2';
  await other.close();
});

test('admin: lock every device, idle ends the admin login, and turning it off opens both shops with the PIN alone', async () => {
  await admin.goto(ADMIN_URL);
  await expect(admin).toHaveURL(/\/login/); // "Lock everything" on the phone ended the admin login too
  await adminLogin();
  await admin.getByRole('button', { name: 'Lock every device' }).click();
  await admin.getByRole('dialog').getByRole('button', { name: 'Lock every device' }).click();
  await expect(admin.getByText('Every device is locked.')).toBeVisible();
  await page.goto('/parties');
  await expect(page).toHaveURL(/\/login\?reason=key/);
  await login(page);
  await inside();
  await sees('one');
  sql(`update admin_session set seen_at = now() - interval '11 minutes'`);
  await admin.getByRole('button', { name: 'Turn off' }).click();
  await admin.getByRole('dialog').getByRole('button', { name: 'Turn off' }).click();
  await expect(admin.getByText('Closed after 10 minutes without use.')).toBeVisible();
  await sees('one'); // nothing was changed
  await adminLogin();
  await admin.getByRole('button', { name: 'Turn off' }).click();
  await admin.getByRole('dialog').getByRole('button', { name: 'Turn off' }).click();
  await expect(admin.getByText('App lock is off.')).toBeVisible();
  await admin.getByRole('button', { name: 'Log out' }).click();
  await expect(admin).toHaveURL(`${ADMIN_URL}/login`);
  await lock();
  await inside(); // fingerprint asks by itself
  await sees('both');
});
