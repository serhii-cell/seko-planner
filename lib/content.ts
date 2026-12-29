import "server-only"

import { and, asc, count, eq, inArray, lte, ne, sql } from "drizzle-orm"
import { z } from "zod"

import type { Member } from "@/lib/access"
import { db } from "@/lib/db"
import * as s from "@/lib/db/schema"
import { plainText } from "@/lib/plain-text"
import {
  BASE_FIELDS,
  CHANNELS,
  MAX_TEXT,
  REF_KINDS,
  STAGES,
  type BaseField,
  type PostComment,
} from "@/lib/types"

// «Контент», for someone already identified: by the app (lib/actions.ts) or by
// a Claude key (lib/mcp.ts). Never add "use server" here.

export const id = z.string().min(1).max(64)
const title = z.string().trim().min(1).max(300)
export const postFields = z
  .object({
    title,
    text: z.string().max(MAX_TEXT),
    channel: z.enum(CHANNELS),
    stage: z.enum(STAGES),
    date: z.iso.date().nullable(),
  })
  .partial()
  .strict()
export type PostInput = z.input<typeof postFields>

export const referenceFields = z
  .object({
    kind: z.enum(REF_KINDS),
    url: z
      .url({ protocol: /^https?$/ })
      .max(2000)
      .nullable(),
    why: z.string().trim().max(500),
  })
  .strict()
export type ReferenceInput = z.input<typeof referenceFields>

/** How many pictures one post may have: a blog article carries more, inside its text. */
export const MAX_IMAGES = { linkedin: 20, instagram: 20, blog: 60 } as const

export async function ownPost(m: Member, postId: string) {
  const [row] = await db()
    .select()
    .from(s.post)
    .where(
      and(eq(s.post.id, id.parse(postId)), eq(s.post.workspaceId, m.workspaceId))
    )
  if (!row) throw new Error("Not found")
  return row
}

export async function ownReference(m: Member, refId: string) {
  const [row] = await db()
    .select()
    .from(s.reference)
    .where(
      and(
        eq(s.reference.id, id.parse(refId)),
        eq(s.reference.workspaceId, m.workspaceId)
      )
    )
  if (!row) throw new Error("Not found")
  return row
}

export async function createPost(m: Member, postId: string, input: PostInput) {
  const data = postFields.required({ title: true, channel: true }).parse(input)
  await db()
    .insert(s.post)
    .values({ ...data, id: z.uuid().parse(postId), workspaceId: m.workspaceId })
}

export async function updatePost(m: Member, postId: string, input: PostInput) {
  const row = await ownPost(m, postId)
  const data = postFields.parse(input)
  // LinkedIn and Instagram show Markdown as it is: an article moved there goes as plain text
  if (row.channel === "blog" && data.channel && data.channel !== "blog" && data.text === undefined)
    data.text = plainText(row.text)
  await db()
    .update(s.post)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(s.post.id, row.id))
}

/** Only from the app: Claude does not delete. */
export async function deletePost(m: Member, postId: string) {
  const row = await ownPost(m, postId)
  await db().delete(s.post).where(eq(s.post.id, row.id))
}

export async function setBase(m: Member, field: BaseField, value: string) {
  const key = z.enum(BASE_FIELDS).parse(field)
  const text = z.string().max(40000).parse(value)
  await db()
    .update(s.workspace)
    .set({
      contentBase: sql`${s.workspace.contentBase} || ${JSON.stringify({ [key]: text })}::jsonb`,
    })
    .where(eq(s.workspace.id, m.workspaceId))
}

export async function saveReference(
  m: Member,
  refId: string,
  input: ReferenceInput
) {
  const data = referenceFields.parse(input)
  const updated = await db()
    .update(s.reference)
    .set(data)
    .where(
      and(
        eq(s.reference.id, id.parse(refId)),
        eq(s.reference.workspaceId, m.workspaceId)
      )
    )
    .returning({ id: s.reference.id })
  if (!updated.length)
    await db()
      .insert(s.reference)
      .values({ ...data, id: z.uuid().parse(refId), workspaceId: m.workspaceId })
}

/** Only from the app. Its picture goes with it. */
export async function deleteReference(m: Member, refId: string) {
  const row = await ownReference(m, refId)
  await db().delete(s.reference).where(eq(s.reference.id, row.id))
}

