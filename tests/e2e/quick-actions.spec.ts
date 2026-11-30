// Quick actions (Ctrl/⌘+K, or the app bar's search button): search all notes, filter by tag or run an action.
import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

const dialog = (page: Page) => page.getByRole('dialog', { name: 'Quick actions' })
const field = (page: Page) => dialog(page).getByRole('combobox', { name: 'Search all notes' })
const list = (page: Page) => page.getByRole('listbox', { name: 'Notes' })
const body = (page: Page) => page.getByRole('textbox', { name: 'Note' })

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
})

test('opens from the app bar button and from Ctrl/⌘+K, with the field focused', async ({ page }) => {
  await page.getByRole('button', { name: 'Search and quick actions' }).click()
  await expect(dialog(page)).toBeVisible()
  await expect(field(page)).toBeFocused()
  // empty, the field offers every tag as a filter, and no action
  await expect(dialog(page).getByRole('group', { name: 'Filter by tag' }).getByRole('option').first()).toBeVisible()
  await expect(dialog(page).getByRole('group', { name: 'This note' })).toHaveCount(0)
  await expect(dialog(page).getByRole('group', { name: 'Library' })).toHaveCount(0)
  await page.keyboard.type('n')
  await expect(dialog(page).getByRole('group', { name: 'This note' }).getByRole('option', { name: 'Pin note', exact: true })).toHaveCount(0)
  await expect(dialog(page).getByRole('group', { name: 'This note' }).getByRole('option', { name: 'Unpin note' })).toBeVisible()
  await expect(dialog(page).getByRole('group', { name: 'Library' }).getByRole('option', { name: 'New note', exact: true })).toHaveAttribute('aria-keyshortcuts', 'Alt+N')
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveCount(0)
  await page.keyboard.press('ControlOrMeta+k')
  await expect(field(page)).toBeFocused()
})

test('Escape closes, clears the search and returns focus to what had it', async ({ page }) => {
  const row = list(page).getByRole('option', { name: /^Groceries/ })
  await row.click()
  await row.focus()
  await page.keyboard.press('ControlOrMeta+k')
  await page.keyboard.type('flour')
  await expect(list(page).getByRole('option')).toHaveCount(2)
  await page.keyboard.press('Escape')
  await expect(dialog(page)).toHaveCount(0)
  await expect(row).toBeFocused()
  await expect(list(page).getByRole('option')).toHaveCount(7)
})

test('typing finds a note, and Return opens it', async ({ page }) => {
  await page.keyboard.press('ControlOrMeta+k')
  await page.keyboard.type('tram')
  const notes = dialog(page).getByRole('group', { name: 'Notes' })
  await expect(notes.getByRole('option', { name: 'Lisbon, spring trip' })).toBeVisible()
  // no action is named like it, so the note is the first choice
  await expect(dialog(page).getByRole('group', { name: 'Library' })).toHaveCount(0)
  await expect(field(page)).toHaveAttribute('aria-activedescendant', (await notes.getByRole('option').first().getAttribute('id'))!)
  await page.keyboard.press('Enter')
  await expect(dialog(page)).toHaveCount(0)
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue('Lisbon, spring trip')
  // the list keeps showing the search
  await expect(page.getByRole('heading', { level: 2, name: 'Search' })).toBeVisible()
})

test('arrows move through the choices and wrap; "New note" makes a note', async ({ page }) => {
  await page.keyboard.press('ControlOrMeta+k')
  const options = dialog(page).getByRole('option')
  const active = async () => field(page).getAttribute('aria-activedescendant')
  const first = await options.first().getAttribute('id')
  await page.keyboard.press('ArrowUp')
  expect(await active()).toBe(await options.last().getAttribute('id'))
  await page.keyboard.press('ArrowDown')
  expect(await active()).toBe(first)
  await page.keyboard.type('new note')
  await expect(dialog(page).getByRole('option', { name: 'New note', exact: true })).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(dialog(page)).toHaveCount(0)
  await expect(list(page).getByRole('option')).toHaveCount(8)
  await expect(page.getByRole('textbox', { name: 'Title' })).toBeFocused()
})

