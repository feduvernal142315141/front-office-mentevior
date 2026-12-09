"use client"

import { useController, useFormContext, type Control, type FieldValues, type Path } from "react-hook-form"
import { RichTextEditor } from "./RichTextEditor"
import type { RichTextEditorProps } from "./types"

type FormRichTextEditorProps<T extends FieldValues> = Omit<RichTextEditorProps, "value" | "onChange" | "onBlur" | "name" | "error"> & {
  name: Path<T>
  /** Optional when the field is inside a <FormProvider> */
  control?: Control<T>
}

/**
 * react-hook-form binding: initial values, reset(), setValue() and async loads reach the
 * editor; the field's validation message shows under it. Pair it with `richTextSchema`.
 */
export function FormRichTextEditor<T extends FieldValues>({ name, control, ...props }: FormRichTextEditorProps<T>) {
  const context = useFormContext<T>()
  const { field, fieldState } = useController({ name, control: control ?? context.control })
  return (
    <RichTextEditor
      {...props}
      name={field.name}
      value={(field.value as string | null | undefined) ?? ""}
      onChange={field.onChange}
      onBlur={field.onBlur}
      error={fieldState.error?.message}
    />
  )
}
