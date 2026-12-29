const pad = (n: number) => String(n).padStart(2, "0")

export const toIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const fromIso = (s: string) => {
  const [y, m, d] = s.split("-").map(Number)
  return new Date(y, m - 1, d)
}
export const addDays = (s: string, n: number) => {
  const d = fromIso(s)
  d.setDate(d.getDate() + n)
  return toIso(d)
}
/** Days from one date to another. */
export const daysBetween = (a: string, b: string) =>
  Math.round((fromIso(b).getTime() - fromIso(a).getTime()) / 86_400_000)
export const monday = (s: string) => addDays(s, -((fromIso(s).getDay() + 6) % 7))

const SHORT = ["січ.", "лют.", "бер.", "квіт.", "трав.", "черв.", "лип.", "серп.", "вер.", "жовт.", "лист.", "груд."]
const LONG = ["січня", "лютого", "березня", "квітня", "травня", "червня", "липня", "серпня", "вересня", "жовтня", "листопада", "грудня"]
const MONTH = ["Січень", "Лютий", "Березень", "Квітень", "Травень", "Червень", "Липень", "Серпень", "Вересень", "Жовтень", "Листопад", "Грудень"]
const DAY = ["неділя", "понеділок", "вівторок", "середа", "четвер", "пʼятниця", "субота"]
export const WEEKDAYS = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Нд"]

export const shortDate = (s: string, today?: string) => {
  if (s === today) return "Сьогодні"
  const d = fromIso(s)
  return `${d.getDate()} ${SHORT[d.getMonth()]}`
}
/** "2027-03-21" → "21 березня" */
export const dayMonth = (s: string) => `${fromIso(s).getDate()} ${LONG[fromIso(s).getMonth()]}`
export const longDate = (s: string) => {
  const d = fromIso(s)
  return `${d.getDate()} ${LONG[d.getMonth()]}, ${DAY[d.getDay()]}`
}
/** "2026-12" → "Грудень 2026" */
export const monthName = (s: string) => {
  const [y, m] = s.split("-").map(Number)
  return `${MONTH[m - 1]} ${y}`
}
/** "11 – 18 груд."; two months may break onto two lines, after the dash */
export const dayRange = (start: string, end: string) => {
  const a = fromIso(start)
  const to = shortDate(end).replace(" ", "\u00a0")
  return start.slice(0, 7) === end.slice(0, 7)
    ? `${a.getDate()}\u00a0–\u00a0${to}`
    : `${a.getDate()}\u00a0${SHORT[a.getMonth()]}\u00a0– ${to}`
}
export const weekRange = (start: string) => dayRange(start, addDays(start, 6))
export const ago = (iso: string) => {
  const d = new Date(iso)
  const min = Math.round((Date.now() - d.getTime()) / 60000)
  if (min < 1) return "щойно"
  if (min < 60) return `${min} хв тому`
  const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`
  const today = toIso(new Date())
  if (toIso(d) === today) return `сьогодні о ${time}`
  if (toIso(d) === addDays(today, -1)) return `вчора о ${time}`
  return `${shortDate(toIso(d))} о ${time}`
}

const at = (ms: number) => Math.max(0, ms)
/** "1:02:05", for a running timer */
export const clock = (ms: number) => {
  const t = Math.floor(at(ms) / 1000)
  return `${Math.floor(t / 3600)}:${pad(Math.floor(t / 60) % 60)}:${pad(t % 60)}`
}
/** "1 год 20 хв" */
export const duration = (ms: number) => {
  const t = Math.round(at(ms) / 60000)
  const h = Math.floor(t / 60)
  return [h && `${h} год`, (t % 60 || !h) && `${t % 60} хв`].filter(Boolean).join(" ")
}
/** "1:20" */
export const hoursMinutes = (ms: number) => {
  const t = Math.round(at(ms) / 60000)
  return `${Math.floor(t / 60)}:${pad(t % 60)}`
}
export const timeOfDay = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`
