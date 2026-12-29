import "server-only"

import { z } from "zod"

import { GOAL_COUNTS } from "@/lib/types"

// The text of the «Ціль» page. This code is public and the plan is not, so the
// real text lives outside it: in GOAL_TEXT, a setting on Vercel, as JSON of the
// shape below. It stays on the server and reaches only people who are signed
// in, so this file must never be imported by a client component.

const day = z.iso.date()
const shape = z.object({
  start: day,
  end: day,
  title: z.string(),
  note: z.string(),
  counts: z.array(
    z.object({
      id: z.enum(GOAL_COUNTS),
      name: z.string(),
      target: z.number().positive(),
      note: z.string(),
    })
  ),
  stages: z.array(
    z.object({ start: day, end: day, name: z.string(), text: z.string() })
  ),
  sources: z
    .array(
      z.object({
        name: z.string(),
        color: z.string(),
        what: z.string(),
        why: z.string(),
        result: z.string(),
      })
    )
    .min(1),
  total: z.string(),
  funnel: z
    .array(
      z.object({
        name: z.string(),
        value: z.number().positive(),
        shown: z.string(),
      })
    )
    .min(1),
  money: z.array(z.object({ name: z.string(), sum: z.string() })),
  moneyNote: z.string(),
  skip: z.string(),
})

export type Goal = z.infer<typeof shape>

/** What the page shows where GOAL_TEXT is not set, such as a fresh clone. */
const EXAMPLE: Goal = {
  start: "2027-01-01",
  end: "2027-12-31",
  title: "Приклад цілі",
  note: "Справжній текст задається в налаштуванні GOAL_TEXT.",
  counts: [
    { id: "clients", name: "Клієнти", target: 10, note: "приклад" },
    { id: "calls", name: "Дзвінки", target: 10, note: "приклад" },
    { id: "offers", name: "Пропозиції", target: 10, note: "приклад" },
  ],
  stages: [
    {
      start: "2027-01-01",
      end: "2027-06-30",
      name: "Перший етап",
      text: "Що робимо спочатку.",
    },
    {
      start: "2027-07-01",
      end: "2027-12-31",
      name: "Другий етап",
      text: "Що робимо потім.",
    },
  ],
  sources: [
    {
      name: "Джерело",
      color: "#737373",
      what: "Що робимо.",
      why: "Чому це працює.",
      result: "10",
    },
  ],
  total: "Разом 10",
  funnel: [
    { name: "Перший крок", value: 100, shown: "100" },
    { name: "Другий крок", value: 10, shown: "10" },
  ],
  money: [{ name: "Місяць", sum: "$0" }],
  moneyNote: "На що витрачаємо.",
  skip: "Що відкладаємо.",
}

function read(): Goal {
  const text = process.env.GOAL_TEXT
  if (!text) return EXAMPLE
  try {
    return shape.parse(JSON.parse(text))
  } catch (e) {
    // A slip in the text must not take the whole planner down with it.
    console.error("GOAL_TEXT", e)
    return EXAMPLE
  }
}

export const GOAL = read()
