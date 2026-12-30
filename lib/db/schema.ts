import { relations, sql } from "drizzle-orm"
import {
  boolean,
  date,
  doublePrecision,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core"

import {
  ADVICES,
  CHANNELS,
  CLIENT_STATUSES,
  REF_KINDS,
  STAGES,
  type BaseField,
  type ClientContact,
  type ClientReason,
  type ClientSearch,
  type Finding,
  type GoalCount,
} from "../types"

const at = (name: string) => timestamp(name, { withTimezone: true })
const now = (name: string) => at(name).notNull().defaultNow()

/* ---- Better Auth: field names are fixed by the library ---- */

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: now("created_at"),
  updatedAt: now("updated_at"),
})

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: at("expires_at").notNull(),
  token: text("token").notNull().unique(),
  createdAt: now("created_at"),
  updatedAt: now("updated_at"),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
})

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: at("access_token_expires_at"),
  refreshTokenExpiresAt: at("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: now("created_at"),
  updatedAt: now("updated_at"),
})

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: at("expires_at").notNull(),
  createdAt: now("created_at"),
  updatedAt: now("updated_at"),
})

/* ---- Planner ---- */

export const workspace = pgTable("workspace", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  /** Numbers kept by hand on the «Ціль» page. */
  goal: jsonb("goal")
    .$type<Partial<Record<GoalCount, number>>>()
    .notNull()
    .default(sql`'{}'::jsonb`),
  /** «Контент» → «База»: what Claude reads before it writes a post. */
  contentBase: jsonb("content_base")
    .$type<Partial<Record<BaseField, string>>>()
    .notNull()
    .default(sql`'{}'::jsonb`),
  /** «Пошук клієнтів»: when Claude looks for clients. */
  clientSearch: jsonb("client_search")
    .$type<ClientSearch>()
    .notNull()
    .default(sql`'{"days":[0,1,2,3,4],"times":["10:00"]}'::jsonb`),
  createdAt: now("created_at"),
})

/** Who may open a workspace. Inviting someone later means adding a row here. */
export const member = pgTable(
  "member",
  {
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    /** Always lower case. */
    email: text("email").notNull(),
    role: text("role", { enum: ["owner", "member"] })
      .notNull()
      .default("member"),
    createdAt: now("created_at"),
  },
  (t) => [primaryKey({ columns: [t.workspaceId, t.email] })]
)

/** People a task can be given to. Their name and photo come from their Google account. */
export const person = pgTable(
  "person",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    /** The member this is, always lower case. */
    email: text("email"),
    /** Shown until they have signed in once. */
    name: text("name").notNull(),
    color: text("color").notNull(),
    sort: integer("sort").notNull().default(0),
  },
  (t) => [index("person_workspace").on(t.workspaceId), uniqueIndex("person_email").on(t.workspaceId, t.email)]
)

/** «Напрям» */
export const label = pgTable(
  "label",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    color: text("color").notNull(),
    sort: integer("sort").notNull().default(0),
  },
  (t) => [index("label_workspace").on(t.workspaceId)]
)

/** A named week of the plan. Tasks belong to it by date. */
export const week = pgTable(
  "week",
  {
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    /** Monday */
    startsOn: date("starts_on").notNull(),
    title: text("title").notNull(),
  },
  (t) => [primaryKey({ columns: [t.workspaceId, t.startsOn] })]
)

export const task = pgTable(
  "task",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    /** «Готово, коли» */
    deliverable: text("deliverable").notNull().default(""),
    links: jsonb("links")
      .$type<{ title: string; url: string }[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    status: text("status", { enum: ["todo", "doing", "review", "done"] })
      .notNull()
      .default("todo"),
    priority: text("priority", { enum: ["must", "should", "nice"] })
      .notNull()
      .default("should"),
    /** The day it is planned for, or its first day. */
    date: date("date"),
    /** The last day of a task that takes several; always after `date`. */
    endDate: date("end_date"),
    /** The estimate. */
    hours: doublePrecision("hours"),
    /**
     * Minutes the whole task takes, once someone has set the time left by hand:
     * what was logged by then plus what was left. Null: it follows the estimate.
     */
    effort: integer("effort"),
    personId: text("person_id").references(() => person.id, {
      onDelete: "set null",
    }),
    labelId: text("label_id").references(() => label.id, {
      onDelete: "set null",
    }),
    createdAt: now("created_at"),
    updatedAt: now("updated_at"),
  },
  (t) => [index("task_workspace").on(t.workspaceId)]
)

