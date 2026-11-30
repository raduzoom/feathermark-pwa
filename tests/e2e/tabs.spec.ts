import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { paste } from './support/paste'

const list = (page: Page) => page.getByRole('listbox', { name: 'Notes' })
const tablist = (page: Page) => page.getByRole('tablist', { name: 'Open notes' })
const tab = (page: Page, name: string) => tablist(page).getByRole('tab', { name, exact: true })
const titleBox = (page: Page) => page.getByRole('textbox', { name: 'Title' })
const open = (page: Page, title: string) => list(page).getByRole('option', { name: new RegExp(`^${title}`) }).click()
const newTab = (page: Page) => page.getByRole('button', { name: 'New tab', exact: true })

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
})

test('the tab row lists open notes', async ({ page }) => {
  await expect(tablist(page)).toBeVisible()
  await expect(tablist(page).getByRole('tab')).toHaveCount(1)
  const only = tablist(page).getByRole('tab')
  await expect(only).toHaveAttribute('aria-selected', 'true')
  await expect(only).toHaveAccessibleName(await titleBox(page).inputValue())
})

test('+ opens an empty New tab and a click fills it', async ({ page }) => {
  await newTab(page).click()
  await expect(tablist(page).getByRole('tab')).toHaveCount(2)
  await expect(tab(page, 'New tab')).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByText('Select a note, or press')).toBeVisible()
  await open(page, 'Bread notes')
  await expect(tab(page, 'Bread notes')).toHaveAttribute('aria-selected', 'true')
  await expect(tablist(page).getByRole('tab')).toHaveCount(2)
})

test('closing tabs', async ({ page }) => {
  await newTab(page).click()
  await open(page, 'Bread notes')
  await newTab(page).click()
  await open(page, '1:1 with Mara')
  await tab(page, 'Bread notes').click()
  await page.getByRole('button', { name: 'Close Bread notes', exact: true }).click()
  await expect(tablist(page).getByRole('tab')).toHaveCount(2)
  await expect(tab(page, '1:1 with Mara')).toHaveAttribute('aria-selected', 'true')
  // the last tab closing hands over to its left neighbour
  await page.getByRole('button', { name: 'Close 1:1 with Mara', exact: true }).click()
  await expect(tablist(page).getByRole('tab')).toHaveCount(1)
  await expect(tablist(page).getByRole('tab')).toHaveAttribute('aria-selected', 'true')
  // the only tab closing leaves one empty tab
  await page.getByRole('button', { name: /^Close /}).click()
  await expect(tab(page, 'New tab')).toBeVisible()
  await expect(page.getByText('Select a note, or press')).toBeVisible()
})

test('each tab keeps its scroll position', async ({ page }) => {
  await open(page, 'Bread notes')
  await page.getByRole('textbox', { name: 'Note' }).click()
  await paste(page, { text: Array.from({ length: 200 }, (_, i) => `Line ${i + 1} of a long note.`).join('\n\n') })
  await newTab(page).click()
  await open(page, 'Groceries')
  const scroller = page.locator('.editor-scroll')
  await tab(page, 'Bread notes').click()
  // a wheel, as a user scrolls, so a pending restore of the saved position is cancelled
  await scroller.hover()
  await page.mouse.wheel(0, 400)
  await expect.poll(() => scroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(398)
  await tab(page, 'Groceries').click()
  await tab(page, 'Bread notes').click()
  await expect.poll(() => scroller.evaluate((el) => Math.abs(el.scrollTop - 400))).toBeLessThanOrEqual(2)
})

test('keyboard', async ({ page }) => {
  await newTab(page).click()
  await open(page, 'Bread notes')
  const first = tablist(page).getByRole('tab').first()
  await first.click()
  await first.focus()
  await page.keyboard.press('ArrowRight')
  await expect(tab(page, 'Bread notes')).toBeFocused()
  await expect(first).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('Enter')
  await expect(tab(page, 'Bread notes')).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('Delete')
  await expect(tablist(page).getByRole('tab')).toHaveCount(1)
  await expect(tablist(page).getByRole('tab')).toBeFocused()
})

test('the tab label follows the title as it is typed', async ({ page }) => {
  await titleBox(page).click()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('Renamed note')
  await expect(tab(page, 'Renamed note')).toBeVisible()
  await titleBox(page).fill('')
  await expect(tab(page, 'Untitled')).toBeVisible()
})

test('below 640 px there is no tab row', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(tablist(page)).toHaveCount(0)
})

