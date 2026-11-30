// The design system page (src/gallery) reads the app's stylesheets through the CSSOM. These tests feed it plain
// objects of the CSSOM's shape: tokens.css itself for the variables, and hand-made rules for the rest.
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { tokensPath, tokensToCss } from '../../scripts/design-system.ts'
import { declaredValues, forcedStateCss, rootVariables, specimenCss, themeCss, type RuleLike, type SheetLike } from '../../src/gallery/live-css.ts'

const style = (selectorText: string, decls: Record<string, string>): RuleLike => {
  const names = Object.keys(decls)
  return {
    selectorText,
    style: {
      length: names.length,
      item: (i: number) => names[i]!,
      getPropertyValue: (p: string) => decls[p] ?? '',
      cssText: names.map((n) => `${n}: ${decls[n]};`).join(' '),
    },
  }
}
const media = (conditionText: string, rules: RuleLike[]): RuleLike => ({ conditionText, cssRules: rules, media: {} })
const sheet = (...rules: RuleLike[]): SheetLike => ({ cssRules: rules })

/** tokens.css (generated from tokens.json) as the CSSOM would give it: one :root rule, one dark media block. */
function tokensSheet(): SheetLike {
  const css = tokensToCss(JSON.parse(readFileSync(tokensPath(), 'utf8')))
  const [light = '', dark = ''] = css.split('@media (prefers-color-scheme: dark)')
  const decls = (text: string) => Object.fromEntries([...text.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]))
  return sheet(style(':root', decls(light)), media('(prefers-color-scheme: dark)', [style(':root', decls(dark))]))
}

test('every colour token gets a swatch class, with its light and dark values', () => {
  const vars = rootVariables([tokensSheet()])
  const colours = vars.filter((v) => v.name.startsWith('--c-'))
  expect(colours.length).toBeGreaterThan(40)
  const css = specimenCss(vars)
  for (const v of colours) expect(css).toContain(`.ds-bg-${v.name.slice(2)} { background: var(${v.name}); }`)
  const window = vars.find((v) => v.name === '--c-bg-window')!
  expect(window).toEqual({ name: '--c-bg-window', light: '#F1E2D5', dark: '#11171D' })
  expect(vars.find((v) => v.name === '--space-16')).toEqual({ name: '--space-16', light: '16px', dark: null })
})

test('every type style gets a specimen class with its size, line, weight and tracking', () => {
  const css = specimenCss(rootVariables([tokensSheet()]))
  expect(css).toContain('.ds-type-note-title { font-size: var(--type-note-title-size); line-height: var(--type-note-title-line); font-weight: var(--type-note-title-weight); letter-spacing: var(--type-note-title-tracking); }')
  expect(css).toContain('.ds-type-code-block { font-size: var(--type-code-block-size); line-height: var(--type-code-block-line); }')
})

test('the theme rules pin either mode on any box, colours only', () => {
  const css = themeCss(rootVariables([tokensSheet()]))
  const [light = '', dark = ''] = css.split('\n')
  expect(light).toMatch(/^\[data-ds-theme="light"\] \{ color-scheme: light; /)
  expect(light).toContain('--c-bg-window: #F1E2D5;')
  expect(dark).toContain('--c-bg-window: #11171D;')
  expect(css).not.toContain('--space-16')
})

test(':hover and :focus-visible rules become attribute rules, inside their media conditions', () => {
  const css = forcedStateCss([
    sheet(
      style('.button:hover:not(:disabled)', { background: 'var(--c-line-hairline)' }),
      style('.plain', { color: 'red' }),
      style(':focus-visible', { outline: '2px solid var(--c-accent)' }),
      media('(hover: hover)', [style('.demo-link:hover .demo-link-arrow, .demo-link:focus-visible .demo-link-arrow', { transform: 'translateX(4px)' })]),
    ),
  ])
  const rules = css.split('\n')
  expect(rules).toEqual([
    '.button[data-ds-state~="hover"]:not(:disabled) { background: var(--c-line-hairline); }',
    '[data-ds-state~="focus"] { outline: 2px solid var(--c-accent); }',
    '@media (hover: hover) { .demo-link[data-ds-state~="hover"] .demo-link-arrow, .demo-link[data-ds-state~="focus"] .demo-link-arrow { transform: translateX(4px); } }',
  ])
})

test('shadows, blur, motion and stacking are listed once per value, with every selector', () => {
  const list = declaredValues([
    sheet(
      style('.menu', { 'box-shadow': '0 16px 40px var(--c-scrim)', 'z-index': 'var(--z-menu)' }),
      style('.qa', { 'box-shadow': '0 16px 40px var(--c-scrim)' }),
      style('.flat', { 'box-shadow': 'none' }),
      media('(max-width: 999px)', [style('.library', { transition: 'transform 200ms ease-out' })]),
    ),
  ])
  expect(list).toEqual([
    { property: 'box-shadow', value: '0 16px 40px var(--c-scrim)', selectors: ['.menu', '.qa'] },
    { property: 'transition', value: 'transform 200ms ease-out', selectors: ['.library ((max-width: 999px))'] },
    { property: 'z-index', value: 'var(--z-menu)', selectors: ['.menu'] },
  ])
})
