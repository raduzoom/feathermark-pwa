// The published demo, checked from outside: FEATHER_LIVE_URL=https://pwa.feathermark.app pnpm e2e:live
// It runs the same leak fixture as every browser test: no policy violation, no request to another host,
// nothing stored. Read-only: it only uses the demo, which keeps nothing.
import { readFileSync } from 'node:fs'
import { contentSecurityPolicy } from '../../scripts/policy.ts'
import { test, expect } from '../e2e/fixtures'
import { noteMore } from '../e2e/support/note-more'

test('the live demo loads, sends the policy, edits and downloads, and leaks nothing', async ({ page }) => {
  const response = await page.goto('/')
  expect(response!.status()).toBe(200)
  expect(response!.headers()['content-security-policy']).toBe(contentSecurityPolicy())
  await expect(page.getByText("This is a demo. Notes here aren't saved.")).toBeVisible()
  await page.keyboard.press('Alt+n')
  await page.keyboard.type('Live check')
  await page.keyboard.press('Enter')
  await page.keyboard.type('word')
  await page.keyboard.press('Shift+Home')
  await page.keyboard.press('ControlOrMeta+b')
  const [download] = await Promise.all([page.waitForEvent('download'), (await noteMore(page, 'Download .md')).click()])
  expect(readFileSync((await download.path())!, 'utf8').endsWith('\n---\n\n**word**')).toBe(true)
})

test('a hashed asset revalidates, and a missing one is never cached as the page', async ({ page, request }) => {
  await page.goto('/')
  const script = await page.locator('script[src^="/assets/"]').first().getAttribute('src')
  const r = await request.get(script!)
  expect(r.headers()['content-type']).toContain('javascript')
  expect(r.headers()['cache-control']).toBe('public, max-age=0, must-revalidate')
  const again = await request.get(script!, { headers: { 'If-None-Match': r.headers()['etag']! } })
  expect(again.status()).toBe(304)
  // what a new file gets in the moments before the edge has it: the fallback page, which must not stick
  const missing = await request.get(`/assets/missing-${Date.now()}.js`)
  expect(missing.headers()['content-type']).toContain('text/html')
  expect(missing.headers()['cache-control']).toBe('public, max-age=0, must-revalidate')
})