test('many tabs scroll sideways and More stays visible', async ({ page }) => {
  // every tab holds a note (a new one), so the head's More shows: an empty tab has no note to act on
  for (let i = 0; i < 11; i++) {
    await newTab(page).click()
    await page.keyboard.press('Alt+n')
    await expect(titleBox(page)).toBeFocused()
  }
  await expect(tablist(page).getByRole('tab')).toHaveCount(12)
  await expect(page.getByRole('button', { name: 'More', exact: true })).toBeInViewport()
  await tablist(page).getByRole('tab').first().click()
  await tablist(page).getByRole('tab').last().scrollIntoViewIfNeeded()
  await expect(tablist(page).getByRole('tab').last()).toBeInViewport()
  await expect(newTab(page)).toBeInViewport()
})

const row = (page: Page, title: string) => list(page).getByRole('option', { name: new RegExp(`^${title}`) })

test('⌘-click (Ctrl-click off the Mac) opens a new tab right of the active one', async ({ page }) => {
  const first = await titleBox(page).inputValue()
  await row(page, 'Bread notes').click({ modifiers: ['ControlOrMeta'] })
  await expect(tablist(page).getByRole('tab')).toHaveCount(2)
  await expect(tab(page, 'Bread notes')).toHaveAttribute('aria-selected', 'true')
  await expect(titleBox(page)).toHaveValue('Bread notes')
  await expect(tablist(page).getByRole('tab').first()).toHaveAccessibleName(first)
  await expect(tablist(page).getByRole('tab').nth(1)).toHaveAccessibleName('Bread notes')
})

test('middle-click opens a new tab', async ({ page }) => {
  await row(page, 'Bread notes').click({ button: 'middle' })
  await expect(tablist(page).getByRole('tab')).toHaveCount(2)
  await expect(tab(page, 'Bread notes')).toHaveAttribute('aria-selected', 'true')
  await expect(tablist(page).getByRole('tab').nth(1)).toHaveAccessibleName('Bread notes')
})

test('Open in new tab in the row menu', async ({ page }) => {
  await row(page, 'Bread notes').click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Open in new tab', exact: true }).click()
  await expect(tablist(page).getByRole('tab')).toHaveCount(2)
  await expect(tab(page, 'Bread notes')).toHaveAttribute('aria-selected', 'true')
})

test('the row menu of a trashed note has no Open in new tab', async ({ page }) => {
  await row(page, 'Bread notes').focus()
  await page.keyboard.press('Delete')
  await page.getByRole('navigation', { name: 'Library' }).getByRole('button', { name: 'Trash', exact: true }).click()
  await row(page, 'Bread notes').click({ button: 'right' })
  await expect(page.getByRole('menuitem', { name: 'Restore note' })).toBeVisible()
  await expect(page.getByRole('menuitem', { name: 'Open in new tab', exact: true })).toHaveCount(0)
})

test('below 640 px the row menu has no Open in new tab', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await row(page, 'Bread notes').click({ button: 'right' })
  await expect(page.getByRole('menuitem', { name: 'Pin', exact: true })).toBeVisible()
  await expect(page.getByRole('menuitem', { name: 'Open in new tab', exact: true })).toHaveCount(0)
})

test('⌘-click on a note already in a tab switches to it', async ({ page }) => {
  await row(page, 'Bread notes').click({ modifiers: ['ControlOrMeta'] })
  await tablist(page).getByRole('tab').first().click()
  await row(page, 'Bread notes').click({ modifiers: ['ControlOrMeta'] })
  await expect(tablist(page).getByRole('tab')).toHaveCount(2)
  await expect(tab(page, 'Bread notes')).toHaveAttribute('aria-selected', 'true')
})

test('a click on a row held by another tab switches to that tab', async ({ page }) => {
  await row(page, 'Bread notes').click({ modifiers: ['ControlOrMeta'] })
  await tablist(page).getByRole('tab').first().click()
  await row(page, 'Bread notes').click()
  await expect(tablist(page).getByRole('tab')).toHaveCount(2)
  await expect(tab(page, 'Bread notes')).toHaveAttribute('aria-selected', 'true')
})
