export const STATUSES = ["todo", "doing", "review", "done"] as const
export const PRIORITIES = ["must", "should", "nice"] as const
export type Status = (typeof STATUSES)[number]
export type Priority = (typeof PRIORITIES)[number]

export type Option = { id: string; name: string; color: string }
/** Someone a task can be given to, as in their Google account. */
export type Person = Option & { email: string | null; image: string | null }
export type Check = { id: string; text: string; done: boolean }
export type Task = {
  id: string
  title: string
  description: string
  deliverable: string
  links: { title: string; url: string }[]
  status: Status
  priority: Priority
  /** YYYY-MM-DD */
  date: string | null
  /** The last day, when it takes several. */
  endDate: string | null
  /** The estimate */
  hours: number | null
  /** Minutes the whole task takes, once the time left was set by hand. */
  effort: number | null
  personId: string | null
  labelId: string | null
  createdAt: string
  checks: Check[]
  comments: number
}
/** Logged work: when it started and how long it took. */
export type Entry = {
  id: string
  /** Whose time it is */
  email: string
  authorName: string
  mine: boolean
  title: string
  /** What was done */
  note: string
  taskId: string | null
  labelId: string | null
  /** ISO */
  start: string
  end: string
}
/* ---- Контент ---- */

export const STAGES = ["idea", "text", "visual", "ready", "planned", "published"] as const
export type PostStage = (typeof STAGES)[number]
export const STAGE: Record<PostStage, { name: string; color: string }> = {
  idea: { name: "Ідея", color: "#a1a1a1" },
  text: { name: "Текст", color: "#2b7fff" },
  visual: { name: "Візуал", color: "#8c5cf5" },
  ready: { name: "Готово", color: "#00a63e" },
  planned: { name: "Заплановано", color: "#fe9a00" },
  published: { name: "Опубліковано", color: "var(--status-done)" },
}

/** The longest post text the server keeps: a blog article with its Markdown and picture lines. */
export const MAX_TEXT = 100_000

export const CHANNELS = ["linkedin", "instagram", "blog"] as const
export type PostChannel = (typeof CHANNELS)[number]
export const CHANNEL: Record<PostChannel, { name: string; color: string }> = {
  linkedin: { name: "LinkedIn", color: "#0a66c2" },
  instagram: { name: "Instagram", color: "#e1306c" },
  blog: { name: "Блог", color: "#717680" },
}

export const REF_KINDS = ["linkedin", "carousel", "blog", "instagram"] as const
export type RefKind = (typeof REF_KINDS)[number]
export const REF_KIND: Record<RefKind, string> = {
  linkedin: "LinkedIn",
  carousel: "Карусель",
  blog: "Блог",
  instagram: "Instagram",
}

/** The fields of «База», in the order they are shown. */
export const BASE_FIELDS = ["audience", "topics", "voice", "avoid", "ours", "brand"] as const
export type BaseField = (typeof BASE_FIELDS)[number]

export type Post = {
  id: string
  title: string
  text: string
  channel: PostChannel
  stage: PostStage
  /** YYYY-MM-DD */
  date: string | null
  /** File ids, oldest first */
  images: string[]
  comments: number
  createdAt: string
}
export type Reference = {
  id: string
  kind: RefKind
  url: string | null
  why: string
  /** File id */
  image: string | null
  createdAt: string
}
export type PostComment = {
  id: string
  body: string
  authorName: string
  mine: boolean
  /** ISO */
  createdAt: string
}

/* ---- Пошук клієнтів ---- */

export const CLIENT_STATUSES = [
  "new",
  "sent",
  "talk",
  "client",
  "refused",
  "nofit",
] as const
export type ClientStatus = (typeof CLIENT_STATUSES)[number]
export const CLIENT_STATUS: Record<
  ClientStatus,
  { name: string; one: string; color: string; empty: string }
> = {
  new: {
    name: "Нові",
    one: "Нова",
    color: "#2b7fff",
    empty: "Нових пропозицій немає",
  },
  sent: {
    name: "Написали",
    one: "Написали",
    color: "#fe9a00",
    empty: "Сюди потрапляють компанії, яким ми написали",
  },
  talk: {
    name: "Спілкуємось",
    one: "Спілкуємось",
    color: "#00a6a6",
    empty: "Сюди потрапляють ті, хто відповів",
  },
  client: {
    name: "Клієнти",
    one: "Клієнт",
    color: "#00a63e",
    empty: "Тут будуть ті, з ким домовились",
  },
  refused: {
    name: "Відмовили",
    one: "Відмовили",
    color: "#e7000b",
    empty: "Тут будуть ті, хто відмовив",
  },
  nofit: {
    name: "Не підходить",
    one: "Не підходить",
    color: "#8a8a8a",
    empty: "Claude більше не запропонує ці компанії",
  },
}

