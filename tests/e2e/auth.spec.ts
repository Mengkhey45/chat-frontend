import { expect, test } from '@playwright/test'
import { ME, trackCspViolations } from './helpers'

test.beforeEach(async ({ page }) => {
  // Logged out: refresh fails, as it does for a first-time visitor.
  await page.route('**/api/auth/refresh', (r) => r.fulfill({ status: 401, json: { error: 'Session expired' } }))
})

for (const path of ['/login', '/register']) {
  test(`${path}: "Continue with Google" starts on this site, not onrender.com`, async ({ page, baseURL }) => {
    const violations = await trackCspViolations(page)
    let googleRequest: URL | null = null
    await page.route('**/api/auth/google', async (route) => {
      googleRequest = new URL(route.request().url())
      // What the backend does: send the browser on to Google.
      await route.fulfill({ status: 302, headers: { location: `${baseURL}/login?reached=google` } })
    })

    await page.goto(path)
    await page.getByRole('button', { name: /google/i }).click()
    await page.waitForURL(/reached=google/)

    expect(googleRequest).not.toBeNull()
    expect(googleRequest!.origin).toBe(new URL(baseURL!).origin)
    expect(googleRequest!.pathname).toBe('/api/auth/google')
    expect(violations).toEqual([])
  })
}

test('the page sends a CSP that allows R2 uploads', async ({ page }) => {
  const response = await page.goto('/login')
  const csp = response!.headers()['content-security-policy']
  expect(csp).toContain('https://*.r2.cloudflarestorage.com')
  expect(csp).toContain("frame-ancestors 'none'")
})

test('Google callback: exchanges the one-time code and lands in /chat', async ({ page }) => {
  let sentCode: string | undefined
  await page.route('**/api/auth/google/exchange', async (route) => {
    sentCode = route.request().postDataJSON().code
    await route.fulfill({ json: { token: 'test-token', expiresIn: '15m', user: ME } })
  })
  // After landing in /chat, let everything else return empty data.
  await page.route('**/api/chat/**', (r) => r.fulfill({ json: [] }))

  await page.goto('/auth/callback?code=abc123')
  await page.waitForURL('**/chat')
  expect(sentCode).toBe('abc123')
})

test('Google callback: shows an error and a way back when the code is rejected', async ({ page }) => {
  await page.route('**/api/auth/google/exchange', (r) =>
    r.fulfill({ status: 400, json: { error: 'Invalid or expired authorization code' } }),
  )
  await page.goto('/auth/callback?code=bad')
  await expect(page.getByText('Invalid or expired authorization code')).toBeVisible()
  await expect(page.getByRole('link', { name: /login|sign in|back/i })).toBeVisible()
})

test('email login: wrong password shows the error from the API', async ({ page }) => {
  await page.route('**/api/auth/signin', (r) => r.fulfill({ status: 401, json: { error: 'Invalid email or password.' } }))
  await page.goto('/login')
  await page.getByLabel(/email/i).fill('me@example.com')
  await page.getByLabel(/^password/i).fill('wrong-password')
  await page.getByRole('button', { name: /^(sign in|log in|login)$/i }).click()
  await expect(page.getByText(/Invalid email or password/i).first()).toBeVisible()
})

test('email login: success goes to /chat', async ({ page }) => {
  await page.route('**/api/auth/signin', (r) => r.fulfill({ json: { token: 'test-token', expiresIn: '15m', user: ME } }))
  await page.route('**/api/chat/**', (r) => r.fulfill({ json: [] }))
  await page.goto('/login')
  await page.getByLabel(/email/i).fill('me@example.com')
  await page.getByLabel(/^password/i).fill('Correct-Horse-Battery-77')
  await page.getByRole('button', { name: /^(sign in|log in|login)$/i }).click()
  await page.waitForURL('**/chat')
})

test('a logged-out visitor to /chat is sent to /login', async ({ page }) => {
  await page.goto('/chat')
  await page.waitForURL(/\/login/)
})
