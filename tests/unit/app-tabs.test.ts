import { beforeEach, expect, test } from 'vitest'
import { Library } from '../../src/core/library/library.ts'
import { createAppModel, type AppModel } from '../../src/model/app-model.ts'
import { fakeClock } from './support/clock.ts'
import { fakeTimers } from './support/timers.ts'

let clock: ReturnType<typeof fakeClock>
let timers: ReturnType<typeof fakeTimers>
let lib: Library
let m: AppModel
let ids: Record<'a' | 'b' | 'c', string>
const start = () => (m = createAppModel(lib, { clock, setTimer: timers }))
beforeEach(() => {
  clock = fakeClock()
  timers = fakeTimers(clock)
  lib = new Library(clock)
  const make = (title: string) => {
    clock.advance(1)
    const n = lib.createNote({ notebookId: null, tagIds: [] })
    lib.updateNote(n.id, { title, body: `${title} body` })
    return n.id
  }
  ids = { a: make('a'), b: make('b'), c: make('c') }
  start()
})
const held = () => m.tabs.value.map((t) => t.noteId)
const activeNote = () => m.tabs.value.find((t) => t.key === m.activeTab.value)?.noteId
/** Opens tabs holding a, b (and c) in that order, the first one active. */
function tabsFor(...names: Array<'a' | 'b' | 'c'>): void {
  m.selectNote(ids[names[0]!])
  for (const n of names.slice(1)) m.openInNewTab(ids[n])
  m.activateTab(m.tabs.value[0]!.key)
}

test('starts with one tab holding the first row', () => {
  expect(m.tabs.value.length).toBe(1)
  expect(m.tabs.value[0]!.noteId).toBe(m.rows.value[0]!.note.id)
  expect(m.activeTab.value).toBe(m.tabs.value[0]!.key)
})

test("selectNote replaces the active tab's note", () => {
  m.selectNote(ids.b)
  expect(m.tabs.value.length).toBe(1)
  expect(m.openNote.value!.title).toBe('b')
})

test('openInNewTab opens right of the active tab and activates it', () => {
  m.selectNote(ids.a)
  m.openInNewTab(ids.c)
  m.activateTab(m.tabs.value[0]!.key)
  m.openInNewTab(ids.b)
  expect(held()).toEqual([ids.a, ids.b, ids.c])
  expect(activeNote()).toBe(ids.b)
})

test('a note is never in two tabs', () => {
  tabsFor('a', 'b')
  m.openInNewTab(ids.b)
  expect(m.tabs.value.length).toBe(2)
  expect(activeNote()).toBe(ids.b)
  m.activateTab(m.tabs.value[0]!.key)
  m.selectNote(ids.b)
  expect(m.tabs.value.length).toBe(2)
  expect(activeNote()).toBe(ids.b)
  expect(held()).toEqual([ids.a, ids.b])
  expect(m.tabFor(ids.b)).toBe(m.tabs.value[1]!.key)
  expect(m.tabFor(ids.c)).toBeNull()
})

test("newTab opens an empty tab and the next selectNote fills it", () => {
  m.selectNote(ids.a)
  m.newTab()
  expect(m.tabs.value.length).toBe(2)
  expect(activeNote()).toBeNull()
  expect(m.openNote.value).toBeNull()
  expect(m.emptyState.value).toEqual({ kind: 'noNoteSelected' })
  m.selectNote(ids.c)
  expect(m.tabs.value.length).toBe(2)
  expect(held()).toEqual([ids.a, ids.c])
  expect(activeNote()).toBe(ids.c)
})

test('closing the active tab activates its right neighbour, else its left', () => {
  tabsFor('a', 'b', 'c')
  m.activateTab(m.tabs.value[1]!.key)
  m.closeTab(m.tabs.value[1]!.key)
  expect(activeNote()).toBe(ids.c)
  m.closeTab(m.activeTab.value)
  expect(activeNote()).toBe(ids.a)
  expect(m.tabs.value.length).toBe(1)
})

test('closing a background tab keeps the active one', () => {
  tabsFor('a', 'b', 'c')
  m.closeTab(m.tabs.value[2]!.key)
  expect(held()).toEqual([ids.a, ids.b])
  expect(activeNote()).toBe(ids.a)
})

test('closing the only tab leaves one empty tab', () => {
  m.closeTab(m.activeTab.value)
  expect(m.tabs.value.length).toBe(1)
  expect(m.tabs.value[0]!.noteId).toBeNull()
  expect(m.activeTab.value).toBe(m.tabs.value[0]!.key)
})

test('keys are never reused', () => {
  const first = m.activeTab.value
  m.closeTab(first)
  expect(m.activeTab.value).not.toBe(first)
})

test('cycleTab wraps around', () => {
  tabsFor('a', 'b', 'c')
  m.activateTab(m.tabs.value[2]!.key)
  m.cycleTab(1)
  expect(activeNote()).toBe(ids.a)
  m.cycleTab(-1)
  expect(activeNote()).toBe(ids.c)
})

test('switching tabs saves pending typing to the tab it was typed in', () => {
  tabsFor('a', 'b')
  m.editBody('typed')
  m.activateTab(m.tabs.value[1]!.key)
  expect(lib.note(ids.a)!.body).toBe('typed')
  expect(lib.note(ids.b)!.body).toBe('b body')
  expect(m.draft.value).toBeNull()
})

test('newNote opens in the active tab', () => {
  tabsFor('a', 'b')
  m.activateTab(m.tabs.value[1]!.key)
  m.newNote()
  expect(m.tabs.value.length).toBe(2)
  expect(activeNote()).not.toBe(ids.b)
  expect(activeNote()).toBe(m.openNote.value!.id)
  expect(m.tabs.value[0]!.noteId).toBe(ids.a)
})

