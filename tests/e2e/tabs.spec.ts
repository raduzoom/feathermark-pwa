import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'
import { paste } from './support/paste'

const list = (page: Page) => page.getByRole('listbox', { name: 'Notes' })
const tablist = (page: Page) => page.getByRole('tablist', { name: 'Open notes' })
const tab = (page: Page, name: string) => tablist(page).getByRole('tab', { name, exact: true })
const titleBox = (page: Page) => page.getByRole('textbox', { name: 'Title' })
const open = (page: Page, title: string) => list(page).getByRole('option', { name: new RegExp(`^${title}`) }).click()
// "Add tab" while one tab is open (no tab shows then), the "+" named "New tab" from two tabs on
const newTab = (page: Page) => page.getByRole('button', { name: /^(Add tab|New tab)$/ })
const addTab = (page: Page) => page.getByRole('button', { name: 'Add tab', exact: true })

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
})

test('one open note shows no tab, only Add tab', async ({ page }) => {
  await expect(tablist(page)).toHaveCount(0)
  await expect(addTab(page)).toBeVisible()
  await expect(page.getByRole('tabpanel')).toHaveCount(0)
})

test('the tab row lists open notes from two on', async ({ page }) => {
  const first = await titleBox(page).inputValue()
  await addTab(page).click()
  await expect(tablist(page).getByRole('tab')).toHaveCount(2)
  await expect(addTab(page)).toHaveCount(0)
  await expect(tablist(page).getByRole('tab').first()).toHaveAccessibleName(first)
  await expect(page.getByRole('tabpanel')).toHaveCount(1)
})

test('+ opens an empty New tab and a click fills it', async ({ page }) => {
  await newTab(page).click()
  await expect(tablist(page).getByRole('tab')).toHaveCount(2)
  await expect(tab(page, 'New tab')).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByText('Pick a note in the list to open it here')).toBeVisible()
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
  // one tab left: no tab shows, only Add tab, and its note stays open
  await expect(tablist(page)).toHaveCount(0)
  await expect(addTab(page)).toBeVisible()
  await expect(titleBox(page)).not.toHaveValue('1:1 with Mara')
})

test('each tab keeps its scroll position', async ({ page }) => {
  await open(page, 'Bread notes')
  await page.getByRole('textbox', { name: 'Note' }).click()
  await paste(page, { text: Array.from({ length: 200 }, (_, i) => `Line ${i + 1} of a long note.`).join('\n\n') })
  await newTab(page).click()
  await open(page, 'Groceries')
  const scroller = page.locator('.editor-scroll')
  await tab(page, 'Bread notes').click()
  // the paste left Bread notes scrolled to its end, and that is restored first; then wheels, as a user scrolls (a
  // wheel also cancels a pending restore): to the top, then down a little
  await scroller.hover()
  await expect.poll(() => scroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(1000)
  await page.mouse.wheel(0, -100000)
  await expect.poll(() => scroller.evaluate((el) => el.scrollTop)).toBe(0)
  await page.mouse.wheel(0, 400)
  await expect.poll(() => scroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(100)
  const kept = await scroller.evaluate((el) => el.scrollTop)
  await tab(page, 'Groceries').click()
  await expect.poll(() => scroller.evaluate((el) => el.scrollTop)).toBeLessThan(kept)
  await tab(page, 'Bread notes').click()
  await expect.poll(async () => Math.abs((await scroller.evaluate((el) => el.scrollTop)) - kept)).toBeLessThanOrEqual(2)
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
  // one tab left: the row is only Add tab, and focus stays in it
  await expect(tablist(page)).toHaveCount(0)
  await expect(addTab(page)).toBeFocused()
})

test('the tab label follows the title as it is typed', async ({ page }) => {
  // two tabs, so the first one's tab shows
  await addTab(page).click()
  await tablist(page).getByRole('tab').first().click()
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
