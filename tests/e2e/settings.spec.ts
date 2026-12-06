import { expect, test } from '@playwright/test'
import { mockLoggedInApi } from './helpers'

async function openSettings(page: import('@playwright/test').Page) {
  await mockLoggedInApi(page)
  await page.goto('/chat')
  await page.locator('button[aria-label="Settings"]').click()
  await expect(page.getByText('Manage your account and preferences')).toBeVisible()
}

// Real mouse clicks (press, then release), as a user makes them.
for (const tab of ['Privacy', 'Notifications', 'Appearance', 'Account']) {
  test(`clicking the ${tab} tab switches tabs and keeps Settings open`, async ({ page }) => {
    await openSettings(page)
    // Start from Account (the tallest tab) and go to the target, then back.
    await page.getByRole('tab', { name: tab }).click()
    await expect(page.getByRole('tab', { name: tab })).toHaveAttribute('data-state', 'active')
    await expect(page.getByText('Manage your account and preferences')).toBeVisible()

    await page.getByRole('tab', { name: 'Account' }).click()
    await expect(page.getByText('Manage your account and preferences')).toBeVisible()
  })
}

test('pressing inside Settings and releasing over the backdrop does not close it', async ({ page }) => {
  await openSettings(page)
  const title = page.getByText('Manage your account and preferences')
  const box = (await title.boundingBox())!
  await page.mouse.move(box.x + 5, box.y + 5)
  await page.mouse.down()
  await page.mouse.move(5, 5)
  await page.mouse.up()
  await expect(title).toBeVisible()
})

test('the settings window stays put when switching to a shorter tab', async ({ page }) => {
  await openSettings(page)
  const dialog = page.getByRole('dialog', { name: 'Settings' })
  const before = (await dialog.boundingBox())!.y
  await page.getByRole('tab', { name: 'privacy' }).click()
  expect((await dialog.boundingBox())!.y).toBe(before)
})

test('clicking the dark backdrop still closes Settings', async ({ page }) => {
  await openSettings(page)
  await page.mouse.click(5, 5)
  await expect(page.getByText('Manage your account and preferences')).toBeHidden()
})

test('the close button closes Settings', async ({ page }) => {
  await openSettings(page)
  await page.getByRole('button', { name: 'Close settings' }).click()
  await expect(page.getByText('Manage your account and preferences')).toBeHidden()
})
