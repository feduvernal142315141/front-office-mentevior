"use client"

import { useEffect, useRef, useState } from "react"
import { useEditorState, type Editor } from "@tiptap/react"
import { BubbleMenu } from "@tiptap/react/menus"
import { NodeSelection } from "@tiptap/pm/state"
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Copy,
  Crop,
  ExternalLink,
  FlipHorizontal2,
  FlipVertical2,
  ImageUp,
  Link2,
  MoreHorizontal,
  Proportions,
  RotateCcw,
  RotateCcwSquare,
  RotateCwSquare,
  Sparkles,
  Trash2,
  WrapText,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { IMAGE_ASPECTS, normalizeAngle, widthAfterRotation } from "../core/image-geometry"
import { normalizeLinkUrl } from "../core/url"
import type { FigureImageAttrs, ImageAlign, ImageFrame, ImageWrap } from "../extensions/figure-image"
import { POPOVER_CLASS, ToolbarButton, ToolbarSeparator } from "../toolbar/primitives"

const BUBBLE_CLASS =
  "z-[60] flex items-center gap-0.5 rounded-xl border border-slate-200 bg-white p-1 shadow-xl shadow-slate-900/15"
const MENU_CLASS = "z-[95] min-w-[210px] rounded-xl border-slate-200 bg-white p-1.5 text-slate-700 shadow-xl shadow-slate-900/10"
const ITEM = "gap-2.5 rounded-lg"

type Position = { align: ImageAlign; wrap: ImageWrap }
const POSITIONS: { label: string; hint: string; icon: typeof AlignLeft; value: Position }[] = [
  { label: "In line, left", hint: "On its own line", icon: AlignLeft, value: { align: "left", wrap: "none" } },
  { label: "In line, centered", hint: "On its own line", icon: AlignCenter, value: { align: "center", wrap: "none" } },
  { label: "In line, right", hint: "On its own line", icon: AlignRight, value: { align: "right", wrap: "none" } },
  { label: "Wrap text, image left", hint: "Text flows on the right", icon: WrapText, value: { align: "left", wrap: "left" } },
  { label: "Wrap text, image right", hint: "Text flows on the left", icon: WrapText, value: { align: "right", wrap: "right" } },
]

const FRAMES: { value: ImageFrame; label: string }[] = [
  { value: "border", label: "Border" },
  { value: "rounded", label: "Rounded corners" },
  { value: "shadow", label: "Shadow" },
]

/** Menus inside a bubble open inside it: focus moving into them must not hide the bubble */
function useBubbleContainer() {
  const ref = useRef<HTMLDivElement>(null)
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  useEffect(() => setContainer(ref.current), [])
  return { ref, container }
}

/**
 * Everything you can do to a selected image, grouped so the bar stays short:
 * position and text wrap · size · rotate and flip · crop · style · link · alt text · more.
 */
