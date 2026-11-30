import { defineConfig } from '@playwright/test';

// Runs against a real Supabase project (set NEXT_PUBLIC_SUPABASE_* in .env.local) with a test owner:
//   E2E_EMAIL=... E2E_PASSWORD=... npm run e2e
// Use a scratch project, never the live one: the test creates data.
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  use: { baseURL: 'http://localhost:3100', viewport: { width: 390, height: 844 } },
  webServer: { command: 'npm run build && npx next start -p 3100', url: 'http://localhost:3100/login', timeout: 300_000, reuseExistingServer: true },
});
