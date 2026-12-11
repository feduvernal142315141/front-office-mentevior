import axios from "axios"
import apiInstance from "@/lib/services/apiConfig"
import type { RichTextImageUploader } from "@/components/rich-text/types"

/** Endpoint de backend que guarda la imagen y responde su URL pública (ver docs/rich-text-editor) */
export const RICH_TEXT_IMAGE_ENDPOINT = "/files/images"

interface UploadImageResponse {
  url?: string
  data?: { url?: string }
}

function messageFor(error: unknown): string {
  if (!axios.isAxiosError(error)) return error instanceof Error ? error.message : "Unexpected error."
  if (axios.isCancel(error)) return "The upload was cancelled."
  const status = error.response?.status
  const serverMessage = (error.response?.data as { message?: string } | undefined)?.message
  if (status === 404 || status === 405) return "Image upload isn't available on the server yet."
  if (status === 413) return "The image is too large for the server."
  if (status === 415) return "The server doesn't accept this image type."
  if (serverMessage) return serverMessage
  return status ? `The server responded with ${status}.` : "Check your connection and try again."
}

/**
 * Adaptador del editor para subir imágenes desde el dispositivo: `POST /files/images` (multipart,
 * campo `file`) y la respuesta `{ url }`. En el HTML solo queda esa URL `https://`, nunca base64.
 * El editor muestra su propio error, así que se omite la notificación global.
 */
export const uploadRichTextImage: RichTextImageUploader = async (file, { onProgress, signal } = {}) => {
  const form = new FormData()
  form.append("file", file, file.name)

  try {
    const response = await apiInstance.post<UploadImageResponse>(RICH_TEXT_IMAGE_ENDPOINT, form, {
      // Sin Content-Type fijo: el navegador agrega el boundary del multipart
      headers: { "Content-Type": undefined },
      signal,
      onUploadProgress: (event) => {
        if (event.total) onProgress?.(Math.round((event.loaded / event.total) * 100))
      },
      skipNotification: true,
    } as Parameters<typeof apiInstance.post>[2])

    const url = response.data?.url ?? response.data?.data?.url
    if (!url || !/^https:\/\//i.test(url)) throw new Error("The server didn't return a valid image URL.")
    return { src: url }
  } catch (error) {
    throw new Error(messageFor(error))
  }
}
