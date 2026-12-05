import { describe, expect, it } from 'vitest'
import { safeRedirect, withRedirect } from '../../lib/redirect'

describe('safeRedirect', () => {
  it('keeps paths on this site', () => {
    expect(safeRedirect('/invite/abc')).toBe('/invite/abc')
    expect(safeRedirect('/chat?c=1')).toBe('/chat?c=1')
  })

  it('falls back to /chat for empty values', () => {
    expect(safeRedirect(null)).toBe('/chat')
    expect(safeRedirect(undefined)).toBe('/chat')
    expect(safeRedirect('')).toBe('/chat')
  })

  it('blocks open redirects to other sites', () => {
    for (const evil of ['https://evil.com', 'http://evil.com', '//evil.com', '/\\evil.com', 'javascript:alert(1)', 'evil.com']) {
      expect(safeRedirect(evil)).toBe('/chat')
    }
  })
})

describe('withRedirect', () => {
  it('appends an encoded internal destination', () => {
    expect(withRedirect('/login', '/invite/a b')).toBe('/login?redirect=%2Finvite%2Fa%20b')
    expect(withRedirect('/verify?email=x', '/invite/1')).toBe('/verify?email=x&redirect=%2Finvite%2F1')
  })

  it('drops unsafe or missing destinations', () => {
    expect(withRedirect('/login', 'https://evil.com')).toBe('/login')
    expect(withRedirect('/login', null)).toBe('/login')
  })
})
