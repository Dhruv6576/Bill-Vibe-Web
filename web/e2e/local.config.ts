import { defineConfig } from '@playwright/test';

// App key test against the local Supabase in Docker. Start the site first: npx next build && npx next start -p 3000,
// and the admin site from the same build: MUNIM_SITE=admin npx next start -p 3001
// (port 3000, because that is the local address allowed in password reset emails).
export default defineConfig({
  testDir: '.',
  testMatch: ['app-key.spec.ts', 'idle.spec.ts'],
  use: { baseURL: 'http://localhost:3000', channel: 'chrome', actionTimeout: 15_000, viewport: { width: 1280, height: 900 }, screenshot: 'only-on-failure' },
  outputDir: '../test-results',
});
