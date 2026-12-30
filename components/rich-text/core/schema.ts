import { z } from "zod"
import { isRichTextEmpty, richTextToPlainText } from "./serialize"

/**
 * Zod schema for a rich text field. Length limits count the text people read, not the HTML
 * markup, so formatting never makes a note "too long". `maxHtmlLength` protects the backend
 * column when it has a hard size.
 */
export function richTextSchema(options: {
  required?: boolean
  requiredMessage?: string
  maxLength?: number
  maxHtmlLength?: number
} = {}) {
  const { required = false, requiredMessage = "This field is required", maxLength, maxHtmlLength } = options
  return z
    .string()
    .nullable()
    .optional()
    .transform((value) => value ?? "")
    .superRefine((value, ctx) => {
      if (required && isRichTextEmpty(value)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: requiredMessage })
        return
      }
      if (maxLength && richTextToPlainText(value).length > maxLength) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Keep it under ${maxLength} characters` })
      }
      if (maxHtmlLength && value.length > maxHtmlLength) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "This content has too much formatting to be saved" })
      }
    })
}
