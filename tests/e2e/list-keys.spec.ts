import { test, expect } from './fixtures'
test('fast arrow keys move one row each', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await page.getByRole('listbox', { name: 'Notes' }).getByRole('option').first().focus()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowUp')
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue('Groceries')
})

test('arrowing past a note in another tab leaves that tab alone', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  const rows = page.getByRole('listbox', { name: 'Notes' }).getByRole('option')
  const tabs = page.getByRole('tablist', { name: 'Open notes' }).getByRole('tab')
  const title = page.getByRole('textbox', { name: 'Title' })
  const a = (await rows.nth(0).locator('.row-title').textContent())!
  const b = (await rows.nth(1).locator('.row-title').textContent())!
  const c = (await rows.nth(2).locator('.row-title').textContent())!
  // tabs [a (active), b]: b opens in a new tab, then a's tab is selected again
  await rows.nth(1).click({ modifiers: ['ControlOrMeta'] })
  await tabs.first().click()
  await expect(title).toHaveValue(a)
  await rows.nth(0).focus()
  await page.keyboard.press('ArrowDown')
  await expect(rows.nth(1)).toBeFocused()
  await expect(tabs).toHaveCount(2)
  await expect(tabs.first()).toHaveAttribute('aria-selected', 'true')
  await expect(tabs.first()).toHaveAccessibleName(a)
  await expect(title).toHaveValue(a)
  // the next arrow goes on from b's row and opens c in the active tab; b's tab still holds b
  await page.keyboard.press('ArrowDown')
  await expect(rows.nth(2)).toBeFocused()
  await expect(tabs.first()).toHaveAccessibleName(c)
  await expect(tabs.nth(1)).toHaveAccessibleName(b)
  await expect(tabs.first()).toHaveAttribute('aria-selected', 'true')
  // Return on b's row switches to b's tab
  await page.keyboard.press('ArrowUp')
  await expect(rows.nth(1)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true')
  await expect(title).toHaveValue(b)
})
