"use client"

import { useEffect, useRef, useState } from "react"
import { useEditorState, type Editor } from "@tiptap/react"
import { BubbleMenu } from "@tiptap/react/menus"
import { CellSelection } from "@tiptap/pm/tables"
import { NodeSelection } from "@tiptap/pm/state"
import {
  AlignCenter,
  ArrowDownToLine,
  ArrowLeftToLine,
  ArrowRightToLine,
  ArrowUpToLine,
  Bold,
  Columns2,
  ExternalLink,
  Highlighter,
  Italic,
  Link2,
  Link2Off,
  PaintBucket,
  Pencil,
  RemoveFormatting,
  Rows2,
  SquareSplitHorizontal,
  Strikethrough,
  TableCellsMerge,
  Trash2,
  Underline,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { RichTextFeatureSet } from "../types"
import { HIGHLIGHT_COLORS } from "../config/palette"
import { ColorPicker } from "../toolbar/ColorPicker"
import { toHexColor } from "../core/color"
import { LinkForm } from "../toolbar/LinkForm"
import { POPOVER_CLASS, ToolbarButton, ToolbarSeparator } from "../toolbar/primitives"
import type { CellVerticalAlign, TableBorder } from "../extensions/tables"

const BUBBLE_CLASS =
  "z-[60] flex items-center gap-0.5 rounded-xl border border-slate-200 bg-white p-1 shadow-xl shadow-slate-900/15"
const MENU_CLASS = "z-[95] min-w-[200px] rounded-xl border-slate-200 bg-white text-slate-700 p-1.5 shadow-xl shadow-slate-900/10"

/**
 * Menus and popovers of a bubble open inside the bubble itself: moving the focus into them
 * then doesn't count as leaving the editor, so the bubble stays and keeps them anchored.
 */
function useBubbleContainer() {
  const ref = useRef<HTMLDivElement>(null)
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  useEffect(() => setContainer(ref.current), [])
  return { ref, container }
}

interface MenuProps {
  editor: Editor
  features: RichTextFeatureSet
}

/** Formatting for selected text, as in Google Docs or Notion */
export function TextBubbleMenu({ editor, features }: MenuProps) {
  const { ref: bubbleRef, container } = useBubbleContainer()
  const [linkOpen, setLinkOpen] = useState(false)
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      strike: e.isActive("strike"),
      link: e.isActive("link"),
      highlight: toHexColor(e.getAttributes("highlight").color as string | undefined),
    }),
  })
  const chain = () => editor.chain().focus()

  return (
    <BubbleMenu
      ref={bubbleRef}
      editor={editor}
      pluginKey="rteTextBubble"
      options={{ placement: "top", offset: 8, flip: true, shift: { padding: 8 } }}
      shouldShow={({ editor: e, state: s, from, to }) => {
        if (!e.isEditable || from === to || s.selection instanceof NodeSelection || s.selection instanceof CellSelection) return false
        return !e.isActive("codeBlock") && s.doc.textBetween(from, to).trim().length > 0
      }}
      className={BUBBLE_CLASS}
    >
      {features.has("bold") && <ToolbarButton icon={Bold} label="Bold" shortcut="Mod-b" active={state.bold} onClick={() => chain().toggleBold().run()} />}
      {features.has("italic") && <ToolbarButton icon={Italic} label="Italic" shortcut="Mod-i" active={state.italic} onClick={() => chain().toggleItalic().run()} />}
      {features.has("underline") && (
        <ToolbarButton icon={Underline} label="Underline" shortcut="Mod-u" active={state.underline} onClick={() => chain().toggleUnderline().run()} />
      )}
      {features.has("strike") && (
        <ToolbarButton icon={Strikethrough} label="Strikethrough" shortcut="Mod-Shift-s" active={state.strike} onClick={() => chain().toggleStrike().run()} />
      )}
      {features.has("highlight") && (
        <Popover>
          <PopoverTrigger asChild>
            <ToolbarButton icon={Highlighter} label="Highlight" active={!!state.highlight} />
          </PopoverTrigger>
          <PopoverContent container={container} className={cn(POPOVER_CLASS, "w-auto")} onOpenAutoFocus={(e) => e.preventDefault()}>
            <ColorPicker
              title="Highlight"
              colors={HIGHLIGHT_COLORS}
              value={state.highlight}
              onSelect={(color) => chain().setHighlight({ color }).run()}
              onClear={() => chain().unsetHighlight().run()}
              clearLabel="None"
            />
          </PopoverContent>
        </Popover>
      )}
      {features.has("link") && (
        <Popover open={linkOpen} onOpenChange={setLinkOpen}>
          <PopoverTrigger asChild>
            <ToolbarButton icon={Link2} label={state.link ? "Edit link" : "Link"} shortcut="Mod-k" active={state.link} />
          </PopoverTrigger>
          <PopoverContent container={container} className={cn(POPOVER_CLASS, "w-auto")} onOpenAutoFocus={(e) => e.preventDefault()}>
            <LinkForm editor={editor} onDone={() => setLinkOpen(false)} />
          </PopoverContent>
        </Popover>
      )}
      {features.has("clearFormatting") && (
        <>
          <ToolbarSeparator />
          <ToolbarButton icon={RemoveFormatting} label="Clear formatting" shortcut="Mod-\\" onClick={() => chain().unsetAllMarks().run()} />
        </>
      )}
    </BubbleMenu>
  )
}

