import {
  addDays,
  dayRange,
  daysBetween,
  fromIso,
  monday,
  monthName,
  shortDate,
  toIso,
  WEEKDAYS,
} from "@/lib/format"

/** Both days included, YYYY-MM-DD */
export type Range = { from: string; to: string }
export type Unit = "day" | "week" | "month"
export type Column = Range & { name: string; sub?: string }

export const monthEnd = (day: string) => {
  const d = fromIso(day)
  return toIso(new Date(d.getFullYear(), d.getMonth() + 1, 0))
}

/** The range before or after this one: whole months move by months, the rest by days. */
export function shiftRange({ from, to }: Range, step: 1 | -1): Range {
  if (from.endsWith("-01") && to === monthEnd(to)) {
    const a = fromIso(from)
    const b = fromIso(to)
    const months =
      (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth() + 1
    const start = new Date(a.getFullYear(), a.getMonth() + months * step, 1)
    return {
      from: toIso(start),
      to: toIso(new Date(start.getFullYear(), start.getMonth() + months, 0)),
    }
  }
  const days = (daysBetween(from, to) + 1) * step
  return { from: addDays(from, days), to: addDays(to, days) }
}

/** The range cut into days, weeks or months; the first and the last may be partial. */
export function columnsOf({ from, to }: Range, unit: Unit): Column[] {
  const columns: Column[] = []
  for (let day = from; day <= to;) {
    const full =
      unit === "day"
        ? day
        : unit === "week"
          ? addDays(monday(day), 6)
          : monthEnd(day)
    const end = full < to ? full : to
    const days = day === end ? shortDate(day) : dayRange(day, end)
    if (unit === "day")
      columns.push({
        from: day,
        to: end,
        name: WEEKDAYS[(fromIso(day).getDay() + 6) % 7],
        sub: shortDate(day),
      })
    else if (unit === "week") columns.push({ from: day, to: end, name: days })
    else {
      const whole = day.endsWith("-01") && end === monthEnd(end)
      columns.push({
        from: day,
        to: end,
        name: monthName(day.slice(0, 7)),
        ...(!whole && { sub: days }),
      })
    }
    day = addDays(end, 1)
  }
  return columns
}
