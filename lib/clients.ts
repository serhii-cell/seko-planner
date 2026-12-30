import "server-only"

import { and, asc, desc, eq, ne } from "drizzle-orm"
import { z } from "zod"

import type { Member } from "@/lib/access"
import { TIME } from "@/lib/client-search"
import { db } from "@/lib/db"
import * as s from "@/lib/db/schema"
import {
  ADVICE,
  ADVICES,
  CLIENT_STATUS,
  CLIENT_STATUSES,
  type ClientCard,
  type ClientFeedItem,
  type ClientSearch,
  type Verdict,
} from "@/lib/types"

// «Пошук клієнтів», for someone already identified: by the app (lib/actions.ts) or
// by a Claude key (lib/mcp.ts). Never add "use server" here.

/** Something Claude can put right by itself, so it gets to read the message. */
export class ClientProblem extends Error {}

const id = z.string().min(1).max(64)
const line = (max: number) => z.string().trim().min(1).max(max)
const web = z.url({ protocol: /^https?$/ }).max(2000)
const source = web.nullable().default(null)

/** What Claude fills in on a card. */
export const cardFields = z.strictObject({
  name: line(120).describe("The company's name"),
  website: web.describe(
    "The company's own main website. Companies are told apart by it, so never a LinkedIn or news link"
  ),
  advice: z
    .enum(ADVICES)
    .describe(
      `When to write: ${ADVICES.map((a) => `${a} = ${ADVICE[a].name}. ${ADVICE[a].why}`).join(" ")}`
    ),
  service: line(80).describe("What we could offer, 2 to 5 words"),
  help: line(400).describe("One sentence: what exactly we would take on"),
  country: line(60).describe("Where the company is based"),
  signal: line(200).describe(
    "One short line for the board: why this company, why now"
  ),
  about: line(1200).describe(
    "What it sells, to whom, how many people, where the money comes from"
  ),
  reasons: z
    .array(z.strictObject({ text: line(300), url: source }))
    .max(8)
    .describe("Each reason to write on its own, with a date and its source"),
  contacts: z
    .array(
      z.strictObject({
        name: line(120),
        role: line(120),
        why: line(400).describe(
          "Why this person. Say so if the profile was not found or may be out of date"
        ),
        url: source.describe("LinkedIn profile, found through web search"),
      })
    )
    .max(4)
    .describe("Who to write to, the best one first"),
  findings: z
    .array(z.strictObject({ text: line(400), url: source }))
    .max(5)
    .describe(
      "Up to three problems seen on the company's site, each with its page. A person then marks which are true"
    ),
  links: z
    .array(z.strictObject({ title: line(60), url: web }))
    .max(12)
    .describe("Website, company LinkedIn, social networks, vacancies"),
  message: z
    .string()
    .trim()
    .max(2000)
    .refine((t) => t.split(/\s+/).length <= 80, {
      error: "The message is longer than 80 words.",
    })
    .describe(
      "Draft of the first message, in English, up to 80 words, nothing invented about us"
    ),
})
export type CardInput = z.output<typeof cardFields>

const NOT_OWN =
  /(^|\.)(linkedin|facebook|instagram|crunchbase|ycombinator|twitter|x|youtube)\.com$/
/** "https://www.example.com/en/" → "example.com" */
function domainOf(website: string) {
  const domain = new URL(website).hostname.toLowerCase().replace(/^www\./, "")
  if (NOT_OWN.test(domain))
    throw new ClientProblem(
      `${domain} is not the company's own website. Find its own one.`
    )
  return domain
}

const already = (c: { id: string; name: string; status: s.ClientRow["status"] }) =>
  new ClientProblem(
    `This company already has a card: ${c.name}, «${CLIENT_STATUS[c.status].name}», id ${c.id}. Do not add it twice.`
  )

async function byDomain(m: Member, domain: string, exceptId = "") {
  const [row] = await db()
    .select({ id: s.client.id, name: s.client.name, status: s.client.status })
    .from(s.client)
    .where(
      and(
        eq(s.client.workspaceId, m.workspaceId),
        eq(s.client.domain, domain),
        ne(s.client.id, exceptId)
      )
    )
  return row
}

