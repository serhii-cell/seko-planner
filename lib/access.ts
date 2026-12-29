import "server-only"

import { eq } from "drizzle-orm"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { cache } from "react"

import { auth } from "@/lib/auth"
import { db } from "@/lib/db"
import { member, workspace } from "@/lib/db/schema"

export type Member = {
  workspaceId: string
  workspaceName: string
  email: string
  name: string
  image: string | null
}

async function signedIn() {
  // Lets the app run on this computer before Google is connected. Never online.
  const local = process.env.DEV_USER_EMAIL
  if (process.env.NODE_ENV === "development" && local)
    return { email: local, name: process.env.DEV_USER_NAME ?? local, image: null }

  const session = await auth().api.getSession({ headers: await headers() })
  return session?.user.emailVerified ? session.user : null
}

export const getMember = cache(async (): Promise<Member | null> => {
  const user = await signedIn()
  if (!user) return null
  const email = user.email.toLowerCase()
  const [row] = await db()
    .select({ workspaceId: workspace.id, workspaceName: workspace.name })
    .from(member)
    .innerJoin(workspace, eq(workspace.id, member.workspaceId))
    .where(eq(member.email, email))
    .orderBy(workspace.createdAt)
    .limit(1)
  return row
    ? { ...row, email, name: user.name, image: user.image ?? null }
    : null
})

export async function requireMember(): Promise<Member> {
  return (await getMember()) ?? redirect("/login")
}
