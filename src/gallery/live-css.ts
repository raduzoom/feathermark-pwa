// Reads the app's own stylesheets, so the design system page shows what the app ships and never a copy:
// every custom property on :root (light, and dark from the prefers-color-scheme block), and every :hover and
// :focus-visible rule rewritten to an attribute, so a state can be shown without the pointer or the keyboard.
// Works on the CSSOM's shape only (no DOM), so the unit tests run in Node with plain objects.

export type StyleRuleLike = { selectorText: string; style: { length: number; item(i: number): string; getPropertyValue(p: string): string; cssText: string } }
export type GroupRuleLike = { conditionText: string; cssRules: ArrayLike<RuleLike> }
export type RuleLike = StyleRuleLike | GroupRuleLike | object
export type SheetLike = { cssRules: ArrayLike<RuleLike> }

export type Variable = { name: string; light: string; dark: string | null }

const isStyle = (r: RuleLike): r is StyleRuleLike => 'selectorText' in r && 'style' in r
const isGroup = (r: RuleLike): r is GroupRuleLike => 'conditionText' in r && 'cssRules' in r
const DARK = /prefers-color-scheme:\s*dark/

/** Every custom property set on `:root`, in source order; `dark` is its value in the dark block, if it has one. */
export function rootVariables(sheets: ArrayLike<SheetLike>): Variable[] {
  const found = new Map<string, Variable>()
  const read = (rules: ArrayLike<RuleLike>, dark: boolean) => {
    for (const rule of Array.from(rules)) {
      if (isGroup(rule)) read(rule.cssRules, dark || DARK.test(rule.conditionText))
      else if (isStyle(rule) && rule.selectorText.trim() === ':root') {
        for (let i = 0; i < rule.style.length; i++) {
          const name = rule.style.item(i)
          if (!name.startsWith('--')) continue
          const value = rule.style.getPropertyValue(name).trim()
          const v = found.get(name) ?? { name, light: '', dark: null }
          if (dark) v.dark = value
          else v.light = value
          found.set(name, v)
        }
      }
    }
  }
  for (const sheet of Array.from(sheets)) {
    let rules: ArrayLike<RuleLike>
    try {
      rules = sheet.cssRules
    } catch {
      continue // a stylesheet from another origin hides its rules; the app has none
    }
    read(rules, false)
  }
  return [...found.values()]
}

export const STATES = { hover: ':hover', focus: ':focus-visible' } as const
export type State = keyof typeof STATES

/** The :hover and :focus-visible rules again, each pseudo-class swapped for `[data-ds-state~="…"]`, inside the same
 *  @media or @supports conditions. Put `data-ds-state="hover focus"` on an element to show both at once. */
export function forcedStateCss(sheets: ArrayLike<SheetLike>): string {
  const out: string[] = []
  const walk = (rules: ArrayLike<RuleLike>, wrap: string[]) => {
    for (const rule of Array.from(rules)) {
      if (isGroup(rule)) {
        const at = 'media' in rule ? '@media' : '@supports'
        walk(rule.cssRules, [...wrap, `${at} ${rule.conditionText}`])
      } else if (isStyle(rule) && /:hover|:focus-visible/.test(rule.selectorText)) {
        const selector = rule.selectorText.replaceAll(STATES.hover, '[data-ds-state~="hover"]').replaceAll(STATES.focus, '[data-ds-state~="focus"]')
        let css = `${selector} { ${rule.style.cssText} }`
        for (const w of [...wrap].reverse()) css = `${w} { ${css} }`
        out.push(css)
      }
    }
  }
  for (const sheet of Array.from(sheets)) {
    try {
      walk(sheet.cssRules, [])
    } catch {
      continue
    }
  }
  return out.join('\n')
}

/** Rules that pin an element and everything in it to light or dark whatever the system says (`data-ds-theme="dark"`
 *  on `<html>` or on any box), so the two modes can sit side by side. Custom properties inherit, so a box redefining
 *  them repaints all it holds. */
export function themeCss(variables: Variable[]): string {
  const block = (mode: 'light' | 'dark') =>
    variables
      .filter((v) => v.dark !== null)
      .map((v) => `${v.name}: ${mode === 'dark' ? v.dark : v.light};`)
      .join(' ')
  return `[data-ds-theme="light"] { color-scheme: light; ${block('light')} }\n[data-ds-theme="dark"] { color-scheme: dark; ${block('dark')} }`
}

/** One class per variable, so a specimen can show it without a style attribute (the security policy refuses those):
 *  `.ds-bg--c-accent` paints the background, `.ds-w--space-16` sets the width, and so on. */
export function specimenCss(variables: Variable[]): string {
  const out: string[] = []
  for (const { name } of variables) {
    const cls = name.slice(2)
    if (name.startsWith('--c-') || name.startsWith('--icon-')) out.push(`.ds-bg-${cls} { background: var(${name}); }`, `.ds-fg-${cls} { color: var(${name}); }`)
    else if (/^--(space|layout|h)-/.test(name)) out.push(`.ds-w-${cls} { width: var(${name}); }`)
    else if (name.startsWith('--radius-')) out.push(`.ds-r-${cls} { border-radius: var(${name}); }`)
    else if (name.startsWith('--font-')) out.push(`.ds-font-${cls} { font-family: var(${name}); }`)
  }
  for (const v of variables) {
    const m = /^--type-(.+)-size$/.exec(v.name)
    if (!m) continue
    const base = `--type-${m[1]}`
    const has = (s: string) => variables.some((x) => x.name === `${base}-${s}`)
    out.push(
      `.ds-type-${m[1]} { font-size: var(${base}-size);` +
        (has('line') ? ` line-height: var(${base}-line);` : '') +
        (has('weight') ? ` font-weight: var(${base}-weight);` : '') +
        (has('tracking') ? ` letter-spacing: var(${base}-tracking);` : '') +
        ' }',
    )
  }
  return out.join('\n')
}

/** Declarations worth listing from the stylesheets themselves (not tokens yet): shadows, blur, motion, stacking. */
export const LISTED = ['box-shadow', 'backdrop-filter', 'filter', 'transition', 'z-index'] as const

export type Usage = { property: string; value: string; selectors: string[] }

/** Each distinct value of the LISTED properties, with the selectors that use it, media conditions noted. */
export function declaredValues(sheets: ArrayLike<SheetLike>): Usage[] {
  const map = new Map<string, Usage>()
  const walk = (rules: ArrayLike<RuleLike>, cond: string) => {
    for (const rule of Array.from(rules)) {
      if (isGroup(rule)) walk(rule.cssRules, rule.conditionText)
      else if (isStyle(rule)) {
        for (const property of LISTED) {
          const value = rule.style.getPropertyValue(property).trim()
          if (!value || value === 'none') continue
          const key = `${property}|${value}`
          const u = map.get(key) ?? { property, value, selectors: [] }
          u.selectors.push(cond ? `${rule.selectorText} (${cond})` : rule.selectorText)
          map.set(key, u)
        }
      }
    }
  }
  for (const sheet of Array.from(sheets)) {
    try {
      walk(sheet.cssRules, '')
    } catch {
      continue
    }
  }
  return [...map.values()].sort((a, b) => a.property.localeCompare(b.property) || a.value.localeCompare(b.value))
}