test('Pin note and Move to Trash act on the open note', async ({ page }) => {
  await list(page).getByRole('option', { name: /^Bread notes/ }).click()
  await page.keyboard.press('ControlOrMeta+k')
  await page.keyboard.type('pin')
  await dialog(page).getByRole('option', { name: 'Pin note' }).click()
  await expect(dialog(page)).toHaveCount(0)
  await page.getByRole('toolbar', { name: 'Note' }).getByRole('button', { name: 'More', exact: true }).click()
  await expect(page.getByRole('menuitem', { name: 'Unpin', exact: true })).toBeVisible()
  await page.keyboard.press('Escape')
  // the words that named the action don't stay behind as a search
  await expect(page.getByRole('heading', { level: 2, name: 'Search' })).toHaveCount(0)
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue('Bread notes')
  await page.keyboard.press('ControlOrMeta+k')
  await page.keyboard.type('trash')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('status')).toContainText('“Bread notes” moved to the Trash.')
})

test('with the caret in the note body, Ctrl/⌘+K makes a link and does not open quick actions', async ({ page }) => {
  await list(page).getByRole('option', { name: /^Groceries/ }).click()
  await body(page).click()
  await page.keyboard.press('ControlOrMeta+k')
  await expect(dialog(page)).toHaveCount(0)
  await expect(body(page)).toBeFocused()
})

test('"Add a tag" and "Move to a notebook" open the Tags and Move menus under More; "Go to Recent" shows Recent', async ({ page }) => {
  await page.keyboard.press('ControlOrMeta+k')
  await page.keyboard.type('add a tag')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('menu', { name: 'Tags' })).toBeVisible()
  await expect(page.getByRole('menu', { name: 'Tags' }).getByRole('menuitemcheckbox').first()).toBeFocused()
  await page.keyboard.press('Escape')
  await page.keyboard.press('ControlOrMeta+k')
  await page.keyboard.type('move to a')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('menu', { name: 'Move' })).toBeVisible()
  await expect(page.getByRole('menu', { name: 'Move' }).getByRole('menuitemradio').first()).toBeFocused()
  await page.keyboard.press('Escape')
  await page.keyboard.press('ControlOrMeta+k')
  await page.keyboard.type('recent')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 2, name: 'Recent' })).toBeVisible()
})

test('"#" offers tags as filters: picked, a tag is a chip and the search keeps only its notes', async ({ page }) => {
  await page.keyboard.press('ControlOrMeta+k')
  await page.keyboard.type('#rea')
  const filters = dialog(page).getByRole('group', { name: 'Filter by tag' })
  await expect(filters.getByRole('option')).toHaveText(['#reading'])
  await expect(dialog(page).getByRole('group', { name: 'Library' })).toHaveCount(0)
  await page.keyboard.press('Enter')
  // picking a filter keeps quick actions open, with the chip in the field and the "#rea" gone
  await expect(dialog(page).getByRole('button', { name: 'Remove filter #reading' })).toBeVisible()
  await expect(field(page)).toHaveValue('')
  await expect(field(page)).toBeFocused()
  await expect(dialog(page).getByRole('group', { name: 'Go to' }).getByRole('option')).toHaveText(['#reading'])
  await page.keyboard.type('the')
  await expect(dialog(page).getByRole('group', { name: 'Notes' }).getByRole('option')).toHaveText(['Reading list 2027'])
  await page.keyboard.press('Enter')
  await expect(dialog(page)).toHaveCount(0)
  await expect(list(page).getByRole('option')).toHaveCount(1)
  await expect(page.getByText('Only in #reading')).toBeVisible()
  await page.getByRole('button', { name: 'Search all notes' }).click()
  await expect(list(page).getByRole('option')).not.toHaveCount(1)
})

test('an empty field lists every tag; picking one makes it a chip and leaves the others out', async ({ page }) => {
  await page.keyboard.press('ControlOrMeta+k')
  const filters = dialog(page).getByRole('group', { name: 'Filter by tag' })
  const all = await filters.getByRole('option').allTextContents()
  expect(all).toContain('#reading')
  await filters.getByRole('option', { name: '#reading' }).click()
  await expect(dialog(page).getByRole('button', { name: 'Remove filter #reading' })).toBeVisible()
  await expect(field(page)).toBeFocused()
  await expect(filters).toHaveCount(0)
  await expect(dialog(page).getByRole('group', { name: 'Go to' }).getByRole('option')).toHaveText(['#reading'])
  // with the chip gone, the field is empty again and lists every tag
  await page.keyboard.press('Backspace')
  await expect(filters.getByRole('option')).toHaveText(all)
})

test('a typed "#tag " becomes a chip, and Backspace in an empty field removes it', async ({ page }) => {
  await page.keyboard.press('ControlOrMeta+k')
  await page.keyboard.type('#Reading the')
  await expect(dialog(page).getByRole('button', { name: 'Remove filter #reading' })).toBeVisible()
  await expect(field(page)).toHaveValue('the')
  await expect(dialog(page).getByRole('group', { name: 'Notes' }).getByRole('option')).toHaveText(['Reading list 2027'])
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Backspace')
  await page.keyboard.press('Backspace')
  await expect(dialog(page).getByRole('button', { name: 'Remove filter #reading' })).toBeVisible()
  await page.keyboard.press('Backspace')
  await expect(dialog(page).getByRole('button', { name: /^Remove filter/ })).toHaveCount(0)
})

