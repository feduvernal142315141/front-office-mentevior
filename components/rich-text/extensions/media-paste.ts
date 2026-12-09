import { Extension } from "@tiptap/core"
import { Plugin, PluginKey } from "@tiptap/pm/state"

export interface MediaPasteOptions {
  /** Receives image files dropped or pasted into the editor, and where they were dropped */
  onImageFiles: ((files: File[], position?: number) => void) | null
}

const imageFiles = (list: FileList | null | undefined) =>
  Array.from(list ?? []).filter((file) => file.type.startsWith("image/"))

/**
 * Images pasted from the clipboard or dropped from the desktop go to the screen's upload
 * adapter instead of being embedded. Without an adapter they are ignored (never base64).
 */
export const MediaPaste = Extension.create<MediaPasteOptions>({
  name: "mediaPaste",

  addOptions() {
    return { onImageFiles: null }
  },

  addProseMirrorPlugins() {
    const { onImageFiles } = this.options
    return [
      new Plugin({
        key: new PluginKey("mediaPaste"),
        props: {
          handlePaste: (_view, event) => {
            const files = imageFiles(event.clipboardData?.files)
            if (files.length === 0) return false
            event.preventDefault()
            onImageFiles?.(files)
            return true
          },
          handleDrop: (view, event, _slice, moved) => {
            if (moved) return false
            const files = imageFiles(event.dataTransfer?.files)
            if (files.length === 0) return false
            event.preventDefault()
            const coords = view.posAtCoords({ left: event.clientX, top: event.clientY })
            onImageFiles?.(files, coords?.pos)
            return true
          },
        },
      }),
    ]
  },
})
