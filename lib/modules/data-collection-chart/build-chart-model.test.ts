import { describe, expect, it } from "vitest"
import { ChartInterval } from "@/lib/modules/service-plans/constants/chart.constants"
import { ServicePlanValueType } from "@/lib/modules/service-plans/constants/service-plan-data-collection.enums"
import type { ClientServicePlanItemBaseline, ClientServicePlanItemObjective } from "@/lib/types/client-service-plan.types"
import { buildChartModel } from "./build-chart-model"
import type { ChartMetric, ChartSeriesInput } from "./types"

const metric: ChartMetric = {
  kind: "count",
  aggregation: ServicePlanValueType.TOTAL,
  seriesLabel: "Treatment",
  valueSuffix: "",
  fixedDomain: null,
  plotRecord: (raw) => ({ value: raw }),
  plotBaseline: (baseline, edited) => edited ?? baseline.value,
}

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

const baselines = [
  { id: "b1", date: "2026-07-15", value: 15, periodCatalogId: "", show: true },
  { id: "b2", date: "2026-07-16", value: 10, periodCatalogId: "", show: true },
  { id: "b3", date: "2026-07-17", value: 5, periodCatalogId: "", show: true },
] as ClientServicePlanItemBaseline[]

const objectives = [
  { name: "STO#1", startDate: "2026-07-26", operatorSmartCriteria: "LTE", valueSmartCriteria: 20 },
] as unknown as ClientServicePlanItemObjective[]

const input = (interval: ChartInterval, from: string, to: string): ChartSeriesInput => ({
  metric,
  interval,
  rangeDays: daysBetween(from, to),
  baselines,
  objectives,
  objectivePeriod: "week",
  records: [
    { date: "2026-07-28", value: 11 },
    { date: "2026-07-29", value: 9 },
  ],
  today: new Date(2026, 11, 7),
})

const baselinePoints = (model: ReturnType<typeof buildChartModel>) =>
  model.columns.filter((c) => c.baselineValue != null).map((c) => [c.span.from, c.baselineValue])

describe("the baseline is fixed in every view", () => {
  const daily = baselinePoints(buildChartModel(input(ChartInterval.DAILY, "2026-07-01", "2026-12-31")))

  it("weekly and monthly draw each baseline on its own day with its own value, as daily does", () => {
    expect(daily).toEqual([
      ["2026-07-15", 15],
      ["2026-07-16", 10],
      ["2026-07-17", 5],
    ])
    for (const interval of [ChartInterval.WEEKLY, ChartInterval.MONTHLY]) {
      expect(baselinePoints(buildChartModel(input(interval, "2026-07-01", "2026-12-31")))).toEqual(daily)
      // A range that starts after the baselines doesn't move them either
      expect(baselinePoints(buildChartModel(input(interval, "2026-12-01", "2026-12-31")))).toEqual(daily)
    }
  })

  it("collected days are still combined per period, after the baselines", () => {
    const weekly = buildChartModel(input(ChartInterval.WEEKLY, "2026-07-01", "2026-08-08"))
    const week = weekly.columns.find((c) => c.key === "2026-07-26")
    expect(week).toMatchObject({ value: 20, baselineValue: null, sessions: 2 })
    const lastBaseline = weekly.columns.filter((c) => c.baselineValue != null).pop()!
    expect(lastBaseline.x).toBeLessThan(week!.x)
  })

  it("the target never runs over the baseline when the objective started before the range", () => {
    const weekly = buildChartModel({
      ...input(ChartInterval.WEEKLY, "2026-12-01", "2026-12-31"),
      records: [{ date: "2026-12-08", value: 6 }],
    })
    const firstTreatment = weekly.columns.find((c) => c.baselineValue == null)!
    expect(weekly.target?.fromX).toBe(firstTreatment.x)
  })
})

describe("target line of a weekly objective", () => {
  it("is drawn in the weekly view when the weekly value is a total", () => {
    const weekly = buildChartModel(input(ChartInterval.WEEKLY, "2026-07-01", "2026-08-08"))
    expect(weekly.target).toMatchObject({ value: 20, label: "Target ≤ 20 / week" })
    expect(buildChartModel(input(ChartInterval.DAILY, "2026-07-01", "2026-08-08"))).toMatchObject({ target: null, targetView: "week" })
  })

  it("is not drawn in any view when the weekly value is an average (it isn't the week's count)", () => {
    const average = { ...metric, aggregation: ServicePlanValueType.AVERAGE }
    for (const interval of [ChartInterval.DAILY, ChartInterval.WEEKLY, ChartInterval.MONTHLY]) {
      const model = buildChartModel({ ...input(interval, "2026-07-01", "2026-08-08"), metric: average })
      expect(model).toMatchObject({ target: null, targetView: null })
    }
  })
})

