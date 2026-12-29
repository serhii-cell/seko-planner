import "server-only"

import { PGlite } from "@electric-sql/pglite"
import { neon } from "@neondatabase/serverless"
import { drizzle as drizzleNeon } from "drizzle-orm/neon-http"
import { drizzle as drizzleLocal } from "drizzle-orm/pglite"

import * as schema from "./schema"

type Db = ReturnType<typeof drizzleNeon<typeof schema>>

// Online: Postgres from DATABASE_URL. On this computer: a database in .data.
function connect(): Db {
  const url = process.env.DATABASE_URL
  if (url) return drizzleNeon(neon(url), { schema })
  if (process.env.NODE_ENV === "production")
    throw new Error("DATABASE_URL is not set")
  return drizzleLocal(new PGlite(".data/db"), { schema }) as unknown as Db
}

// The local database allows one connection, so it has to survive hot reloads.
const store = globalThis as unknown as { plannerDb?: Db }

export function db(): Db {
  return (store.plannerDb ??= connect())
}
