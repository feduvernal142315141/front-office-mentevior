import { describe, expect, it } from "vitest"
import { ServicePlanValueType } from "@/lib/modules/service-plans/constants/service-plan-data-collection.enums"
import { evaluateObjective } from "./evaluation"

const daysBetween = (from: string, to: string) => {
  const out: Date[] = []
  const [y, m, d] = from.split("-").map(Number)
  const cursor = new Date(y, m - 1, d)
  const [ty, tm, td] = to.split("-").map(Number)
  const end = new Date(ty, tm - 1, td)
  while (cursor <= end) {
    out.push(new Date(cursor))
    cursor.setDate(cursor.getDate() + 1)
  }
  return out
}

const objective = { name: "STO#1", startDate: "2026-07-26", operatorSmartCriteria: "LTE", valueSmartCriteria: 20 }

describe("evaluateObjective — the latest finished period", () => {
  it("a finished week without records is shown as no data, not as the last week that had data", () => {
    const result = evaluateObjective({
      days: [{ dateKey: "2026-07-28", value: 11 }],
      objective,
      period: "week",
      aggregation: ServicePlanValueType.TOTAL,
      rangeDays: daysBetween("2026-07-26", "2026-12-05"),
      today: new Date(2026, 11, 4),
    })
    expect(result).toMatchObject({
      status: "no-data",
      period: "week",
      lastWithData: { value: 11, met: true },
    })
  })

  it("judges the latest finished week when it has records", () => {
    const result = evaluateObjective({
      days: [
        { dateKey: "2026-07-28", value: 11 },
        { dateKey: "2026-08-04", value: 25 },
      ],
      objective,
      period: "week",
      aggregation: ServicePlanValueType.TOTAL,
      rangeDays: daysBetween("2026-07-26", "2026-08-08"),
      today: new Date(2026, 11, 4),
    })
    expect(result).toMatchObject({ status: "evaluated", value: 25, met: false })
  })

  it("a daily objective is still judged on its latest day with data (days off are normal)", () => {
    const result = evaluateObjective({
      days: [{ dateKey: "2026-07-28", value: 3 }],
      objective: { ...objective, valueSmartCriteria: 5 },
      period: "day",
      aggregation: ServicePlanValueType.TOTAL,
      rangeDays: daysBetween("2026-07-26", "2026-08-08"),
      today: new Date(2026, 11, 4),
    })
    expect(result).toMatchObject({ status: "evaluated", value: 3, met: true })
  })

  it("no finished week in view is still pending", () => {
    const result = evaluateObjective({
      days: [],
      objective,
      period: "week",
      aggregation: ServicePlanValueType.TOTAL,
      rangeDays: daysBetween("2026-11-29", "2026-12-05"),
      today: new Date(2026, 11, 4),
    })
    expect(result).toEqual({ status: "pending", period: "week" })
  })
})
