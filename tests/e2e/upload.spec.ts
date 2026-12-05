import { expect, test } from '@playwright/test'
import { BOB, mockLoggedInApi, trackCspViolations } from './helpers'

// A 1x1 JPEG.
const JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/yQALCAABAAEBAREA/8wABgAQEAX/2gAIAQEAAD8A0s8g/9k=',
  'base64',
)

// The same shape as the real presigned URL from the bug report.
const R2_HOST = 'https://chat-upload.b4439f3b01aca5f42f9495dce295ce9c.r2.cloudflarestorage.com'

test('uploading an image goes straight to R2 without a CSP block', async ({ page }) => {
  const violations = await trackCspViolations(page)
  await mockLoggedInApi(page)

  let uploadUrlRequest: any
  await page.route('**/api/files/upload-url', async (route) => {
    uploadUrlRequest = route.request().postDataJSON()
    await route.fulfill({
      json: {
        uploadUrl: `${R2_HOST}/uploads/test-photo.jpeg?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Expires=300`,
        fileUrl: 'https://cdn.example.com/uploads/test-photo.jpeg',
        fileKey: 'uploads/test-photo.jpeg',
      },
    })
  })

  // Stand in for R2. If the CSP still blocked R2, Chromium would refuse the
  // request before it ever got here, which is exactly the original bug.
  let put: { method: string; contentType?: string; size: number } | null = null
  await page.route(`${R2_HOST}/**`, async (route) => {
    const req = route.request()
    if (req.method() === 'OPTIONS') {
      // CORS preflight, as R2 would answer it with a correct bucket CORS policy.
      return route.fulfill({
        status: 204,
        headers: {
          'access-control-allow-origin': '*',
          'access-control-allow-methods': 'PUT',
          'access-control-allow-headers': 'content-type',
        },
      })
    }
    put = { method: req.method(), contentType: req.headers()['content-type'], size: req.postDataBuffer()?.length ?? 0 }
    await route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: '' })
  })

  await page.goto('/chat')
  await page.getByText(BOB.name, { exact: true }).first().click()

  await page.locator('input[type="file"]').setInputFiles({ name: 'photo.jpeg', mimeType: 'image/jpeg', buffer: JPEG })
  await expect(page.getByText('photo.jpeg')).toBeVisible()

  await page.getByRole('button', { name: 'Send message' }).click()

  await expect.poll(() => put, { timeout: 10_000 }).not.toBeNull()
  expect(uploadUrlRequest).toMatchObject({ fileName: 'photo.jpeg', fileType: 'image/jpeg', fileSize: JPEG.length })
  expect(put!).toEqual({ method: 'PUT', contentType: 'image/jpeg', size: JPEG.length })
  expect(violations).toEqual([])
})

test('unsupported files are refused before any upload', async ({ page }) => {
  await mockLoggedInApi(page)
  let asked = false
  await page.route('**/api/files/upload-url', (r) => { asked = true; return r.fulfill({ json: {} }) })

  await page.goto('/chat')
  await page.getByText(BOB.name, { exact: true }).first().click()
  await page.locator('input[type="file"]').setInputFiles({ name: 'page.html', mimeType: 'text/html', buffer: Buffer.from('<h1>x</h1>') })

  await expect(page.getByText(/Unsupported file type/)).toBeVisible()
  expect(asked).toBe(false)
})
