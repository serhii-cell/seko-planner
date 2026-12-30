import type { Entry, Task } from "@/lib/types"

/* As in Jira: a day is 8 hours, a week is 5 days. */
const HOUR = 60
const DAY = 8 * HOUR
const WEEK = 5 * DAY
export const MAX_MINUTES = 999 * HOUR

const UNITS: [RegExp, number][] = [
  [/^(т|w)/, WEEK],
  [/^(д|d)/, DAY],
  [/^(г|h)/, HOUR],
  [/^(х|м|m)/, 1],
]

/**
 * "2т 4д 6г 45хв", "2w 4d 6h 45m", "4 год 30 хв" or "1:30" into minutes. A bare
 * number is hours. Null when it cannot be read.
 */
export function parseMinutes(text: string): number | null {
  const s = text.trim().toLowerCase().replaceAll(",", ".")
  const time = s.match(/^(\d{1,3}):([0-5]\d)$/)
  let sum = 0
  if (time) sum = Number(time[1]) * HOUR + Number(time[2])
  else if (/^\d+(\.\d+)?$/.test(s)) sum = Number(s) * HOUR
  else {
    const part = /(\d+(?:\.\d+)?)\s*(\p{L}+)\.?\s*/uy
    let at = 0
    const seen = new Set<number>()
    while (at < s.length) {
      part.lastIndex = at
      const m = part.exec(s)
      const unit = m && UNITS.find(([name]) => name.test(m[2]))?.[1]
      // the same unit twice is a slip, not a sum
      if (!m || !unit || seen.has(unit)) return null
      seen.add(unit)
      sum += Number(m[1]) * unit
      at = part.lastIndex
    }
    if (!seen.size) return null
  }
  const minutes = Math.round(sum)
  return minutes <= MAX_MINUTES ? minutes : null
}

export const minutesOf = (e: Pick<Entry, "start" | "end">) =>
  Math.max(0, Math.round((Date.parse(e.end) - Date.parse(e.start)) / 60_000))

export const sumOf = (entries: Entry[]) =>
  entries.reduce((sum, e) => sum + minutesOf(e), 0)

export const estimateOf = (t: Pick<Task, "hours">) =>
  t.hours === null ? null : Math.round(t.hours * 60)

/**
 * What is left once `logged` minutes are spent: from the estimate, or from what
 * someone last set by hand. Never below zero; null when nothing was estimated.
 */
export const leftOf = (t: Pick<Task, "hours" | "effort">, logged: number) => {
  const whole = t.effort ?? estimateOf(t)
  return whole === null ? null : Math.max(0, whole - logged)
}
