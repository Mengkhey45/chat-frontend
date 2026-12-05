import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Chrome Safe Browsing flagged the backend's onrender.com address, so the
 * Google buttons must start the login on this site's own /api route. The
 * browser tests check the real click; this guards the source too.
 */
describe.each(['app/login/page.tsx', 'app/register/page.tsx'])('%s', (file) => {
  const src = readFileSync(join(__dirname, '../..', file), 'utf8')
  const start = src.indexOf('const handleGoogleSignIn')
  const handler = src
    .slice(start, src.indexOf('\n  }', start))
    .split('\n')
    .filter((line) => !line.trim().startsWith('//'))
    .join('\n')

  it('sends the Google button to the same-origin /api/auth/google', () => {
    expect(handler).toContain("window.location.href = '/api/auth/google'")
  })

  it('does not build the URL from the backend address', () => {
    expect(handler).not.toContain('NEXT_PUBLIC_API_URL')
    expect(handler).not.toContain('onrender.com')
  })
})
