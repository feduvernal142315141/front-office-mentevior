import { createContext, useContext } from "react"

/**
 * While a chart is being captured for PDF it must fit a fixed page width instead of scrolling:
 * a long range captured at its scroll width shrinks into an unreadable strip.
 */
export const ChartPrintContext = createContext(false)

export const useIsPrintingChart = () => useContext(ChartPrintContext)

/** Width in px that keeps the axis labels readable on a landscape A4 page */
export const CHART_PRINT_WIDTH = 1120

/** Resolves once React has rendered the print layout and the chart has measured its new width */
export function waitForPrintLayout(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 400))
}
