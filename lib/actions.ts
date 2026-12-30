"use server"

import { and, eq, isNull, sql } from "drizzle-orm"
import { z } from "zod"

import { getMember, type Member } from "@/lib/access"
import * as keys from "@/lib/claude-key"
import * as clients from "@/lib/clients"
import * as content from "@/lib/content"
import { db } from "@/lib/db"
import * as s from "@/lib/db/schema"
import { loadFeed, loadPlanner } from "@/lib/queries"
import * as tasks from "@/lib/tasks"
import { id, kindOf, ownTask, tables } from "@/lib/tasks"
import {
  GOAL_COUNTS,
  type BaseField,
  type ClientSearch,
  type GoalCount,
  type Verdict,
} from "@/lib/types"

// Every function here can be called from outside the app, so each one first
// checks who is asking and only touches rows of that person's workspace.

async function me(): Promise<Member> {
  const m = await getMember()
  if (!m) throw new Error("Unauthorized")
  return m
}

export async function refresh() {
  return loadPlanner(await me())
}

export async function getFeed(taskId: string) {
  const m = await me()
  await ownTask(m, taskId)
  return loadFeed(m, taskId)
}

export async function createTask(taskId: string, input: tasks.TaskInput) {
  return tasks.createTask(await me(), taskId, input)
}

export async function updateTask(taskId: string, input: tasks.TaskInput) {
  return tasks.updateTask(await me(), taskId, input)
}

export async function addCheck(taskId: string, checkId: string, text: string) {
  return tasks.addCheck(await me(), taskId, checkId, text)
}

export async function setCheck(
  taskId: string,
  checkId: string,
  input: { done?: boolean; text?: string }
) {
  return tasks.setCheck(await me(), taskId, checkId, input)
}

export async function addComment(taskId: string, text: string) {
  return tasks.addComment(await me(), taskId, text)
}

export async function setGoalCount(count: GoalCount, value: number) {
  const m = await me()
  const key = z.enum(GOAL_COUNTS).parse(count)
  const n = z.int().min(0).max(999).parse(value)
  await db()
    .update(s.workspace)
    .set({ goal: sql`${s.workspace.goal} || ${JSON.stringify({ [key]: n })}::jsonb` })
    .where(eq(s.workspace.id, m.workspaceId))
}

export async function deleteTask(taskId: string) {
  const row = await ownTask(await me(), taskId)
  await db().delete(s.task).where(eq(s.task.id, row.id))
}

export async function deleteCheck(taskId: string, checkId: string) {
  const row = await ownTask(await me(), taskId)
  await db()
    .delete(s.check)
    .where(and(eq(s.check.id, id.parse(checkId)), eq(s.check.taskId, row.id)))
}

export async function deleteComment(taskId: string, commentId: string) {
  const m = await me()
  const row = await ownTask(m, taskId)
  await db()
    .delete(s.event)
    .where(
      and(
        eq(s.event.id, id.parse(commentId)),
        eq(s.event.taskId, row.id),
        eq(s.event.kind, "comment"),
        eq(s.event.authorEmail, m.email)
      )
    )
  return loadFeed(m, row.id)
}

