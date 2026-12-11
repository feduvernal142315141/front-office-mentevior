"use client"

import { forwardRef, memo, useCallback, useEffect, useId, useImperativeHandle, useMemo, useRef, useState } from "react"
import type { Editor } from "@tiptap/react"
import { EditorContent } from "@tiptap/react"
import { createPortal } from "react-dom"
import { NodeSelection } from "@tiptap/pm/state"
import { cn } from "@/lib/utils"
import { toast } from "@/lib/compat/sonner"
import { DEFAULT_IMAGE_POLICY, resolveFeatures, VARIANT_HEIGHTS } from "./config/features"
import { blockInsertPosition, insertImageFiles, measureImageUrl } from "./core/image-upload"
import { escapeHtml, countWords } from "./core/serialize"
import { isSafeImageUrl } from "./core/url"
import { serializeEditor, useRichTextEditor } from "./hooks/use-rich-text-editor"
import { LinkBubbleMenu, TableBubbleMenu, TextBubbleMenu } from "./menus/BubbleMenus"
import { ImageMenu } from "./menus/ImageMenu"
import { SearchReplacePanel } from "./panels/SearchReplacePanel"
import { Toolbar as ToolbarBase } from "./toolbar/Toolbar"
import type { RichTextEditorHandle, RichTextEditorProps, RichTextImagePolicy } from "./types"
import "./styles/rich-text.css"

/**
 * Mentevior's rich text editor. One engine (Tiptap / ProseMirror) for every variant:
 * "compact" replaces a textarea, "standard" covers descriptions, "full" is a document editor.
 * It reads HTML or legacy plain text and emits HTML ("" when empty).
 */