export async function loadPostComments(
  m: Member,
  postId: string
): Promise<PostComment[]> {
  const rows = await db()
    .select()
    .from(s.postComment)
    .where(eq(s.postComment.postId, postId))
    .orderBy(asc(s.postComment.createdAt))
  return rows.map((c) => ({
    id: c.id,
    body: c.body,
    authorName: c.authorName,
    mine: c.authorEmail === m.email,
    createdAt: c.createdAt.toISOString(),
  }))
}

export async function addPostComment(m: Member, postId: string, text: string) {
  const row = await ownPost(m, postId)
  await db()
    .insert(s.postComment)
    .values({
      id: crypto.randomUUID(),
      postId: row.id,
      body: z.string().trim().min(1).max(5000).parse(text),
      authorEmail: m.email,
      authorName: m.name,
    })
  return loadPostComments(m, row.id)
}

/** Only one's own comments, and only from the app. */
export async function deletePostComment(
  m: Member,
  postId: string,
  commentId: string
) {
  const row = await ownPost(m, postId)
  await db()
    .delete(s.postComment)
    .where(
      and(
        eq(s.postComment.id, id.parse(commentId)),
        eq(s.postComment.postId, row.id),
        eq(s.postComment.authorEmail, m.email)
      )
    )
  return loadPostComments(m, row.id)
}

/* ---- Pictures ---- */

const TYPES = ["image/webp", "image/jpeg", "image/png"] as const
const picture = z.object({
  id: z.uuid(),
  type: z.enum(TYPES),
  width: z.int().min(1).max(10000),
  height: z.int().min(1).max(10000),
  // base64 of at most 3 MB and 400 KB
  data: z.base64().max(4_200_000),
  small: z.base64().max(560_000),
})
export type Picture = z.input<typeof picture>

/** A reference has one picture, so a new one takes the old one's place. */
export async function savePicture(
  m: Member,
  to: { post: string } | { reference: string },
  input: Picture
) {
  const p = picture.parse(input)
  let owner: { postId: string } | { referenceId: string }
  if ("post" in to) {
    const post = await ownPost(m, to.post)
    const postId = post.id
    const [{ n }] = await db()
      .select({ n: count() })
      .from(s.file)
      .where(eq(s.file.postId, postId))
    if (n >= MAX_IMAGES[post.channel]) throw new Error("Too many")
    owner = { postId }
  } else {
    owner = { referenceId: (await ownReference(m, to.reference)).id }
  }
  await db()
    .insert(s.file)
    .values({ ...p, ...owner, workspaceId: m.workspaceId })
  // Only now the old picture goes, so a failed upload leaves it in place. Pictures
  // added after this one stay, so two at once never take each other away.
  if ("referenceId" in owner)
    await db()
      .delete(s.file)
      .where(
        and(
          eq(s.file.referenceId, owner.referenceId),
          ne(s.file.id, p.id),
          // compared in the database, which keeps microseconds
          lte(
            s.file.createdAt,
            sql`(select f.created_at from "file" f where f.id = ${p.id})`
          )
        )
      )
}

export async function deletePicture(m: Member, fileId: string) {
  await db()
    .delete(s.file)
    .where(
      and(eq(s.file.id, id.parse(fileId)), eq(s.file.workspaceId, m.workspaceId))
    )
}

export async function readPicture(m: Member, fileId: string) {
  const [row] = await db()
    .select()
    .from(s.file)
    .where(
      and(eq(s.file.id, id.parse(fileId)), eq(s.file.workspaceId, m.workspaceId))
    )
  return row ?? null
}

/** The small copies of some pictures, for Claude to look at, in the order asked. */
export async function smallPictures(m: Member, fileIds: string[]) {
  if (!fileIds.length) return []
  const rows = await db()
    .select({ id: s.file.id, type: s.file.type, small: s.file.small })
    .from(s.file)
    .where(
      and(inArray(s.file.id, fileIds), eq(s.file.workspaceId, m.workspaceId))
    )
  const byId = new Map(rows.map((r) => [r.id, r]))
  return fileIds.flatMap((id) => byId.get(id) ?? [])
}
