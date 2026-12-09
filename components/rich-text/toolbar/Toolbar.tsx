"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"
import { useEditorState, type Editor } from "@tiptap/react"
import {
  ALargeSmall,
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Baseline,
  Bold,
  ClipboardType,
  Code2,
  Highlighter,
  ImagePlus,
  IndentDecrease,
  IndentIncrease,
  Italic,
  Link2,
  List,
  ListChecks,
  ListOrdered,
  Maximize2,
  Minimize2,
  Minus,
  MoreHorizontal,
  Pilcrow,
  Quote,
  Redo2,
  RemoveFormatting,
  Search,
  Strikethrough,
  Subscript as SubscriptIcon,
  Superscript as SuperscriptIcon,
  Table2,
  Type,
  Underline as UnderlineIcon,
  Undo2,
  UnfoldVertical,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { RichTextFeature, RichTextFeatureSet, RichTextImagePolicy } from "../types"
import { FONT_FAMILIES, FONT_SIZES, HIGHLIGHT_COLORS, LINE_HEIGHTS, PARAGRAPH_SPACINGS, TEXT_COLORS } from "../config/palette"
import { ColorPicker } from "./ColorPicker"
import { toHexColor } from "../core/color"
import { ImageInsertForm } from "./ImageInsertForm"
import { LinkForm } from "./LinkForm"
import { POPOVER_CLASS, ToolbarButton, ToolbarGroup, ToolbarSeparator } from "./primitives"
import { TableGridPicker } from "./TableGridPicker"

const MENU_CLASS = "z-[95] min-w-[190px] rounded-xl border-slate-200 bg-white text-slate-700 p-1.5 shadow-xl shadow-slate-900/10"

const BLOCK_STYLES = [
  { value: "p", label: "Normal text", className: "text-sm" },
  { value: "h1", label: "Heading 1", className: "text-xl font-bold" },
  { value: "h2", label: "Heading 2", className: "text-lg font-bold" },
  { value: "h3", label: "Heading 3", className: "text-base font-semibold" },
  { value: "h4", label: "Heading 4", className: "text-sm font-semibold" },
  { value: "h5", label: "Heading 5", className: "text-[13px] font-semibold" },
  { value: "h6", label: "Heading 6", className: "text-xs font-semibold uppercase tracking-wide" },
] as const

const ALIGNMENTS = [
  { value: "left", label: "Align left", icon: AlignLeft, shortcut: "Mod-Shift-l" },
  { value: "center", label: "Center", icon: AlignCenter, shortcut: "Mod-Shift-e" },
  { value: "right", label: "Align right", icon: AlignRight, shortcut: "Mod-Shift-r" },
  { value: "justify", label: "Justify", icon: AlignJustify, shortcut: "Mod-Shift-j" },
] as const

export interface ToolbarProps {
  editor: Editor
  features: RichTextFeatureSet
  imagePolicy: RichTextImagePolicy
  canUploadImages: boolean
  onImageFiles: (files: File[]) => void
  onImageUrl: (src: string, alt: string) => void
  searchOpen: boolean
  onToggleSearch: () => void
  fullscreen: boolean
  onToggleFullscreen: () => void
  onPastePlainText: () => void
  /** Increments when Mod-K is pressed: opens the link form */
  linkRequest?: number
  sticky?: boolean
}

const DESTROYED_STATE = {
  bold: false, italic: false, underline: false, strike: false, superscript: false, subscript: false,
  bulletList: false, orderedList: false, taskList: false, blockquote: false, codeBlock: false, link: false, table: false,
  blockStyle: "p", align: "left" as "left" | "center" | "right" | "justify", color: null as string | null,
  highlight: null as string | null, fontFamily: "", fontSize: "", lineHeight: null as string | null,
  spacingAfter: null as string | null, canUndo: false, canRedo: false, canOutdent: false, editable: false,
}

function useToolbarState(editor: Editor, features: RichTextFeatureSet) {
  return useEditorState({
    editor,
    selector: ({ editor: e }) => {
      if (e.isDestroyed) return DESTROYED_STATE
      const heading = ([1, 2, 3, 4, 5, 6] as const).find((level) => e.isActive("heading", { level }))
      const block = e.isActive("paragraph") || e.isActive("heading") ? e.getAttributes(heading ? "heading" : "paragraph") : {}
      return {
        bold: e.isActive("bold"),
        italic: e.isActive("italic"),
        underline: e.isActive("underline"),
        strike: e.isActive("strike"),
        superscript: e.isActive("superscript"),
        subscript: e.isActive("subscript"),
        bulletList: e.isActive("bulletList"),
        orderedList: e.isActive("orderedList"),
        taskList: e.isActive("taskList"),
        blockquote: e.isActive("blockquote"),
        codeBlock: e.isActive("codeBlock"),
        link: e.isActive("link"),
        table: e.isActive("table"),
        blockStyle: heading ? `h${heading}` : "p",
        align: (["center", "right", "justify"] as const).find((a) => e.isActive({ textAlign: a })) ?? "left",
        color: toHexColor(e.getAttributes("textStyle").color as string | undefined),
        highlight: toHexColor(e.getAttributes("highlight").color as string | undefined),
        fontFamily: (e.getAttributes("textStyle").fontFamily as string | undefined) ?? "",
        fontSize: (e.getAttributes("textStyle").fontSize as string | undefined) ?? "",
        lineHeight: (block.lineHeight as string | null) ?? null,
        spacingAfter: (block.spacingAfter as string | null) ?? null,
        canUndo: features.has("undoRedo") && e.can().undo(),
        canRedo: features.has("undoRedo") && e.can().redo(),
        canOutdent: (block.indent ?? 0) > 0,
        editable: e.isEditable,
      }
    },
  })
}

type ToolbarState = ReturnType<typeof useToolbarState>

/** A toolbar button that opens a popover (color, link, table, image) */
function PopoverTool({
  icon,
  label,
  shortcut,
  active,
  children,
  swatch,
  openSignal,
}: {
  icon: typeof Bold
  /** Opens the popover each time it changes (keyboard shortcut) */
  openSignal?: number
  label: string
  shortcut?: string
  active?: boolean
  swatch?: string | null
  children: (close: () => void) => ReactNode
}) {
  const [open, setOpen] = useState(false)
  // Only a new request opens it: remounting (e.g. entering full screen) must not reopen
  const seenSignal = useRef(openSignal)
  useEffect(() => {
    if (openSignal && openSignal !== seenSignal.current) setOpen(true)
    seenSignal.current = openSignal
  }, [openSignal])
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <ToolbarButton
          icon={icon}
          label={label}
          shortcut={shortcut}
          active={active}
          className={swatch !== undefined ? "relative" : undefined}
          text={
            swatch !== undefined ? (
              <span
                aria-hidden
                className="absolute bottom-1 left-1/2 h-[3px] w-4 -translate-x-1/2 rounded-full"
                style={{ backgroundColor: swatch ?? "transparent" }}
              />
            ) : undefined
          }
        />
      </PopoverTrigger>
      <PopoverContent align="start" className={cn(POPOVER_CLASS, "w-auto")} onOpenAutoFocus={(e) => e.preventDefault()}>
        {children(() => setOpen(false))}
      </PopoverContent>
    </Popover>
  )
}