export const RichTextEditor = forwardRef<RichTextEditorHandle, RichTextEditorProps>(function RichTextEditor(props, ref) {
  const {
    value,
    onChange,
    onBlur,
    name,
    label,
    placeholder,
    disabled = false,
    readOnly = false,
    required = false,
    error,
    hasError,
    helperText,
    minHeight,
    maxHeight,
    maxLength,
    variant = "standard",
    features: featureOverrides,
    onImageUpload,
    imagePolicy: imagePolicyOverrides,
    extraImageProtocols = [],
    onReady,
    autoFocus,
    className,
    id: idProp,
  } = props

  const autoId = useId()
  const id = idProp ?? `rte-${autoId.replace(/:/g, "")}`
  const labelId = `${id}-label`
  const messageId = `${id}-message`
  const invalid = !!error || !!hasError
  const editable = !disabled && !readOnly

  // Overrides are compared by content, so an inline object doesn't rebuild the editor
  const featureKey = JSON.stringify(featureOverrides ?? {})
  const features = useMemo(() => resolveFeatures(variant, JSON.parse(featureKey)), [variant, featureKey])
  const imagePolicy: RichTextImagePolicy = useMemo(
    () => ({ ...DEFAULT_IMAGE_POLICY, ...imagePolicyOverrides }),
    [imagePolicyOverrides],
  )
  const heights = VARIANT_HEIGHTS[variant]

  const [searchOpen, setSearchOpen] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const [linkRequest, setLinkRequest] = useState(0)

  const onImageError = useCallback((message: string) => toast.error(message), [])

  const attributes = useMemo(() => {
    const attrs: Record<string, string> = {
      id,
      role: "textbox",
      "aria-multiline": "true",
      class: "rte-content focus:outline-none",
      spellcheck: "true",
    }
    if (label) attrs["aria-labelledby"] = labelId
    else attrs["aria-label"] = placeholder || "Rich text editor"
    if (invalid) attrs["aria-invalid"] = "true"
    if (required) attrs["aria-required"] = "true"
    if (readOnly) attrs["aria-readonly"] = "true"
    if (disabled) attrs["aria-disabled"] = "true"
    if (error || helperText) attrs["aria-describedby"] = messageId
    return attrs
  }, [id, label, labelId, placeholder, invalid, required, readOnly, disabled, error, helperText, messageId])

  const editor = useRichTextEditor({
    value,
    onChange,
    onBlur,
    features,
    placeholder,
    maxLength,
    editable,
    autoFocus,
    uploader: onImageUpload,
    imagePolicy,
    extraImageProtocols,
    onImageError,
    attributes,
    onLinkShortcut: () => setLinkRequest((n) => n + 1),
    onSearchShortcut: () => setSearchOpen(true),
    onFullscreenShortcut: () => setFullscreen((v) => !v),
  })

  const handle = useMemo<RichTextEditorHandle>(
    () => ({
      focus: () => editor?.commands.focus("end"),
      getHTML: () => (editor ? serializeEditor(editor, extraImageProtocols) : ""),
      getText: () => editor?.getText({ blockSeparator: "\n" }) ?? "",
      clear: () => {
        editor?.commands.clearContent(true)
      },
      isEmpty: () => editor?.isEmpty ?? true,
    }),
    [editor, extraImageProtocols],
  )
  useImperativeHandle(ref, () => handle, [handle])

  const onReadyRef = useRef(onReady)
  onReadyRef.current = onReady
  useEffect(() => {
    if (editor) onReadyRef.current?.(handle)
  }, [editor, handle])

  // Esc leaves full screen; the page behind doesn't scroll meanwhile
  useEffect(() => {
    if (!fullscreen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !searchOpen) setFullscreen(false)
    }
    const previous = document.body.style.overflow
    document.body.style.overflow = "hidden"
    window.addEventListener("keydown", onKey)
    return () => {
      document.body.style.overflow = previous
      window.removeEventListener("keydown", onKey)
    }
  }, [fullscreen, searchOpen])

  const onImageFiles = useCallback(
    (files: File[]) => {
      if (!editor || !onImageUpload) return
      void insertImageFiles(editor, files, { uploader: onImageUpload, policy: imagePolicy, onError: onImageError })
    },
    [editor, onImageUpload, imagePolicy, onImageError],
  )

  const onImageUrl = useCallback(
    async (src: string, alt: string) => {
      if (!editor || !isSafeImageUrl(src)) return
      const position = blockInsertPosition(editor)
      const naturalRatio = await measureImageUrl(src)
      if (editor.isDestroyed) return
      const image = { type: "image", attrs: { src, alt, naturalRatio } }
      if (position !== undefined) editor.chain().focus().insertContentAt(position, image).run()
      else editor.chain().focus().insertImage({ src, alt, naturalRatio }).run()
    },
    [editor],
  )

  // The new image is uploaded next to the old one; the old one goes away only once the
  // upload succeeded, so a failed replace never loses the original
  const onReplaceImage = useCallback(
    (file: File) => {
      if (!editor || !onImageUpload) return
      const { selection } = editor.state
      if (!(selection instanceof NodeSelection) || selection.node.type.name !== "image") return
      const oldSrc = selection.node.attrs.src as string
      void insertImageFiles(editor, [file], {
        uploader: onImageUpload,
        policy: imagePolicy,
        onError: onImageError,
        position: selection.to,
        onUploaded: () => {
          let target: number | null = null
          editor.state.doc.descendants((node, pos) => {
            if (target === null && node.type.name === "image" && node.attrs.src === oldSrc) target = pos
            return target === null
          })
          if (target !== null) {
            const at = target
            editor.chain().command(({ tr }) => {
              const old = tr.doc.nodeAt(at)
              if (!old) return false
              tr.delete(at, at + old.nodeSize)
              // The new image takes the old one's place, caption, alt text, size and alignment
              const fresh = tr.doc.nodeAt(at)
              if (fresh?.type.name === "image") {
                const { caption, alt, width, align } = old.attrs
                tr.setNodeMarkup(at, undefined, { ...fresh.attrs, caption, alt: alt || fresh.attrs.alt, width, align })
              }
              return true
            }).run()
          }
        },
      })
    },
    [editor, onImageUpload, imagePolicy, onImageError],
  )

  const onPastePlainText = useCallback(async () => {
    if (!editor) return
    try {
      const text = await navigator.clipboard.readText()
      if (!text) return
      const html = text
        .replace(/\r\n?/g, "\n")
        .split(/\n{2,}/)
        .map((block) => `<p>${escapeHtml(block).replace(/\n/g, "<br>")}</p>`)
        .join("")
      editor.chain().focus().insertContent(html).run()
    } catch {
      toast.info("Your browser blocked clipboard access. Use Ctrl+Shift+V (⌘⇧V on Mac) to paste as plain text.")
    }
  }, [editor])

  const toggleSearch = useCallback(() => setSearchOpen((v) => !v), [])
  const toggleFullscreen = useCallback(() => setFullscreen((v) => !v), [])

  const minH = minHeight ?? heights.min
  const maxH = maxHeight ?? heights.max
  const showToolbar = !readOnly && !!editor

  const shell = (
    <div
      className={cn(
        "rte-shell group/rte relative flex flex-col overflow-hidden rounded-2xl border bg-white transition-[border-color,box-shadow] duration-200",
        "border-slate-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.7)] hover:border-slate-300",
        "focus-within:border-blue-500 focus-within:shadow-[0_0_0_4px_rgba(37,99,235,0.12)]",
        invalid && "border-red-400 focus-within:border-red-500 focus-within:shadow-[0_0_0_4px_rgba(220,38,38,0.12)] hover:border-red-400",
        disabled && "cursor-not-allowed bg-slate-50 opacity-70 hover:border-slate-200",
        readOnly && "border-slate-200 bg-slate-50/40",
        fullscreen && "fixed inset-3 z-[70] rounded-2xl shadow-2xl sm:inset-6",
      )}
      data-variant={variant}
      data-fullscreen={fullscreen || undefined}
    >
      {showToolbar && (
        <Toolbar
          editor={editor}
          features={features}
          imagePolicy={imagePolicy}
          canUploadImages={!!onImageUpload}
          onImageFiles={onImageFiles}
          onImageUrl={onImageUrl}
          searchOpen={searchOpen}
          onToggleSearch={toggleSearch}
          fullscreen={fullscreen}
          onToggleFullscreen={toggleFullscreen}
          onPastePlainText={onPastePlainText}
          linkRequest={linkRequest}
          sticky={variant === "full"}
        />
      )}
      {showToolbar && searchOpen && features.has("searchReplace") && (
        <SearchReplacePanel editor={editor} onClose={() => setSearchOpen(false)} />
      )}
      <div
        className={cn("rte-scroll relative flex-1 overflow-y-auto", variant === "full" && "bg-slate-50/50")}
        style={fullscreen ? undefined : { minHeight: minH, maxHeight: maxH }}
        onClick={(e) => {
          // Clicking the empty area under the text puts the cursor at the end
          if (editor && editable && e.target === e.currentTarget) editor.commands.focus("end")
        }}
      >
        {editor ? (
          <EditorContent
            editor={editor}
            className={cn(
              "rte-surface h-full",
              variant === "full" ? "rte-surface--page" : "px-4 py-3",
              variant === "compact" && "rte-surface--compact",
            )}
          />
        ) : (
          <div className="space-y-2 px-4 py-4" aria-hidden>
            <div className="h-3 w-2/3 animate-pulse rounded bg-slate-100" />
            <div className="h-3 w-1/2 animate-pulse rounded bg-slate-100" />
          </div>
        )}
      </div>
      {editor && editable && features.has("bubbleMenu") && (
        <>
          <TextBubbleMenu editor={editor} features={features} />
          {features.has("link") && <LinkBubbleMenu editor={editor} features={features} />}
          {features.has("image") && (
            <ImageMenu editor={editor} onReplace={onReplaceImage} canReplace={!!onImageUpload} />
          )}
          {features.has("table") && <TableBubbleMenu editor={editor} features={features} />}
        </>
      )}
      {editor && editable && !features.has("bubbleMenu") && features.has("link") && <LinkBubbleMenu editor={editor} features={features} />}
      {features.has("counter") && editor && <EditorCounter editor={editor} maxLength={maxLength} />}
    </div>
  )

  return (
    <div className={cn("w-full", className)} data-rte-field={name}>
      {label && (
        <label
          id={labelId}
          htmlFor={id}
          onClick={() => editor?.commands.focus()}
          className="mb-1.5 block text-sm font-medium text-slate-700"
        >
          {label}
          {required && <span className="ml-1 text-[#2563EB]">*</span>}
        </label>
      )}
      {fullscreen && typeof document !== "undefined" ? (
        <>
          <div className="rte-placeholder rounded-2xl border border-dashed border-slate-200 bg-slate-50" style={{ minHeight: minH }} />
          {createPortal(
            <>
              <div className="fixed inset-0 z-[69] bg-slate-900/40 backdrop-blur-sm" onClick={() => setFullscreen(false)} />
              {shell}
            </>,
            document.body,
          )}
        </>
      ) : (
        shell
      )}
      {(error || helperText) && (
        <p id={messageId} className={cn("mt-1.5 text-xs", error ? "text-red-600" : "text-slate-500")} role={error ? "alert" : undefined}>
          {error || helperText}
        </p>
      )}
      {name && <input type="hidden" name={name} value={value ?? ""} readOnly />}
    </div>
  )
})

