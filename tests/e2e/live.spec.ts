import { expect, test } from '@playwright/test'

/**
 * Read-only checks against the deployed site. No account is used and no data
 * is written. Run with: pnpm test:e2e:live
 */
test.skip(!process.env.E2E_LIVE, 'set E2E_LIVE=1 to check the deployed site')

test('login page loads with a CSP that allows R2 uploads', async ({ page }) => {
  const response = await page.goto('/login')
  expect(response!.status()).toBe(200)
  expect(response!.headers()['content-security-policy']).toContain('https://*.r2.cloudflarestorage.com')
  await expect(page.getByRole('button', { name: /google/i })).toBeVisible()
})

test('"Continue with Google" reaches Google via this site, never onrender.com', async ({ page, baseURL }) => {
  const visited: string[] = []
  page.on('request', (req) => {
    if (req.isNavigationRequest()) visited.push(req.url())
  })

  await page.goto('/login')
  await page.getByRole('button', { name: /google/i }).click()
  await page.waitForURL(/accounts\.google\.com/, { timeout: 20_000 })

  expect(visited).toContain(`${new URL(baseURL!).origin}/api/auth/google`)
  expect(visited.some((u) => u.includes('onrender.com'))).toBe(false)

  const googleUrl = new URL(page.url())
  const redirect =
    googleUrl.searchParams.get('redirect_uri') ??
    new URLSearchParams(new URL(googleUrl.searchParams.get('continue') ?? 'https://x').search).get('redirect_uri')
  expect(redirect).toBe(`${new URL(baseURL!).origin}/api/auth/google/callback`)
})