/** With the cursor inside a link: see where it goes, open, edit or remove it */
export function LinkBubbleMenu({ editor }: MenuProps) {
  const [editing, setEditing] = useState(false)
  const href = useEditorState({ editor, selector: ({ editor: e }) => (e.getAttributes("link").href as string | undefined) ?? "" })

  return (
    <BubbleMenu
      editor={editor}
      pluginKey="rteLinkBubble"
      options={{ placement: "bottom-start", offset: 6, flip: true, shift: { padding: 8 }, onHide: () => setEditing(false) }}
      shouldShow={({ editor: e, from, to }) => e.isEditable && from === to && e.isActive("link")}
      className={cn(BUBBLE_CLASS, editing && "p-3")}
    >
      {editing ? (
        <LinkForm editor={editor} onDone={() => setEditing(false)} />
      ) : (
        <>
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="flex max-w-[240px] items-center gap-1.5 truncate rounded-lg px-2 py-1 text-[13px] text-blue-700 hover:bg-blue-50"
          >
            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span className="truncate">{href.replace(/^mailto:|^tel:/, "")}</span>
          </a>
          <ToolbarSeparator />
          <ToolbarButton icon={Pencil} label="Edit link" onClick={() => setEditing(true)} />
          <ToolbarButton icon={Link2Off} label="Remove link" onClick={() => editor.chain().focus().extendMarkRange("link").unsetLink().run()} />
        </>
      )}
    </BubbleMenu>
  )
}

