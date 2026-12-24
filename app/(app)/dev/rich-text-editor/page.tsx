import { notFound } from "next/navigation"
import { RichTextPlayground } from "./RichTextPlayground"

/**
 * Development playground for the rich text editor. It doesn't exist in production builds
 * unless NEXT_PUBLIC_ENABLE_DEV_PLAYGROUND=true is set on purpose (e.g. a staging review).
 */
export default function RichTextEditorPlaygroundPage() {
  if (process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_ENABLE_DEV_PLAYGROUND !== "true") {
    notFound()
  }
  return <RichTextPlayground />
}
