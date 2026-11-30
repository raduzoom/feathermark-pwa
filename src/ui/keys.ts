/** Shortcut names as people see them on this platform. Shortcuts themselves are matched by key code, not by these. */
export const isMac = /Mac|iPhone|iPad/.test(navigator.platform)
/** New note: Alt+N, which a Mac calls Option-N. */
export const newNoteKey = isMac ? '\u2325N' : 'Alt+N'
/** Quick actions, with a non-breaking space between the two keys elsewhere. */
export const quickActionsKey = isMac ? '\u2318K' : 'Ctrl\u00a0K'
