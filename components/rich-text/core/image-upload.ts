import type { Editor } from "@tiptap/core"
import { NodeSelection } from "@tiptap/pm/state"
import type { RichTextImagePolicy, RichTextImageUploader } from "../types"

/** Progress of uploads in flight, by uploadId; the image view subscribes to it */
type Listener = () => void
const progress = new Map<string, number>()
const listeners = new Set<Listener>()

export const uploadProgress = {
  get: (id: string) => progress.get(id),
  /** How many uploads are in flight on the page; a form must not save while one is */
  count: () => progress.size,
  subscribe: (listener: Listener) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  set(id: string, value: number | undefined) {
    if (value === undefined) progress.delete(id)
    else progress.set(id, Math.max(0, Math.min(100, Math.round(value))))
    listeners.forEach((l) => l())
  },
}

/** Why a file can't be inserted, or null when it can */
export function validateImageFile(file: File, policy: RichTextImagePolicy): string | null {
  if (!policy.accept.includes(file.type)) {
    const allowed = policy.accept.map((t) => t.replace("image/", "").toUpperCase()).join(", ")
    return `"${file.name}" isn't a supported image. Use ${allowed}.`
  }
  if (file.size > policy.maxSizeMB * 1024 * 1024) {
    return `"${file.name}" is larger than ${policy.maxSizeMB} MB.`
  }
  return null
}

function findImageByUploadId(editor: Editor, uploadId: string): number | null {
  let found: number | null = null
  editor.state.doc.descendants((node, pos) => {
    if (found !== null) return false
    if (node.type.name === "image" && node.attrs.uploadId === uploadId) found = pos
    return found === null
  })
  return found
}

/**
 * Where a block image goes when nothing says otherwise: after the paragraph the cursor is in,
 * so a word is never split in two. An empty paragraph or a selection is replaced instead.
 */
export function blockInsertPosition(editor: Editor): number | undefined {
  const { selection } = editor.state
  // A selected image or table is never replaced by a new image: it goes right after it
  if (selection instanceof NodeSelection) return selection.to
  const { $from, empty } = selection
  if (!empty || !$from.parent.isTextblock || $from.parent.content.size === 0) return undefined
  return $from.after()
}

/** Natural width / height of an image file, or null when the browser can't read it */
export async function measureImageFile(file: File): Promise<number | null> {
  if (typeof createImageBitmap !== "function") return null
  try {
    const bitmap = await createImageBitmap(file)
    const ratio = bitmap.height ? bitmap.width / bitmap.height : null
    bitmap.close()
    return ratio ? Math.round(ratio * 10000) / 10000 : null
  } catch {
    return null
  }
}

/** Natural width / height of an image at a URL (gives up after a few seconds) */
export function measureImageUrl(src: string, timeoutMs = 4000): Promise<number | null> {
  if (typeof Image === "undefined") return Promise.resolve(null)
  return new Promise((resolve) => {
    const img = new Image()
    const done = (value: number | null) => {
      clearTimeout(timer)
      resolve(value)
    }
    const timer = setTimeout(() => done(null), timeoutMs)
    img.onload = () => done(img.naturalHeight ? Math.round((img.naturalWidth / img.naturalHeight) * 10000) / 10000 : null)
    img.onerror = () => done(null)
    img.src = src
  })
}

function altFromFileName(name: string): string {
  return name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim()
}

/**
 * Inserts each image with a local preview, uploads it through the screen's adapter and swaps
 * the preview for the returned URL. A failed upload removes the preview and reports why:
 * nothing is ever kept as base64 or as a local blob.
 */
export async function insertImageFiles(
  editor: Editor,
  files: File[],
  options: {
    uploader: RichTextImageUploader
    policy: RichTextImagePolicy
    onError: (message: string) => void
    position?: number
    /** Runs after each successful upload (e.g. remove the image being replaced) */
    onUploaded?: () => void
  },
): Promise<void> {
  let position = options.position ?? blockInsertPosition(editor)
  for (const file of files) {
    const problem = validateImageFile(file, options.policy)
    if (problem) {
      options.onError(problem)
      continue
    }
    const uploadId = crypto.randomUUID()
    const preview = URL.createObjectURL(file)
    const alt = altFromFileName(file.name)
    const naturalRatio = await measureImageFile(file)
    if (editor.isDestroyed) return
    const content = { type: "image", attrs: { src: preview, alt, uploadId, naturalRatio } }
    const chain = editor.chain().focus()
    if (position !== undefined) chain.insertContentAt(position, content)
    else chain.insertContent(content)
    chain.run()
    position = undefined
    uploadProgress.set(uploadId, 0)

    try {
      const uploaded = await options.uploader(file, { onProgress: (p) => uploadProgress.set(uploadId, p) })
      const pos = findImageByUploadId(editor, uploadId)
      if (pos !== null && !editor.isDestroyed) {
        editor
          .chain()
          .command(({ tr }) => {
            const node = tr.doc.nodeAt(pos)
            if (!node) return false
            tr.setNodeMarkup(pos, undefined, { ...node.attrs, src: uploaded.src, alt: uploaded.alt ?? node.attrs.alt, uploadId: null })
            return true
          })
          .run()
        options.onUploaded?.()
      }
    } catch (error) {
      const pos = findImageByUploadId(editor, uploadId)
      if (pos !== null && !editor.isDestroyed) {
        editor.chain().command(({ tr }) => {
          const node = tr.doc.nodeAt(pos)
          if (node) tr.delete(pos, pos + node.nodeSize)
          return true
        }).run()
      }
      const reason = error instanceof Error && error.message ? ` ${error.message}` : ""
      options.onError(`Couldn't upload "${file.name}".${reason}`)
    } finally {
      uploadProgress.set(uploadId, undefined)
      URL.revokeObjectURL(preview)
    }
  }
}
