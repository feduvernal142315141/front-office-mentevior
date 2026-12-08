import { describe, expect, it } from "vitest"
import {
  baselinePercent,
  formatTimeSamplingPercent,
  resolveTimeSamplingProcedure,
  timeSamplingAxisTitle,
  timeSamplingMethodPhrase,
  timeSamplingObservationNoun,
} from "./time-sampling"
import { objectiveCriteriaLabel } from "./objectives"
import { resolveChartAppearance } from "./appearance"

describe("resolveTimeSamplingProcedure", () => {
  it("recognizes the three procedures by catalog name", () => {
    expect(resolveTimeSamplingProcedure("Partial Interval")).toBe("PARTIAL_INTERVAL")
    expect(resolveTimeSamplingProcedure(" whole interval ")).toBe("WHOLE_INTERVAL")
    expect(resolveTimeSamplingProcedure("Momentary Time Sampling")).toBe("MOMENTARY_TIME_SAMPLING")
  })

  it("leaves every other type out", () => {
    expect(resolveTimeSamplingProcedure("Frequency")).toBeNull()
    expect(resolveTimeSamplingProcedure("Percentage of opportunities")).toBeNull()
    expect(resolveTimeSamplingProcedure(null)).toBeNull()
  })
})

describe("labels", () => {
  it("says what the percentage is made of", () => {
    expect(timeSamplingObservationNoun("PARTIAL_INTERVAL")).toBe("observed intervals")
    expect(timeSamplingObservationNoun("MOMENTARY_TIME_SAMPLING")).toBe("sampled moments")
    expect(timeSamplingAxisTitle("WHOLE_INTERVAL")).toBe("% of intervals")
    expect(timeSamplingAxisTitle("MOMENTARY_TIME_SAMPLING")).toBe("% of sampled moments")
  })

  it("names the measurement method", () => {
    expect(timeSamplingMethodPhrase("PARTIAL_INTERVAL", 30, "SECONDS")).toBe("30-second partial interval recording")
    expect(timeSamplingMethodPhrase("MOMENTARY_TIME_SAMPLING", 2, "MINUTES")).toBe("momentary time sampling every 2 minutes")
    expect(timeSamplingMethodPhrase("MOMENTARY_TIME_SAMPLING", 1, "MINUTES")).toBe("momentary time sampling every minute")
    expect(timeSamplingMethodPhrase("WHOLE_INTERVAL", null, "SECONDS")).toBe("whole interval recording")
  })

  it("chart axis title follows the procedure; other percentages keep the generic one", () => {
    expect(resolveChartAppearance(null, "interval", "SECONDS", "Partial Interval").yAxis.title).toBe("% of intervals")
    expect(resolveChartAppearance(null, "interval", "SECONDS", "Momentary Time Sampling").yAxis.title).toBe(
      "% of sampled moments",
    )
    expect(resolveChartAppearance(null, "percentage", null, "Percentage of opportunities").yAxis.title).toBe(
      "Percentage (%)",
    )
  })

  it("target label carries the unit only when given", () => {
    expect(objectiveCriteriaLabel({ operatorSmartCriteria: "LTE", valueSmartCriteria: 10 }, "%")).toBe("≤ 10%")
    expect(objectiveCriteriaLabel({ operatorSmartCriteria: "GTE", valueSmartCriteria: 4 })).toBe("≥ 4")
  })
})

describe("baselinePercent", () => {
  it("prefers the Daily Average % written by the analyst", () => {
    expect(baselinePercent({ dailyAveragePercent: 40, positives: 9, intervals: 10 })).toBe(40)
  })

  it("falls back to the count of + over the day's intervals", () => {
    expect(baselinePercent({ positives: 4, intervals: 10 })).toBe(40)
    expect(baselinePercent({ positives: 12, intervals: 10 })).toBe(100)
    expect(baselinePercent({ positives: 4 })).toBeNull()
  })

  it("formats with one decimal", () => {
    expect(formatTimeSamplingPercent(33.3333)).toBe("33.3%")
    expect(formatTimeSamplingPercent(40)).toBe("40.0%")
  })
})

import { timeSamplingFieldLabels, timeSamplingProcedureLabel } from "./time-sampling"

describe("procedure wording on screen", () => {
  it("momentary time sampling names its fields as moments, interval recording as intervals", () => {
    expect(timeSamplingFieldLabels("Momentary Time Sampling")).toEqual({
      intervalLength: "Sample every",
      recordings: "Moments per session",
    })
    expect(timeSamplingFieldLabels("Whole Interval")).toEqual({
      intervalLength: "Interval length",
      recordings: "Suggested number of recordings",
    })
    expect(timeSamplingProcedureLabel("PARTIAL_INTERVAL")).toBe("Partial Interval Recording")
    expect(timeSamplingProcedureLabel("MOMENTARY_TIME_SAMPLING")).toBe("Momentary Time Sampling")
  })
})
