"use server"

import { and, eq, sql } from "drizzle-orm"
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
import { MAX_MINUTES } from "@/lib/worklog"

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

const entry = z
  .object({
    taskId: id.nullable(),
    note: z.string().trim().max(5000),
    start: z.iso.datetime().transform((v) => new Date(v)),
    minutes: z.int().min(1).max(MAX_MINUTES),
    /** Minutes left on the task, when set by hand. */
    left: z.int().min(0).max(MAX_MINUTES).optional(),
  })
  .strict()
export type EntryInput = z.input<typeof entry>

const ownEntries = (m: Member) =>
  and(
    eq(s.timeEntry.workspaceId, m.workspaceId),
    eq(s.timeEntry.email, m.email)
  )

/** Logs time, or changes one's own log. */
export async function saveEntry(entryId: string, input: EntryInput) {
  const m = await me()
  const t = s.timeEntry
  const { taskId, note, start, minutes, left } = entry.parse(input)
  const task = taskId === null ? null : await ownTask(m, taskId)
  const data = {
    note,
    startedAt: start,
    endedAt: new Date(start.getTime() + minutes * 60_000),
    ...(task && { taskId: task.id, title: task.title, labelId: task.labelId }),
  }
  const own = and(ownEntries(m), eq(t.id, z.uuid().parse(entryId)))
  const changed = await db()
    .update(t)
    .set(data)
    .where(own)
    .returning({ id: t.id })
  if (!changed.length) {
    // new time always belongs to a task
    if (!task) throw new Error("Not found")
    await db()
      .insert(t)
      .values({
        ...data,
        id: entryId,
        workspaceId: m.workspaceId,
        email: m.email,
      })
  }
  if (task && left !== undefined)
    await db()
      .update(s.task)
      .set({
        effort: sql`${left}::int + (select coalesce(sum(round(extract(epoch from ended_at - started_at) / 60)), 0)::int from time_entry where task_id = ${task.id} and ended_at is not null)`,
      })
      .where(eq(s.task.id, task.id))
}

export async function deleteEntry(entryId: string) {
  const m = await me()
  await db()
    .delete(s.timeEntry)
    .where(and(ownEntries(m), eq(s.timeEntry.id, id.parse(entryId))))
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
