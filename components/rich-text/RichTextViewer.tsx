"use client"

import { useMemo, useSyncExternalStore } from "react"
import { cn } from "@/lib/utils"
import { sanitizeRichText } from "./core/sanitize"
import { isRichTextEmpty, looksLikeHtml } from "./core/serialize"
import "./styles/rich-text.css"

export interface RichTextViewerProps {
  /** HTML from the editor, or legacy plain text */
  value: string | null | undefined
  /** Shown when there is no content */
  emptyText?: string
  className?: string
  /** Image sources allowed besides https (must match the editor that produced the content) */
  extraImageProtocols?: string[]
}

const subscribeNoop = () => () => {}

/** Readable markup for display: tables scroll sideways on narrow screens, checkboxes can't be ticked */
function decorate(html: string): string {
  return html
    .replace(/<table\b/g, '<div class="rte-table-scroll"><table')
    .replace(/<\/table>/g, "</table></div>")
    .replace(/<input type="checkbox"/g, '<input type="checkbox" disabled')
}

/**
 * Shows stored rich text safely without loading the editor engine (no Tiptap in this bundle).
 * Everything is sanitized with the editor's allowlist right before rendering; legacy plain
 * text is shown as text, with its line breaks.
 */
export function RichTextViewer({ value, emptyText, className, extraImageProtocols }: RichTextViewerProps) {
  // Sanitizing needs the browser's DOM: HTML is rendered after hydration, never unsanitized
  const mounted = useSyncExternalStore(subscribeNoop, () => true, () => false)
  const isHtml = !!value && looksLikeHtml(value)
  const protocolKey = (extraImageProtocols ?? []).join(",")
  const html = useMemo(
    () => (mounted && isHtml ? decorate(sanitizeRichText(value ?? "", { extraImageProtocols: protocolKey ? protocolKey.split(",") : [] })) : ""),
    [mounted, isHtml, value, protocolKey],
  )

  if (isRichTextEmpty(value)) {
    return emptyText ? <p className={cn("text-sm italic text-slate-400", className)}>{emptyText}</p> : null
  }

  if (!isHtml) {
    return <div className={cn("rte-viewer whitespace-pre-wrap", className)}>{value}</div>
  }

  if (!mounted) {
    return (
      <div className={cn("space-y-2", className)} aria-busy="true">
        <div className="h-3 w-3/4 animate-pulse rounded bg-slate-100" />
        <div className="h-3 w-1/2 animate-pulse rounded bg-slate-100" />
      </div>
    )
  }

  return <div className={cn("rte-viewer", className)} dangerouslySetInnerHTML={{ __html: html }} />
}
