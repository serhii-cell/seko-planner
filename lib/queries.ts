import "server-only"

import { and, asc, count, desc, eq, getTableColumns, isNotNull, sql } from "drizzle-orm"

import type { Member } from "@/lib/access"
import { db } from "@/lib/db"
import * as s from "@/lib/db/schema"
import type { FeedItem, PlannerData } from "@/lib/types"

/** As in their Google account; needs `user` joined by email. */
export const personName = sql<string>`coalesce(${s.user.name}, ${s.person.name})`

export async function loadPlanner(m: Member): Promise<PlannerData> {
  const ws = m.workspaceId
  const [tasks, people, labels, weeks, entries, [claude], [workspace], posts, comments, references, files, clients, clientComments, [run]] = await Promise.all([
    db().query.task.findMany({
      where: eq(s.task.workspaceId, ws),
      with: {
        checks: { orderBy: asc(s.check.sort) },
        events: { where: eq(s.event.kind, "comment"), columns: { id: true } },
      },
    }),
    db()
      .select({ ...getTableColumns(s.person), name: personName, image: s.user.image })
      .from(s.person)
      .leftJoin(s.user, eq(sql`lower(${s.user.email})`, s.person.email))
      .where(eq(s.person.workspaceId, ws))
      .orderBy(asc(s.person.sort)),
    db().select().from(s.label).where(eq(s.label.workspaceId, ws)).orderBy(asc(s.label.sort)),
    db().select().from(s.week).where(eq(s.week.workspaceId, ws)).orderBy(asc(s.week.startsOn)),
    db()
      .select({ entry: s.timeEntry, authorName: s.user.name })
      .from(s.timeEntry)
      .leftJoin(s.user, eq(sql`lower(${s.user.email})`, s.timeEntry.email))
      .where(and(eq(s.timeEntry.workspaceId, ws), isNotNull(s.timeEntry.endedAt)))
      .orderBy(asc(s.timeEntry.startedAt)),
    db()
      .select({ lastUsedAt: s.claudeKey.lastUsedAt })
      .from(s.claudeKey)
      .where(and(eq(s.claudeKey.workspaceId, ws), eq(s.claudeKey.email, m.email))),
    db()
      .select({ goal: s.workspace.goal, base: s.workspace.contentBase, clientSearch: s.workspace.clientSearch })
      .from(s.workspace)
      .where(eq(s.workspace.id, ws)),
    db().select().from(s.post).where(eq(s.post.workspaceId, ws)),
    db()
      .select({ postId: s.postComment.postId, n: count() })
      .from(s.postComment)
      .innerJoin(s.post, eq(s.post.id, s.postComment.postId))
      .where(eq(s.post.workspaceId, ws))
      .groupBy(s.postComment.postId),
    db().select().from(s.reference).where(eq(s.reference.workspaceId, ws)).orderBy(asc(s.reference.createdAt)),
    db()
      .select({ id: s.file.id, postId: s.file.postId, referenceId: s.file.referenceId })
      .from(s.file)
      .where(eq(s.file.workspaceId, ws))
      .orderBy(asc(s.file.createdAt), asc(s.file.id)),
    db()
      .select({
        id: s.client.id,
        name: s.client.name,
        status: s.client.status,
        waiting: s.client.waiting,
        note: s.client.note,
        advice: s.client.advice,
        service: s.client.service,
        country: s.client.country,
        signal: s.client.signal,
        reason: s.client.reason,
        createdAt: s.client.createdAt,
        updatedAt: s.client.updatedAt,
      })
      .from(s.client)
      .where(eq(s.client.workspaceId, ws)),
    db()
      .select({ clientId: s.clientEvent.clientId, n: count() })
      .from(s.clientEvent)
      .innerJoin(s.client, eq(s.client.id, s.clientEvent.clientId))
      .where(and(eq(s.client.workspaceId, ws), eq(s.clientEvent.kind, "comment")))
      .groupBy(s.clientEvent.clientId),
    db()
      .select()
      .from(s.clientRun)
      .where(eq(s.clientRun.workspaceId, ws))
      .orderBy(desc(s.clientRun.createdAt))
      .limit(1),
  ])
  const option = ({ id, name, color }: { id: string; name: string; color: string }) => ({ id, name, color })
  return {
    tasks: tasks.map((t) => ({
      id: t.id,
      title: t.title,
      description: t.description,
      deliverable: t.deliverable,
      links: t.links,
      status: t.status,
      priority: t.priority,
      date: t.date,
      endDate: t.endDate,
      hours: t.hours,
      effort: t.effort,
      personId: t.personId,
      labelId: t.labelId,
      createdAt: t.createdAt.toISOString(),
      checks: t.checks.map(({ id, text, done }) => ({ id, text, done })),
      comments: t.events.length,
    })),
    people: people.map((p) => ({ ...option(p), email: p.email, image: p.image })),
    labels: labels.map(option),
    weeks: weeks.map(({ startsOn, title }) => ({ startsOn, title })),
    goal: workspace.goal,
    base: workspace.base,
    posts: posts.map((p) => ({
      id: p.id,
      title: p.title,
      text: p.text,
      channel: p.channel,
      stage: p.stage,
      date: p.date,
      images: files.filter((f) => f.postId === p.id).map((f) => f.id),
      comments: comments.find((c) => c.postId === p.id)?.n ?? 0,
      createdAt: p.createdAt.toISOString(),
    })),
    references: references.map((r) => ({
      id: r.id,
      kind: r.kind,
      url: r.url,
      why: r.why,
      // the newest, should two uploads at once have left two
      image: files.filter((f) => f.referenceId === r.id).at(-1)?.id ?? null,
      createdAt: r.createdAt.toISOString(),
    })),
    clients: clients.map(({ note, ...c }) => ({
      ...c,
      // until Claude has checked it, all we know is what we told it
      signal: c.signal || note.slice(0, 300),
      comments: clientComments.find((x) => x.clientId === c.id)?.n ?? 0,
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
    })),
    clientSearch: workspace.clientSearch,
    clientRun: run
      ? {
          at: run.createdAt.toISOString(),
          checked: run.checked,
          added: run.added,
          note: run.note,
          skipped: run.skipped.map(({ name, why }) => ({ name, why })),
        }
      : null,
    claude: claude ? { lastUsedAt: claude.lastUsedAt?.toISOString() ?? null } : null,
    entries: entries.map(({ entry: e, authorName }) => ({
      id: e.id,
      email: e.email,
      authorName: authorName ?? (e.email === m.email ? m.name : e.email.split("@")[0]),
      mine: e.email === m.email,
      title: e.title,
      note: e.note,
      taskId: e.taskId,
      labelId: e.labelId,
      start: e.startedAt.toISOString(),
      end: (e.endedAt ?? e.startedAt).toISOString(),
    })),
  }
}

export async function loadFeed(m: Member, taskId: string): Promise<FeedItem[]> {
  const rows = await db()
    .select()
    .from(s.event)
    .where(eq(s.event.taskId, taskId))
    .orderBy(asc(s.event.createdAt))
  return rows.map((e) => ({
    id: e.id,
    kind: e.kind,
    body: e.body,
    before: e.before,
    authorName: e.authorName,
    mine: e.authorEmail === m.email,
    createdAt: e.createdAt.toISOString(),
  }))
}
