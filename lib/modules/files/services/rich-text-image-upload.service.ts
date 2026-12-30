import axios from "axios"
import apiInstance from "@/lib/services/apiConfig"
import type { RichTextImageUploader } from "@/components/rich-text/types"

/** Endpoint de backend que guarda la imagen y responde su URL pública (ver docs/rich-text-editor) */
export const RICH_TEXT_IMAGE_ENDPOINT = "/files/images"

interface UploadImageResponse {
  url?: string
  data?: { url?: string }
}

/** Texto interno del servidor (clases Java, trazas) que no se le muestra a quien usa la app */
function isTechnicalMessage(message: string): boolean {
  return /\.java\b|org\.springframework|Exception\b|\bat [\w.$]+\(/.test(message)
}

function messageFor(error: unknown): string {
  if (!axios.isAxiosError(error)) return error instanceof Error ? error.message : "Unexpected error."
  if (axios.isCancel(error)) return "The upload was cancelled."
  const status = error.response?.status
  const serverMessage = (error.response?.data as { message?: string } | undefined)?.message
  // Endpoint sin desplegar: Spring responde 404/405, o 500 con NoResourceFoundException
  if (status === 404 || status === 405 || (serverMessage && /no static resource|NoResourceFound/i.test(serverMessage))) {
    return "Image upload isn't available on the server yet."
  }
  // Un 5xx no trae un mensaje para el usuario (suele ser la excepción de Java): texto propio
  if (status && status >= 500) return "The server couldn't save the image. Try again in a moment."
  // Backend manda `message` cuando lo tiene; si no, los textos de su tabla de errores
  if (serverMessage && !isTechnicalMessage(serverMessage)) return serverMessage
  if (status === 400) return "Select a valid image file."
  if (status === 413) return "The image is larger than 5 MB. Use a smaller one."
  if (status === 415) return "Use a PNG, JPEG, WEBP or GIF image."
  if (status === 422) return "The image is damaged or too large in pixels or frames. Try another one or reduce it."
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
