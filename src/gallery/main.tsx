// The design system page (/design-system/, local only: `pnpm gallery`). It loads the app's own stylesheets and
// components and reads every value from them, so it can't drift from the app. The rules it shows are written in
// ../universal/design/DESIGN.md.
import type { ComponentChildren } from 'preact'
import { render } from 'preact'
import { signal } from '@preact/signals'
import { useRef } from 'preact/hooks'
import { compositeOver, contrastRatio } from '../../scripts/contrast.ts'
import { systemClock } from '../core/clock.ts'
import { Library } from '../core/library/library.ts'
import { seedSampleLibrary } from '../core/library/sample.ts'
import { createAppModel } from '../model/app-model.ts'
import '../ui/tokens.css'
import '../ui/base.css'
import '../ui/shell.css'
import '../ui/library.css'
import '../ui/list.css'
import '../ui/editor.css'
import '../ui/controls.css'
import '../ui/account/account.css'
import './gallery.css'
import { EditorPane } from '../ui/EditorPane.tsx'
import { DotsIcon, Icon } from '../ui/icons.tsx'
import { LibraryPanel } from '../ui/LibraryPanel.tsx'
import { Logo } from '../ui/Logo.tsx'
import { Tabs } from '../ui/Tabs.tsx'
import { MenuList, type MenuItem } from '../ui/Menu.tsx'
import { NoteList } from '../ui/NoteList.tsx'
import { declaredValues, forcedStateCss, rootVariables, specimenCss, themeCss, type Variable } from './live-css.ts'

// Read the stylesheets once they're in, then add the page's own rules as a constructed sheet (the policy allows
// those, and refuses <style> tags and style attributes).
const variables = rootVariables(document.styleSheets)
const declared = declaredValues(document.styleSheets)
const extra = new CSSStyleSheet()
extra.replaceSync([forcedStateCss(document.styleSheets), themeCss(variables), specimenCss(variables)].join('\n'))
document.adoptedStyleSheets = [...document.adoptedStyleSheets, extra]

const value = (name: string, mode: 'light' | 'dark') => {
  const v = variables.find((x) => x.name === name)
  return v ? (mode === 'dark' ? (v.dark ?? v.light) : v.light) : ''
}

type Theme = 'system' | 'light' | 'dark'
const theme = signal<Theme>('system')
const setTheme = (t: Theme) => {
  theme.value = t
  if (t === 'system') delete document.documentElement.dataset.dsTheme
  else document.documentElement.dataset.dsTheme = t
}

