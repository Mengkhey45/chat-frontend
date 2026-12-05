import type { Page } from '@playwright/test'

export const ME = { id: '64b000000000000000000001', name: 'Test User', email: 'me@example.com' }
export const BOB = { id: '64b000000000000000000002', name: 'Bob', email: 'bob@example.com' }

export const CONVERSATION = {
  id: '64c000000000000000000001',
  // The backend names a DM after the other person (formatConversation).
  name: BOB.name,
  type: 'dm',
  isGroup: false,
  isE2EE: false,
  members: [ME.id, BOB.id],
  unreadCount: 0,
  createdAt: '2026-12-01T00:00:00.000Z',
  memberDetails: [
    { id: ME.id, name: ME.name, email: ME.email },
    { id: BOB.id, name: BOB.name, email: BOB.email },
  ],
}

/** Collect CSP violations the page reports, so tests can assert there are none. */
export async function trackCspViolations(page: Page): Promise<string[]> {
  const violations: string[] = []
  page.on('console', (msg) => {
    const text = msg.text()
    if (/Content Security Policy/i.test(text)) violations.push(text)
  })
  return violations
}

/**
 * Answer the app's /api calls as a logged-in user with one DM. Anything not
 * listed gets an empty 200 so the page doesn't stall.
 */
export async function mockLoggedInApi(page: Page) {
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body })

    if (path === '/api/auth/refresh') return json({ token: 'test-token', expiresIn: '15m', user: ME })
    if (path === '/api/me') return json({ user: ME })
    if (path === '/api/chat/conversations') return json([CONVERSATION])
    if (path.startsWith('/api/chat/messages/')) return json([])
    if (path === '/api/chat/friends') return json([BOB])
    if (path === '/api/chat/friends/requests') return json([])
    if (path.startsWith('/api/chat/keys')) return json({ publicKey: null })
    return json({})
  })
}