export function Toolbar(props: ToolbarProps) {
  const { editor, features, sticky } = props
  const state = useToolbarState(editor, features)
  const has = (f: RichTextFeature) => features.has(f)
  const disabled = !state.editable

  const primary = <PrimaryTools {...props} state={state} has={has} />
  const secondary = <SecondaryTools {...props} state={state} has={has} />
  const hasSecondary = SECONDARY_FEATURES.some(has)

  return (
    <div
      role="toolbar"
      aria-label="Formatting"
      aria-disabled={disabled || undefined}
      className={cn(
        "@container border-b border-slate-200/80 bg-white/95 px-2 py-1.5 backdrop-blur supports-[backdrop-filter]:bg-white/80",
        sticky && "sticky top-0 z-10",
        disabled && "pointer-events-none opacity-60",
      )}
    >
      <div className="flex flex-wrap items-center gap-y-1">
        {primary}
        {hasSecondary && <div className="hidden items-center @3xl:flex">{secondary}</div>}
        <div className="ml-auto flex items-center">
          {hasSecondary && (
            <div className="@3xl:hidden">
              <MoreMenu>{secondary}</MoreMenu>
            </div>
          )}
          <UtilityTools {...props} has={has} />
        </div>
      </div>
    </div>
  )
}

/** Shown on narrow toolbars instead of the secondary groups */
function MoreMenu({ children }: { children: ReactNode }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <ToolbarButton icon={MoreHorizontal} label="More formatting options" />
      </PopoverTrigger>
      <PopoverContent align="end" className={cn(POPOVER_CLASS, "w-auto max-w-[calc(100vw-2rem)] p-2")} onOpenAutoFocus={(e) => e.preventDefault()}>
        <div className="flex max-w-[320px] flex-wrap items-center gap-1">{children}</div>
      </PopoverContent>
    </Popover>
  )
}