/** Claude's advice on when to write, strongest first. */
export const ADVICES = ["now", "worth", "later"] as const
export type Advice = (typeof ADVICES)[number]
export const ADVICE: Record<Advice, { name: string; why: string }> = {
  now: { name: "Писати зараз", why: "Два свіжі сигнали." },
  worth: {
    name: "Варто написати",
    why: "Один сигнал і видима проблема на сайті.",
  },
  later: {
    name: "Може почекати",
    why: "Підходить за типом, але приводу ще немає.",
  },
}

export type ClientReason = { text: string; url: string | null }
export type ClientContact = {
  name: string
  role: string
  why: string
  url: string | null
}
export type Verdict = "yes" | "no"
/** Something seen on the company's site. A person says whether it is true. */
export type Finding = {
  id: string
  text: string
  url: string | null
  verdict: Verdict | null
}
/** When Claude looks for clients, by Kyiv time. No days: the search is off. */
export type ClientSearch = {
  /** 0 is Monday */
  days: number[]
  /** "10:00" */
  times: string[]
  /** When it was last changed, ISO. */
  since?: string
}
/** What the board shows. The rest of a card is loaded when it opens. */
export type Client = {
  id: string
  name: string
  status: ClientStatus
  /** Added by a person; Claude has not checked it yet. */
  waiting: boolean
  advice: Advice | null
  service: string
  country: string
  /** One line: why this company, why now */
  signal: string
  /** Why they said no, or why they do not fit */
  reason: string
  comments: number
  createdAt: string
  updatedAt: string
}
export type ClientFeedItem = {
  id: string
  kind: "comment" | "create" | "check" | "status"
  body: string
  before: string
  authorName: string
  mine: boolean
  /** ISO */
  createdAt: string
}
export type ClientCard = Client & {
  /** What the person who added it told Claude */
  note: string
  about: string
  help: string
  message: string
  reasons: ClientReason[]
  contacts: ClientContact[]
  findings: Finding[]
  links: { title: string; url: string }[]
  feed: ClientFeedItem[]
}
/** One search by Claude. */
export type ClientRun = {
  /** ISO */
  at: string
  checked: number
  added: number
  note: string
  /** Looked at, but got no card. */
  skipped: { name: string; why: string }[]
}

/** What is counted by hand on the «Ціль» page. */
export const GOAL_COUNTS = ["clients", "calls", "offers"] as const
export type GoalCount = (typeof GOAL_COUNTS)[number]
export type Week = { startsOn: string; title: string }
export type PlannerData = {
  tasks: Task[]
  people: Person[]
  labels: Option[]
  weeks: Week[]
  entries: Entry[]
  goal: Partial<Record<GoalCount, number>>
  base: Partial<Record<BaseField, string>>
  posts: Post[]
  references: Reference[]
  clients: Client[]
  clientSearch: ClientSearch
  /** The latest search, if there was one. */
  clientRun: ClientRun | null
  /** Null until there is a key for Claude. */
  claude: { lastUsedAt: string | null } | null
}
export type FeedItem = {
  id: string
  kind: "comment" | "create" | "status" | "person" | "date" | "priority"
  body: string
  before: string
  authorName: string
  mine: boolean
  /** ISO */
  createdAt: string
}

export const STATUS: Record<Status, { name: string; color: string }> = {
  todo: { name: "Треба зробити", color: "var(--status-todo)" },
  doing: { name: "В роботі", color: "var(--status-doing)" },
  review: { name: "На перевірці", color: "var(--status-review)" },
  done: { name: "Готово", color: "var(--status-done)" },
}
export const PRIORITY: Record<Priority, { name: string; color: string }> = {
  must: { name: "Головне", color: "var(--destructive)" },
  should: { name: "Бажано", color: "var(--foreground)" },
  nice: { name: "Якщо є час", color: "var(--ring)" },
}
export const COLORS = [
  "#2b7fff", "#fe9a00", "#00a63e", "#8c5cf5", "#ee46bc", "#0891b2", "#e7000b", "#737373",
]