export const check = pgTable(
  "check_item",
  {
    id: text("id").primaryKey(),
    taskId: text("task_id")
      .notNull()
      .references(() => task.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    done: boolean("done").notNull().default(false),
    sort: integer("sort").notNull().default(0),
  },
  (t) => [index("check_task").on(t.taskId)]
)

/** Comments and history share one feed. */
export const event = pgTable(
  "event",
  {
    id: text("id").primaryKey(),
    taskId: text("task_id")
      .notNull()
      .references(() => task.id, { onDelete: "cascade" }),
    kind: text("kind", {
      enum: ["comment", "create", "status", "person", "date", "priority"],
    }).notNull(),
    /** Comment text, or the new value's name for history. */
    body: text("body").notNull().default(""),
    before: text("before").notNull().default(""),
    authorEmail: text("author_email").notNull(),
    authorName: text("author_name").notNull(),
    createdAt: now("created_at"),
  },
  (t) => [index("event_task").on(t.taskId)]
)

/** Logged work. Entries without an end are old timers nobody stopped; they are not shown. */
export const timeEntry = pgTable(
  "time_entry",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    /** Whose time it is. Always lower case. */
    email: text("email").notNull(),
    /** Of the task when it was logged, so the time makes sense once the task is gone. */
    title: text("title").notNull().default(""),
    /** What was done. */
    note: text("note").notNull().default(""),
    taskId: text("task_id").references(() => task.id, { onDelete: "set null" }),
    labelId: text("label_id").references(() => label.id, { onDelete: "set null" }),
    startedAt: at("started_at").notNull(),
    endedAt: at("ended_at"),
  },
  (t) => [
    index("time_entry_owner").on(t.workspaceId, t.email, t.startedAt),
    // one running timer per person
    uniqueIndex("time_entry_running").on(t.workspaceId, t.email).where(sql`${t.endedAt} is null`),
  ]
)

/** Lets Claude into the planner as this member. Only a hash of the key is kept. */
export const claudeKey = pgTable(
  "claude_key",
  {
    workspaceId: text("workspace_id").notNull(),
    email: text("email").notNull(),
    hash: text("hash").notNull().unique(),
    /** Where the person is, so that "today" is their today. */
    timeZone: text("time_zone").notNull(),
    createdAt: now("created_at"),
    lastUsedAt: at("last_used_at"),
  },
  (t) => [
    // one key per person; it goes when the person loses access
    primaryKey({ columns: [t.workspaceId, t.email] }),
    foreignKey({
      columns: [t.workspaceId, t.email],
      foreignColumns: [member.workspaceId, member.email],
    }).onDelete("cascade"),
  ]
)

export const taskRelations = relations(task, ({ many }) => ({
  checks: many(check),
  events: many(event),
}))
export const checkRelations = relations(check, ({ one }) => ({
  task: one(task, { fields: [check.taskId], references: [task.id] }),
}))
export const eventRelations = relations(event, ({ one }) => ({
  task: one(task, { fields: [event.taskId], references: [task.id] }),
}))

/* ---- Контент ---- */

/** A post, from the idea to the day it went out. */
export const post = pgTable(
  "post",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    text: text("text").notNull().default(""),
    channel: text("channel", { enum: CHANNELS }).notNull(),
    stage: text("stage", { enum: STAGES }).notNull().default("idea"),
    date: date("date"),
    createdAt: now("created_at"),
    updatedAt: now("updated_at"),
  },
  (t) => [index("post_workspace").on(t.workspaceId)]
)

