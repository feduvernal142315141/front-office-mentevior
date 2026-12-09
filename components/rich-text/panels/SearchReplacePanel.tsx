"use client"

import { useEffect, useRef, useState } from "react"
import { useEditorState, type Editor } from "@tiptap/react"
import { CaseSensitive, ChevronDown, ChevronUp, X } from "lucide-react"
import { cn } from "@/lib/utils"
import { ToolbarButton } from "../toolbar/primitives"

/** Find and replace bar under the toolbar. Enter = next match, Shift+Enter = previous, Esc closes */
export function SearchReplacePanel({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const [term, setTerm] = useState(() => {
    const { from, to, empty } = editor.state.selection
    return empty ? "" : editor.state.doc.textBetween(from, to, " ").slice(0, 100)
  })
  const [replacement, setReplacement] = useState("")
  const inputRef = useRef<HTMLInputElement>(null)
  const results = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const storage = e.isDestroyed ? undefined : e.storage.searchReplace
      return {
        count: storage?.matches.length ?? 0,
        index: storage?.index ?? 0,
        caseSensitive: storage?.caseSensitive ?? false,
      }
    },
  })

  useEffect(() => {
    inputRef.current?.focus()
    inputRef.current?.select()
    return () => {
      if (!editor.isDestroyed) editor.commands.clearSearch()
    }
  }, [editor])

  useEffect(() => {
    editor.commands.setSearchTerm(term)
  }, [editor, term])

  const close = () => {
    editor.commands.clearSearch()
    onClose()
    editor.commands.focus()
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault()
      close()
    } else if (e.key === "Enter") {
      e.preventDefault()
      editor.commands.goToMatch(e.shiftKey ? -1 : 1)
    }
  }

  const inputClass =
    "h-8 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"

  return (
    <div
      role="search"
      aria-label="Find and replace"
      className="flex flex-wrap items-center gap-2 border-b border-slate-200/80 bg-slate-50/80 px-3 py-2"
      onKeyDown={onKeyDown}
    >
      <div className="flex min-w-[220px] flex-1 items-center gap-1.5">
        <input ref={inputRef} value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Find" aria-label="Find" className={inputClass} />
        <span className={cn("w-16 shrink-0 text-center text-xs tabular-nums", term && results.count === 0 ? "text-red-600" : "text-slate-500")} aria-live="polite">
          {term ? (results.count ? `${results.index + 1} of ${results.count}` : "No results") : ""}
        </span>
        <ToolbarButton
          icon={CaseSensitive}
          label="Match case"
          active={results.caseSensitive}
          onClick={() => editor.commands.setSearchCaseSensitive(!results.caseSensitive)}
        />
        <ToolbarButton icon={ChevronUp} label="Previous match" shortcut="Shift-Enter" disabled={!results.count} onClick={() => editor.commands.goToMatch(-1)} />
        <ToolbarButton icon={ChevronDown} label="Next match" shortcut="Enter" disabled={!results.count} onClick={() => editor.commands.goToMatch(1)} />
      </div>
      <div className="flex min-w-[220px] flex-1 items-center gap-1.5">
        <input value={replacement} onChange={(e) => setReplacement(e.target.value)} placeholder="Replace with" aria-label="Replace with" className={inputClass} />
        <button
          type="button"
          disabled={!results.count}
          onClick={() => editor.commands.replaceMatch(replacement)}
          className="h-8 shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
        >
          Replace
        </button>
        <button
          type="button"
          disabled={!results.count}
          onClick={() => editor.commands.replaceAllMatches(replacement)}
          className="h-8 shrink-0 rounded-lg bg-blue-600 px-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-40"
        >
          Replace all
        </button>
        <ToolbarButton icon={X} label="Close find" shortcut="Escape" onClick={close} />
      </div>
    </div>
  )
}
