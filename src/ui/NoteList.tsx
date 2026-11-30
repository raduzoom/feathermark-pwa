// The note list: heading, the in-view search field, the scope chip, and a listbox of rows under group headings (or an
// empty state).
import type { ComponentChildren } from 'preact'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import type { AppModel, Row } from '../model/app-model.ts'
import { listDate, noteCount, plainPreview, rowGroup, rowLabel, trashMeta, type RowGroup } from '../model/format.ts'
import * as act from './actions.ts'
import { firstItem, MenuList, type MenuItem } from './Menu.tsx'
import { isMac } from './keys.ts'
import { useMediaQuery } from './media.ts'
import { notebookInfo } from './notebook-tint.ts'

function Snippet({ row }: { row: Row }) {
  if (row.snippet === null) return null
  const parts: ComponentChildren[] = []
  let at = 0
  row.matches.forEach(([s, e], i) => {
    parts.push(row.snippet!.slice(at, s), <mark key={i}>{row.snippet!.slice(s, e)}</mark>)
    at = e
  })
  parts.push(row.snippet.slice(at))
  return <span class="row-snippet">{parts}</span>
}

export function NoteList({ model, onOpen, onEnter }: { model: AppModel; onOpen: () => void; onEnter: () => void }) {
  const list = useRef<HTMLDivElement>(null)
  const phone = useMediaQuery('(max-width: 639px)')
  const rows = model.rows.value
  const openId = model.openNote.value?.id ?? null
  const empty = model.emptyState.value
  const searching = model.searchText.value.trim() !== ''
  const now = model.now()
  const notebooks = notebookInfo(model.notebooks.value)
  const notebookName = (id: string | null) => (id ? (notebooks.get(id)?.name ?? null) : null)
  const scopeName = model.searchScope.value
  // a search limited by tag widens to every note; one limited to a notebook only, to every notebook
  const widen = model.searchTagIds.value.length > 0 ? 'all notes' : 'all notebooks'
  // data-model.md "List groups (web)": headings outside search and the Trash; pinned first where the view sorts so
  const view = model.selection.value.kind
  const grouped = !searching && view !== 'trash'
  const pinnedFirst = view === 'all' || view === 'notebook' || view === 'tag'
  const runs: Array<{ group: RowGroup | null; rows: Array<{ row: Row; i: number }> }> = []
  rows.forEach((row, i) => {
    const group = grouped ? rowGroup(row.note, pinnedFirst, now) : null
    const last = runs[runs.length - 1]
    if (last && last.group === group) last.rows.push({ row, i })
    else runs.push({ group, rows: [{ row, i }] })
  })

  // Focus moves at once: the row already exists, and waiting a frame let fast key presses land on the old row.
  const focusRow = (id: string) => list.current?.querySelector<HTMLElement>(`[data-id="${id}"]`)?.focus()
  const choose = (id: string, focus: boolean) => {
    model.selectNote(id)
    onOpen()
    if (focus) focusRow(id)
  }
  const chooseInNewTab = (id: string) => {
    model.openInNewTab(id)
    onOpen()
  }
  // The row that holds focus when the list is entered by Tab. Null follows the open note; a row focused without being
  // opened (arrowing past a note another tab holds) keeps it until the open note changes.
  const [focusedId, setFocusedId] = useState<string | null>(null)
  useEffect(() => setFocusedId(null), [openId])
  const anchorId = [focusedId, openId].find((id) => id !== null && rows.some((r) => r.note.id === id)) ?? rows[0]?.note.id
  // A note another tab holds: arrows only focus its row, and Return switches to that tab.
  const inOtherTab = (id: string) => {
    const k = model.tabFor(id)
    return k !== null && k !== model.activeTab.value
  }

  // The row menu: right-click, Shift+F10 or the Menu key. Escape returns to the row.
  const [menuFor, setMenuFor] = useState<string | null>(null)
  const menu = useRef<HTMLDivElement>(null)
  const closeMenu = (refocus: boolean) => {
    const id = menuFor
    setMenuFor(null)
    if (refocus && id) focusRow(id)
  }
  useLayoutEffect(() => {
    if (menuFor) firstItem(menu.current)?.focus()
  }, [menuFor])
  useEffect(() => {
    if (!menuFor) return
    const outside = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node)) setMenuFor(null)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [menuFor])
  const menuNote = rows.find((r) => r.note.id === menuFor)?.note ?? null
  const rowMenu = (): MenuItem[] => {
    const n = menuNote!
    if (n.trashedAt !== null)
      return [
        { label: 'Restore note', onSelect: () => model.restore(n.id) },
        { label: 'Delete permanently…', danger: true, onSelect: () => act.deletePermanently(model, n.id, n.title) },
      ]
    return [
      ...(phone ? [] : [{ label: 'Open in new tab', onSelect: () => chooseInNewTab(n.id) }]),
      { label: n.pinned ? 'Unpin' : 'Pin', onSelect: () => model.togglePin(n.id) },
      { label: 'Move to Trash', onSelect: () => model.trashWithUndo(n.id) },
    ]
  }

  const onKey = (e: KeyboardEvent, row: Row, index: number) => {
    if ((e.key === 'F10' && e.shiftKey) || e.key === 'ContextMenu') {
      setMenuFor(row.note.id)
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const next = rows[index + (e.key === 'ArrowDown' ? 1 : -1)]
      if (next && inOtherTab(next.note.id)) focusRow(next.note.id)
      else if (next) choose(next.note.id, true)
    } else if (e.key === 'Enter') {
      const held = model.tabFor(row.note.id)
      if (inOtherTab(row.note.id)) {
        model.activateTab(held!)
        onOpen()
      } else onEnter()
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && row.note.trashedAt === null) {
      model.trashWithUndo(row.note.id)
      const id = model.openNote.value?.id
      if (id) focusRow(id)
    } else return
    e.preventDefault()
  }

  return (
    <div class="list-body">
      <div class="list-head">
        <div class="list-title-row">
          <h2 class="list-title">{searching ? 'Search' : model.title.value}</h2>
          <span class="list-count">{noteCount(rows.length)}</span>
        </div>
        <input
          type="search"
          class="list-search"
          name="search"
          autoComplete="off"
          aria-label="Search in this view"
          placeholder="Search in this view…"
          value={model.searchText.value}
          onInput={(e) => model.setSearch(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') model.setSearch('')
          }}
        />
        {searching && scopeName && rows.length > 0 && (
          <p class="scope-chip">
            Only in {scopeName} ·{' '}
            <button type="button" class="link-button" onClick={() => model.searchEverywhere()}>
              Search {widen}
            </button>
          </p>
        )}
      </div>
      {empty && empty.kind !== 'noNoteSelected' ? (
        <EmptyList model={model} />
      ) : (
        <div ref={list} role="listbox" aria-label="Notes" class="rows">
          {runs.map((run) => {
            const items = run.rows.map(({ row, i }) => {
              const n = row.note
              const nb = n.notebookId ? (notebooks.get(n.notebookId) ?? null) : null
              const selected = n.id === openId
              return (
                <div
                  key={n.id}
                  role="option"
                  data-id={n.id}
                  aria-selected={selected}
                  aria-label={rowLabel(n, nb?.name ?? null, now)}
                  tabIndex={n.id === anchorId ? 0 : -1}
                  class={n.id === menuFor ? 'row row-menu-open' : 'row'}
                  onFocus={() => setFocusedId(n.id)}
                  onClick={(e) => (!phone && (isMac ? e.metaKey : e.ctrlKey) ? chooseInNewTab(n.id) : choose(n.id, false))}
                  onMouseDown={(e) => {
                    if (e.button === 1 && !phone) e.preventDefault() // no autoscroll on a middle-click
                  }}
                  // mouseup, not auxclick: WebKit may not fire auxclick. The only handler for button 1.
                  onMouseUp={(e) => {
                    if (e.button === 1 && !phone) chooseInNewTab(n.id)
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault()
                    setMenuFor(n.id)
                  }}
                  onKeyDown={(e) => onKey(e, row, i)}
                >
                  <span class="row-title">{n.title.trim() === '' ? 'Untitled' : n.title}</span>
                  {row.snippet !== null ? <Snippet row={row} /> : plainPreview(n.preview) !== '' && <span class="row-preview">{plainPreview(n.preview)}</span>}
                  <span class="row-meta">
                    {n.trashedAt !== null ? (
                      trashMeta(n.trashedAt, 30, now)
                    ) : (
                      <>
                        {listDate(n.modified, now)}
                        {nb && (
                          <>
                            <span class="nb-dot" data-tint={nb.tint} aria-hidden="true" />
                            {nb.name}
                          </>
                        )}
                      </>
                    )}
                  </span>
                </div>
              )
            })
            if (run.group === null) return items
            const id = `row-group-${run.group.toLowerCase()}`
            return (
              <div role="group" aria-labelledby={id} class="row-group" key={id}>
                <div id={id} class="overline row-group-head">
                  {run.group}
                </div>
                {items}
              </div>
            )
          })}
        </div>
      )}
      {menuNote && (
        <MenuList
          menuRef={menu}
          label={`More for ${menuNote.title.trim() === '' ? 'Untitled' : menuNote.title}`}
          items={rowMenu()}
          onClose={closeMenu}
          class="menu row-menu"
        />
      )}
    </div>
  )
}