describe("the range only filters the treatment", () => {
  const dates = (model: ReturnType<typeof buildChartModel>) => model.columns.map((c) => c.span.from)

  it("days of the range before the treatment starts leave no gap after the baselines", () => {
    // STO#1 starts 07/26; the range starts a week earlier
    const daily = buildChartModel(input(ChartInterval.DAILY, "2026-07-19", "2026-08-01"))
    expect(dates(daily)).toEqual(["2026-07-15", "2026-07-16", "2026-07-17", "2026-07-26", "2026-07-28", "2026-07-29"])
    // The Treatment line sits right after the last baseline
    expect(daily.treatmentLineX).toBeGreaterThan(2)
    expect(daily.treatmentLineX).toBeLessThanOrEqual(3)
  })

  it("weekly and monthly don't draw empty periods before the treatment either", () => {
    for (const interval of [ChartInterval.WEEKLY, ChartInterval.MONTHLY]) {
      const model = buildChartModel(input(interval, "2026-06-01", "2026-08-08"))
      const treatment = model.columns.filter((c) => c.baselineValue == null)
      expect(treatment.every((c) => c.span.to >= "2026-07-26")).toBe(true)
    }
  })

  // SCRUM-312: data saved before the treatment start shouldn't exist; drawn, it sat before the
  // Treatment line and moved it whenever a wider range (3M, 6M) reached it
  it("a value saved before the treatment start is not drawn, so Treatment stays after the baselines", () => {
    const records = [
      { date: "2026-07-10", value: 3 }, // before the baselines
      { date: "2026-07-16", value: 4 }, // on a baseline day
      { date: "2026-07-20", value: 7 }, // between the baselines and STO#1
      { date: "2026-07-28", value: 9 },
    ]
    for (const [from, to] of [["2026-07-19", "2026-08-01"], ["2026-05-01", "2026-08-01"]]) {
      const model = buildChartModel({ ...input(ChartInterval.DAILY, from, to), records })
      expect(dates(model)).not.toContain("2026-07-10")
      expect(dates(model)).not.toContain("2026-07-20")
      expect(model.columns.find((c) => c.span.from === "2026-07-16")).toMatchObject({ value: null, baselineValue: 10 })
      expect(model.columns.filter((c) => c.value != null).map((c) => c.span.from)).toEqual(["2026-07-28"])
      // Right after the last baseline, whatever the range
      expect(model.treatmentLineX).toBeGreaterThan(2)
      expect(model.treatmentLineX).toBeLessThanOrEqual(3)
      expect(model.summary.sessions).toBe(1)
    }
  })

  it("weekly and monthly don't combine data saved before the treatment start either", () => {
    const records = [{ date: "2026-07-20", value: 7 }, { date: "2026-07-28", value: 9 }]
    for (const interval of [ChartInterval.WEEKLY, ChartInterval.MONTHLY]) {
      const model = buildChartModel({ ...input(interval, "2026-06-01", "2026-08-08"), records })
      expect(model.columns.filter((c) => c.value != null).map((c) => c.value)).toEqual([9])
    }
  })
})

// SCRUM-313 (Miriam): the axis ends on the last date with data and grows with new data
describe("the axis only holds dates with data", () => {
  const dates = (model: ReturnType<typeof buildChartModel>) => model.columns.map((c) => c.span.from)

  it("3M daily ends on the last datapoint, without the empty rest of the range", () => {
    const model = buildChartModel(input(ChartInterval.DAILY, "2026-06-01", "2026-08-31"))
    expect(dates(model)).toEqual(["2026-07-15", "2026-07-16", "2026-07-17", "2026-07-26", "2026-07-28", "2026-07-29"])
    expect(model.columns.at(-1)).toMatchObject({ value: 9 })
  })

  it("grows when a later date gets data", () => {
    const base = input(ChartInterval.DAILY, "2026-06-01", "2026-08-31")
    const model = buildChartModel({ ...base, records: [...base.records, { date: "2026-08-12", value: 4 }] })
    expect(dates(model).slice(-2)).toEqual(["2026-07-29", "2026-08-12"])
  })

  it("weekly and monthly skip empty periods and end on the last one with data", () => {
    const records = [{ date: "2026-07-28", value: 9 }, { date: "2026-08-20", value: 4 }]
    const weekly = buildChartModel({ ...input(ChartInterval.WEEKLY, "2026-06-01", "2026-10-31"), records })
    expect(weekly.columns.filter((c) => c.baselineValue == null).map((c) => c.key)).toEqual(["2026-07-26", "2026-08-16"])
    const monthly = buildChartModel({ ...input(ChartInterval.MONTHLY, "2026-01-01", "2026-12-31"), records })
    expect(monthly.columns.filter((c) => c.baselineValue == null).map((c) => c.key)).toEqual(["2026-07", "2026-08"])
  })

  it("keeps the first STO's start after the last datapoint, so the Treatment line still shows", () => {
    const model = buildChartModel({ ...input(ChartInterval.DAILY, "2026-07-01", "2026-08-31"), records: [] })
    expect(dates(model)).toEqual(["2026-07-15", "2026-07-16", "2026-07-17", "2026-07-26"])
    expect(model.treatmentLineX).toBeGreaterThan(2)
  })
})