export async function saveOption(
  kind: "person" | "label",
  optionId: string,
  input: { name: string; color: string }
) {
  const m = await me()
  const t = tables[kindOf.parse(kind)]
  const data = z
    .object({
      name: z.string().trim().min(1).max(60),
      color: z.string().regex(/^#[0-9a-f]{6}$/i),
    })
    .parse(input)
  const own = and(
    eq(t.id, id.parse(optionId)),
    eq(t.workspaceId, m.workspaceId)
  )
  const updated = await db()
    .update(t)
    .set(data)
    .where(own)
    .returning({ id: t.id })
  if (!updated.length)
    await db()
      .insert(t)
      .values({
        ...data,
        id: z.uuid().parse(optionId),
        workspaceId: m.workspaceId,
        sort: 1000,
      })
}

export async function deleteOption(kind: "person" | "label", optionId: string) {
  const m = await me()
  const t = tables[kindOf.parse(kind)]
  await db()
    .delete(t)
    .where(and(eq(t.id, id.parse(optionId)), eq(t.workspaceId, m.workspaceId)))
}

const entryWhat = z
  .object({
    title: z.string().trim().max(300),
    taskId: id.nullable(),
    labelId: id.nullable(),
  })
  .strict()
const moment = z.iso.datetime().transform((v) => new Date(v))
type EntryWhat = z.input<typeof entryWhat>

const ownEntries = (m: Member) =>
  and(
    eq(s.timeEntry.workspaceId, m.workspaceId),
    eq(s.timeEntry.email, m.email)
  )

// A task or direction deleted in the meantime is left out: the time itself must not be lost.
async function known(m: Member, input: EntryWhat) {
  const { title, taskId, labelId } = entryWhat.parse(input)
  const [task] = taskId
    ? await db()
        .select({ id: s.task.id })
        .from(s.task)
        .where(
          and(eq(s.task.id, taskId), eq(s.task.workspaceId, m.workspaceId))
        )
    : []
  const [label] = labelId
    ? await db()
        .select({ id: s.label.id })
        .from(s.label)
        .where(
          and(eq(s.label.id, labelId), eq(s.label.workspaceId, m.workspaceId))
        )
    : []
  return { title, taskId: task?.id ?? null, labelId: label?.id ?? null }
}

/** Starts a timer and stops the one that was running, on whichever device. */
export async function startTimer(
  entryId: string,
  input: EntryWhat,
  start: string
) {
  const m = await me()
  const t = s.timeEntry
  const startedAt = moment.parse(start)
  const entry = {
    ...(await known(m, input)),
    id: z.uuid().parse(entryId),
    startedAt,
  }
  await db()
    .update(t)
    .set({
      endedAt: sql`greatest(${t.startedAt}, ${startedAt.toISOString()}::timestamptz)`,
    })
    .where(and(ownEntries(m), isNull(t.endedAt)))
  await db()
    .insert(t)
    .values({ ...entry, workspaceId: m.workspaceId, email: m.email })
}

/** A timer that another device has already stopped keeps that end. */
export async function stopTimer(entryId: string, end: string) {
  const m = await me()
  const t = s.timeEntry
  await db()
    .update(t)
    .set({
      endedAt: sql`greatest(${t.startedAt}, ${moment.parse(end).toISOString()}::timestamptz)`,
    })
    .where(and(ownEntries(m), eq(t.id, id.parse(entryId)), isNull(t.endedAt)))
}

/** Adds or changes an entry. Its times are touched only when the person changed them. */
export async function saveEntry(
  entryId: string,
  input: EntryWhat,
  times: { start: string; end: string | null } | null
) {
  const m = await me()
  const t = s.timeEntry
  const eid = z.uuid().parse(entryId)
  const what = await known(m, input)
  const startedAt = times && moment.parse(times.start)
  const endedAt = times?.end ? moment.parse(times.end) : null
  if (startedAt && endedAt) {
    if (endedAt < startedAt) throw new Error("Ends before it starts")
    await db()
      .insert(t)
      .values({
        ...what,
        id: eid,
        workspaceId: m.workspaceId,
        email: m.email,
        startedAt,
        endedAt,
      })
      .onConflictDoUpdate({
        target: t.id,
        set: { ...what, startedAt, endedAt },
        setWhere: ownEntries(m),
      })
  } else
    await db()
      .update(t)
      .set({ ...what, ...(startedAt && { startedAt }) })
      .where(and(ownEntries(m), eq(t.id, eid)))
}

export async function deleteEntry(entryId: string) {
  const m = await me()
  const t = s.timeEntry
  await db()
    .delete(t)
    .where(
      and(
        eq(t.id, id.parse(entryId)),
        eq(t.workspaceId, m.workspaceId),
        eq(t.email, m.email)
      )
    )
}

export async function claudeKey() {
  return keys.keyStatus(await me())
}

export async function createClaudeKey(timeZone: string) {
  return keys.newKey(await me(), z.string().max(64).parse(timeZone))
}

export async function removeClaudeKey() {
  await keys.removeKey(await me())
}

/* ---- Контент ---- */

export async function setBase(field: BaseField, value: string) {
  return content.setBase(await me(), field, value)
}

export async function createPost(postId: string, input: content.PostInput) {
  return content.createPost(await me(), postId, input)
}

export async function updatePost(postId: string, input: content.PostInput) {
  return content.updatePost(await me(), postId, input)
}

export async function deletePost(postId: string) {
  return content.deletePost(await me(), postId)
}

export async function getPostComments(postId: string) {
  const m = await me()
  await content.ownPost(m, postId)
  return content.loadPostComments(m, postId)
}

export async function addPostComment(postId: string, text: string) {
  return content.addPostComment(await me(), postId, text)
}

export async function deletePostComment(postId: string, commentId: string) {
  return content.deletePostComment(await me(), postId, commentId)
}

export async function saveReference(
  refId: string,
  input: content.ReferenceInput
) {
  return content.saveReference(await me(), refId, input)
}

export async function deleteReference(refId: string) {
  return content.deleteReference(await me(), refId)
}

export async function deletePicture(fileId: string) {
  return content.deletePicture(await me(), fileId)
}

/* ---- Пошук клієнтів ---- */

export async function getClient(clientId: string) {
  return clients.loadClient(await me(), clientId)
}

export async function askAboutClient(
  clientId: string,
  input: { name: string; note: string }
) {
  return clients.askAboutClient(await me(), clientId, input)
}

export async function updateClient(
  clientId: string,
  input: clients.ClientPatch
) {
  return clients.updateClient(await me(), clientId, input)
}

export async function setVerdict(
  clientId: string,
  findingId: string,
  verdict: Verdict | null
) {
  return clients.setVerdict(await me(), clientId, findingId, verdict)
}

export async function deleteClient(clientId: string) {
  return clients.deleteClient(await me(), clientId)
}

export async function addClientComment(clientId: string, text: string) {
  return clients.addClientComment(await me(), clientId, text)
}

export async function deleteClientComment(clientId: string, commentId: string) {
  return clients.deleteClientComment(await me(), clientId, commentId)
}

export async function setClientSearch(
  search: Pick<ClientSearch, "days" | "times">
) {
  return clients.setClientSearch(await me(), search)
}
