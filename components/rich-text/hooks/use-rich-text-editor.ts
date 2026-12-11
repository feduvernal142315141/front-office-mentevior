"use client"

import { useEffect, useMemo, useRef } from "react"
import { useEditor, type Editor } from "@tiptap/react"
import { buildExtensions } from "../extensions"
import { cleanPastedHtml, sanitizeRichText } from "../core/sanitize"
import { toEditorHtml } from "../core/serialize"
import { insertImageFiles } from "../core/image-upload"
import type { RichTextFeatureSet, RichTextImagePolicy, RichTextImageUploader } from "../types"

/** The value the editor hands to the form: "" when empty, never a blob preview unless allowed */
export function serializeEditor(editor: Editor, extraImageProtocols: readonly string[] = []): string {
  if (editor.isEmpty) return ""
  // Empty paragraphs at the very end (the editor keeps one after a table or image) mean nothing
  const html = editor.getHTML().replace(/(<p><\/p>)+$/, "")
  // Schema output is already safe; images are re-checked so an upload still in progress
  // (a local blob: preview) is never saved
  return html.includes("<img") ? sanitizeRichText(html, { extraImageProtocols }) : html
}

/**
 * Cuánto espera el editor, después de la última tecla, para avisar al formulario. Serializar el
 * documento y redibujar un formulario grande en cada tecla hace que escribir rápido se trabe.
 * Al salir del campo (o al desmontarse) se avisa de inmediato, así que guardar nunca pierde texto.
 */
export const CHANGE_DEBOUNCE_MS = 200

interface UseRichTextEditorOptions {
  value: string | null | undefined
  onChange?: (html: string) => void
  onBlur?: () => void
  features: RichTextFeatureSet
  placeholder?: string
  maxLength?: number
  editable: boolean
  autoFocus?: boolean
  uploader?: RichTextImageUploader
  imagePolicy: RichTextImagePolicy
  extraImageProtocols: readonly string[]
  onImageError: (message: string) => void
  attributes: Record<string, string>
  /** Toolbar actions reachable from the keyboard (Mod-K, Mod-F, Mod-Shift-F) */
  onLinkShortcut?: () => void
  onSearchShortcut?: () => void
  onFullscreenShortcut?: () => void
}

export function useRichTextEditor(options: UseRichTextEditorOptions) {
  const { value, features, placeholder, maxLength, editable, autoFocus, extraImageProtocols, attributes } = options

  // Latest callbacks without rebuilding the editor on every render
  const callbacks = useRef(options)
  callbacks.current = options
  const editorRef = useRef<Editor | null>(null)
  // What the editor last emitted: a value coming back from the parent that equals it is ours
  const lastEmitted = useRef<string | null | undefined>(value)
  // Cambios del documento aún no avisados al formulario
  const pendingTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const flushChange = (instance: Editor | null = editorRef.current) => {
    if (pendingTimer.current) {
      clearTimeout(pendingTimer.current)
      pendingTimer.current = null
    }
    if (!instance || instance.isDestroyed) return
    const html = serializeEditor(instance, callbacks.current.extraImageProtocols)
    if (html === lastEmitted.current) return
    lastEmitted.current = html
    callbacks.current.onChange?.(html)
  }
  const flushRef = useRef(flushChange)
  flushRef.current = flushChange

  const featureKey = useMemo(() => [...features].sort().join(","), [features])
  const protocolKey = extraImageProtocols.join(",")

  const extensions = useMemo(
    () =>
      buildExtensions({
        features,
        placeholder,
        maxLength,
        onImageFiles: (files, position) => {
          const editor = editorRef.current
          const { uploader, imagePolicy, onImageError } = callbacks.current
          if (!editor) return
          if (!uploader) {
            onImageError("Images can't be uploaded here yet. Insert an image by URL instead.")
            return
          }
          void insertImageFiles(editor, files, { uploader, policy: imagePolicy, onError: onImageError, position })
        },
        shortcuts: {
          onLink: () => callbacks.current.onLinkShortcut?.(),
          onSearch: () => callbacks.current.onSearchShortcut?.(),
          onFullscreen: () => callbacks.current.onFullscreenShortcut?.(),
        },
      }),
    // `features` is represented by featureKey; callbacks are read through the ref
    [featureKey, placeholder, maxLength],
  )

  const editor = useEditor(
    {
      extensions,
      content: toEditorHtml(value, { extraImageProtocols }),
      editable,
      autofocus: autoFocus ? "end" : false,
      // Next.js renders on the server: the editor only mounts in the browser
      immediatelyRender: false,
      shouldRerenderOnTransaction: false,
      editorProps: {
        attributes,
        transformPastedHTML: (html) => cleanPastedHtml(html, { extraImageProtocols }),
      },
      onUpdate: ({ editor: instance }) => {
        if (pendingTimer.current) clearTimeout(pendingTimer.current)
        pendingTimer.current = setTimeout(() => flushRef.current(instance), CHANGE_DEBOUNCE_MS)
      },
      onBlur: ({ editor: instance }) => {
        flushRef.current(instance)
        callbacks.current.onBlur?.()
      },
      // Antes de destruirse (cerrar un modal, cambiar de pantalla) avisa lo último que se escribió
      onDestroy: () => flushRef.current(),
    },
    [extensions, protocolKey],
  )

  editorRef.current = editor

  // Al desmontar el campo se avisa el texto pendiente (useEditor destruye el editor después)
  useEffect(() => () => flushRef.current(), [])

  // A value set from outside (async load, form reset, another field) replaces the content.
  // Our own emissions come back as `value` and are ignored, so typing never loops.
  useEffect(() => {
    if (!editor || editor.isDestroyed) return
    if (value === lastEmitted.current) return
    // Mientras hay texto sin avisar, lo que se está escribiendo manda sobre el valor del formulario
    if (pendingTimer.current) return
    lastEmitted.current = value
    const next = toEditorHtml(value, { extraImageProtocols })
    if (next === serializeEditor(editor, extraImageProtocols)) return
    editor.commands.setContent(next, { emitUpdate: false })
  }, [editor, value, protocolKey])

  useEffect(() => {
    if (editor && !editor.isDestroyed && editor.isEditable !== editable) editor.setEditable(editable, false)
  }, [editor, editable])

  const attributesKey = JSON.stringify(attributes)
  useEffect(() => {
    if (!editor || editor.isDestroyed) return
    editor.setOptions({ editorProps: { ...editor.options.editorProps, attributes } })
  }, [editor, attributesKey])

  return editor
}
