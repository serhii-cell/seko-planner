import { addDays, dayRange, daysBetween, shortDate } from "@/lib/format"

/** When a task is done: one day, or from `date` to `endDate`. */
export type Days = { date: string | null; endDate: string | null }

export const lastDay = (t: Days) => t.endDate ?? t.date

export const isOn = (t: Days, day: string) =>
  !!t.date && t.date <= day && day <= lastDay(t)!

/** The whole task moves and takes as many days as before. */
export const moveTo = (t: Days, date: string | null): Days => ({
  date,
  endDate:
    date && t.date && t.endDate
      ? addDays(date, daysBetween(t.date, t.endDate))
      : null,
})

/** Only the start moves; past the end, the whole task does. */
export const startOn = (t: Days, date: string | null): Days => {
  if (!date || !t.endDate || date > t.endDate) return moveTo(t, date)
  return { date, endDate: date === t.endDate ? null : t.endDate }
}

/** "Сьогодні", "18 груд." or "11 – 18 груд." */
export const daysName = (t: Days, today?: string) =>
  !t.date
    ? ""
    : t.endDate
      ? dayRange(t.date, t.endDate)
      : shortDate(t.date, today)
