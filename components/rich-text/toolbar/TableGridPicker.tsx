"use client"

import { useState } from "react"
import { cn } from "@/lib/utils"

const MAX_ROWS = 8
const MAX_COLS = 10

/**
 * Pick a table size by hovering a grid, like a word processor. Arrow keys move the size and
 * Enter inserts, so it works without a mouse.
 */
export function TableGridPicker({ onPick }: { onPick: (rows: number, cols: number, withHeader: boolean) => void }) {
  const [size, setSize] = useState({ rows: 3, cols: 3 })
  const [withHeader, setWithHeader] = useState(true)

  const onKeyDown = (e: React.KeyboardEvent) => {
    const moves: Record<string, [number, number]> = {
      ArrowRight: [0, 1],
      ArrowLeft: [0, -1],
      ArrowDown: [1, 0],
      ArrowUp: [-1, 0],
    }
    const move = moves[e.key]
    if (move) {
      e.preventDefault()
      setSize((s) => ({
        rows: Math.min(MAX_ROWS, Math.max(1, s.rows + move[0])),
        cols: Math.min(MAX_COLS, Math.max(1, s.cols + move[1])),
      }))
    } else if (e.key === "Enter") {
      e.preventDefault()
      onPick(size.rows, size.cols, withHeader)
    }
  }

  return (
    <div className="w-[248px] space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Insert table</p>
        <span className="text-xs font-semibold tabular-nums text-slate-700" aria-live="polite">
          {size.rows} × {size.cols}
        </span>
      </div>
      <div
        role="grid"
        tabIndex={0}
        aria-label={`Table size, ${size.rows} rows by ${size.cols} columns. Use arrow keys and Enter.`}
        onKeyDown={onKeyDown}
        className="grid gap-[3px] rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
        style={{ gridTemplateColumns: `repeat(${MAX_COLS}, 1fr)` }}
      >
        {Array.from({ length: MAX_ROWS * MAX_COLS }, (_, i) => {
          const row = Math.floor(i / MAX_COLS) + 1
          const col = (i % MAX_COLS) + 1
          const inside = row <= size.rows && col <= size.cols
          return (
            <button
              key={i}
              type="button"
              tabIndex={-1}
              aria-hidden
              onMouseEnter={() => setSize({ rows: row, cols: col })}
              onClick={() => onPick(row, col, withHeader)}
              className={cn(
                "aspect-square rounded-[3px] border transition-colors duration-75",
                inside ? "border-blue-500 bg-blue-100" : "border-slate-200 bg-slate-50 hover:border-slate-300",
              )}
            />
          )
        })}
      </div>
      <label className="flex items-center gap-2 text-xs text-slate-600">
        <input
          type="checkbox"
          checked={withHeader}
          onChange={(e) => setWithHeader(e.target.checked)}
          className="h-3.5 w-3.5 rounded border-slate-300 accent-blue-600"
        />
        First row is a header
      </label>
    </div>
  )
}
