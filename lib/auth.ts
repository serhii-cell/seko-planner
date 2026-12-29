import "server-only"

import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { APIError } from "better-auth/api"
import { nextCookies } from "better-auth/next-js"
import { eq } from "drizzle-orm"

import { db } from "@/lib/db"
import * as schema from "@/lib/db/schema"

async function isInvited(email: string) {
  const [row] = await db()
    .select({ email: schema.member.email })
    .from(schema.member)
    .where(eq(schema.member.email, email.toLowerCase()))
    .limit(1)
  return !!row
}

function create() {
  return betterAuth({
    database: drizzleAdapter(db(), { provider: "pg", schema }),
    socialProviders: {
      google: {
        clientId: process.env.GOOGLE_CLIENT_ID ?? "",
        clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
        prompt: "select_account",
      },
    },
    session: { expiresIn: 60 * 60 * 24 * 60, updateAge: 60 * 60 * 24 },
    databaseHooks: {
      user: {
        create: {
          // Strangers never get an account. requireMember() checks again on every request.
          before: async (u) => {
            if (!u.emailVerified || !(await isInvited(u.email)))
              throw new APIError("FORBIDDEN", { message: "not_invited" })
          },
        },
      },
    },
    onAPIError: { errorURL: "/login" },
    plugins: [nextCookies()],
  })
}

let instance: ReturnType<typeof create> | undefined
export const auth = () => (instance ??= create())
