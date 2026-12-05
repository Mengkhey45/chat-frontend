import 'fake-indexeddb/auto'
import { beforeAll, describe, expect, it } from 'vitest'

// lib/crypto.ts runs in the browser and reaches everything through `window`.
// Node has the same Web Crypto, btoa/atob and (via fake-indexeddb) IndexedDB.
beforeAll(() => {
  ;(globalThis as any).window = globalThis
})

const load = () => import('../../lib/crypto')

describe('E2EE', () => {
  it('reuses the stored keypair for the same user', async () => {
    const { initUserE2EE } = await load()
    const first = await initUserE2EE('alice')
    const second = await initUserE2EE('alice')
    expect(second).toBe(first)
    expect(JSON.parse(first)).toMatchObject({ kty: 'EC', crv: 'P-256' })
    // Only the public half is returned.
    expect(JSON.parse(first).d).toBeUndefined()
  })

  it('lets two users derive the same key and read each other\'s messages', async () => {
    const { initUserE2EE, getSharedSecretKey, encryptE2EEMessage, decryptE2EEMessage } = await load()
    const alicePub = await initUserE2EE('alice-2')
    const bobPub = await initUserE2EE('bob-2')

    const aliceKey = await getSharedSecretKey('alice-2', bobPub, 'conv-1')
    const bobKey = await getSharedSecretKey('bob-2', alicePub, 'conv-1')

    const { ciphertext, iv } = await encryptE2EEMessage('hello bob 👋', aliceKey)
    expect(ciphertext).not.toContain('hello')
    expect(await decryptE2EEMessage(ciphertext, iv, bobKey)).toBe('hello bob 👋')
  })

  it('uses a fresh IV for every message', async () => {
    const { initUserE2EE, getSharedSecretKey, encryptE2EEMessage } = await load()
    const pub = await initUserE2EE('carol-3')
    await initUserE2EE('dave-3')
    const key = await getSharedSecretKey('dave-3', pub, 'conv-3')
    const a = await encryptE2EEMessage('same text', key)
    const b = await encryptE2EEMessage('same text', key)
    expect(a.iv).not.toBe(b.iv)
    expect(a.ciphertext).not.toBe(b.ciphertext)
  })

  it('cannot be read by an outsider and detects tampering', async () => {
    const { initUserE2EE, getSharedSecretKey, encryptE2EEMessage, decryptE2EEMessage } = await load()
    const alicePub = await initUserE2EE('alice-4')
    const bobPub = await initUserE2EE('bob-4')
    const evePub = await initUserE2EE('eve-4')

    const aliceKey = await getSharedSecretKey('alice-4', bobPub, 'conv-4')
    const eveKey = await getSharedSecretKey('eve-4', alicePub, 'conv-4-eve')
    void evePub

    const { ciphertext, iv } = await encryptE2EEMessage('secret', aliceKey)
    expect(await decryptE2EEMessage(ciphertext, iv, eveKey)).toBe('[Unable to decrypt secret message]')

    const bobKey = await getSharedSecretKey('bob-4', alicePub, 'conv-4')
    const tampered = (ciphertext[0] === 'A' ? 'B' : 'A') + ciphertext.slice(1)
    expect(await decryptE2EEMessage(tampered, iv, bobKey)).toBe('[Unable to decrypt secret message]')
  })

  it('refuses to derive a key without this device\'s private key or with a bad peer key', async () => {
    const { initUserE2EE, getSharedSecretKey } = await load()
    const pub = await initUserE2EE('frank-5')
    await expect(getSharedSecretKey('nobody-5', pub, 'conv-5')).rejects.toThrow(/not found/)
    await expect(getSharedSecretKey('frank-5', '{not json', 'conv-5b')).rejects.toThrow(/Invalid peer public key/)
  })
})
