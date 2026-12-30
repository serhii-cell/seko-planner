import "server-only"

import { and, eq, sql } from "drizzle-orm"
import { z } from "zod"

import type { Member } from "@/lib/access"
import { db } from "@/lib/db"
import * as s from "@/lib/db/schema"
import { moveTo, type Days } from "@/lib/days"
import { loadFeed, personName } from "@/lib/queries"
import { PRIORITIES, STATUSES } from "@/lib/types"

// Changing tasks, for someone already identified: by the app (lib/actions.ts) or
// by a Claude key (app/api/mcp). Never add "use server" here: these functions
// believe the member they are given.

export const id = z.string().min(1).max(64)
const isoDate = z.iso.date()
const title = z.string().trim().min(1).max(300)
export const fields = z
  .object({
    title,
    description: z.string().max(20000),
    status: z.enum(STATUSES),
    priority: z.enum(PRIORITIES),
    date: isoDate.nullable(),
    endDate: isoDate.nullable(),
    hours: z.number().min(0).max(999).nullable(),
    // always someone: a task without an assignee is nobody's
    personId: id,
    labelId: id.nullable(),
  })
  .partial()
  .strict()
export type TaskInput = z.input<typeof fields>
const newTask = fields.required({ title: true, personId: true })
export type NewTask = z.input<typeof newTask>

const days = z
  .object({ date: isoDate.nullable(), endDate: isoDate.nullable() })
  .refine((d) => !d.endDate || (!!d.date && d.endDate >= d.date), {
    error: "The last day cannot be before the first one, and needs a first one.",
  })
  .transform((d) => (d.endDate === d.date ? { ...d, endDate: null } : d))

export async function ownTask(m: Member, taskId: string) {
  const [row] = await db()
    .select()
    .from(s.task)
    .where(
      and(
        eq(s.task.id, id.parse(taskId)),
        eq(s.task.workspaceId, m.workspaceId)
      )
    )
  if (!row) throw new Error("Not found")
  return row
}

/** The person's name; fails when there is no such person here. */
async function personNameOf(m: Member, personId: string) {
  const [row] = await db()
    .select({ name: personName })
    .from(s.person)
    .leftJoin(s.user, eq(sql`lower(${s.user.email})`, s.person.email))
    .where(and(eq(s.person.id, personId), eq(s.person.workspaceId, m.workspaceId)))
  if (!row) throw new Error("Not found")
  return row.name
}

async function checkLabel(m: Member, labelId: string | null | undefined) {
  if (!labelId) return
  const [row] = await db()
    .select({ id: s.label.id })
    .from(s.label)
    .where(and(eq(s.label.id, labelId), eq(s.label.workspaceId, m.workspaceId)))
  if (!row) throw new Error("Not found")
}

async function log(
  m: Member,
  taskId: string,
  kind: (typeof s.event.kind.enumValues)[number],
  body = "",
  before = ""
) {
  await db().insert(s.event).values({
    id: crypto.randomUUID(),
    taskId,
    kind,
    body,
    before,
    authorEmail: m.email,
    authorName: m.name,
  })
}

export async function createTask(m: Member, taskId: string, input: NewTask) {
  const data = newTask.parse(input)
  await personNameOf(m, data.personId)
  await checkLabel(m, data.labelId)
  await db()
    .insert(s.task)
    .values({
      ...data,
      ...days.parse({ date: data.date ?? null, endDate: data.endDate ?? null }),
      id: z.uuid().parse(taskId),
      workspaceId: m.workspaceId,
    })
  await log(m, taskId, "create")
}

/** A new first day alone moves the whole task. */
function newDays(old: Days, { date, endDate }: Partial<Days>): Days {
  if (date !== undefined && endDate === undefined) return moveTo(old, date)
  return {
    date: date === undefined ? old.date : date,
    endDate: endDate === undefined ? old.endDate : endDate,
  }
}
/** For the history: "2026-12-11", "2026-12-11/2026-12-18" or "". */
const daysText = ({ date, endDate }: Days) =>
  [date, endDate].filter(Boolean).join("/")

export async function updateTask(m: Member, taskId: string, input: TaskInput) {
  const old = await ownTask(m, taskId)
  const data = fields.parse(input)
  const when =
    data.date !== undefined || data.endDate !== undefined
      ? days.parse(newDays(old, data))
      : null
  const person = data.personId ? await personNameOf(m, data.personId) : ""
  await checkLabel(m, data.labelId)
  await db()
    .update(s.task)
    .set({
      ...data,
      ...when,
      // a new estimate: the time left is counted from it again
      ...(data.hours !== undefined &&
        data.hours !== old.hours && { effort: null }),
      updatedAt: new Date(),
    })
    .where(eq(s.task.id, old.id))

  if (data.status && data.status !== old.status)
    await log(m, old.id, "status", data.status, old.status)
  if (data.priority && data.priority !== old.priority)
    await log(m, old.id, "priority", data.priority, old.priority)
  if (when && (when.date !== old.date || when.endDate !== old.endDate))
    await log(m, old.id, "date", daysText(when), daysText(old))
  if (data.personId && data.personId !== old.personId)
    await log(
      m,
      old.id,
      "person",
      person,
      old.personId ? await personNameOf(m, old.personId) : ""
    )
}

export async function addCheck(
  m: Member,
  taskId: string,
  checkId: string,
  text: string
) {
  const row = await ownTask(m, taskId)
  await db()
    .insert(s.check)
    .values({
      id: z.uuid().parse(checkId),
      taskId: row.id,
      text: z.string().trim().min(1).max(2000).parse(text),
      sort: sql`(select coalesce(max(sort), 0) + 1 from check_item where task_id = ${row.id})`,
    })
}

export async function setCheck(
  m: Member,
  taskId: string,
  checkId: string,
  input: { done?: boolean; text?: string }
) {
  const row = await ownTask(m, taskId)
  const data = z
    .object({ done: z.boolean(), text: z.string().trim().min(1).max(2000) })
    .partial()
    .strict()
    .parse(input)
  await db()
    .update(s.check)
    .set(data)
    .where(and(eq(s.check.id, id.parse(checkId)), eq(s.check.taskId, row.id)))
}

export async function addComment(m: Member, taskId: string, text: string) {
  const row = await ownTask(m, taskId)
  await log(
    m,
    row.id,
    "comment",
    z.string().trim().min(1).max(5000).parse(text)
  )
  return loadFeed(m, row.id)
}
