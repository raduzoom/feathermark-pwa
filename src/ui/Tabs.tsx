// The tab row at the start of the note's head: one tab per open note, a × on each, and "+" for an empty tab; with a
// single tab, only an "Add tab" button.
import { useLayoutEffect, useRef } from 'preact/hooks'
import type { AppModel } from '../model/app-model.ts'
import { tabLabel } from '../model/format.ts'
import { Icon } from './icons.tsx'

/** The id a tab's button has; the note area names it as its label. */
export const tabId = (key: string) => `tab-${key}`

export function Tabs({ model }: { model: AppModel }) {
  const tabs = model.tabs.value
  const active = model.activeTab.value
  const draft = model.draft.value
  const rowRef = useRef<HTMLDivElement>(null)
  /** After a close from the row, the tab that should take focus (a key), or true for the active one. */
  const refocus = useRef<string | true | null>(null)

  /** The tab that last took focus, until focus went to something else: if it closes (pruned by another device), focus
   *  falls to the page, so it goes to the active tab. */
  const focused = useRef<string | null>(null)

  useLayoutEffect(() => {
    const gone = focused.current !== null && !tabs.some((t) => t.key === focused.current)
    if (gone) {
      focused.current = null
      if (refocus.current === null && (!document.activeElement || document.activeElement === document.body)) refocus.current = true
    }
    const el = rowRef.current?.querySelector<HTMLElement>(`[id="${tabId(active)}"]`)
    el?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
    const want = refocus.current
    if (want !== null) {
      refocus.current = null
      const target = want === true ? el : rowRef.current?.querySelector<HTMLElement>(`[id="${tabId(want)}"]`)
      // one tab left: no tab to focus, so the row's "Add tab" button
      ;(target ?? el ?? rowRef.current?.querySelector<HTMLElement>('button'))?.focus()
    }
  }, [active, tabs])

  const label = (key: string, noteId: string | null) =>
    tabLabel(noteId, key === active && noteId !== null && draft ? draft.title : noteId === null ? null : model.noteTitle(noteId))

  function move(from: HTMLElement, to: 'prev' | 'next' | 'first' | 'last') {
    const all = [...(rowRef.current?.querySelectorAll<HTMLElement>('[role="tab"]') ?? [])]
    const i = all.indexOf(from)
    const at = to === 'first' ? 0 : to === 'last' ? all.length - 1 : (i + (to === 'next' ? 1 : -1) + all.length) % all.length
    all[at]?.focus()
  }

  function onKeyDown(e: KeyboardEvent, key: string) {
    const el = e.currentTarget as HTMLElement
    const go = { ArrowRight: 'next', ArrowLeft: 'prev', Home: 'first', End: 'last' } as const
    if (e.key in go) {
      e.preventDefault()
      move(el, go[e.key as keyof typeof go])
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      close(key)
    }
  }

  /** Closes a tab and keeps focus in the row: on the tab that takes over, or, when the closed one wasn't active,
   *  on its neighbour. */
  function close(key: string) {
    const i = tabs.findIndex((t) => t.key === key)
    if (i < 0) return
    refocus.current = key === active ? true : (tabs[i + 1] ?? tabs[i - 1]!).key
    model.closeTab(key)
    // closing the only tab leaves a new empty one, so something always changes; clear a stale request if not
    if (model.tabs.peek().length === tabs.length && model.tabs.peek()[i]?.key === key) refocus.current = null
  }

  // One tab: its name would repeat the title just below, so the row is only a labelled "Add tab" button.
  if (tabs.length === 1)
    return (
      <div class="tab-row" data-single="true" ref={rowRef}>
        <button type="button" class="tool" onClick={() => model.newTab()}>
          <Icon name="plus" />
          Add tab
        </button>
      </div>
    )

  return (
    <div class="tab-row" ref={rowRef}>
      <div role="tablist" aria-label="Open notes" class="tabs">
        {tabs.map((t) => {
          const name = label(t.key, t.noteId)
          const on = t.key === active
          return (
            <div key={t.key} role="presentation" class="tab-item" data-active={on}>
              <button
                type="button"
                role="tab"
                id={tabId(t.key)}
                class="tab"
                aria-selected={on}
                aria-controls="note-panel"
                tabIndex={on ? 0 : -1}
                title={name}
                onClick={() => model.activateTab(t.key)}
                onFocus={() => (focused.current = t.key)}
                onBlur={(e) => {
                  if (e.relatedTarget) focused.current = null
                }}
                onKeyDown={(e) => onKeyDown(e, t.key)}
              >
                {name}
              </button>
              {/* A real button named "Close <label>" inside the tablist: a screen-reader user gets a named close control,
                  which matters more than the axe aria-required-children warning (ruling of 2026-12-01). */}
              <button type="button" class="tab-close" tabIndex={-1} aria-label={`Close ${name}`} title={`Close ${name}`} onClick={() => close(t.key)}>
                <Icon name="close" size={12} />
              </button>
            </div>
          )
        })}
      </div>
      <button type="button" class="tab-new" aria-label="New tab" title="New tab" onClick={() => model.newTab()}>
        <Icon name="plus" />
      </button>
    </div>
  )
}