/** Inside a table: rows, columns, merge/split, headers, cell color and alignment, borders */
export function TableBubbleMenu({ editor }: MenuProps) {
  const { ref: bubbleRef, container } = useBubbleContainer()
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      canMerge: !e.isDestroyed && e.can().mergeCells(),
      canSplit: !e.isDestroyed && e.can().splitCell(),
      background: toHexColor((e.getAttributes("tableCell").backgroundColor ?? e.getAttributes("tableHeader").backgroundColor) as string | undefined),
      border: ((e.getAttributes("table").border as TableBorder | undefined) ?? "light") as TableBorder,
    }),
  })
  const chain = () => editor.chain().focus()
  const verticals: { value: CellVerticalAlign; label: string }[] = [
    { value: "top", label: "Top" },
    { value: "middle", label: "Middle" },
    { value: "bottom", label: "Bottom" },
  ]

  return (
    <BubbleMenu
      ref={bubbleRef}
      editor={editor}
      pluginKey="rteTableBubble"
      options={{ placement: "top", offset: 8, flip: true, shift: { padding: 8 } }}
      shouldShow={({ editor: e, state: s }) => e.isEditable && e.isActive("table") && !(s.selection instanceof NodeSelection)}
      getReferencedVirtualElement={() => {
        const { view, state: s } = editor
        let depth = s.selection.$anchor.depth
        while (depth > 0 && s.selection.$anchor.node(depth).type.name !== "table") depth--
        if (depth === 0) return null
        const dom = view.nodeDOM(s.selection.$anchor.before(depth)) as HTMLElement | null
        const table = dom?.querySelector?.("table") ?? dom
        return table ? { getBoundingClientRect: () => table.getBoundingClientRect() } : null
      }}
      className={BUBBLE_CLASS}
    >
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <ToolbarButton icon={Rows2} label="Rows" showChevron className="w-auto px-1.5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent container={container} className={MENU_CLASS} onCloseAutoFocus={(e) => e.preventDefault()}>
          <DropdownMenuItem className="gap-2.5 rounded-lg" onSelect={() => chain().addRowBefore().run()}>
            <ArrowUpToLine className="h-4 w-4" aria-hidden /> Insert row above
          </DropdownMenuItem>
          <DropdownMenuItem className="gap-2.5 rounded-lg" onSelect={() => chain().addRowAfter().run()}>
            <ArrowDownToLine className="h-4 w-4" aria-hidden /> Insert row below
          </DropdownMenuItem>
          <DropdownMenuItem className="gap-2.5 rounded-lg" onSelect={() => chain().toggleHeaderRow().run()}>
            <Rows2 className="h-4 w-4" aria-hidden /> Toggle header row
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="gap-2.5 rounded-lg text-red-600 focus:text-red-700" onSelect={() => chain().deleteRow().run()}>
            <Trash2 className="h-4 w-4" aria-hidden /> Delete row
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <ToolbarButton icon={Columns2} label="Columns" showChevron className="w-auto px-1.5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent container={container} className={MENU_CLASS} onCloseAutoFocus={(e) => e.preventDefault()}>
          <DropdownMenuItem className="gap-2.5 rounded-lg" onSelect={() => chain().addColumnBefore().run()}>
            <ArrowLeftToLine className="h-4 w-4" aria-hidden /> Insert column left
          </DropdownMenuItem>
          <DropdownMenuItem className="gap-2.5 rounded-lg" onSelect={() => chain().addColumnAfter().run()}>
            <ArrowRightToLine className="h-4 w-4" aria-hidden /> Insert column right
          </DropdownMenuItem>
          <DropdownMenuItem className="gap-2.5 rounded-lg" onSelect={() => chain().toggleHeaderColumn().run()}>
            <Columns2 className="h-4 w-4" aria-hidden /> Toggle header column
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="gap-2.5 rounded-lg text-red-600 focus:text-red-700" onSelect={() => chain().deleteColumn().run()}>
            <Trash2 className="h-4 w-4" aria-hidden /> Delete column
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ToolbarSeparator />
      <ToolbarButton icon={TableCellsMerge} label="Merge cells" disabled={!state.canMerge} onClick={() => chain().mergeCells().run()} />
      <ToolbarButton icon={SquareSplitHorizontal} label="Split cell" disabled={!state.canSplit} onClick={() => chain().splitCell().run()} />
      <Popover>
        <PopoverTrigger asChild>
          <ToolbarButton icon={PaintBucket} label="Cell color" active={!!state.background} />
        </PopoverTrigger>
        <PopoverContent container={container} className={cn(POPOVER_CLASS, "w-auto")} onOpenAutoFocus={(e) => e.preventDefault()}>
          <ColorPicker
            title="Cell background"
            colors={HIGHLIGHT_COLORS}
            value={state.background}
            onSelect={(color) => chain().setCellAttribute("backgroundColor", color).run()}
            onClear={() => chain().setCellAttribute("backgroundColor", null).run()}
            clearLabel="None"
          />
        </PopoverContent>
      </Popover>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <ToolbarButton icon={AlignCenter} label="Cell alignment and borders" showChevron className="w-auto px-1.5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent container={container} className={MENU_CLASS} onCloseAutoFocus={(e) => e.preventDefault()}>
          <DropdownMenuLabel className="text-[11px] uppercase tracking-wide text-slate-500">Horizontal</DropdownMenuLabel>
          {(["left", "center", "right"] as const).map((a) => (
            <DropdownMenuItem key={a} className="rounded-lg capitalize" onSelect={() => chain().setTextAlign(a).run()}>
              {a}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-[11px] uppercase tracking-wide text-slate-500">Vertical</DropdownMenuLabel>
          {verticals.map((v) => (
            <DropdownMenuItem key={v.value} className="rounded-lg" onSelect={() => chain().setCellAttribute("verticalAlign", v.value).run()}>
              {v.label}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-[11px] uppercase tracking-wide text-slate-500">Borders</DropdownMenuLabel>
          {(["light", "strong", "none"] as const).map((b) => (
            <DropdownMenuItem
              key={b}
              className={cn("rounded-lg capitalize", state.border === b && "bg-blue-50 text-blue-700")}
              onSelect={() => chain().updateAttributes("table", { border: b }).run()}
            >
              {b === "none" ? "No borders" : `${b} borders`}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <ToolbarSeparator />
      <ToolbarButton
        icon={Trash2}
        label="Delete table"
        className="text-red-600 hover:bg-red-50 hover:text-red-700"
        onClick={() => chain().deleteTable().run()}
      />
    </BubbleMenu>
  )
}
