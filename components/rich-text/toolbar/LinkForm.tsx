"use client"

import { useEffect, useId, useRef, useState } from "react"
import type { Editor } from "@tiptap/react"
import { getMarkRange } from "@tiptap/core"
import { normalizeLinkUrl } from "../core/url"

/** Current link under the cursor (its whole text, even with an empty selection) */
export function readLinkState(editor: Editor) {
  const attrs = editor.getAttributes("link") as { href?: string; target?: string | null }
  const { state } = editor
  const { from, to, empty } = state.selection
  let text = empty ? "" : state.doc.textBetween(from, to, " ")
  if (attrs.href) {
    const range = getMarkRange(state.doc.resolve(from), state.schema.marks.link)
    if (range) text = state.doc.textBetween(range.from, range.to, " ")
  }
  return { href: attrs.href ?? "", newTab: attrs.target === "_blank", text }
}

/**
 * Inserts or edits a link: URL validated (https, mailto, tel only), visible text and
 * "open in a new tab". Editing an existing link updates the whole link, not just the selection.
 */
export function LinkForm({ editor, onDone }: { editor: Editor; onDone: () => void }) {
  const initial = readLinkState(editor)
  const [url, setUrl] = useState(initial.href)
  const [text, setText] = useState(initial.text)
  const [newTab, setNewTab] = useState(initial.newTab)
  const [error, setError] = useState<string | null>(null)
  const urlRef = useRef<HTMLInputElement>(null)
  const id = useId()
  const editing = !!initial.href

  useEffect(() => {
    urlRef.current?.focus()
  }, [])

  const apply = () => {
    const href = normalizeLinkUrl(url)
    if (!href) {
      setError("Enter a valid web address, email or phone (https://…, name@mail.com, tel:…)")
      return
    }
    const attrs = { href, target: newTab ? "_blank" : null }
    const label = text.trim()
    const chain = editor.chain().focus()
    if (editing) chain.extendMarkRange("link")
    const replaceText = label && label !== initial.text
    if (replaceText || editor.state.selection.empty && !editing) {
      // New visible text (or nothing selected): write it with the link
      const shown = label || href.replace(/^(mailto|tel):/, "")
      chain.insertContent({ type: "text", text: shown, marks: [{ type: "link", attrs }] })
    } else {
      chain.setLink(attrs)
    }
    chain.run()
    onDone()
  }

  const remove = () => {
    editor.chain().focus().extendMarkRange("link").unsetLink().run()
    onDone()
  }

  return (
    <form
      className="w-[300px] space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        apply()
      }}
    >
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{editing ? "Edit link" : "Insert link"}</p>
      <div className="space-y-1">
        <label htmlFor={`${id}-url`} className="text-xs font-medium text-slate-600">
          Address
        </label>
        <input
          id={`${id}-url`}
          ref={urlRef}
          value={url}
          onChange={(e) => {
            setUrl(e.target.value)
            setError(null)
          }}
          placeholder="https://example.com"
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 aria-[invalid=true]:border-red-400"
        />
        {error && (
          <p id={`${id}-error`} className="text-xs text-red-600">
            {error}
          </p>
        )}
      </div>
      <div className="space-y-1">
        <label htmlFor={`${id}-text`} className="text-xs font-medium text-slate-600">
          Text to display
        </label>
        <input
          id={`${id}-text`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Optional"
          className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
        />
      </div>
      <label className="flex items-center gap-2 text-sm text-slate-600">
        <input type="checkbox" checked={newTab} onChange={(e) => setNewTab(e.target.checked)} className="h-4 w-4 rounded border-slate-300 accent-blue-600" />
        Open in a new tab
      </label>
      <div className="flex items-center justify-between gap-2 pt-1">
        {editing ? (
          <button type="button" onClick={remove} className="h-8 rounded-lg px-2 text-xs font-medium text-red-600 hover:bg-red-50">
            Remove link
          </button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <button type="button" onClick={onDone} className="h-8 rounded-lg px-3 text-xs font-medium text-slate-600 hover:bg-slate-100">
            Cancel
          </button>
          <button type="submit" className="h-8 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700">
            {editing ? "Update" : "Insert"}
          </button>
        </div>
      </div>
    </form>
  )
}