function Section({ id, title, children, note }: { id: string; title: string; note?: ComponentChildren; children: ComponentChildren }) {
  return (
    <section id={id} class="ds-section" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`} class="ds-h2">
        {title}
      </h2>
      {note && <p class="ds-note">{note}</p>}
      {children}
    </section>
  )
}

/** The same content in a light and a dark pane, side by side. */
function BothModes({ children }: { children: (mode: 'light' | 'dark') => ComponentChildren }) {
  return (
    <div class="ds-modes">
      {(['light', 'dark'] as const).map((mode) => (
        <div key={mode} class="ds-pane" data-ds-theme={mode}>
          <p class="ds-pane-label">{mode === 'light' ? 'Light' : 'Dark'}</p>
          {children(mode)}
        </div>
      ))}
    </div>
  )
}

// ---- Colour

const GROUPS: Array<[string, RegExp]> = [
  ['Window', /^--c-bg-/],
  ['Glass', /^--c-glass-/],
  ['Surfaces and lines', /^--c-(surface|scrim|line)/],
  ['Text', /^--c-text-/],
  ['Accent', /^--c-accent/],
  ['Action', /^--c-action-/],
  ['Warning and danger', /^--c-(warning|danger)-/],
  ['Markdown and search', /^--c-(md|search)-/],
  ['Notebooks', /^--c-notebook-/],
  ['App icon', /^--icon-/],
]

function Swatch({ v }: { v: Variable }) {
  const cls = `ds-bg-${v.name.slice(2)}`
  return (
    <div class="ds-swatch">
      <div class="ds-chips" aria-hidden="true">
        <span class="ds-chip-wrap" data-ds-theme="light">
          <span class={`ds-chip ${cls}`} />
        </span>
        <span class="ds-chip-wrap" data-ds-theme="dark">
          <span class={`ds-chip ${cls}`} />
        </span>
      </div>
      <code class="ds-name">{v.name}</code>
      <span class="ds-values">
        {v.light}
        {v.dark !== null && v.dark !== v.light && <> · {v.dark}</>}
      </span>
    </div>
  )
}

function Colours() {
  return (
    <Section id="colour" title="Colour" note="Each chip shows light on the left, dark on the right. Translucent colours are shown over that mode's window colour.">
      {GROUPS.map(([label, re]) => {
        const list = variables.filter((v) => re.test(v.name))
        return list.length === 0 ? null : (
          <div key={label} class="ds-group">
            <h3 class="ds-h3">{label}</h3>
            <div class="ds-swatches">
              {list.map((v) => (
                <Swatch key={v.name} v={v} />
              ))}
            </div>
          </div>
        )
      })}
    </Section>
  )
}

// ---- Contrast: text over the sheet at its worst points (over the window, over each glow), as the unit tests check

const TEXT = ['--c-text-primary', '--c-text-body', '--c-text-secondary', '--c-text-placeholder', '--c-accent', '--c-accent-tint-on-tint', '--c-warning-text', '--c-danger-text']

function Contrast() {
  const rows = TEXT.filter((t) => value(t, 'light')).map((t) => {
    const worst = (['light', 'dark'] as const).map((mode) => {
      const under = ['--c-bg-window', '--c-bg-glow-mint', '--c-bg-glow-peach'].map((n) => value(n, mode))
      const surfaces = under.map((u) => compositeOver(value('--c-glass-sidebar', mode), u))
      return Math.min(...surfaces.map((s) => contrastRatio(value(t, mode), s)))
    })
    return { t, worst }
  })
  return (
    <Section id="contrast" title="Contrast" note={<>The lowest ratio of each text colour over the glass sheet, wherever it sits (window, mint glow, peach glow). Body text needs 4.5:1; <code>text.placeholder</code> is for large text only (3:1).</>}>
      <table class="ds-table">
        <thead>
          <tr>
            <th>Token</th>
            <th>Light</th>
            <th>Dark</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ t, worst }) => (
            <tr key={t}>
              <td>
                <code>{t}</code>
              </td>
              {worst.map((r, i) => {
                const min = t === '--c-text-placeholder' ? 3 : 4.5
                return (
                  <td key={i} data-pass={r >= min ? 'true' : 'false'}>
                    {r.toFixed(2)}:1 {r >= min ? '✓' : '✗'}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  )
}

// ---- Type

const serif = /^(note-title|panel-title|md-h|body)/
const mono = /^(code|md-marker|recovery-key)/

function Type() {
  const names = variables.map((v) => /^--type-(.+)-size$/.exec(v.name)?.[1]).filter((n): n is string => Boolean(n))
  return (
    <Section id="type" title="Type" note="Serif for what people read and write, sans for what they operate, mono for code and Markdown markers.">
      <div class="ds-type-list">
        {names.map((n) => {
          const family = mono.test(n) ? 'mono' : serif.test(n) ? 'serif' : 'sans'
          const line = value(`--type-${n}-line`, 'light')
          return (
            <div key={n} class="ds-type-row">
              <div class="ds-type-meta">
                <code>type.{n}</code>
                <span>
                  {value(`--type-${n}-size`, 'light')}
                  {line && ` / ${line}`}
                  {value(`--type-${n}-weight`, 'light') && ` / ${value(`--type-${n}-weight`, 'light')}`} · {family}
                </span>
              </div>
              <p class={`ds-type-sample ds-font--font-${family} ds-type-${n}`}>Keep the scope small enough to ship</p>
            </div>
          )
        })}
      </div>
    </Section>
  )
}

// ---- Space, sizes, radii

function Bars({ prefix }: { prefix: RegExp }) {
  const list = variables.filter((v) => prefix.test(v.name) && parseFloat(v.light) <= 720)
  return (
    <div class="ds-bars">
      {list.map((v) => (
        <div key={v.name} class="ds-bar-row">
          <code class="ds-name">{v.name}</code>
          <span class="ds-values">{v.light}</span>
          <span class={`ds-bar ds-w-${v.name.slice(2)}`} />
        </div>
      ))}
    </div>
  )
}

function Space() {
  const radii = variables.filter((v) => v.name.startsWith('--radius-'))
  return (
    <Section id="space" title="Space, sizes and radii" note="The 8 pt grid. Controls are 40 px on the web from 640 px; below 640 px every target is at least 44 px.">
      <h3 class="ds-h3">Spacing</h3>
      <Bars prefix={/^--space-/} />
      <h3 class="ds-h3">Control heights</h3>
      <Bars prefix={/^--h-/} />
      <h3 class="ds-h3">Radii</h3>
      <div class="ds-radii">
        {radii.map((v) => (
          <div key={v.name} class="ds-radius">
            <span class={`ds-radius-box ds-r-${v.name.slice(2)}`} />
            <code class="ds-name">{v.name}</code>
            <span class="ds-values">{v.light}</span>
          </div>
        ))}
      </div>
      <h3 class="ds-h3">Web layout sizes</h3>
      <Bars prefix={/^--layout-/} />
    </Section>
  )
}

// ---- Values that live in the stylesheets, not in tokens.json

function Declared() {
  return (
    <Section id="declared" title="Shadows, blur, motion and stacking" note="Read from the app's stylesheets: every distinct value and where it is used. None of these is in tokens.json yet.">
      <table class="ds-table">
        <thead>
          <tr>
            <th>Property</th>
            <th>Value</th>
            <th>Used by</th>
          </tr>
        </thead>
        <tbody>
          {declared.map((d) => (
            <tr key={d.property + d.value}>
              <td>
                <code>{d.property}</code>
              </td>
              <td>
                <code>{d.value}</code>
              </td>
              <td class="ds-selectors">{d.selectors.join(', ')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  )
}

// ---- Components and their states

const STATES: Array<[string, string | undefined, boolean]> = [
  ['Default', undefined, false],
  ['Hover', 'hover', false],
  ['Focus', 'focus', false],
  ['Disabled', undefined, true],
]

function Buttons() {
  const kinds: Array<[string, string]> = [
    ['Button', 'button'],
    ['Primary', 'button button-primary'],
    ['Danger', 'button button-danger'],
    ['Danger, outlined', 'button button-danger-outline'],
    ['New note', 'new-note'],
    ['Toolbar tool', 'tool'],
    ['Link', 'link-button'],
  ]
  return (
    <BothModes>
      {() => (
        <table class="ds-matrix">
          <thead>
            <tr>
              <th />
              {STATES.map(([s]) => (
                <th key={s}>{s}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {kinds.map(([label, cls]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                {STATES.map(([s, state, disabled]) => (
                  <td key={s}>
                    <button type="button" class={cls} data-ds-state={state} disabled={disabled} tabIndex={-1}>
                      {cls === 'tool' && <Icon name="tag" />}
                      {label === 'Toolbar tool' ? 'Tags' : label}
                    </button>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </BothModes>
  )
}

function Toolbar() {
  return (
    <BothModes>
      {() => (
        <div class="ds-row">
          <div role="toolbar" aria-label="Note (specimen)" class="toolbar">
            <button type="button" class="tool" aria-haspopup="menu" aria-expanded="false" tabIndex={-1}>
              More
              <DotsIcon />
            </button>
          </div>
          <button type="button" class="search-button" tabIndex={-1}>
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" class="search-icon">
              <circle cx="7" cy="7" r="4.5" />
              <path d="m10.5 10.5 3 3" />
            </svg>
            <kbd>⌘K</kbd>
          </button>
          <Logo size={28} />
        </div>
      )}
    </BothModes>
  )
}

const MENU: MenuItem[] = [
  { label: 'hardware', kind: 'checkbox', checked: true },
  { label: 'ideas', kind: 'checkbox', checked: false },
  'separator',
  { label: 'No notebook', kind: 'radio', checked: false },
  { label: 'Work', kind: 'radio', checked: true, depth: 1 },
  'separator',
  { group: 'View', items: [{ label: 'Preview', kind: 'radio', checked: true }, { label: 'Markdown', kind: 'radio', checked: false }] },
  'separator',
  { label: 'Download .md', icon: <Icon name="download" />, disabled: true },
  { label: 'Move to Trash', icon: <Icon name="trash" />, danger: true },
]

function Menus() {
  const ref = useRef<HTMLDivElement>(null)
  return (
    <BothModes>
      {() => (
        <div class="ds-static">
          <MenuList menuRef={ref} label="Menu (specimen)" items={MENU} onClose={() => undefined} />
        </div>
      )}
    </BothModes>
  )
}

function Surfaces() {
  return (
    <BothModes>
      {() => (
        <div class="ds-static ds-stack">
          <div class="dialog" role="group" aria-label="Dialog (specimen)">
            <h3 class="dialog-title">Move to Trash?</h3>
            <p class="dialog-message">“Groceries” stays in Trash for 30 days.</p>
            <div class="dialog-actions">
              <button type="button" class="button" tabIndex={-1}>
                Cancel
              </button>
              <button type="button" class="button button-primary" tabIndex={-1}>
                Move to Trash
              </button>
            </div>
          </div>
          <div class="toast" data-shown="true">
            <span>Moved to Trash.</span>
            <button type="button" class="toast-action" tabIndex={-1}>
              Undo
            </button>
          </div>
        </div>
      )}
    </BothModes>
  )
}

/** A model with its own library, holding the tabs a specimen shows: the notes by title, "" for an empty tab, "!" + text for a long title. */
function tabsModel(titles: string[], active: number) {
  const library = new Library(systemClock)
  seedSampleLibrary(library, systemClock)
  const m = createAppModel(library)
  const ids = titles.map((t) => (t === '' ? null : library.createNote({ title: t, body: 'Specimen.' }).id))
  m.selectNote(ids[0] ?? null)
  for (const id of ids.slice(1)) id === null ? m.newTab() : m.openInNewTab(id)
  m.activateTab(m.tabs.value[active]!.key)
  return m
}
const TABS_SPECIMENS: { label: string; model: ReturnType<typeof tabsModel> }[] = [
  { label: 'One tab (only Add tab)', model: tabsModel(['Lisbon, spring trip'], 0) },
  { label: 'Three tabs, the second active', model: tabsModel(['Lisbon, spring trip', 'Packing list', 'Groceries'], 1) },
  { label: 'An empty tab', model: tabsModel(['Packing list', ''], 1) },
  { label: 'A long title', model: tabsModel(['A very long title that cannot fit in one tab and ends in an ellipsis', 'Groceries'], 0) },
]

function TabRows() {
  return (
    <BothModes>
      {() => (
        <div class="ds-col">
          {TABS_SPECIMENS.map((s) => (
            <div key={s.label}>
              <p class="ds-pane-label">{s.label}</p>
              <Tabs model={s.model} />
            </div>
          ))}
        </div>
      )}
    </BothModes>
  )
}

function Components() {
  return (
    <Section id="components" title="Components and states" note="The app's own classes and components. Hover and focus are the app's real :hover and :focus-visible rules, applied without the pointer.">
      <h3 class="ds-h3">Buttons</h3>
      <Buttons />
      <h3 class="ds-h3">Toolbar (More), search button, logo</h3>
      <Toolbar />
      <h3 class="ds-h3">Tab row</h3>
      <TabRows />
      <h3 class="ds-h3">Menu</h3>
      <Menus />
      <h3 class="ds-h3">Dialog and toast</h3>
      <Surfaces />
    </Section>
  )
}

// ---- The real notes screen, with the demo's sample notes

const model = (() => {
  const library = new Library(systemClock)
  seedSampleLibrary(library, systemClock)
  return createAppModel(library)
})()

function Screen() {
  return (
    <Section
      id="screen"
      title="Notes screen"
      note={
        <>
          The app's library, note list and editor on the demo's sample notes, in the page's mode. It is live: click a note,
          pin it, switch to Markdown. For the layouts at each width, open <a href="/">the app</a> and resize the window
          (1000 px and wider, 640 to 999 px, under 640 px).
        </>
      }
    >
      <div class="ds-screen">
        <nav aria-label="Library (specimen)" class="ds-library">
          <LibraryPanel model={model} rail={false} onToggleRail={() => undefined} onNavigate={() => undefined} />
        </nav>
        <div class="panel sheet">
          <section aria-label="Notes (specimen)" class="notes">
            <NoteList model={model} onOpen={() => undefined} onEnter={() => undefined} />
          </section>
          <div class="editor">
            <EditorPane model={model} onBack={() => undefined} />
          </div>
        </div>
      </div>
    </Section>
  )
}

const TOC: Array<[string, string]> = [
  ['colour', 'Colour'],
  ['contrast', 'Contrast'],
  ['type', 'Type'],
  ['space', 'Space'],
  ['declared', 'Shadows and motion'],
  ['components', 'Components'],
  ['screen', 'Notes screen'],
]

function Page() {
  return (
    <div class="ds-page">
      <div class="glow glow-mint" aria-hidden="true" />
      <div class="glow glow-peach" aria-hidden="true" />
      <header class="ds-header">
        <h1 class="ds-h1">
          <Logo size={28} /> FeatherMark design system
        </h1>
        <p class="ds-note">
          Read live from the web app's stylesheets and components. The rules are in <code>universal/design/DESIGN.md</code>; the values in{' '}
          <code>universal/design/tokens.json</code>.
        </p>
        <div class="ds-controls">
          <div role="group" aria-label="Mode" class="segment">
            {(['system', 'light', 'dark'] as const).map((t) => (
              <button key={t} type="button" class="segment-option" aria-pressed={theme.value === t} onClick={() => setTheme(t)}>
                {t === 'system' ? 'System' : t === 'light' ? 'Light' : 'Dark'}
              </button>
            ))}
          </div>
          <nav aria-label="Sections" class="ds-toc">
            {TOC.map(([id, label]) => (
              <a key={id} href={`#${id}`}>
                {label}
              </a>
            ))}
          </nav>
        </div>
      </header>
      <main class="ds-main">
        <Colours />
        <Contrast />
        <Type />
        <Space />
        <Declared />
        <Components />
        <Screen />
      </main>
    </div>
  )
}

render(<Page />, document.getElementById('app')!)
