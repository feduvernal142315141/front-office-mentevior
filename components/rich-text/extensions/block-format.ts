import { Extension, type CommandProps } from "@tiptap/core"

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    blockFormat: {
      indent: () => ReturnType
      outdent: () => ReturnType
      setLineHeight: (value: string | null) => ReturnType
      setParagraphSpacing: (value: string | null) => ReturnType
    }
  }
}

const MAX_INDENT = 8
const INDENT_STEP_EM = 2
const BLOCK_TYPES = ["paragraph", "heading"]

/**
 * Paragraph-level formatting: indentation, line height and space after the paragraph.
 * Stored as inline style on <p>/<h*>, so the viewer and any HTML consumer keep it.
 */
export const BlockFormat = Extension.create<{ indent: boolean }>({
  name: "blockFormat",

  addOptions() {
    return { indent: true }
  },

  addGlobalAttributes() {
    return [
      {
        types: BLOCK_TYPES,
        attributes: {
          indent: {
            default: 0,
            parseHTML: (element) => {
              const margin = parseFloat(element.style.marginLeft || "0")
              return Math.min(MAX_INDENT, Math.max(0, Math.round(margin / INDENT_STEP_EM)))
            },
            renderHTML: (attrs) =>
              attrs.indent > 0 ? { style: `margin-left: ${attrs.indent * INDENT_STEP_EM}em` } : {},
          },
          lineHeight: {
            default: null,
            parseHTML: (element) => element.style.lineHeight || null,
            renderHTML: (attrs) => (attrs.lineHeight ? { style: `line-height: ${attrs.lineHeight}` } : {}),
          },
          spacingAfter: {
            default: null,
            parseHTML: (element) => element.style.marginBottom || null,
            renderHTML: (attrs) => (attrs.spacingAfter ? { style: `margin-bottom: ${attrs.spacingAfter}` } : {}),
          },
        },
      },
    ]
  },

  addCommands() {
    const shiftIndent =
      (delta: number) =>
      () =>
      ({ tr, state, dispatch }: CommandProps) => {
        let changed = false
        state.doc.nodesBetween(state.selection.from, state.selection.to, (node, pos) => {
          if (!BLOCK_TYPES.includes(node.type.name)) return
          const next = Math.min(MAX_INDENT, Math.max(0, (node.attrs.indent ?? 0) + delta))
          if (next === node.attrs.indent) return
          tr.setNodeMarkup(pos, undefined, { ...node.attrs, indent: next })
          changed = true
        })
        if (changed && dispatch) dispatch(tr)
        return changed
      }

    return {
      indent: shiftIndent(1),
      outdent: shiftIndent(-1),
      setLineHeight:
        (value) =>
        ({ commands }) =>
          BLOCK_TYPES.map((type) => commands.updateAttributes(type, { lineHeight: value })).some(Boolean),
      setParagraphSpacing:
        (value) =>
        ({ commands }) =>
          BLOCK_TYPES.map((type) => commands.updateAttributes(type, { spacingAfter: value })).some(Boolean),
    }
  },

  addKeyboardShortcuts() {
    // Lists and tables keep their own Tab behavior (nest the item / move to the next cell);
    // without the indent feature Tab leaves the editor, as in any form field
    const handles = () =>
      this.options.indent &&
      !(this.editor.isActive("listItem") || this.editor.isActive("taskItem") || this.editor.isActive("table"))
    return {
      Tab: () => (handles() ? this.editor.commands.indent() : false),
      "Shift-Tab": () => (handles() ? this.editor.commands.outdent() : false),
    }
  },
})
