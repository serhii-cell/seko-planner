"use client"

import * as React from "react"

// Text whose save failed, by field, so it is still there when the field opens again.
const drafts = new Map<string, string>()

/**
 * A text field saved when it loses focus. `value` is what the planner has; `save`
 * says whether it reached the server. What did not reach it stays and is sent
 * again on the next blur, also after the window was closed and opened again.
 */
export function useSavedText(key: string, value: string, save: (text: string) => Promise<boolean>) {
  const [text, setText] = React.useState(() => drafts.get(key) ?? value)
  // what the server has, as far as this field knows
  const [saved, setSaved] = React.useState(value)
  // changed elsewhere, by Claude say, while nothing here is unsaved: show the new text
  if (value !== saved && text === saved) {
    setSaved(value)
    setText(value)
  }
  const commit = () => {
    if (text === saved) return
    const sent = text
    const before = saved
    setSaved(sent)
    drafts.delete(key)
    void save(sent).then((ok) => {
      if (ok) return
      drafts.set(key, sent)
      setSaved((s) => (s === sent ? before : s))
    })
  }
  return { text, setText, commit }
}
