/** "rgb(220, 38, 38)" → "#dc2626"; hex stays hex (lowercase). Browsers normalize colors to rgb() */
export function toHexColor(value: string | null | undefined): string | null {
  if (!value) return null
  const v = value.trim().toLowerCase()
  if (/^#[0-9a-f]{3,8}$/.test(v)) return v
  const m = v.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/)
  if (!m) return v
  return `#${[m[1], m[2], m[3]].map((n) => Math.min(255, Number(n)).toString(16).padStart(2, "0")).join("")}`
}
