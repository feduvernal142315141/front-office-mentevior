"use client"

import { useState, type ReactNode } from "react"
import { Controller, FormProvider, useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { ClipboardList, Eye, MessageSquareText, StickyNote } from "lucide-react"
import { FloatingInput } from "@/components/custom/FloatingInput"
import { FormBottomBar } from "@/components/custom/FormBottomBar"
import { FormRichTextEditor, RichTextViewer, richTextSchema } from "@/components/rich-text"
import { demoImageUploader, SAMPLE_SUMMARY } from "./demo-content"

const BLOB_PREVIEWS = ["blob:"]

const schema = z.object({
  client: z.string(),
  date: z.string().min(1, "Pick the session date"),
  summary: richTextSchema({ required: true, requiredMessage: "Write the session summary", maxLength: 4000 }),
  comments: richTextSchema({ maxLength: 500 }),
})
type Values = z.input<typeof schema>

const DEFAULTS: Values = { client: "Cuquita La mora", date: "2026-12-08", summary: SAMPLE_SUMMARY, comments: "" }

/** Same card used by the app's forms (Clinical Monthly, Assessment) */
function Section({ icon, title, subtitle, children }: { icon: ReactNode; title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center gap-2.5 border-b border-slate-100 px-5 py-3">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#037ECC]/10 text-[#037ECC]">{icon}</div>
        <div className="flex flex-wrap items-center gap-x-2">
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          {subtitle && <span className="text-xs text-slate-400">{subtitle}</span>}
        </div>
      </div>
      <div className="px-5 py-4">{children}</div>
    </div>
  )
}

/**
 * Development preview: the editor exactly as it will look inside a real form, with the app's
 * fields, sections and bottom bar. Nothing is sent to the server.
 */
export function RichTextPlayground() {
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: DEFAULTS })
  const [saved, setSaved] = useState<Values | null>(null)
  const [saving, setSaving] = useState(false)

  const onSubmit = form.handleSubmit((values) => {
    setSaving(true)
    // Simulated save: in a real screen this is the service call
    setTimeout(() => {
      setSaved(values)
      form.reset(values)
      setSaving(false)
    }, 400)
  })

  return (
    <div className="h-full overflow-y-auto bg-slate-50">
      <FormProvider {...form}>
        <form noValidate onSubmit={onSubmit} className="mx-auto max-w-5xl space-y-5 px-4 pb-32 pt-6 sm:px-6">
          <div>
            <h1 className="text-xl font-semibold text-slate-900">Session Note</h1>
            <p className="mt-0.5 text-sm text-slate-500">Editor preview · development only, nothing is saved to the server</p>
          </div>

          <Section icon={<ClipboardList className="h-4 w-4" />} title="Session" subtitle="Client and date">
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Controller
                name="client"
                control={form.control}
                render={({ field }) => (
                  <FloatingInput label="Client" value={field.value} onChange={field.onChange} onBlur={field.onBlur} disabled required />
                )}
              />
              <Controller
                name="date"
                control={form.control}
                render={({ field, fieldState }) => (
                  <FloatingInput
                    label="Session date"
                    type="date"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    hasError={!!fieldState.error}
                    required
                  />
                )}
              />
            </div>
          </Section>

          <Section icon={<MessageSquareText className="h-4 w-4" />} title="Session Summary" subtitle="What happened in the session">
            <FormRichTextEditor<Values>
              name="summary"
              variant="standard"
              required
              maxLength={4000}
              placeholder="Describe the session, the targets worked on and the client's response…"
              onImageUpload={demoImageUploader}
              extraImageProtocols={BLOB_PREVIEWS}
            />
            <p className="mt-2 text-xs text-slate-400">
              Preview: images stay in this browser tab only. Real screens need the storage endpoint from the backend.
            </p>
          </Section>

          <Section icon={<StickyNote className="h-4 w-4" />} title="Comments" subtitle="Optional">
            <FormRichTextEditor<Values> name="comments" variant="compact" maxLength={500} placeholder="Add a comment…" />
          </Section>

          {saved && (
            <Section icon={<Eye className="h-4 w-4" />} title="Saved note" subtitle="How other screens show it (read only)">
              <div className="space-y-4">
                <RichTextViewer value={saved.summary} extraImageProtocols={BLOB_PREVIEWS} />
                {saved.comments ? (
                  <div className="border-t border-slate-100 pt-3">
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-400">Comments</p>
                    <RichTextViewer value={saved.comments} />
                  </div>
                ) : null}
              </div>
            </Section>
          )}

          <FormBottomBar
            isSubmitting={saving}
            onCancel={() => {
              form.reset(saved ?? DEFAULTS)
            }}
            submitText="Save Session Note"
          />
        </form>
      </FormProvider>
    </div>
  )
}
