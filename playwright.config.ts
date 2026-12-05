import { defineConfig, devices } from '@playwright/test'

/**
 * Browser tests.
 *
 *  - `local` builds the real production frontend and runs it on :3100. Every
 *    /api call is answered by the test itself (page.route), so no backend,
 *    database or Google account is needed, while the page's real CSP is still
 *    enforced by Chromium.
 *  - `live` checks the deployed site read-only (no login). Run with
 *    `pnpm test:e2e:live`; it is skipped unless E2E_LIVE=1.
 */
const PORT = 3100

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  retries: 0,
  reporter: [['list']],
  use: { trace: 'retain-on-failure' },
  projects: [
    {
      name: 'local',
      testIgnore: /live\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], baseURL: `http://localhost:${PORT}` },
    },
    {
      name: 'live',
      testMatch: /live\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], baseURL: process.env.E2E_BASE_URL || 'https://my-chatly.vercel.app' },
    },
  ],
  webServer: process.env.E2E_LIVE
    ? undefined
    : {
        command: `pnpm build && pnpm start -p ${PORT}`,
        url: `http://localhost:${PORT}/login`,
        timeout: 300_000,
        reuseExistingServer: !process.env.CI,
        // Nothing listens here: the tests intercept /api themselves.
        env: { NEXT_PUBLIC_API_URL: 'http://127.0.0.1:4599' },
      },
})
