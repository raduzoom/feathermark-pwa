// The main screen at a common laptop size (1024 x 768): the sidebar shows what it holds, and the note's head holds
// only More, at every width. The notebook path sits on the edited line.
import type { Page } from '@playwright/test'
import { test, expect } from './fixtures'

const library = (page: Page) => page.getByRole('navigation', { name: 'Library' })
const toolbar = (page: Page) => page.getByRole('toolbar', { name: 'Note' })

test('at 1024 x 768 the demo card is compact and every top-level notebook shows', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 })
  await page.goto('/')
  const link = (await library(page).getByRole('link', { name: 'Get FeatherMark' }).boundingBox())!
  const text = (await page.getByText("This is a demo. Notes here aren't saved.").boundingBox())!
  // two lines of sentence and the link's line under it (about 66 px), not a boxed card with a full-height button (~116)
  expect(link.y + link.height - text.y).toBeLessThanOrEqual(72)
  const scroll = await page.evaluate(() => {
    const s = document.querySelector('.library-scroll')!.getBoundingClientRect()
    return { top: s.top, bottom: s.bottom }
  })
  for (const name of ['Personal', 'Projects', 'Travel']) {
    const b = (await library(page).getByRole('button', { name, exact: true }).boundingBox())!
    expect(b.y + b.height).toBeLessThanOrEqual(scroll.bottom)
  }
})

for (const [width, height] of [[1024, 768], [1440, 900]] as const) {
  test(`the note head holds Pin and More, at ${width} x ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height })
    await page.goto('/')
    await expect(toolbar(page).getByRole('button')).toHaveCount(2)
    await expect(toolbar(page).getByRole('button', { name: 'Pin', exact: true })).toBeVisible()
    await toolbar(page).getByRole('button', { name: 'More', exact: true }).click()
    const items = page.getByRole('menu', { name: 'More' }).getByRole('menuitem').or(page.getByRole('menu', { name: 'More' }).getByRole('menuitemradio'))
    await expect(items).toHaveText(['Tags', 'Move', 'Preview', 'Markdown', 'Download .md', 'Move to Trash'])
    await expect(page.getByRole('menu', { name: 'More' }).getByRole('group', { name: 'View' }).getByRole('menuitemradio')).toHaveText(['Preview', 'Markdown'])
    await page.keyboard.press('Escape')

    await toolbar(page).getByRole('button', { name: 'More', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Move', exact: true }).click()
    await page.getByRole('menuitemradio', { name: 'Travel' }).click()
    await expect(page.getByText('Travel', { exact: true }).first()).toBeVisible()

    await toolbar(page).getByRole('button', { name: 'More', exact: true }).click()
    await page.getByRole('menuitem', { name: 'Tags', exact: true }).click()
    await page.getByRole('menuitemcheckbox', { name: 'ideas' }).click()
    await expect(page.getByRole('menuitemcheckbox', { name: 'ideas' })).toHaveAttribute('aria-checked', 'true')
  })
}

test('the notebook path sits on the edited line', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('option', { name: /^Lisbon, spring trip/ }).click()
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue('Lisbon, spring trip')
  // one element holds the path and the date, under the title; the head has no breadcrumb
  const edited = page.locator('p.edited')
  await expect(edited).toContainText('Travel')
  await expect(edited).toContainText('Edited')
  await expect(page.locator('.editor-head').getByText('Travel')).toHaveCount(0)
})
