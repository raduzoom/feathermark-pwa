// The open note: head (More), title, edited line with the notebook path, and the Markdown editor.
import { signal } from '@preact/signals'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import type { Note } from '../core/library/types.ts'
import type { AppModel } from '../model/app-model.ts'
import { editedLine } from '../model/format.ts'
import * as act from './actions.ts'
import { downloadOpenNote } from './download.ts'
import { notebookTree } from './LibraryPanel.tsx'
import { DotsIcon, Icon } from './icons.tsx'
import { MenuButton, type MenuItem } from './Menu.tsx'
import { newNoteKey } from './keys.ts'
import { useMediaQuery } from './media.ts'
import { notebookInfo } from './notebook-tint.ts'
import { NoteEditor } from './NoteEditor.tsx'
import { Tabs, tabId } from './Tabs.tsx'

export function EditorPane({ model, onBack }: { model: AppModel; onBack: () => void }) {
  const note = model.openNote.value
  const activeKey = model.activeTab.value
  const titleRef = useRef<HTMLTextAreaElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  // Each tab's scroll position, kept here (view state, in memory only). It is read while rendering the switch, when
  // the DOM still shows the tab being left; it is put back in a layout effect once the new note is in place.
  const scrolls = useRef(new Map<string, number>())
  const shownKey = useRef(activeKey)
  if (shownKey.current !== activeKey) {
    if (scrollRef.current) scrolls.current.set(shownKey.current, scrollRef.current.scrollTop)
    shownKey.current = activeKey
  }
  const liveKeys = new Set(model.tabs.value.map((t) => t.key))
  for (const k of scrolls.current.keys()) if (!liveKeys.has(k)) scrolls.current.delete(k)
  // A tab whose note changed (another row chosen in the same tab) starts at the top.
  const noteIds = useRef(new Map<string, string | null>())
  for (const t of model.tabs.value) {
    if (noteIds.current.has(t.key) && noteIds.current.get(t.key) !== t.noteId) scrolls.current.delete(t.key)
    noteIds.current.set(t.key, t.noteId)
  }
  for (const k of noteIds.current.keys()) if (!liveKeys.has(k)) noteIds.current.delete(k)
  // No tab row below 640 px, so no tabpanel either (a panel needs its tablist).
  const phone = useMediaQuery('(max-width: 639px)')
  // a single tab shows no tablist either (only "Add tab")
  const panel = !phone && model.tabs.value.length > 1

  useLayoutEffect(() => {
    if (model.titleWantsFocus.value && note) {
      titleRef.current?.focus()
      model.focusTitleDone()
    }
  })

  // The position to put back for the active tab, until it is reached or the user scrolls. The note's text can arrive
  // or lay out after the tab does, which clamps the position, so it is applied again as the content grows.
  const pending = useRef<number | null>(null)
  const loading = model.openNoteLoading.value
  const apply = () => {
    const el = scrollRef.current
    const want = pending.current
    if (!el || want === null) return
    el.scrollTop = want
    if (Math.abs(el.scrollTop - want) <= 1) pending.current = null
  }
  useLayoutEffect(() => {
    pending.current = scrolls.current.get(activeKey) ?? 0
    apply()
  }, [activeKey, note?.id])
  useLayoutEffect(apply, [loading, note?.id])
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const stop = () => (pending.current = null)
    const page = el.firstElementChild
    const grow = page && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(apply) : null
    if (page) grow?.observe(page)
    // the user's own scroll ends the wait (wheel, touch, keys); the restore's own scroll event doesn't
    el.addEventListener('wheel', stop, { passive: true })
    el.addEventListener('touchmove', stop, { passive: true })
    el.addEventListener('keydown', stop)
    el.addEventListener('pointerdown', stop)
    return () => {
      grow?.disconnect()
      el.removeEventListener('wheel', stop)
      el.removeEventListener('touchmove', stop)
      el.removeEventListener('keydown', stop)
      el.removeEventListener('pointerdown', stop)
    }
  }, [note?.id !== undefined])

  const draft = model.draft.value
  const title = note ? (draft?.title ?? note.title) : ''
  const trashed = note ? note.trashedAt !== null : false
  const path: string[] = []
  for (let id = note?.notebookId; id; ) {
    const nb = model.notebooks.value.find((n) => n.id === id)
    if (!nb) break
    path.unshift(nb.name)
    id = nb.parentId
  }
  const dot = note?.notebookId ? notebookInfo(model.notebooks.value).get(note.notebookId)?.tint : undefined

  return (
    <div class="editor-body">
      <div class="editor-head">
        <button type="button" class="back-button" onClick={onBack}>
          Back to notes
        </button>
        <Tabs model={model} />
        {note && !trashed && <Toolbar model={model} note={note} />}
      </div>
      <div class="editor-panel" id="note-panel" role={panel ? 'tabpanel' : undefined} aria-labelledby={panel ? tabId(activeKey) : undefined}>
      {!note && (
        <div class="editor-empty">
          <p>Pick a note in the list to open it here, or press {newNoteKey} for a new one.</p>
        </div>
      )}
      {note && trashed && (
        <div class="trash-banner">
          <div>
            <p class="trash-title">This note is in the Trash</p>
            <p>It's read-only. Restore it to edit.</p>
          </div>
          <div class="trash-actions">
            <button type="button" class="button button-danger-outline" onClick={() => act.deletePermanently(model, note.id, note.title)}>
              Delete permanently…
            </button>
            <button type="button" class="button button-primary" onClick={() => model.restore(note.id)}>
              Restore note
            </button>
          </div>
        </div>
      )}
      {note && (
        <div class="editor-scroll" ref={scrollRef}>
          <div class="editor-page">
            {/* A one-row textarea so long titles wrap; a title is one line, so Enter moves on and pasted line breaks become spaces. */}
            <textarea
              ref={titleRef}
              class="note-title"
              aria-label="Title"
              placeholder="Title"
              rows={1}
              value={title}
              readOnly={trashed || model.readOnly.value}
              onInput={(e) => model.editTitle(e.currentTarget.value.replace(/\r?\n/g, ' '))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  document.getElementById('note-body')?.focus()
                }
              }}
            />
            {/* "● Projects › Work · Edited Nov 27": the notebook's dot, then its path, the note's own notebook last */}
            <p class="edited">
              {path.length > 0 && (
                <>
                  <span class="crumb">
                    <span class="nb-dot" data-tint={dot} aria-hidden="true" />
                    {path.map((name, i) => (
                      <span key={i} class={i === path.length - 1 ? 'crumb-here' : undefined}>
                        {i > 0 && <Icon name="chevron" size={12} />}
                        {name}
                      </span>
                    ))}
                  </span>
                  {' · '}
                </>
              )}
              {editedLine(note.modified, model.now())}
            </p>
            {model.openNoteLoading.value && (
              <p class="note-loading" role="status">
                Loading this note…
              </p>
            )}
            <NoteEditor model={model} />
          </div>
        </div>
      )}
      </div>
    </div>
  )
}

