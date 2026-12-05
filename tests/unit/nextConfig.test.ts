import { afterEach, describe, expect, it, vi } from 'vitest'

const PROD_API = 'https://chat-backend-3tqg.onrender.com'

async function loadConfig(env: Record<string, string>) {
  vi.resetModules()
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v)
  return (await import('../../next.config.mjs')).default
}

async function cspOf(config: any): Promise<Record<string, string>> {
  const [{ headers }] = await config.headers()
  const csp = headers.find((h: any) => h.key === 'Content-Security-Policy').value as string
  return Object.fromEntries(
    csp.split('; ').map((d) => {
      const [name, ...rest] = d.split(' ')
      return [name, rest.join(' ')]
    }),
  )
}

afterEach(() => vi.unstubAllEnvs())

describe('Content-Security-Policy', () => {
  it('lets the browser PUT uploads straight to Cloudflare R2', async () => {
    const csp = await cspOf(await loadConfig({ NEXT_PUBLIC_API_URL: PROD_API, NODE_ENV: 'production' }))
    const connect = csp['connect-src'].split(' ')

    expect(connect).toContain('https://*.r2.cloudflarestorage.com')
    // The exact host from the original error must match that wildcard.
    const host = 'chat-upload.b4439f3b01aca5f42f9495dce295ce9c.r2.cloudflarestorage.com'
    expect(host.endsWith('.r2.cloudflarestorage.com')).toBe(true)
  })

  it('allows the API and its websocket', async () => {
    const csp = await cspOf(await loadConfig({ NEXT_PUBLIC_API_URL: PROD_API, NODE_ENV: 'production' }))
    expect(csp['connect-src']).toContain(PROD_API)
    expect(csp['connect-src']).toContain('wss://chat-backend-3tqg.onrender.com')
  })

  it('keeps the rest locked down, and drops unsafe-eval in production', async () => {
    const csp = await cspOf(await loadConfig({ NEXT_PUBLIC_API_URL: PROD_API, NODE_ENV: 'production' }))
    expect(csp['default-src']).toBe("'self'")
    expect(csp['frame-ancestors']).toBe("'none'")
    expect(csp['object-src']).toBe("'none'")
    expect(csp['script-src']).not.toContain('unsafe-eval')
  })
})

describe('/api rewrites', () => {
  it('proxy /api (including the Google login) and socket.io to the backend', async () => {
    const config: any = await loadConfig({ NEXT_PUBLIC_API_URL: PROD_API })
    const rewrites = await config.rewrites()
    expect(rewrites).toContainEqual({ source: '/api/:path*', destination: `${PROD_API}/api/:path*` })
    expect(rewrites).toContainEqual({ source: '/socket.io/:path*', destination: `${PROD_API}/socket.io/:path*` })
  })
})