// --- tabs follow library changes ---
const mk = (title: string) => {
  clock.advance(1)
  const n = lib.createNote({ notebookId: null, tagIds: [] })
  lib.updateNote(n.id, { title, body: `${title} body` })
  return n.id
}
const rowIds = () => m.rows.value.map((r) => r.note.id)
const keyOf = (id: string) => m.tabFor(id)!

test('the active tab skips notes held by other tabs when its note leaves the list', () => {
  mk('d')
  start()
  const [r0, r1, r2, r3] = rowIds() as [string, string, string, string]
  m.selectNote(r1)
  m.openInNewTab(r2)
  m.activateTab(keyOf(r1))
  m.trashWithUndo(r1)
  expect(rowIds()).toEqual([r0, r2, r3])
  expect(activeNote()).toBe(r3)
  expect(held()).toEqual([r3, r2])
})

test('the active tab empties when every remaining note is held', () => {
  lib.trashNote(ids.a)
  start()
  const [r0, r1] = rowIds() as [string, string]
  m.selectNote(r1)
  m.openInNewTab(r0)
  m.activateTab(keyOf(r1))
  m.trashWithUndo(r1)
  expect(activeNote()).toBeNull()
  expect(held()).toEqual([null, r0])
})

test('a search hit edited until it no longer matches stays open', () => {
  tabsFor('a', 'b')
  m.setSearch('a')
  const open = activeNote()!
  m.editTitle('zzz')
  m.flush()
  expect(activeNote()).toBe(open)
  expect(m.tabs.value.length).toBe(2)
})

test('a background tab closes when its note is trashed or deleted here', () => {
  tabsFor('a', 'b')
  m.trashWithUndo(ids.b)
  expect(held()).toEqual([ids.a])
  tabsFor('a', 'c')
  m.trashWithUndo(ids.c)
  m.deletePermanently(ids.c)
  expect(held()).toEqual([ids.a])
  expect(activeNote()).toBe(ids.a)
})

test('a background tab closes when another device trashes or deletes its note', () => {
  tabsFor('a', 'b', 'c')
  lib.trashNote(ids.b)
  expect(held()).toEqual([ids.a, ids.c])
  lib.deleteNotePermanently(ids.c)
  expect(held()).toEqual([ids.a])
  expect(activeNote()).toBe(ids.a)
})

test('the active tab empties when another device deletes its note, and keeps it when trashed', () => {
  tabsFor('a', 'b')
  lib.trashNote(ids.a)
  expect(activeNote()).toBe(ids.a)
  lib.deleteNotePermanently(ids.a)
  expect(activeNote()).toBeNull()
  expect(held()).toEqual([null, ids.b])
})

test('a quick-actions search empties the active tab, and putting its note back first keeps the tab', () => {
  // what QuickActions does: the search moves the active tab off its note (here the only other hit is held by tab b),
  // then it restores the note before the action runs
  lib.updateNote(ids.b, { body: 'xyzzy' })
  tabsFor('a', 'b')
  m.searchAll('xyzzy')
  expect(activeNote()).toBeNull()
  m.selectNote(ids.a)
  m.selectNote(ids.b)
  expect(held()).toEqual([ids.a, ids.b])
  expect(activeNote()).toBe(ids.b)
})

test('a note opened from Trash stays in its background tab', () => {
  m.trashWithUndo(ids.b)
  m.select({ kind: 'trash' })
  m.openInNewTab(ids.b)
  m.newTab()
  expect(m.tabFor(ids.b)).not.toBeNull()
  m.select({ kind: 'all' })
  expect(m.tabFor(ids.b)).not.toBeNull()
  m.restore(ids.b)
  expect(m.tabFor(ids.b)).not.toBeNull()
})

test('Undo after Trash does not reopen a tab', () => {
  tabsFor('a', 'b')
  m.activateTab(m.tabs.value[1]!.key)
  m.trashWithUndo(ids.a)
  expect(held()).toEqual([ids.b])
  m.undoLastTrash()
  expect(held()).toEqual([ids.b])
  expect(rowIds()).toContain(ids.a)
})

test('a new library resets the tabs to one', () => {
  tabsFor('a', 'b', 'c')
  const next = new Library(clock)
  const z = next.createNote({ notebookId: null, tagIds: [] })
  next.updateNote(z.id, { title: 'z', body: 'z' })
  m.setLibrary(next)
  expect(held()).toEqual([z.id])
  expect(m.activeTab.value).toBe(m.tabs.value[0]!.key)
})

test('a note opened into a new tab from Trash stays there, and closes once deleted', () => {
  tabsFor('a', 'c')
  m.trashWithUndo(ids.b)
  m.select({ kind: 'trash' })
  m.closeTab(m.tabFor(ids.b)!)
  m.openInNewTab(ids.b)
  m.activateTab(m.tabFor(ids.c)!)
  m.togglePin(ids.c)
  expect(m.tabFor(ids.b)).not.toBeNull()
  m.deletePermanently(ids.b)
  expect(m.tabFor(ids.b)).toBeNull()
})

test('a restored note in a background tab closes when trashed again', () => {
  tabsFor('a', 'c')
  m.trashWithUndo(ids.b)
  m.select({ kind: 'trash' })
  m.closeTab(m.tabFor(ids.b)!)
  m.openInNewTab(ids.b)
  m.activateTab(m.tabFor(ids.c)!)
  m.togglePin(ids.c)
  expect(m.tabFor(ids.b)).not.toBeNull()
  m.restore(ids.b)
  expect(m.tabFor(ids.b)).not.toBeNull()
  m.trashWithUndo(ids.b)
  expect(m.tabFor(ids.b)).toBeNull()
})