function EmptyList({ model }: { model: AppModel }) {
  const e = model.emptyState.value!
  switch (e.kind) {
    case 'firstLaunch':
      return (
        <div class="empty">
          <h3 class="empty-title">A quiet place to write.</h3>
          <p>This demo keeps notes only until you close the tab.</p>
          <button type="button" class="button button-primary" onClick={() => model.newNote()}>
            Write your first note
          </button>
        </div>
      )
    case 'emptyTrash':
      return (
        <div class="empty">
          <h3 class="empty-title">Trash is empty</h3>
          <p>Notes you delete wait here for 30 days before they're removed for good.</p>
          <button type="button" class="button" onClick={() => model.select({ kind: 'all' })}>
            Show all notes
          </button>
        </div>
      )
    case 'noSearchResults': {
      const widen = model.searchTagIds.value.length > 0 ? 'all notes' : 'all notebooks'
      return (
        <div class="empty">
          <h3 class="empty-title">No notes match “{e.query}”</h3>
          {e.limitedTo ? (
            <>
              <p>You're searching in {e.limitedTo} only. Try {widen}, or fewer words.</p>
              <button type="button" class="button" onClick={() => model.searchEverywhere()}>
                Search {widen}
              </button>
            </>
          ) : (
            <button type="button" class="button" onClick={() => model.setSearch('')}>
              Clear search
            </button>
          )}
        </div>
      )
    }
    default:
      return (
        <div class="empty">
          <h3 class="empty-title">No notes here</h3>
          <button type="button" class="button" onClick={() => model.newNote()}>
            New note
          </button>
        </div>
      )
  }
}
