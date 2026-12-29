"use client"

import { useRef, useState, type DragEvent } from "react"
import { ImageUp } from "lucide-react"
import { cn } from "@/lib/utils"
import type { RichTextImagePolicy } from "../types"

interface ImageInsertFormProps {
  canUpload: boolean
  policy: RichTextImagePolicy
  onFiles: (files: File[]) => void
  onDone: () => void
}

const hasFiles = (event: DragEvent) => Array.from(event.dataTransfer.types).includes("Files")

/**
 * Images only come from the device, through the screen's upload adapter: picked with the file
 * dialog or dragged onto the drop zone. Every file goes to `onFiles`, which validates type and
 * size and explains what was rejected.
 */
export function ImageInsertForm({ canUpload, policy, onFiles, onDone }: ImageInsertFormProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  // Counts enter/leave pairs: moving over the zone's children fires them too
  const dragDepth = useRef(0)
  const [isDragging, setIsDragging] = useState(false)
  const formats = policy.accept.map((t) => t.replace("image/", "").toUpperCase()).join(", ")

  const submit = (files: File[]) => {
    if (files.length === 0) return
    onFiles(files)
    onDone()
  }

  const onDragEnter = (event: DragEvent<HTMLButtonElement>) => {
    if (!hasFiles(event)) return
    event.preventDefault()
    dragDepth.current += 1
    setIsDragging(true)
  }

  const onDragOver = (event: DragEvent<HTMLButtonElement>) => {
    if (!hasFiles(event)) return
    // Without this the browser opens the file instead of dropping it here
    event.preventDefault()
    event.dataTransfer.dropEffect = "copy"
  }

  const onDragLeave = (event: DragEvent<HTMLButtonElement>) => {
    if (!hasFiles(event)) return
    dragDepth.current = Math.max(0, dragDepth.current - 1)
    if (dragDepth.current === 0) setIsDragging(false)
  }

  const onDrop = (event: DragEvent<HTMLButtonElement>) => {
    if (!hasFiles(event)) return
    event.preventDefault()
    // The editor's own drop handler must not insert the same files again
    event.stopPropagation()
    dragDepth.current = 0
    setIsDragging(false)
    submit(Array.from(event.dataTransfer.files))
  }

  return (
    <div className="w-[300px] space-y-3">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Insert image</p>
      {canUpload ? (
        <>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            onDragEnter={onDragEnter}
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onDrop={onDrop}
            aria-label="Upload images: click to choose files or drop them here"
            className={cn(
              "flex w-full flex-col items-center gap-1.5 rounded-xl border border-dashed px-4 py-5 text-center transition-colors",
              isDragging
                ? "border-blue-500 bg-blue-50 ring-2 ring-blue-500/20"
                : "border-slate-300 bg-slate-50/60 hover:border-blue-400 hover:bg-blue-50/40",
            )}
          >
            <ImageUp
              className={cn("h-5 w-5 text-blue-600 transition-transform", isDragging && "scale-110")}
              aria-hidden
            />
            <span className="pointer-events-none text-sm font-medium text-slate-700">
              {isDragging ? "Drop to upload" : "Drag & drop or click to upload"}
            </span>
            <span className="pointer-events-none text-[11px] text-slate-500">
              {formats} · up to {policy.maxSizeMB} MB · you can also paste into the text
            </span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept={policy.accept.join(",")}
            multiple
            hidden
            onChange={(e) => {
              const files = Array.from(e.target.files ?? [])
              e.target.value = ""
              submit(files)
            }}
          />
        </>
      ) : (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
          Uploading from the device isn&apos;t available on this screen yet.
        </p>
      )}
    </div>
  )
}