/** La barra se actualiza sola con el estado del editor: no hace falta redibujarla con el campo */
const Toolbar = memo(ToolbarBase)

/**
 * Contador de palabras y caracteres. Se suscribe al editor por su cuenta, así que escribir solo
 * redibuja esta línea y no el editor completo con su barra de herramientas.
 */
function EditorCounter({ editor, maxLength }: { editor: Editor; maxLength?: number }) {
  const [counts, setCounts] = useState<{ characters: number; words: number } | null>(null)
  useEffect(() => {
    let frame = 0
    const measure = () => {
      cancelAnimationFrame(frame)
      // Una medición por cuadro aunque se escriba más rápido
      frame = requestAnimationFrame(() => {
        const storage = editor.storage.characterCount
        if (editor.isDestroyed || !storage) return
        setCounts({ characters: storage.characters() as number, words: countWords(editor.getText({ blockSeparator: " " })) })
      })
    }
    editor.on("create", measure)
    editor.on("update", measure)
    measure()
    return () => {
      cancelAnimationFrame(frame)
      editor.off("create", measure)
      editor.off("update", measure)
    }
  }, [editor])
  if (!counts) return null
  const overLimit = !!maxLength && counts.characters >= maxLength
  return (
    <div className="flex items-center justify-end gap-3 border-t border-slate-100 bg-white/80 px-3 py-1.5 text-[11px] tabular-nums text-slate-500">
      <span>
        {counts.words} {counts.words === 1 ? "word" : "words"}
      </span>
      <span className={cn(overLimit && "font-semibold text-red-600")}>
        {counts.characters}
        {maxLength ? ` / ${maxLength}` : ""} characters
      </span>
    </div>
  )
}
