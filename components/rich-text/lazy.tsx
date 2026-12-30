"use client"

import dynamic from "next/dynamic"

function EditorSkeleton() {
  return (
    <div className="w-full animate-pulse rounded-2xl border border-slate-200 bg-white" aria-busy="true" aria-label="Loading editor">
      <div className="h-11 border-b border-slate-100 bg-slate-50/60" />
      <div className="space-y-2 p-4">
        <div className="h-3 w-2/3 rounded bg-slate-100" />
        <div className="h-3 w-1/2 rounded bg-slate-100" />
      </div>
    </div>
  )
}

/**
 * Same component, loaded on demand: the editing engine (Tiptap/ProseMirror, ~190 KB gzip)
 * is only downloaded when a screen actually shows an editor. Prefer this in pages.
 */
export const RichTextEditorLazy = dynamic(() => import("./RichTextEditor").then((m) => m.RichTextEditor), {
  ssr: false,
  loading: EditorSkeleton,
})

export const FormRichTextEditorLazy = dynamic(() => import("./FormRichTextEditor").then((m) => m.FormRichTextEditor), {
  ssr: false,
  loading: EditorSkeleton,
}) as typeof import("./FormRichTextEditor").FormRichTextEditor
