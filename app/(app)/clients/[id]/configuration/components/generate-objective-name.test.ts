import { describe, expect, it } from "vitest"
import { buildGeneratedObjectiveName, buildMasteryObjectiveName } from "./generate-objective-name"

const base = {
  operatorSmartCriteria: "LTE",
  valueSmartCriteria: "10",
  periodSmartCriteriaCatalogId: "w",
  valueDuration: "5",
  periodDurationCatalogId: "w",
  clientFirstName: "Alex",
  targetName: "disruptive behavior",
  periodMap: new Map([["w", "Week"]]),
  direction: "decrease" as const,
  baselineValue: "40",
  unitOfTime: "SECONDS",
  intervalLength: 30,
}

describe("objective sentence", () => {
  it("time sampling says what the % is made of and how it was measured", () => {
    expect(buildGeneratedObjectiveName({ ...base, index: 1, dataCollectionTypeName: "Partial Interval" })).toBe(
      "STO#1: Alex will reduce disruptive behavior from a baseline of 40% to 10% or less of observed intervals " +
        "(30-second partial interval recording) per week for 5 consecutive weeks.",
    )
    expect(
      buildMasteryObjectiveName({
        ...base,
        operatorSmartCriteria: "GTE",
        valueSmartCriteria: "80",
        direction: "increase",
        unitOfTime: "MINUTES",
        intervalLength: 2,
        targetName: "engagement",
        dataCollectionTypeName: "Momentary Time Sampling",
      }),
    ).toBe(
      "Mastery criteria: Alex will increase engagement to 80% or more of sampled moments " +
        "(momentary time sampling every 2 minutes) per week for 5 consecutive weeks.",
    )
  })

  it("other types keep their wording", () => {
    expect(
      buildGeneratedObjectiveName({ ...base, index: 2, dataCollectionTypeName: "Frequency", valueSmartCriteria: "4", baselineValue: "10" }),
    ).toBe("STO#2: Alex will reduce disruptive behavior from a baseline of 10 to 4 occurrences or fewer per week for 5 consecutive weeks.")
    expect(buildGeneratedObjectiveName({ ...base, index: 1, dataCollectionTypeName: "Percentage of opportunities" })).toBe(
      "STO#1: Alex will reduce disruptive behavior from a baseline of 40% to 10% or less per week for 5 consecutive weeks.",
    )
  })
})

describe("period wording", () => {
  it("a period the catalog names in plural reads as one unit", () => {
    expect(
      buildGeneratedObjectiveName({
        ...base,
        index: 1,
        dataCollectionTypeName: "Whole Interval",
        periodMap: new Map([["w", "Days"]]),
        valueDuration: "2",
      }),
    ).toBe(
      "STO#1: Alex will reduce disruptive behavior from a baseline of 40% to 10% or less of observed intervals " +
        "(30-second whole interval recording) per day for 2 consecutive days.",
    )
    expect(buildGeneratedObjectiveName({ ...base, index: 1, dataCollectionTypeName: "Frequency", periodMap: new Map([["w", "Days"]]), valueDuration: "1" })).toBe(
      "STO#1: Alex will reduce disruptive behavior from a baseline of 40 to 10 occurrences or fewer per day for 1 consecutive day.",
    )
  })
})
