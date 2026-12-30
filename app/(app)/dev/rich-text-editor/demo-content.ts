import type { RichTextImageUploader } from "@/components/rich-text"

/** A realistic session summary, as a clinician would write it */
export const SAMPLE_SUMMARY = `<p>Cuquita arrived on time with her caregiver and transitioned to the session room <strong>without prompts</strong>.</p>
<p>Targets worked on today:</p>
<ul>
  <li><p><strong>Accepting "no":</strong> 3 occurrences of refusal behavior, down from 5 last week.</p></li>
  <li><p><strong>Requesting a break:</strong> independent in 4 of 5 opportunities.</p></li>
</ul>
<p>Caregiver was coached on the token board; she will use it at home this week. Next session: review the visual schedule.</p>`

/**
 * Preview-only uploader: keeps the file in this browser tab (blob: URL) with simulated progress.
 * Nothing is sent anywhere. Real screens pass an adapter that calls the storage endpoint.
 */
export const demoImageUploader: RichTextImageUploader = (file, { onProgress }) =>
  new Promise((resolve) => {
    let percent = 0
    const timer = setInterval(() => {
      percent += 25
      onProgress?.(percent)
      if (percent >= 100) {
        clearInterval(timer)
        resolve({ src: URL.createObjectURL(file) })
      }
    }, 200)
  })
