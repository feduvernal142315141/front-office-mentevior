import type { AnyExtension } from "@tiptap/core"
import StarterKit from "@tiptap/starter-kit"
import { TextStyle, Color, BackgroundColor, FontFamily, FontSize } from "@tiptap/extension-text-style"
import Highlight from "@tiptap/extension-highlight"
import TextAlign from "@tiptap/extension-text-align"
import Subscript from "@tiptap/extension-subscript"
import Superscript from "@tiptap/extension-superscript"
import { TaskItem, TaskList } from "@tiptap/extension-list"
import { CharacterCount, Placeholder } from "@tiptap/extensions"
import type { RichTextFeatureSet } from "../types"
import { isSafeLinkUrl } from "../core/url"
import { BlockFormat } from "./block-format"
import { FigureImage } from "./figure-image"
import { ImageDragLayout } from "./image-drag-layout"
import { MediaPaste } from "./media-paste"
import { SearchReplace } from "./search-replace"
import { tableExtensions } from "./tables"
import { EditorShortcuts, type EditorShortcutsOptions } from "./shortcuts"

export interface BuildExtensionsOptions {
  features: RichTextFeatureSet
  placeholder?: string
  maxLength?: number
  onImageFiles: ((files: File[], position?: number) => void) | null
  shortcuts: Omit<EditorShortcutsOptions, "clearFormatting">
}

/**
 * The schema follows the enabled features: a compact field can't receive a table even by
 * pasting one, because the node doesn't exist there (its text is kept).
 */
export function buildExtensions({ features, placeholder, maxLength, onImageFiles, shortcuts }: BuildExtensionsOptions): AnyExtension[] {
  const has = (feature: Parameters<RichTextFeatureSet["has"]>[0]) => features.has(feature)

  const extensions: AnyExtension[] = [
    StarterKit.configure({
      heading: has("headings") ? { levels: [1, 2, 3, 4, 5, 6] } : false,
      bold: has("bold") ? {} : false,
      italic: has("italic") ? {} : false,
      underline: has("underline") ? {} : false,
      strike: has("strike") ? {} : false,
      bulletList: has("bulletList") ? {} : false,
      orderedList: has("orderedList") ? {} : false,
      listItem: has("bulletList") || has("orderedList") ? {} : false,
      listKeymap: has("bulletList") || has("orderedList") || has("taskList") ? {} : false,
      blockquote: has("blockquote") ? {} : false,
      horizontalRule: has("horizontalRule") ? {} : false,
      codeBlock: has("codeBlock") ? { HTMLAttributes: { spellcheck: "false" } } : false,
      code: has("codeBlock") ? {} : false,
      undoRedo: has("undoRedo") ? { depth: 200 } : false,
      link: has("link")
        ? {
            openOnClick: false,
            autolink: true,
            linkOnPaste: true,
            defaultProtocol: "https",
            protocols: ["mailto", "tel"],
            HTMLAttributes: { rel: "noopener noreferrer nofollow", target: null },
            isAllowedUri: (url) => isSafeLinkUrl(url),
            shouldAutoLink: (url) => isSafeLinkUrl(/^[a-z]+:/i.test(url) ? url : `https://${url}`),
          }
        : false,
      dropcursor: { color: "#2563eb", width: 2 },
    }),
    Placeholder.configure({ placeholder: placeholder ?? "", showOnlyWhenEditable: true }),
    CharacterCount.configure({ limit: maxLength ?? null }),
    BlockFormat.configure({ indent: has("indent") }),
    EditorShortcuts.configure({
      onLink: has("link") ? shortcuts.onLink : null,
      onSearch: has("searchReplace") ? shortcuts.onSearch : null,
      onFullscreen: has("fullscreen") ? shortcuts.onFullscreen : null,
      clearFormatting: has("clearFormatting"),
    }),
  ]

  const textStyle = has("textColor") || has("fontFamily") || has("fontSize")
  if (textStyle) extensions.push(TextStyle)
  if (has("textColor")) extensions.push(Color, BackgroundColor)
  if (has("fontFamily")) extensions.push(FontFamily)
  if (has("fontSize")) extensions.push(FontSize)
  if (has("highlight")) extensions.push(Highlight.configure({ multicolor: true }))
  if (has("align")) extensions.push(TextAlign.configure({ types: ["heading", "paragraph"] }))
  if (has("subscript")) extensions.push(Subscript)
  if (has("superscript")) extensions.push(Superscript)
  if (has("taskList")) extensions.push(TaskList, TaskItem.configure({ nested: true }))
  if (has("image")) extensions.push(FigureImage, ImageDragLayout, MediaPaste.configure({ onImageFiles }))
  if (has("table")) extensions.push(...tableExtensions())
  if (has("searchReplace")) extensions.push(SearchReplace)

  return extensions
}