export function ImageMenu({
  editor,
  onReplace,
  canReplace,
}: {
  editor: Editor
  onReplace: (file: File) => void
  canReplace: boolean
}) {
  const { ref, container } = useBubbleContainer()
  const fileRef = useRef<HTMLInputElement>(null)
  const attrs = useEditorState({
    editor,
    selector: ({ editor: e }) => (!e.isDestroyed && e.isActive("image") ? (e.getAttributes("image") as FigureImageAttrs) : null),
  })
  const update = (next: Partial<FigureImageAttrs>) => editor.chain().focus().updateImage(next).run()
  const frame = attrs?.frame ?? []
  const position = POSITIONS.find((p) => p.value.align === attrs?.align && p.value.wrap === attrs?.wrap) ?? POSITIONS[1]

  const rotateBy = (delta: number) => {
    if (!attrs) return
    const rotate = normalizeAngle(attrs.rotate + delta)
    const naturalRatio = attrs.naturalRatio ?? naturalRatioFromDom(editor)
    update({ rotate, naturalRatio, width: widthAfterRotation({ ...attrs, naturalRatio }, rotate) })
  }

  const duplicate = () => {
    const { selection } = editor.state
    if (!(selection instanceof NodeSelection)) return
    const copy = { type: "image", attrs: { ...selection.node.attrs, uploadId: null } }
    editor.chain().focus().insertContentAt(selection.to, copy).run()
  }

  return (
    <BubbleMenu
      ref={ref}
      editor={editor}
      pluginKey="rteImageBubble"
      options={{ placement: "top", offset: 44, flip: true, shift: { padding: 8 } }}
      shouldShow={({ editor: e, state: s }) => e.isEditable && s.selection instanceof NodeSelection && s.selection.node.type.name === "image"}
      className={BUBBLE_CLASS}
    >
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <ToolbarButton icon={position.icon} label="Position and text wrapping" showChevron className="w-auto px-1.5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent container={container} className={MENU_CLASS} onCloseAutoFocus={(e) => e.preventDefault()}>
          {POSITIONS.map((p) => (
            <DropdownMenuItem key={p.label} className={cn(ITEM, p === position && "bg-blue-50 text-blue-700")} onSelect={() => update(p.value)}>
              <p.icon className={cn("h-4 w-4", p.value.wrap === "right" && "-scale-x-100")} aria-hidden />
              <span className="flex flex-col">
                <span>{p.label}</span>
                <span className="text-[11px] text-slate-400">{p.hint}</span>
              </span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <ToolbarButton icon={Proportions} label="Size" text={`${attrs?.width ?? 100}%`} showChevron className="w-auto px-1.5 tabular-nums" />
        </DropdownMenuTrigger>
        <DropdownMenuContent container={container} className={cn(MENU_CLASS, "min-w-[150px]")} onCloseAutoFocus={(e) => e.preventDefault()}>
          <DropdownMenuLabel className="text-[11px] uppercase tracking-wide text-slate-500">Width of the text column</DropdownMenuLabel>
          {[25, 33, 50, 66, 75, 100].map((w) => (
            <DropdownMenuItem key={w} className={cn(ITEM, "tabular-nums", attrs?.width === w && "bg-blue-50 text-blue-700")} onSelect={() => update({ width: w })}>
              {w === 100 ? "Full width" : `${w}%`}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <p className="px-2 py-1 text-[11px] leading-snug text-slate-400">Or drag a corner (keeps the shape) or a side (reshapes).</p>
        </DropdownMenuContent>
      </DropdownMenu>

      <ToolbarSeparator />

      <ToolbarButton
        icon={RotateCcwSquare}
        label="Rotate left 90°"
        onClick={() => rotateBy(-90)}
      />
      <ToolbarButton
        icon={RotateCwSquare}
        label="Rotate right 90°"
        onClick={() => rotateBy(90)}
      />
      <ToolbarButton icon={FlipHorizontal2} label="Flip horizontally" active={!!attrs?.flipX} onClick={() => update({ flipX: !attrs?.flipX })} />
      <ToolbarButton icon={FlipVertical2} label="Flip vertically" active={!!attrs?.flipY} onClick={() => update({ flipY: !attrs?.flipY })} />

      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <ToolbarButton icon={Crop} label="Crop to a shape" active={!!attrs?.displayRatio} showChevron className="w-auto px-1.5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent container={container} className={MENU_CLASS} onCloseAutoFocus={(e) => e.preventDefault()}>
          {IMAGE_ASPECTS.map((a) => {
            const current = a.value === null ? !attrs?.displayRatio : Math.abs((attrs?.displayRatio ?? 0) - a.value) < 0.01
            return (
              <DropdownMenuItem
                key={a.label}
                className={cn(ITEM, current && "bg-blue-50 text-blue-700")}
                onSelect={() => update({ displayRatio: a.value === null ? null : Math.round(a.value * 10000) / 10000 })}
              >
                {a.label}
              </DropdownMenuItem>
            )
          })}
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <ToolbarButton icon={Sparkles} label="Style" active={frame.length > 0} showChevron className="w-auto px-1.5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent container={container} className={MENU_CLASS} onCloseAutoFocus={(e) => e.preventDefault()}>
          {FRAMES.map((f) => (
            <DropdownMenuCheckboxItem
              key={f.value}
              className="rounded-lg"
              checked={frame.includes(f.value)}
              onSelect={(e) => e.preventDefault()}
              // Without moving the focus, so the menu stays open to tick several
              onCheckedChange={(on) => editor.commands.updateImage({ frame: on ? [...frame, f.value] : frame.filter((x) => x !== f.value) })}
            >
              {f.label}
            </DropdownMenuCheckboxItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <ToolbarSeparator />

      <Popover>
        <PopoverTrigger asChild>
          <ToolbarButton icon={Link2} label={attrs?.href ? "Edit image link" : "Link the image"} active={!!attrs?.href} />
        </PopoverTrigger>
        <PopoverContent container={container} className={cn(POPOVER_CLASS, "w-[280px]")}>
          <ImageLinkForm initial={attrs?.href ?? ""} onSave={(href) => update({ href })} />
        </PopoverContent>
      </Popover>

      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            className={cn(
              "h-8 rounded-lg px-2 text-xs font-semibold text-slate-600 hover:bg-slate-100",
              !attrs?.alt && "text-amber-700",
            )}
            title={attrs?.alt ? `Alt text: ${attrs.alt}` : "Add alt text (describes the image for screen readers)"}
          >
            ALT
          </button>
        </PopoverTrigger>
        <PopoverContent container={container} className={cn(POPOVER_CLASS, "w-[280px]")}>
          <AltTextForm initial={attrs?.alt ?? ""} onSave={(alt) => update({ alt })} />
        </PopoverContent>
      </Popover>

      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <ToolbarButton icon={MoreHorizontal} label="More image options" />
        </DropdownMenuTrigger>
        <DropdownMenuContent container={container} align="end" className={MENU_CLASS} onCloseAutoFocus={(e) => e.preventDefault()}>
          {canReplace && (
            <DropdownMenuItem className={ITEM} onSelect={() => fileRef.current?.click()}>
              <ImageUp className="h-4 w-4" aria-hidden /> Replace image…
            </DropdownMenuItem>
          )}
          <DropdownMenuItem className={ITEM} onSelect={duplicate}>
            <Copy className="h-4 w-4" aria-hidden /> Duplicate
          </DropdownMenuItem>
          {attrs?.src && !attrs.src.startsWith("blob:") && (
            <DropdownMenuItem className={ITEM} onSelect={() => window.open(attrs.src, "_blank", "noopener,noreferrer")}>
              <ExternalLink className="h-4 w-4" aria-hidden /> Open original
            </DropdownMenuItem>
          )}
          <DropdownMenuItem className={ITEM} onSelect={() => editor.chain().focus().resetImage().run()}>
            <RotateCcw className="h-4 w-4" aria-hidden /> Reset size, rotation and crop
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem className={cn(ITEM, "text-red-600 focus:text-red-700")} onSelect={() => editor.chain().focus().deleteSelection().run()}>
            <Trash2 className="h-4 w-4" aria-hidden /> Delete image
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        aria-label="Replace image"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ""
          if (file) onReplace(file)
        }}
      />
    </BubbleMenu>
  )
}

function AltTextForm({ initial, onSave }: { initial: string; onSave: (alt: string) => void }) {
  const [alt, setAlt] = useState(initial)
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault()
        onSave(alt.trim())
      }}
    >
      <label className="text-xs font-medium text-slate-600" htmlFor="rte-alt">
        Alt text
      </label>
      <textarea
        id="rte-alt"
        value={alt}
        onChange={(e) => setAlt(e.target.value)}
        rows={3}
        placeholder="Describe the image for people who can't see it"
        className="w-full resize-none rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
      />
      <div className="flex justify-end">
        <button type="submit" className="h-8 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700">
          Save
        </button>
      </div>
    </form>
  )
}

function ImageLinkForm({ initial, onSave }: { initial: string; onSave: (href: string | null) => void }) {
  const [url, setUrl] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (!url.trim()) {
          onSave(null)
          return
        }
        const href = normalizeLinkUrl(url)
        if (!href) {
          setError("Enter a valid web address")
          return
        }
        onSave(href)
      }}
    >
      <label className="text-xs font-medium text-slate-600" htmlFor="rte-image-link">
        Link (opens in a new tab)
      </label>
      <input
        id="rte-image-link"
        value={url}
        onChange={(e) => {
          setUrl(e.target.value)
          setError(null)
        }}
        placeholder="https://example.com"
        aria-invalid={!!error}
        className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 aria-[invalid=true]:border-red-400"
      />
      {error && <p className="text-xs text-red-600">{error}</p>}
      <div className="flex justify-between">
        {initial ? (
          <button type="button" onClick={() => onSave(null)} className="h-8 rounded-lg px-2 text-xs font-medium text-red-600 hover:bg-red-50">
            Remove link
          </button>
        ) : (
          <span />
        )}
        <button type="submit" className="h-8 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700">
          Save
        </button>
      </div>
    </form>
  )
}

/** The selected image's natural ratio read from the page, for images stored without one */
function naturalRatioFromDom(editor: Editor): number | null {
  const { selection } = editor.state
  if (!(selection instanceof NodeSelection)) return null
  const img = (editor.view.nodeDOM(selection.from) as HTMLElement | null)?.querySelector?.("img")
  return img && img.naturalWidth && img.naturalHeight ? Math.round((img.naturalWidth / img.naturalHeight) * 10000) / 10000 : null
}
