import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

const css = readFileSync(fileURLToPath(new URL("./rich-text.css", import.meta.url)), "utf8")

/** Declarations of the first rule whose selector is exactly `selector` */
function ruleBody(selector: string): string {
  const start = css.indexOf(`${selector} {`)
  if (start === -1) throw new Error(`Rule not found: ${selector}`)
  return css.slice(css.indexOf("{", start) + 1, css.indexOf("}", start))
}

describe("rich text full screen", () => {
  it("lets the text use the whole width of the expanded editor", () => {
    const body = ruleBody(".rte-shell[data-fullscreen] .rte-surface:not(.rte-surface--page) .rte-content")
    expect(body).not.toMatch(/max-width/)
    expect(body).not.toMatch(/margin:\s*0 auto/)
  })
})
