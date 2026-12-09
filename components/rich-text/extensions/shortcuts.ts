import { Extension } from "@tiptap/core"

export interface EditorShortcutsOptions {
  onLink: (() => void) | null
  onSearch: (() => void) | null
  onFullscreen: (() => void) | null
  clearFormatting: boolean
}

/**
 * Shortcuts for the editor's own tools; each one only exists when its tool is enabled.
 * Paste as plain text (Mod-Shift-V) is left to the browser, which already does it natively.
 */
export const EditorShortcuts = Extension.create<EditorShortcutsOptions>({
  name: "editorShortcuts",

  addOptions() {
    return { onLink: null, onSearch: null, onFullscreen: null, clearFormatting: false }
  },

  addKeyboardShortcuts() {
    const { onLink, onSearch, onFullscreen, clearFormatting } = this.options
    const run = (fn: (() => void) | null) => () => {
      if (!fn) return false
      fn()
      return true
    }
    return {
      ...(onLink ? { "Mod-k": run(onLink) } : {}),
      ...(onSearch ? { "Mod-f": run(onSearch) } : {}),
      ...(onFullscreen ? { "Mod-Shift-f": run(onFullscreen) } : {}),
      ...(clearFormatting ? { "Mod-\\": () => this.editor.chain().unsetAllMarks().clearNodes().run() } : {}),
    }
  },
})