const SECONDARY_FEATURES: RichTextFeature[] = [
  "superscript",
  "subscript",
  "fontFamily",
  "fontSize",
  "lineHeight",
  "paragraphSpacing",
  "indent",
  "taskList",
  "blockquote",
  "horizontalRule",
  "codeBlock",
]

interface ToolsProps extends ToolbarProps {
  state: ToolbarState
  has: (f: RichTextFeature) => boolean
}

function PrimaryTools({ editor, state, has, imagePolicy, canUploadImages, onImageFiles, onImageUrl, linkRequest }: ToolsProps) {
  const chain = () => editor.chain().focus()
  const blockStyle = BLOCK_STYLES.find((s) => s.value === state.blockStyle) ?? BLOCK_STYLES[0]
  const currentAlign = ALIGNMENTS.find((a) => a.value === state.align) ?? ALIGNMENTS[0]

  return (
    <>
      {has("undoRedo") && (
        <>
          <ToolbarGroup label="History">
            <ToolbarButton icon={Undo2} label="Undo" shortcut="Mod-z" disabled={!state.canUndo} onClick={() => chain().undo().run()} />
            <ToolbarButton icon={Redo2} label="Redo" shortcut="Mod-Shift-z" disabled={!state.canRedo} onClick={() => chain().redo().run()} />
          </ToolbarGroup>
          <ToolbarSeparator />
        </>
      )}

      {has("headings") && (
        <>
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <ToolbarButton
                icon={Pilcrow}
                label="Paragraph style"
                text={<span className="hidden @md:inline">{blockStyle.label}</span>}
                showChevron
                className="w-auto justify-start @md:w-[132px]"
              />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className={MENU_CLASS} onCloseAutoFocus={(e) => e.preventDefault()}>
              <DropdownMenuRadioGroup
                value={state.blockStyle}
                onValueChange={(value) => {
                  if (value === "p") chain().setParagraph().run()
                  else chain().setHeading({ level: Number(value.slice(1)) as 1 | 2 | 3 | 4 | 5 | 6 }).run()
                }}
              >
                {BLOCK_STYLES.map((style) => (
                  <DropdownMenuRadioItem key={style.value} value={style.value} className={cn("rounded-lg py-1.5", style.className)}>
                    {style.label}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <ToolbarSeparator />
        </>
      )}

      <ToolbarGroup label="Text format">
        {has("bold") && <ToolbarButton icon={Bold} label="Bold" shortcut="Mod-b" active={state.bold} onClick={() => chain().toggleBold().run()} />}
        {has("italic") && <ToolbarButton icon={Italic} label="Italic" shortcut="Mod-i" active={state.italic} onClick={() => chain().toggleItalic().run()} />}
        {has("underline") && (
          <ToolbarButton icon={UnderlineIcon} label="Underline" shortcut="Mod-u" active={state.underline} onClick={() => chain().toggleUnderline().run()} />
        )}
        {has("strike") && (
          <ToolbarButton icon={Strikethrough} label="Strikethrough" shortcut="Mod-Shift-s" active={state.strike} onClick={() => chain().toggleStrike().run()} />
        )}
      </ToolbarGroup>

      {(has("textColor") || has("highlight")) && (
        <>
          <ToolbarSeparator />
          <ToolbarGroup label="Colors">
            {has("textColor") && (
              <PopoverTool icon={Baseline} label="Text color" swatch={state.color ?? "#0f172a"}>
                {(close) => (
                  <ColorPicker
                    title="Text color"
                    colors={TEXT_COLORS}
                    value={state.color}
                    onSelect={(color) => {
                      chain().setColor(color).run()
                      close()
                    }}
                    onClear={() => {
                      chain().unsetColor().run()
                      close()
                    }}
                    clearLabel="Automatic"
                  />
                )}
              </PopoverTool>
            )}
            {has("highlight") && (
              <PopoverTool icon={Highlighter} label="Highlight color" shortcut="Mod-Shift-h" swatch={state.highlight}>
                {(close) => (
                  <ColorPicker
                    title="Highlight"
                    colors={HIGHLIGHT_COLORS}
                    value={state.highlight}
                    onSelect={(color) => {
                      chain().setHighlight({ color }).run()
                      close()
                    }}
                    onClear={() => {
                      chain().unsetHighlight().run()
                      close()
                    }}
                    clearLabel="None"
                  />
                )}
              </PopoverTool>
            )}
          </ToolbarGroup>
        </>
      )}

      {(has("align") || has("bulletList") || has("orderedList")) && <ToolbarSeparator />}
      <ToolbarGroup label="Paragraph">
        {has("align") && (
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <ToolbarButton icon={currentAlign.icon} label="Alignment" showChevron className="w-auto px-1.5" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className={MENU_CLASS} onCloseAutoFocus={(e) => e.preventDefault()}>
              {ALIGNMENTS.map((a) => (
                <DropdownMenuItem
                  key={a.value}
                  onSelect={() => chain().setTextAlign(a.value).run()}
                  className={cn("gap-2.5 rounded-lg", state.align === a.value && "bg-blue-50 text-blue-700")}
                >
                  <a.icon className="h-4 w-4" aria-hidden /> {a.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {has("bulletList") && (
          <ToolbarButton icon={List} label="Bulleted list" shortcut="Mod-Shift-8" active={state.bulletList} onClick={() => chain().toggleBulletList().run()} />
        )}
        {has("orderedList") && (
          <ToolbarButton icon={ListOrdered} label="Numbered list" shortcut="Mod-Shift-7" active={state.orderedList} onClick={() => chain().toggleOrderedList().run()} />
        )}
      </ToolbarGroup>

      {(has("link") || has("image") || has("table")) && <ToolbarSeparator />}
      <ToolbarGroup label="Insert">
        {has("link") && (
          <PopoverTool icon={Link2} label={state.link ? "Edit link" : "Insert link"} shortcut="Mod-k" active={state.link} openSignal={linkRequest}>
            {(close) => <LinkForm editor={editor} onDone={close} />}
          </PopoverTool>
        )}
        {has("image") && (
          <PopoverTool icon={ImagePlus} label="Insert image">
            {(close) => (
              <ImageInsertForm canUpload={canUploadImages} policy={imagePolicy} onFiles={onImageFiles} onUrl={onImageUrl} onDone={close} />
            )}
          </PopoverTool>
        )}
        {has("table") && (
          <PopoverTool icon={Table2} label="Insert table" active={state.table}>
            {(close) => (
              <TableGridPicker
                onPick={(rows, cols, withHeaderRow) => {
                  chain().insertTable({ rows, cols, withHeaderRow }).run()
                  close()
                }}
              />
            )}
          </PopoverTool>
        )}
      </ToolbarGroup>
    </>
  )
}

function SecondaryTools({ editor, state, has }: ToolsProps) {
  const chain = () => editor.chain().focus()
  const fontLabel = FONT_FAMILIES.find((f) => f.value === state.fontFamily)?.label ?? "Font"

  return (
    <>
      {(has("fontFamily") || has("fontSize")) && (
        <>
          <ToolbarSeparator className="hidden @3xl:block" />
          <ToolbarGroup label="Font">
            {has("fontFamily") && (
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <ToolbarButton icon={Type} label="Font" text={fontLabel} showChevron className="w-[112px] justify-start" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className={MENU_CLASS} onCloseAutoFocus={(e) => e.preventDefault()}>
                  <DropdownMenuRadioGroup
                    value={state.fontFamily}
                    onValueChange={(value) => (value ? chain().setFontFamily(value).run() : chain().unsetFontFamily().run())}
                  >
                    {FONT_FAMILIES.map((font) => (
                      <DropdownMenuRadioItem key={font.label} value={font.value} className="rounded-lg" style={{ fontFamily: font.value || undefined }}>
                        {font.label}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
            {has("fontSize") && (
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <ToolbarButton
                    icon={ALargeSmall}
                    label="Font size"
                    text={state.fontSize ? state.fontSize.replace("px", "") : "Size"}
                    showChevron
                    className="w-auto min-w-[72px] justify-start"
                  />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className={cn(MENU_CLASS, "min-w-[120px]")} onCloseAutoFocus={(e) => e.preventDefault()}>
                  <DropdownMenuRadioGroup
                    value={state.fontSize}
                    onValueChange={(value) => (value ? chain().setFontSize(value).run() : chain().unsetFontSize().run())}
                  >
                    <DropdownMenuRadioItem value="" className="rounded-lg">
                      Default
                    </DropdownMenuRadioItem>
                    {FONT_SIZES.map((size) => (
                      <DropdownMenuRadioItem key={size} value={size} className="rounded-lg tabular-nums">
                        {size.replace("px", "")}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </ToolbarGroup>
        </>
      )}

      {(has("superscript") || has("subscript")) && (
        <>
          <ToolbarSeparator className="hidden @3xl:block" />
          <ToolbarGroup label="Script">
            {has("superscript") && (
              <ToolbarButton icon={SuperscriptIcon} label="Superscript" shortcut="Mod-." active={state.superscript} onClick={() => chain().toggleSuperscript().run()} />
            )}
            {has("subscript") && (
              <ToolbarButton icon={SubscriptIcon} label="Subscript" shortcut="Mod-," active={state.subscript} onClick={() => chain().toggleSubscript().run()} />
            )}
          </ToolbarGroup>
        </>
      )}

      {(has("taskList") || has("indent") || has("lineHeight") || has("paragraphSpacing")) && (
        <>
          <ToolbarSeparator className="hidden @3xl:block" />
          <ToolbarGroup label="Lists and spacing">
            {has("taskList") && (
              <ToolbarButton icon={ListChecks} label="Checklist" shortcut="Mod-Shift-9" active={state.taskList} onClick={() => chain().toggleTaskList().run()} />
            )}
            {has("indent") && (
              <>
                <ToolbarButton
                  icon={IndentDecrease}
                  label="Decrease indent"
                  shortcut="Shift-Tab"
                  disabled={!state.canOutdent && !state.bulletList && !state.orderedList && !state.taskList}
                  onClick={() => {
                    const listType = state.taskList ? "taskItem" : "listItem"
                    if (state.bulletList || state.orderedList || state.taskList) chain().liftListItem(listType).run()
                    else chain().outdent().run()
                  }}
                />
                <ToolbarButton
                  icon={IndentIncrease}
                  label="Increase indent"
                  shortcut="Tab"
                  onClick={() => {
                    const listType = state.taskList ? "taskItem" : "listItem"
                    if (state.bulletList || state.orderedList || state.taskList) chain().sinkListItem(listType).run()
                    else chain().indent().run()
                  }}
                />
              </>
            )}
            {(has("lineHeight") || has("paragraphSpacing")) && (
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <ToolbarButton icon={UnfoldVertical} label="Line and paragraph spacing" showChevron className="w-auto px-1.5" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className={MENU_CLASS} onCloseAutoFocus={(e) => e.preventDefault()}>
                  {has("lineHeight") && (
                    <>
                      <DropdownMenuLabel className="text-[11px] uppercase tracking-wide text-slate-500">Line spacing</DropdownMenuLabel>
                      <DropdownMenuRadioGroup value={state.lineHeight ?? ""} onValueChange={(v) => chain().setLineHeight(v || null).run()}>
                        <DropdownMenuRadioItem value="" className="rounded-lg">
                          Default
                        </DropdownMenuRadioItem>
                        {LINE_HEIGHTS.map((l) => (
                          <DropdownMenuRadioItem key={l.value} value={l.value} className="rounded-lg">
                            {l.label}
                          </DropdownMenuRadioItem>
                        ))}
                      </DropdownMenuRadioGroup>
                    </>
                  )}
                  {has("lineHeight") && has("paragraphSpacing") && <DropdownMenuSeparator />}
                  {has("paragraphSpacing") && (
                    <>
                      <DropdownMenuLabel className="text-[11px] uppercase tracking-wide text-slate-500">Space after paragraph</DropdownMenuLabel>
                      <DropdownMenuRadioGroup value={state.spacingAfter ?? ""} onValueChange={(v) => chain().setParagraphSpacing(v || null).run()}>
                        <DropdownMenuRadioItem value="" className="rounded-lg">
                          Default
                        </DropdownMenuRadioItem>
                        {PARAGRAPH_SPACINGS.map((s) => (
                          <DropdownMenuRadioItem key={s.value} value={s.value} className="rounded-lg">
                            {s.label}
                          </DropdownMenuRadioItem>
                        ))}
                      </DropdownMenuRadioGroup>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </ToolbarGroup>
        </>
      )}

      {(has("blockquote") || has("horizontalRule") || has("codeBlock")) && (
        <>
          <ToolbarSeparator className="hidden @3xl:block" />
          <ToolbarGroup label="Blocks">
            {has("blockquote") && (
              <ToolbarButton icon={Quote} label="Quote" shortcut="Mod-Shift-b" active={state.blockquote} onClick={() => chain().toggleBlockquote().run()} />
            )}
            {has("codeBlock") && (
              <ToolbarButton icon={Code2} label="Code block" shortcut="Mod-Alt-c" active={state.codeBlock} onClick={() => chain().toggleCodeBlock().run()} />
            )}
            {has("horizontalRule") && <ToolbarButton icon={Minus} label="Divider" onClick={() => chain().setHorizontalRule().run()} />}
          </ToolbarGroup>
        </>
      )}
    </>
  )
}

/** Clear formatting, search, paste as text, fullscreen: always at the end of the toolbar */
function UtilityTools({
  editor,
  has,
  searchOpen,
  onToggleSearch,
  fullscreen,
  onToggleFullscreen,
  onPastePlainText,
}: ToolbarProps & { has: (f: RichTextFeature) => boolean }) {
  const any = has("clearFormatting") || has("searchReplace") || has("pastePlainText") || has("fullscreen")
  if (!any) return null
  return (
    <>
      <ToolbarSeparator />
      <ToolbarGroup label="Tools">
        {has("clearFormatting") && (
          <ToolbarButton
            icon={RemoveFormatting}
            label="Clear formatting"
            shortcut="Mod-\\"
            onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}
          />
        )}
        {has("pastePlainText") && <ToolbarButton icon={ClipboardType} label="Paste as plain text" shortcut="Mod-Shift-v" onClick={onPastePlainText} />}
        {has("searchReplace") && <ToolbarButton icon={Search} label="Find and replace" shortcut="Mod-f" active={searchOpen} onClick={onToggleSearch} />}
        {has("fullscreen") && (
          <ToolbarButton
            icon={fullscreen ? Minimize2 : Maximize2}
            label={fullscreen ? "Exit full screen" : "Full screen"}
            shortcut="Mod-Shift-f"
            active={fullscreen}
            onClick={onToggleFullscreen}
          />
        )}
      </ToolbarGroup>
    </>
  )
}
