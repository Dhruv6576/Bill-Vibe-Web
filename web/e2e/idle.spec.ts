import { expect, test } from '@playwright/test';

// The automatic lock on both sites (see local.config.ts for starting them). It only logs in, and changes no data.
const { E2E_EMAIL, E2E_PASSWORD, E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD } = process.env;
test.skip(!E2E_EMAIL || !E2E_ADMIN_EMAIL, 'Needs the local test logins');

test('a tab left open locks itself after 10 minutes without touch, not while in use; the admin tab too', async ({ browser }) => {
  for (const [url, email, pass, end] of [['http://localhost:3000', E2E_EMAIL, E2E_PASSWORD, /\/lock\?next=/], ['http://127.0.0.1:3001', E2E_ADMIN_EMAIL, E2E_ADMIN_PASSWORD, /\/login\?reason=idle/]] as const) {
    const ctx = await browser.newContext();
    const p = await ctx.newPage();
    await p.clock.install();
    await p.goto(`${url}/login`);
    await p.getByLabel('Email').fill(email!);
    await p.getByLabel('Password').fill(pass!);
    await p.getByRole('button', { name: 'Log in' }).click();
    await expect(p).toHaveURL(`${url}/`);
    await p.waitForLoadState('networkidle');
    await p.clock.runFor('09:30');
    await p.mouse.move(200, 200); // a touch starts the 10 minutes again
    await p.clock.runFor('09:30');
    expect(p.url()).toBe(`${url}/`);
    await p.clock.runFor('00:50'); // nobody touches the tab
    await expect(p).toHaveURL(end);
    await ctx.close();
  }
});