test('words find tags and notebooks to go to', async ({ page }) => {
  await page.keyboard.press('ControlOrMeta+k')
  await page.keyboard.type('trav')
  const places = dialog(page).getByRole('group', { name: 'Go to' })
  await expect(places.getByRole('option')).toHaveText(['Travel'])
  await places.getByRole('option', { name: 'Travel' }).click()
  await expect(dialog(page)).toHaveCount(0)
  await expect(page.getByRole('heading', { level: 2, name: 'Travel' })).toBeVisible()
  await page.keyboard.press('ControlOrMeta+k')
  await page.keyboard.type('hard')
  await expect(places.getByRole('option')).toHaveText(['#hardware'])
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 2, name: '#hardware' })).toBeVisible()
})

test('tab actions appear with two or more tabs', async ({ page }) => {
  await page.getByRole('option', { name: /^Groceries/ }).click()
  const group = () => dialog(page).getByRole('group', { name: 'This note' })
  await page.keyboard.press('ControlOrMeta+k')
  await page.keyboard.type('tab')
  await expect(group().getByRole('option', { name: 'Next tab' })).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'New tab', exact: true }).click()
  await page.keyboard.press('ControlOrMeta+k')
  await page.keyboard.type('tab')
  for (const name of ['Next tab', 'Previous tab', 'Close tab']) await expect(group().getByRole('option', { name })).toBeVisible()
  await group().getByRole('option', { name: 'Next tab' }).click()
  await expect(page.getByRole('tablist', { name: 'Open notes' }).getByRole('tab', { name: 'New tab', exact: true })).toHaveAttribute('aria-selected', 'false')
})

// Typing in quick actions searches, and a search that hides the active tab's note puts a hit (or nothing) in that tab.
// Running an action puts the note quick actions opened on back first.
const tablist = (page: Page) => page.getByRole('tablist', { name: 'Open notes' })
const tabNamed = (page: Page, name: string) => tablist(page).getByRole('tab', { name, exact: true })

async function groceriesActiveBesideBread(page: Page) {
  await list(page).getByRole('option', { name: /^Groceries/ }).click()
  await list(page).getByRole('option', { name: /^Bread notes/ }).click({ modifiers: ['ControlOrMeta'] })
  await tabNamed(page, 'Groceries').click()
  await expect(tabNamed(page, 'Groceries')).toHaveAttribute('aria-selected', 'true')
}

test('Next tab leaves the tab it was run from holding its note', async ({ page }) => {
  await groceriesActiveBesideBread(page)
  await page.keyboard.press('ControlOrMeta+k')
  await page.keyboard.type('next tab')
  await dialog(page).getByRole('option', { name: 'Next tab' }).click()
  await expect(dialog(page)).toHaveCount(0)
  await expect(tabNamed(page, 'Bread notes')).toHaveAttribute('aria-selected', 'true')
  await expect(tabNamed(page, 'Groceries')).toHaveAttribute('aria-selected', 'false')
  await expect(tablist(page).getByRole('tab')).toHaveCount(2)
})

test('Previous tab leaves the tab it was run from holding its note', async ({ page }) => {
  await groceriesActiveBesideBread(page)
  await page.keyboard.press('ControlOrMeta+k')
  await page.keyboard.type('previous tab')
  await dialog(page).getByRole('option', { name: 'Previous tab' }).click()
  await expect(tabNamed(page, 'Bread notes')).toHaveAttribute('aria-selected', 'true')
  await expect(tabNamed(page, 'Groceries')).toHaveAttribute('aria-selected', 'false')
})

test('picking a note another tab holds switches to that tab and leaves the first one holding its note', async ({ page }) => {
  await groceriesActiveBesideBread(page)
  await page.keyboard.press('ControlOrMeta+k')
  await page.keyboard.type('Bread notes')
  await dialog(page).getByRole('group', { name: 'Notes' }).getByRole('option', { name: 'Bread notes' }).click()
  await expect(tablist(page).getByRole('tab')).toHaveCount(2)
  await expect(tabNamed(page, 'Bread notes')).toHaveAttribute('aria-selected', 'true')
  await expect(tabNamed(page, 'Groceries')).toHaveAttribute('aria-selected', 'false')
})
