"use client"

import { useSyncExternalStore } from "react"
import { uploadProgress } from "../core/image-upload"

/**
 * True while any editor on the page is still uploading an image. Saving then would send the HTML
 * without that image (the local preview is never serialized), so forms wait until it finishes.
 */
export function useRichTextUploadsInProgress(): boolean {
  return useSyncExternalStore(
    uploadProgress.subscribe,
    () => uploadProgress.count() > 0,
    () => false,
  )
}
