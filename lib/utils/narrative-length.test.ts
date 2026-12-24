import { describe, expect, it } from "vitest"
import { getNarrativeLengthState, validateNarrativeLength } from "./narrative-length"

describe("narrative length with rich text", () => {
  it("counts the text of the editor's HTML, not its tags", () => {
    const state = getNarrativeLengthState("<p><strong>Client</strong> followed <em>three</em> steps.</p><ul><li><p>Then rested</p></li></ul>")
    expect(state.words).toBe(6)
    expect(state.chars).toBe("Client followed three steps.\nThen rested".length)
  })

  it("treats an empty editor document as empty", () => {
    expect(getNarrativeLengthState("<p></p>").isEmpty).toBe(true)
    expect(validateNarrativeLength("<p></p>")).toBe("This field is required")
  })

  it("keeps counting legacy plain text the same way", () => {
    expect(getNarrativeLengthState("one two  three").words).toBe(3)
  })
})
