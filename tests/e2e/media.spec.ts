import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { BOB, CONVERSATION, ME, mockLoggedInApi } from './helpers'

const PHOTO = readFileSync(join(__dirname, '../../public/placeholder-user.jpg'))

const base = {
  conversationId: CONVERSATION.id,
  isRead: true,
  createdAt: '2026-12-05T03:40:00.000Z',
}

const MESSAGES = [
  { ...base, id: 'm1', senderId: BOB.id, senderName: BOB.name, content: 'hey, send the screenshot' },
  {
    ...base,
    id: 'm2',
    senderId: ME.id,
    senderName: ME.name,
    content: 'photo.jpeg',
    fileUrl: 'https://cdn.example.com/uploads/photo.jpeg',
    fileName: 'photo.jpeg',
    fileType: 'image',
  },
  {
    ...base,
    id: 'm3',
    senderId: ME.id,
    senderName: ME.name,
    content: 'with a caption',
    fileUrl: 'https://cdn.example.com/uploads/photo2.jpeg',
    fileName: 'photo2.jpeg',
    fileType: 'image',
  },
]

test('photos show on their own, without the coloured message bubble', async ({ page }) => {
  await mockLoggedInApi(page)
  await page.route('**/api/chat/messages/**', (r) => r.fulfill({ json: MESSAGES }))
  await page.route('https://cdn.example.com/**', (r) =>
    r.fulfill({ status: 200, contentType: 'image/jpeg', body: PHOTO }),
  )

  await page.goto('/chat')
  await page.getByText(BOB.name, { exact: true }).first().click()

  const photo = page.getByRole('img', { name: 'photo.jpeg' })
  await expect(photo).toBeVisible()
  // Loaded and shown at a real size, not collapsed by the layout.
  await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true)
  const box = (await photo.boundingBox())!
  expect(box.width).toBeGreaterThan(150)
  expect(box.height).toBeGreaterThan(100)

  // Nothing between the photo and the message row paints a background.
  const backgrounds = await photo.evaluate((img) => {
    const out: string[] = []
    for (let el = img.parentElement; el && !el.className.toString().includes('flex-row'); el = el.parentElement) {
      out.push(getComputedStyle(el).backgroundColor)
    }
    return out
  })
  for (const bg of backgrounds) expect(bg).toMatch(/rgba\(0, 0, 0, 0\)|transparent/)

  // A caption still gets a normal bubble.
  const caption = page.getByText('with a caption')
  await expect(caption).toBeVisible()
  expect(await caption.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toMatch(/rgba\(0, 0, 0, 0\)/)

  // Text messages keep their bubble.
  const text = page.getByText('hey, send the screenshot')
  expect(await text.evaluate((el) => getComputedStyle(el.parentElement!).backgroundColor)).not.toMatch(/rgba\(0, 0, 0, 0\)/)

  await page.screenshot({ path: 'test-results/media-messages.png' })
})
