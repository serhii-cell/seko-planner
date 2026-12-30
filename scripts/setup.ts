// Creates the tables, gives OWNER_EMAIL access and, the first time, imports the
// plan from ./import. Safe to run again: existing data is never touched.
//
//   OWNER_EMAIL=me@gmail.com npm run setup                      local database
//   DATABASE_URL=… OWNER_EMAIL=me@gmail.com npm run setup       online database

import { existsSync, mkdirSync, readFileSync } from "node:fs"

import { PGlite } from "@electric-sql/pglite"
import { neon } from "@neondatabase/serverless"
import { drizzle as drizzleNeon } from "drizzle-orm/neon-http"
import { migrate as migrateNeon } from "drizzle-orm/neon-http/migrator"
import { drizzle as drizzleLocal } from "drizzle-orm/pglite"
import { migrate as migrateLocal } from "drizzle-orm/pglite/migrator"

import * as s from "../lib/db/schema"

type PlanTask = {
  id: string
  title: string
  description: string
  deliverable: string
  steps: string[]
  resources: { title: string; url: string }[]
  owner: string
  category: string
  priority: "must" | "should" | "nice"
  date: string
  hours: number
}
type Live = Record<string, Partial<PlanTask> & { custom?: boolean; status: "todo" | "doing" | "review" | "done"; checks: string[] }>

const PEOPLE: [string, string][] = [["Сергій", "#fe9a00"], ["Дизайнер", "#2b7fff"]]
const LABELS: Record<string, [string, string]> = {
  marketplaces: ["Upwork", "#14a800"],
  linkedin: ["LinkedIn", "#0a66c2"],
  cases: ["Кейси", "#2e90fa"],
  content: ["Пости", "#15b79e"],
  partners: ["Партнери", "#f79009"],
  offer: ["Пакети і ціни", "#7a5af8"],
  sales: ["Продажі", "#dd2590"],
  site: ["Сайт", "#717680"],
  seo: ["SEO", "#06aed4"],
  ops: ["Організація", "#a4a7ae"],
}
const WS = "seko"

async function main() {
  const email = process.env.OWNER_EMAIL?.trim().toLowerCase()
  if (!email) throw new Error("Set OWNER_EMAIL")

  const url = process.env.DATABASE_URL
  let db: ReturnType<typeof drizzleNeon<typeof s>>
  if (url) {
    db = drizzleNeon(neon(url), { schema: s })
    await migrateNeon(db, { migrationsFolder: "drizzle" })
  } else {
    mkdirSync(".data", { recursive: true })
    const local = drizzleLocal(new PGlite(".data/db"), { schema: s })
    await migrateLocal(local, { migrationsFolder: "drizzle" })
    db = local as unknown as typeof db
  }

  const isNew = (await db.insert(s.workspace).values({ id: WS, name: "Робота" }).onConflictDoNothing().returning()).length > 0
  await db.insert(s.member).values({ workspaceId: WS, email, role: "owner" }).onConflictDoNothing()
  // the owner can be given tasks; their name and photo come with the first sign-in
  const owner = { id: crypto.randomUUID(), workspaceId: WS, email, name: email.split("@")[0], color: PEOPLE[0][1] }
  if (!isNew || !existsSync("import/roadmap.json")) await db.insert(s.person).values(owner).onConflictDoNothing()
  if (!isNew || !existsSync("import/roadmap.json")) return console.log("Access:", email, "· nothing imported")

  const plan = JSON.parse(readFileSync("import/roadmap.json", "utf8")) as { weeks: { week_start: string; title: string; tasks: PlanTask[] }[] }
  const live = JSON.parse(readFileSync("import/live.json", "utf8")) as Live
  const tasks = [
    ...plan.weeks.flatMap((w) => w.tasks),
    ...Object.entries(live).flatMap(([id, t]) => (t.custom ? [{ id, ...t } as PlanTask] : [])),
  ]

  await db.insert(s.person).values(PEOPLE.map(([name, color], sort) => ({ id: crypto.randomUUID(), workspaceId: WS, name, color, sort, email: sort ? null : email })))
  await db.insert(s.label).values(Object.values(LABELS).map(([name, color], sort) => ({ id: crypto.randomUUID(), workspaceId: WS, name, color, sort })))
  await db.insert(s.week).values(plan.weeks.map((w) => ({ workspaceId: WS, startsOn: w.week_start, title: w.title })))
  const people = new Map((await db.select().from(s.person)).map((p) => [p.name, p.id]))
  const labels = new Map((await db.select().from(s.label)).map((l) => [l.name, l.id]))

  const need = <T>(value: T | undefined, what: string): T => {
    if (value === undefined) throw new Error(`Unknown ${what}`)
    return value
  }
  await db.insert(s.task).values(
    tasks.map((t) => ({
      id: t.id,
      workspaceId: WS,
      title: t.title,
      description: t.description,
      deliverable: t.deliverable,
      links: t.resources.filter((r) => /^https?:\/\//.test(r.url)).map(({ title, url }) => ({ title, url })),
      status: live[t.id]?.status ?? "todo",
      priority: t.priority,
      date: t.date,
      hours: t.hours,
      personId: need(people.get(t.owner), t.owner),
      labelId: need(labels.get(need(LABELS[t.category], t.category)[0]), t.category),
    }))
  )
  await db.insert(s.check).values(
    tasks.flatMap((t) =>
      t.steps.map((text, i) => ({ id: crypto.randomUUID(), taskId: t.id, text, sort: i, done: live[t.id]?.checks.includes(`s${i}`) ?? false }))
    )
  )
  console.log("Imported", tasks.length, "tasks · access:", email)
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e)
    process.exit(1)
  }
)
