import "server-only"

import { createHash, randomBytes } from "node:crypto"

import { and, eq } from "drizzle-orm"

import type { Member } from "@/lib/access"
import { db } from "@/lib/db"
import { claudeKey as t } from "@/lib/db/schema"

const FORMAT = /^seko_[A-Za-z0-9_-]{43}$/
// The key is random and long, so a plain hash is enough: it cannot be guessed.
const hashOf = (key: string) => createHash("sha256").update(key).digest("hex")
const keyOf = (m: Member) =>
  and(eq(t.workspaceId, m.workspaceId), eq(t.email, m.email))

const realZone = (zone: string) => {
  try {
    return new Intl.DateTimeFormat("en", { timeZone: zone }).resolvedOptions()
      .timeZone
  } catch {
    return "UTC"
  }
}

export async function keyStatus(m: Member) {
  const [row] = await db()
    .select({ createdAt: t.createdAt, lastUsedAt: t.lastUsedAt })
    .from(t)
    .where(keyOf(m))
  return row
    ? {
        createdAt: row.createdAt.toISOString(),
        lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
      }
    : null
}

/** Makes a key and shows it this once. The person's earlier key stops working. */
export async function newKey(m: Member, zone: string) {
  const key = `seko_${randomBytes(32).toString("base64url")}`
  const row = {
    hash: hashOf(key),
    timeZone: realZone(zone),
    createdAt: new Date(),
    lastUsedAt: null,
  }
  await db()
    .insert(t)
    .values({ workspaceId: m.workspaceId, email: m.email, ...row })
    .onConflictDoUpdate({ target: [t.workspaceId, t.email], set: row })
  return key
}

export async function removeKey(m: Member) {
  await db().delete(t).where(keyOf(m))
}

/** Whose key this is. A key disappears together with its owner's access. */
export async function ownerOf(key: string) {
  if (!FORMAT.test(key)) return null
  const [row] = await db()
    .update(t)
    .set({ lastUsedAt: new Date() })
    .where(eq(t.hash, hashOf(key)))
    .returning()
  if (!row) return null
  const member: Member = {
    workspaceId: row.workspaceId,
    workspaceName: "",
    email: row.email,
    // how Claude signs its comments and changes
    name: "Claude",
    image: null,
  }
  return { member, timeZone: row.timeZone }
}