/** Quick actions "Add a tag" and "Move to a notebook" ask More to open with that submenu shown; each request has a new nonce. */
export const moreRequest = signal<{ label: 'Tags' | 'Move'; nonce: number } | null>(null)

function Toolbar({ model, note }: { model: AppModel; note: Note }) {
  // Pin sits in the head, so a pinned note shows it; everything else about the note lives under More, at every width
  const raw = model.editorRaw.value
  const tagItems = (): MenuItem[] => [
    ...model.tags.value.map((t) => ({
      label: t.name,
      kind: 'checkbox' as const,
      checked: (model.openNote.value?.tagIds ?? []).includes(t.id),
      onSelect: () => model.toggleTag(note.id, t.id),
    })),
    'separator',
    { label: 'New tag…', icon: <Icon name="plus" />, onSelect: () => act.newTag(model, (id) => model.toggleTag(note.id, id)) },
  ]
  const moveItems = (): MenuItem[] => [
    { label: 'No notebook', kind: 'radio', checked: note.notebookId === null, onSelect: () => model.move(note.id, null) },
    ...notebookTree(model.notebooks.value).map(({ nb, depth }) => ({
      label: nb.name,
      kind: 'radio' as const,
      depth,
      checked: note.notebookId === nb.id,
      onSelect: () => model.move(note.id, nb.id),
    })),
  ]
  return (
    <div role="toolbar" aria-label="Note" class="toolbar">
      {/* named "Pin" in both states: the visible "Pin" or "Pinned" starts with its name, and aria-pressed says the rest */}
      <button type="button" class="tool" aria-label="Pin" aria-pressed={note.pinned} onClick={() => model.togglePin(note.id)}>
        <Icon name="pin" />
        {note.pinned ? 'Pinned' : 'Pin'}
      </button>
      <MenuButton
        label={
          <>
            More
            <DotsIcon />
          </>
        }
        ariaLabel="More"
        class="tool"
        openSubmenu={moreRequest.value ?? undefined}
        items={() => [
          { label: 'Tags', icon: <Icon name="tag" />, submenu: tagItems },
          { label: 'Move', icon: <Icon name="move" />, submenu: moveItems },
          'separator',
          {
            group: 'View',
            items: [
              { label: 'Preview', kind: 'radio', checked: !raw, onSelect: () => raw && model.toggleRaw() },
              { label: 'Markdown', kind: 'radio', checked: raw, onSelect: () => !raw && model.toggleRaw() },
            ],
          },
          'separator',
          // a body that hasn't arrived would be saved as an empty file
          { label: 'Download .md', icon: <Icon name="download" />, disabled: model.openNoteLoading.value, onSelect: () => downloadOpenNote(model) },
          'separator',
          { label: 'Move to Trash', icon: <Icon name="trash" />, danger: true, onSelect: () => model.trashWithUndo(note.id) },
        ]}
      />
    </div>
  )
}