async function ownClient(m: Member, clientId: string) {
  const [row] = await db()
    .select()
    .from(s.client)
    .where(
      and(
        eq(s.client.id, id.parse(clientId)),
        eq(s.client.workspaceId, m.workspaceId)
      )
    )
  if (!row) throw new Error("Not found")
  return row
}

async function log(
  m: Member,
  clientId: string,
  kind: ClientFeedItem["kind"],
  body = "",
  before = ""
) {
  await db().insert(s.clientEvent).values({
    id: crypto.randomUUID(),
    clientId,
    kind,
    body,
    before,
    authorEmail: m.email,
    authorName: m.name,
  })
}

async function loadFeed(m: Member, clientId: string): Promise<ClientFeedItem[]> {
  const rows = await db()
    .select()
    .from(s.clientEvent)
    .where(eq(s.clientEvent.clientId, clientId))
    .orderBy(asc(s.clientEvent.createdAt))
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

export async function loadClient(
  m: Member,
  clientId: string
): Promise<ClientCard> {
  const c = await ownClient(m, clientId)
  const feed = await loadFeed(m, c.id)
  return {
    id: c.id,
    name: c.name,
    status: c.status,
    waiting: c.waiting,
    advice: c.advice,
    service: c.service,
    country: c.country,
    signal: c.signal,
    reason: c.reason,
    comments: feed.filter((f) => f.kind === "comment").length,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
    note: c.note,
    about: c.about,
    help: c.help,
    message: c.message,
    reasons: c.reasons,
    contacts: c.contacts,
    findings: c.findings,
    links: c.links,
    feed,
  }
}

/** A company one of us found: a name and what we know. Claude checks it on its next search. */
export async function askAboutClient(
  m: Member,
  clientId: string,
  input: { name: string; note: string }
) {
  const data = z
    .strictObject({ name: line(120), note: z.string().trim().max(5000) })
    .parse(input)
  await db()
    .insert(s.client)
    .values({
      ...data,
      id: z.uuid().parse(clientId),
      workspaceId: m.workspaceId,
      waiting: true,
    })
  await log(m, clientId, "create")
}

const withIds = (
  findings: CardInput["findings"],
  old: s.ClientRow["findings"] = []
) =>
  findings.map((f) => {
    // the same finding sent again keeps what the person said about it
    const same = old.find((o) => o.text === f.text)
    return {
      ...f,
      id: same?.id ?? crypto.randomUUID(),
      verdict: same?.verdict ?? null,
    }
  })

/** A company Claude found and checked. */
export async function addClient(m: Member, input: CardInput) {
  const { website, findings, ...card } = input
  const domain = domainOf(website)
  const clientId = crypto.randomUUID()
  const added = await db()
    .insert(s.client)
    .values({
      ...card,
      domain,
      findings: withIds(findings),
      id: clientId,
      workspaceId: m.workspaceId,
    })
    .onConflictDoNothing()
    .returning({ id: s.client.id })
  if (!added.length) {
    const there = await byDomain(m, domain)
    throw there ? already(there) : new Error("Not added")
  }
  await log(m, clientId, "create")
  return clientId
}

/** Claude's changes to a card. One that was waiting for a check stops waiting. */
export async function fillClient(
  m: Member,
  clientId: string,
  { website, findings, ...card }: Partial<CardInput>
) {
  const row = await ownClient(m, clientId)
  const domain = website && domainOf(website)
  const there = domain && (await byDomain(m, domain, row.id))
  if (there) throw already(there)
  await db()
    .update(s.client)
    .set({
      ...card,
      ...(domain && { domain }),
      ...(findings && { findings: withIds(findings, row.findings) }),
      waiting: false,
      updatedAt: new Date(),
    })
    .where(eq(s.client.id, row.id))
  if (row.waiting) await log(m, row.id, "check")
}

const ownPatch = z
  .strictObject({
    status: z.enum(CLIENT_STATUSES),
    reason: z.string().trim().max(1000),
    message: z.string().max(5000),
  })
  .partial()
export type ClientPatch = z.input<typeof ownPatch>

/** What a person changes on a card. */
export async function updateClient(
  m: Member,
  clientId: string,
  input: ClientPatch
) {
  const row = await ownClient(m, clientId)
  const data = ownPatch.parse(input)
  await db()
    .update(s.client)
    .set({ ...data, updatedAt: new Date() })
    .where(eq(s.client.id, row.id))
  if (data.status && data.status !== row.status)
    await log(m, row.id, "status", data.status, row.status)
}

export async function setVerdict(
  m: Member,
  clientId: string,
  findingId: string,
  verdict: Verdict | null
) {
  const row = await ownClient(m, clientId)
  const v = z.enum(["yes", "no"]).nullable().parse(verdict)
  await db()
    .update(s.client)
    .set({
      findings: row.findings.map((f) =>
        f.id === findingId ? { ...f, verdict: v } : f
      ),
    })
    .where(eq(s.client.id, row.id))
}

/** Only from the app: Claude does not delete. */
export async function deleteClient(m: Member, clientId: string) {
  const row = await ownClient(m, clientId)
  await db().delete(s.client).where(eq(s.client.id, row.id))
}

export async function addClientComment(
  m: Member,
  clientId: string,
  text: string
) {
  const row = await ownClient(m, clientId)
  await log(m, row.id, "comment", line(5000).parse(text))
  return loadFeed(m, row.id)
}

/** Only one's own comments, and only from the app. */
export async function deleteClientComment(
  m: Member,
  clientId: string,
  commentId: string
) {
  const row = await ownClient(m, clientId)
  await db()
    .delete(s.clientEvent)
    .where(
      and(
        eq(s.clientEvent.id, id.parse(commentId)),
        eq(s.clientEvent.clientId, row.id),
        eq(s.clientEvent.kind, "comment"),
        eq(s.clientEvent.authorEmail, m.email)
      )
    )
  return loadFeed(m, row.id)
}

/* ---- The search ---- */

export async function setClientSearch(
  m: Member,
  input: Pick<ClientSearch, "days" | "times">
) {
  const data = z
    .strictObject({
      days: z.array(z.int().min(0).max(6)).max(7),
      times: z.array(z.string().regex(TIME)).min(1).max(48),
    })
    .parse(input)
  await db()
    .update(s.workspace)
    .set({
      clientSearch: {
        days: [...new Set(data.days)].sort(),
        times: [...new Set(data.times)].sort(),
        since: new Date().toISOString(),
      },
    })
    .where(eq(s.workspace.id, m.workspaceId))
}

export const runFields = z.strictObject({
  checked: z.int().min(0).max(1000).describe("How many companies were looked at"),
  added: z.int().min(0).max(100).describe("How many cards were added or filled in"),
  note: z
    .string()
    .trim()
    .max(1500)
    .describe("Two or three sentences: where you looked and what did not work"),
  skipped: z
    .array(
      z.strictObject({
        name: line(120),
        website: web.nullable().default(null),
        why: line(300).describe("Why it did not pass, a few words"),
      })
    )
    .max(100)
    .default([])
    .describe(
      "Every company that was looked at and got no card, so that it is not checked again"
    ),
})

export async function logClientRun(
  m: Member,
  { skipped, ...run }: z.output<typeof runFields>
) {
  await db()
    .insert(s.clientRun)
    .values({
      ...run,
      skipped: skipped.map(({ name, website, why }) => ({
        name,
        domain: website && new URL(website).hostname.replace(/^www\./, ""),
        why,
      })),
      id: crypto.randomUUID(),
      workspaceId: m.workspaceId,
    })
}

/** Everything the next search has to know. */
export async function searchState(m: Member) {
  const [[workspace], clients, runs] = await Promise.all([
    db()
      .select({ search: s.workspace.clientSearch })
      .from(s.workspace)
      .where(eq(s.workspace.id, m.workspaceId)),
    db()
      .select({
        id: s.client.id,
        name: s.client.name,
        domain: s.client.domain,
        status: s.client.status,
        waiting: s.client.waiting,
        note: s.client.note,
        reason: s.client.reason,
        updatedAt: s.client.updatedAt,
      })
      .from(s.client)
      .where(eq(s.client.workspaceId, m.workspaceId))
      .orderBy(asc(s.client.createdAt)),
    db()
      .select()
      .from(s.clientRun)
      .where(eq(s.clientRun.workspaceId, m.workspaceId))
      .orderBy(desc(s.clientRun.createdAt))
      .limit(200),
  ])
  return { search: workspace.search, clients, runs }
}
