/**
 * Public types of the Mentevior rich text editor.
 * The editor stores HTML (a string), so it fits every backend field that stores text today.
 */

/** Every tool the editor can show. A variant is a preset of these; each one can be toggled. */
export type RichTextFeature =
  | "bold"
  | "italic"
  | "underline"
  | "strike"
  | "superscript"
  | "subscript"
  | "fontFamily"
  | "fontSize"
  | "textColor"
  | "highlight"
  | "clearFormatting"
  | "headings"
  | "align"
  | "indent"
  | "lineHeight"
  | "paragraphSpacing"
  | "bulletList"
  | "orderedList"
  | "taskList"
  | "blockquote"
  | "horizontalRule"
  | "codeBlock"
  | "link"
  | "image"
  | "table"
  | "undoRedo"
  | "searchReplace"
  | "pastePlainText"
  | "fullscreen"
  | "counter"
  | "bubbleMenu"

export type RichTextVariant = "compact" | "standard" | "full"

/** Overrides on top of the variant preset: `{ table: false }` removes tables from "full" */
export type RichTextFeatureOverrides = Partial<Record<RichTextFeature, boolean>>

export type RichTextFeatureSet = ReadonlySet<RichTextFeature>

/** Result of an image upload: a URL the app can keep (never base64) */
export interface RichTextUploadedImage {
  src: string
  alt?: string
}

/**
 * Uploads an image and returns where it lives. Mentevior has no generic file storage
 * endpoint yet, so screens pass their own adapter; without one, device images are disabled.
 * `onProgress` receives 0–100 when the service can report it.
 */
export type RichTextImageUploader = (
  file: File,
  options: { onProgress?: (percent: number) => void; signal?: AbortSignal },
) => Promise<RichTextUploadedImage>

export interface RichTextImagePolicy {
  /** Accepted MIME types */
  accept: string[]
  /** Maximum file size, in megabytes */
  maxSizeMB: number
  /** Allow inserting an image by URL (https only) */
  allowUrl: boolean
}

export interface RichTextEditorProps {
  /** HTML, or legacy plain text (read with its line breaks) */
  value?: string | null
  /** Receives HTML, or "" when the document is empty */
  onChange?: (html: string) => void
  onBlur?: () => void
  name?: string
  label?: string
  placeholder?: string
  disabled?: boolean
  readOnly?: boolean
  required?: boolean
  /** Error message; also marks the field as invalid */
  error?: string
  /** Marks the field as invalid without a message (the form shows it elsewhere) */
  hasError?: boolean
  helperText?: string
  minHeight?: number
  maxHeight?: number
  /** Maximum characters of text (formatting doesn't count) */
  maxLength?: number
  variant?: RichTextVariant
  features?: RichTextFeatureOverrides
  onImageUpload?: RichTextImageUploader
  imagePolicy?: Partial<RichTextImagePolicy>
  /** Image sources allowed besides https: ("blob:" for local previews in the playground) */
  extraImageProtocols?: string[]
  onReady?: (api: RichTextEditorHandle) => void
  autoFocus?: boolean
  className?: string
  id?: string
}

/** Imperative handle for parents that need it (focus after validation, read the text) */
export interface RichTextEditorHandle {
  focus: () => void
  getHTML: () => string
  getText: () => string
  clear: () => void
  isEmpty: () => boolean
}
