import { Table, TableCell, TableHeader, TableRow } from "@tiptap/extension-table"
import { toHexColor } from "../core/color"

export type TableBorder = "light" | "strong" | "none"
export type CellVerticalAlign = "top" | "middle" | "bottom"

/** Cell background and vertical alignment, stored as inline style so any viewer keeps them */
const cellAttributes = {
  backgroundColor: {
    default: null as string | null,
    parseHTML: (element: HTMLElement) => toHexColor(element.style.backgroundColor),
    renderHTML: (attrs: { backgroundColor?: string | null }) =>
      attrs.backgroundColor ? { style: `background-color: ${attrs.backgroundColor}` } : {},
  },
  verticalAlign: {
    default: null as CellVerticalAlign | null,
    parseHTML: (element: HTMLElement) => {
      const value = element.style.verticalAlign
      return value === "top" || value === "middle" || value === "bottom" ? value : null
    },
    renderHTML: (attrs: { verticalAlign?: CellVerticalAlign | null }) =>
      attrs.verticalAlign ? { style: `vertical-align: ${attrs.verticalAlign}` } : {},
  },
}

const RichTableCell = TableCell.extend({
  addAttributes() {
    return { ...this.parent?.(), ...cellAttributes }
  },
})

const RichTableHeader = TableHeader.extend({
  addAttributes() {
    return { ...this.parent?.(), ...cellAttributes }
  },
})

/** Table with a border style the viewer understands: light (default), strong or none */
const RichTable = Table.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      border: {
        default: "light" as TableBorder,
        parseHTML: (element: HTMLElement) => {
          const value = element.getAttribute("data-border")
          return value === "strong" || value === "none" ? value : "light"
        },
        renderHTML: (attrs: { border?: TableBorder }) => ({ "data-border": attrs.border ?? "light" }),
      },
    }
  },
})

/** Resizable columns, multi-cell selection, merge/split and header row/column come from Tiptap */
export function tableExtensions() {
  return [
    RichTable.configure({ resizable: true, cellMinWidth: 64, allowTableNodeSelection: true }),
    RichTableHeader,
    RichTableCell,
    TableRow,
  ]
}