export const postComment = pgTable(
  "post_comment",
  {
    id: text("id").primaryKey(),
    postId: text("post_id")
      .notNull()
      .references(() => post.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    authorEmail: text("author_email").notNull(),
    authorName: text("author_name").notNull(),
    createdAt: now("created_at"),
  },
  (t) => [index("post_comment_post").on(t.postId)]
)

/** Someone else's post, carousel or cover worth learning from. */
export const reference = pgTable(
  "reference",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: REF_KINDS }).notNull(),
    url: text("url"),
    /** One line: what is good about it. */
    why: text("why").notNull().default(""),
    createdAt: now("created_at"),
  },
  (t) => [index("reference_workspace").on(t.workspaceId)]
)

/** A picture of a post or a reference. There are few, so they live in the database. */
export const file = pgTable(
  "file",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    postId: text("post_id").references(() => post.id, { onDelete: "cascade" }),
    referenceId: text("reference_id").references(() => reference.id, {
      onDelete: "cascade",
    }),
    type: text("type").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    /** base64 */
    data: text("data").notNull(),
    /** A copy about 480 px wide, for lists and for Claude. base64 */
    small: text("small").notNull(),
    createdAt: now("created_at"),
  },
  (t) => [
    index("file_workspace").on(t.workspaceId),
    index("file_post").on(t.postId),
    index("file_reference").on(t.referenceId),
  ]
)

/* ---- Пошук клієнтів ---- */

const list = <T>(name: string) =>
  jsonb(name)
    .$type<T[]>()
    .notNull()
    .default(sql`'[]'::jsonb`)

/** A company we might work with, or already do. */
export const client = pgTable(
  "client",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** "example.com": what tells one company from another. */
    domain: text("domain"),
    status: text("status", { enum: CLIENT_STATUSES }).notNull().default("new"),
    /** Added by a person and not yet checked by Claude. */
    waiting: boolean("waiting").notNull().default(false),
    /** What that person told Claude about it. */
    note: text("note").notNull().default(""),
    advice: text("advice", { enum: ADVICES }),
    service: text("service").notNull().default(""),
    help: text("help").notNull().default(""),
    country: text("country").notNull().default(""),
    signal: text("signal").notNull().default(""),
    about: text("about").notNull().default(""),
    message: text("message").notNull().default(""),
    /** Why they said no, or why they do not fit. */
    reason: text("reason").notNull().default(""),
    reasons: list<ClientReason>("reasons"),
    contacts: list<ClientContact>("contacts"),
    findings: list<Finding>("findings"),
    links: list<{ title: string; url: string }>("links"),
    createdAt: now("created_at"),
    updatedAt: now("updated_at"),
  },
  (t) => [
    index("client_workspace").on(t.workspaceId),
    // one card per company, whoever adds it
    uniqueIndex("client_domain").on(t.workspaceId, t.domain),
  ]
)

export type ClientRow = typeof client.$inferSelect

/** Comments and history of a company. */
export const clientEvent = pgTable(
  "client_event",
  {
    id: text("id").primaryKey(),
    clientId: text("client_id")
      .notNull()
      .references(() => client.id, { onDelete: "cascade" }),
    kind: text("kind", {
      enum: ["comment", "create", "check", "status"],
    }).notNull(),
    body: text("body").notNull().default(""),
    before: text("before").notNull().default(""),
    authorEmail: text("author_email").notNull(),
    authorName: text("author_name").notNull(),
    createdAt: now("created_at"),
  },
  (t) => [index("client_event_client").on(t.clientId)]
)

/** One search for clients. Keeps the companies that did not pass, so they are not checked again. */
export const clientRun = pgTable(
  "client_run",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspace.id, { onDelete: "cascade" }),
    checked: integer("checked").notNull().default(0),
    added: integer("added").notNull().default(0),
    note: text("note").notNull().default(""),
    skipped: list<{ name: string; domain: string | null; why: string }>(
      "skipped"
    ),
    createdAt: now("created_at"),
  },
  (t) => [index("client_run_workspace").on(t.workspaceId, t.createdAt)]
)
