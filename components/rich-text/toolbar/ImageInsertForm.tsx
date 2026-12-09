"use client"

import { useId, useRef, useState } from "react"
import { ImageUp, Link2 } from "lucide-react"
import type { RichTextImagePolicy } from "../types"
import { isSafeImageUrl } from "../core/url"

interface ImageInsertFormProps {
  canUpload: boolean
  policy: RichTextImagePolicy
  onFiles: (files: File[]) => void
  onUrl: (src: string, alt: string) => void
  onDone: () => void
}

/** From the device (through the screen's upload adapter) or from an https URL */
export function ImageInsertForm({ canUpload, policy, onFiles, onUrl, onDone }: ImageInsertFormProps) {
  const [url, setUrl] = useState("")
  const [alt, setAlt] = useState("")
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const id = useId()
  const formats = policy.accept.map((t) => t.replace("image/", "").toUpperCase()).join(", ")

  const insertUrl = () => {
    const src = url.trim()
    if (!isSafeImageUrl(src) || !src.startsWith("https://")) {
      setError("Use an https:// image address.")
      return
    }
    onUrl(src, alt.trim())
    onDone()
  }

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
      {policy.allowUrl && (
        <form
          className="space-y-2 border-t border-slate-100 pt-3"
          onSubmit={(e) => {
            e.preventDefault()
            insertUrl()
          }}
        >
          <label htmlFor={`${id}-url`} className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
            <Link2 className="h-3.5 w-3.5" aria-hidden /> From a web address
          </label>
          <input
            id={`${id}-url`}
            value={url}
            onChange={(e) => {
              setUrl(e.target.value)
              setError(null)
            }}
            placeholder="https://…/image.png"
            aria-invalid={!!error}
            className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 aria-[invalid=true]:border-red-400"
          />
          <input
            value={alt}
            onChange={(e) => setAlt(e.target.value)}
            placeholder="Alt text (describe the image)"
            aria-label="Alt text"
            className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
          />
          {error && <p className="text-xs text-red-600">{error}</p>}
          <div className="flex justify-end">
            <button type="submit" className="h-8 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700">
              Insert
            </button>
          </div>
        </form>
      )}
    </div>
  )
}
