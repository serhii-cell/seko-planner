import type { ClientSearch } from "@/lib/types"

/** When Claude looks for clients. The clock is always Kyiv's, wherever this runs. */

const ZONE = "Europe/Kiev"
const DAYS = ["пн", "вт", "ср", "чт", "пт", "сб", "нд"]
const ON_DAY = [
  "у понеділок",
  "у вівторок",
  "у середу",
  "у четвер",
  "у пʼятницю",
  "у суботу",
  "у неділю",
]
export const TIME = /^([01]\d|2[0-3]):[03]0$/
export const TIMES = Array.from(
  { length: 48 },
  (_, i) => `${String(i >> 1).padStart(2, "0")}:${i % 2 ? "30" : "00"}`
)

/** Kyiv's clock as if it were UTC, so its days and hours can be counted. */
const wall = (d: Date) =>
  new Date(`${d.toLocaleString("sv-SE", { timeZone: ZONE }).replace(" ", "T")}Z`)
const weekday = (w: Date) => (w.getUTCDay() + 6) % 7
const slot = (w: Date, plusDays: number, time: string) => {
  const day = new Date(w.getTime() + plusDays * 86_400_000)
  return new Date(`${day.toISOString().slice(0, 10)}T${time}:00Z`)
}

/** "будні о 10:00" */
export function searchTimes({ days, times }: ClientSearch) {
  if (!days.length) return "вимкнено"
  const key = [...days].sort().join("")
  const when =
    key === "01234"
      ? "будні"
      : key === "0123456"
        ? "щодня"
        : key === "56"
          ? "вихідні"
          : [...days].sort().map((d) => DAYS[d]).join(", ")
  return times.length < 3
    ? `${when} о ${times.join(" і ")}`
    : `${when}, ${times.length} ${times.length < 5 ? "рази" : "разів"} на день`
}

/** "завтра о 10:00", or null when the search is off */
export function nextSearch({ days, times }: ClientSearch, now = new Date()) {
  const w = wall(now)
  for (let i = 0; i < 8; i++) {
    const day = (weekday(w) + i) % 7
    if (!days.includes(day)) continue
    const time = [...times].sort().find((t) => slot(w, i, t) > w)
    if (time)
      return `${i === 0 ? "сьогодні" : i === 1 ? "завтра" : ON_DAY[day]} о ${time}`
  }
  return null
}

/**
 * Whether a planned search has not happened yet. One missed while the computer was
 * off still counts for half a day; a time already past when it was chosen does not.
 */
export function isSearchDue(
  { days, times, since }: ClientSearch,
  lastRun: Date | null,
  now = new Date()
) {
  const w = wall(now)
  const after = Math.max(
    w.getTime() - 12 * 3_600_000,
    lastRun ? wall(lastRun).getTime() : 0,
    since ? wall(new Date(since)).getTime() : 0
  )
  return [0, -1].some(
    (i) =>
      days.includes((weekday(w) + i + 7) % 7) &&
      times.some((t) => {
        const at = slot(w, i, t)
        return at <= w && at.getTime() > after
      })
  )
}

const MONTHS = ["січ.", "лют.", "бер.", "квіт.", "трав.", "черв.", "лип.", "серп.", "вер.", "жовт.", "лист.", "груд."]
/** "сьогодні о 10:12", the same on the server and in the browser */
export function kyivTime(iso: string, now = new Date()) {
  const w = wall(new Date(iso))
  const today = slot(wall(now), 0, "00:00").getTime()
  const day = slot(w, 0, "00:00").getTime()
  const name =
    day === today
      ? "сьогодні"
      : day === today - 86_400_000
        ? "вчора"
        : `${w.getUTCDate()} ${MONTHS[w.getUTCMonth()]}`
  return `${name} о ${w.toISOString().slice(11, 16)}`
}
