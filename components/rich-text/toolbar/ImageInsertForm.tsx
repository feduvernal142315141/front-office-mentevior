"use client"

import { useRef } from "react"
import { ImageUp } from "lucide-react"
import type { RichTextImagePolicy } from "../types"

interface ImageInsertFormProps {
  canUpload: boolean
  policy: RichTextImagePolicy
  onFiles: (files: File[]) => void
  onDone: () => void
}

/** Images only come from the device, through the screen's upload adapter */
export function ImageInsertForm({ canUpload, policy, onFiles, onDone }: ImageInsertFormProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const formats = policy.accept.map((t) => t.replace("image/", "").toUpperCase()).join(", ")

  return (
    <div className="w-[300px] space-y-3">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Insert image</p>
      {canUpload ? (
        <>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex w-full flex-col items-center gap-1.5 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-4 py-5 text-center transition-colors hover:border-blue-400 hover:bg-blue-50/40"
          >
            <ImageUp className="h-5 w-5 text-blue-600" aria-hidden />
            <span className="text-sm font-medium text-slate-700">Upload from device</span>
            <span className="text-[11px] text-slate-500">
              {formats} · up to {policy.maxSizeMB} MB · or drop / paste into the text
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
              if (files.length > 0) {
                onFiles(files)
                onDone()
              }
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
