"use client"

import * as React from "react"
import { toast } from "sonner"

import type { LogTarget } from "@/components/planner/time-log"
import * as api from "@/lib/actions"
import { lastDay } from "@/lib/days"
import { toIso } from "@/lib/format"
import { shrink, type Shrunk } from "@/lib/image"
import type { Page } from "@/lib/page"
import type {
  BaseField,
  Client,
  ClientSearch,
  Entry,
  GoalCount,
  Option,
  PlannerData,
  Post,
  PostChannel,
  PostStage,
  Priority,
  Reference,
  Status,
  Task,
  Verdict,
} from "@/lib/types"
import { sumOf } from "@/lib/worklog"

export type PostDraft = {
  title: string
  channel: PostChannel
  stage: PostStage
  date: string | null
}
export type PostPatch = Partial<PostDraft & { text: string }>
export type RefDraft = Pick<Reference, "id" | "kind" | "url" | "why">

export type Draft = {
  title: string
  status: Status
  priority: Priority
  date: string | null
  endDate: string | null
  personId: string
  labelId: string | null
}
export type Patch = Partial<
  Draft & { description: string; hours: number | null }
>

function useStore(initial: PlannerData, me: Me) {
  const [data, setData] = React.useState(initial)
  const saving = React.useRef(0)
  const syncedAt = React.useRef(0)

  const sync = React.useCallback(async () => {
    if (saving.current) return
    syncedAt.current = Date.now()
    try {
      const fresh = await api.refresh()
      if (!saving.current) setData(fresh)
    } catch {
      // offline: keep what is on screen
    }
  }, [])

  // Changes show at once and are saved in the background.
  const run = React.useCallback(
    async (
      change: (d: PlannerData) => PlannerData,
      save: () => Promise<unknown>,
      // puts back what was there, for when even fetching it again fails
      undo?: (d: PlannerData) => PlannerData
    ) => {
      setData(change)
      saving.current++
      let ok = true
      try {
        await save()
      } catch {
        ok = false
        toast.error("Не збереглося. Перевір інтернет і спробуй ще раз.")
      }
      saving.current--
      if (!ok) {
        if (undo) setData(undo)
        void sync()
      }
      return ok
    },
    [sync]
  )

  // Back on the page after using the phone, another tab or Claude: fetch what changed.
  React.useEffect(() => {
    const onShow = () => {
      if (
        document.visibilityState === "visible" &&
        Date.now() - syncedAt.current > 5000
      )
        void sync()
    }
    // Side by side with Claude: what it adds shows up by itself. Only for a while
    // after the page was last used, so a forgotten tab doesn't keep the database awake.
    let usedAt = Date.now()
    const onUse = () => {
      usedAt = Date.now()
    }
    const timer = setInterval(() => {
      if (Date.now() - usedAt < 20 * 60_000) onShow()
    }, 20_000)
    const uses = ["focus", "blur", "pointerdown", "keydown"] as const
    uses.forEach((u) => window.addEventListener(u, onUse))
    document.addEventListener("visibilitychange", onShow)
    window.addEventListener("focus", onShow)
    return () => {
      clearInterval(timer)
      uses.forEach((u) => window.removeEventListener(u, onUse))
      document.removeEventListener("visibilitychange", onShow)
      window.removeEventListener("focus", onShow)
    }
  }, [sync])

  return React.useMemo(() => {
    const onTask = (id: string, f: (t: Task) => Task) => (d: PlannerData) => ({
      ...d,
      tasks: d.tasks.map((t) => (t.id === id ? f(t) : t)),
    })

    const onPost = (id: string, f: (p: Post) => Post) => (d: PlannerData) => ({
      ...d,
      posts: d.posts.map((p) => (p.id === id ? f(p) : p)),
    })
    const onClient = (id: string, p: Partial<Client>) => (d: PlannerData) => ({
      ...d,
      clients: d.clients.map((c) => (c.id === id ? { ...c, ...p } : c)),
    })
    const failed = (e: unknown) =>
      toast.error(
        e instanceof Error && e.message === "too many"
          ? "Більше картинок у цей пост не влізе."
          : "Картинка не завантажилась. Спробуй ще раз або іншу."
      )
    /** Opens a picture and makes it smaller; null, with a message, when it cannot be read. */
    const open = async (file: Blob) => {
      try {
        return await shrink(file)
      } catch {
        toast.error("Цю картинку не вдалося відкрити. Спробуй іншу: PNG, JPG або WebP.")
        return null
      }
    }
    /** Sends a picture; gives its id, or null when it did not go. */
    const send = async ({ full, small, width, height }: Shrunk, to: "post" | "reference", toId: string) => {
      try {
        const id = crypto.randomUUID()
        const form = new FormData()
        Object.entries({ id, to, toId, width: String(width), height: String(height) }).forEach(([k, v]) =>
          form.append(k, v)
        )
        form.append("full", full)
        form.append("small", small)
        saving.current++
        try {
          const r = await fetch("/api/files", { method: "POST", body: form })
          if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? "bad")
        } finally {
          saving.current--
        }
        return id
      } catch (e) {
        failed(e)
        return null
      }
    }

    return {
      data,
      setBase: (field: BaseField, value: string) => {
        const before = data.base[field]
        return run(
          (d) => ({ ...d, base: { ...d.base, [field]: value } }),
          () => api.setBase(field, value),
          (d) => ({ ...d, base: { ...d.base, [field]: before } })
        )
      },
      createPost: (draft: PostDraft) => {
        const id = crypto.randomUUID()
        const p: Post = { ...draft, id, text: "", images: [], comments: 0, createdAt: new Date().toISOString() }
        void run(
          (d) => ({ ...d, posts: [...d.posts, p] }),
          () => api.createPost(id, draft)
        )
        return id
      },
      patchPost: (id: string, p: PostPatch) => {
        const before = data.posts.find((x) => x.id === id)
        const old = before ? Object.fromEntries(Object.keys(p).map((k) => [k, before[k as keyof PostPatch]])) : {}
        return run(
          onPost(id, (x) => ({ ...x, ...p })),
          () => api.updatePost(id, p),
          onPost(id, (x) => ({ ...x, ...old }))
        )
      },
      removePost: (id: string) =>
        run(
          (d) => ({ ...d, posts: d.posts.filter((p) => p.id !== id) }),
          () => api.deletePost(id)
        ),
      setPostComments: (id: string, comments: number) => setData(onPost(id, (p) => ({ ...p, comments }))),
      /** Sends the pictures one by one; gives the ids of those that went. */
      addPostImages: async (id: string, files: Blob[]) => {
        const sent: string[] = []
        for (const f of files) {
          const pic = await open(f)
          if (!pic) continue
          const fileId = await send(pic, "post", id)
          // the post is full or the network is down: the rest would fail the same way
          if (!fileId) break
          sent.push(fileId)
          setData(onPost(id, (p) => (p.images.includes(fileId) ? p : { ...p, images: [...p.images, fileId] })))
        }
        return sent
      },
      removePostImage: (id: string, fileId: string) =>
        run(
          onPost(id, (p) => ({ ...p, images: p.images.filter((i) => i !== fileId) })),
          () => api.deletePicture(fileId)
        ),
      /**
       * Saves the reference, then its picture, if a new one was chosen. Gives false when
       * something did not go, so the form can stay open.
       */
      saveReference: async ({ id, kind, url, why }: RefDraft, image?: Blob) => {
        const input = { kind, url, why }
        // a picture that cannot be read must not leave a reference with nothing in it
        const pic = image ? await open(image) : null
        if (image && !pic) return false
        const before = data.references.find((r) => r.id === id)
        const withPicture = async () => {
          const fileId = pic && (await send(pic, "reference", id))
          if (fileId)
            setData((d) => ({ ...d, references: d.references.map((r) => (r.id === id ? { ...r, image: fileId } : r)) }))
          return !!fileId
        }
        if (before) {
          // one that exists changes only once its new picture is in
          if (pic && !(await withPicture())) return false
          return run(
            (d) => ({ ...d, references: d.references.map((r) => (r.id === id ? { ...r, ...input } : r)) }),
            () => api.saveReference(id, input)
          )
        }
        const created = { id, ...input, image: null, createdAt: new Date().toISOString() }
        if (!(await run((d) => ({ ...d, references: [...d.references, created] }), () => api.saveReference(id, input))))
          return false
        if (!pic || (await withPicture())) return true
        // A new one with only a picture, and the picture did not go: take it away again.
        if (!url)
          await run(
            (d) => ({ ...d, references: d.references.filter((r) => r.id !== id) }),
            () => api.deleteReference(id)
          )
        return false
      },
      removeReference: (id: string) =>
        run(
          (d) => ({ ...d, references: d.references.filter((r) => r.id !== id) }),
          () => api.deleteReference(id)
        ),
      /** A company we found ourselves, for Claude to check. */
      askAboutClient: (name: string, note: string) => {
        const id = crypto.randomUUID()
        const at = new Date().toISOString()
        const c: Client = {
          id,
          name,
          status: "new",
          waiting: true,
          advice: null,
          service: "",
          country: "",
          signal: note.slice(0, 300),
          reason: "",
          comments: 0,
          createdAt: at,
          updatedAt: at,
        }
        void run(
          (d) => ({ ...d, clients: [...d.clients, c] }),
          () => api.askAboutClient(id, { name, note })
        )
      },
      patchClient: (id: string, p: Partial<Pick<Client, "status" | "reason">>) => {
        const before = data.clients.find((c) => c.id === id)
        return run(
          onClient(id, p),
          () => api.updateClient(id, p),
          onClient(id, before ? { status: before.status, reason: before.reason } : {})
        )
      },
      saveClientMessage: (id: string, message: string) =>
        run(
          (d) => d,
          () => api.updateClient(id, { message })
        ),
      setVerdict: (id: string, findingId: string, verdict: Verdict | null) =>
        run(
          (d) => d,
          () => api.setVerdict(id, findingId, verdict)
        ),
      setClientComments: (id: string, comments: number) => setData(onClient(id, { comments })),
      removeClient: (id: string) =>
        run(
          (d) => ({ ...d, clients: d.clients.filter((c) => c.id !== id) }),
          () => api.deleteClient(id)
        ),
      setClientSearch: (search: Pick<ClientSearch, "days" | "times">) => {
        const before = data.clientSearch
        return run(
          (d) => ({ ...d, clientSearch: search }),
          () => api.setClientSearch(search),
          (d) => ({ ...d, clientSearch: before })
        )
      },
      setGoalCount: (count: GoalCount, value: number) =>
        run(
          (d) => ({ ...d, goal: { ...d.goal, [count]: value } }),
          () => api.setGoalCount(count, value)
        ),
      /** Logs time, or changes a log; `left` is what someone set by hand. */
      saveEntry: (id: string, input: api.EntryInput) => {
        const { taskId, note, start, minutes, left } = input
        const end = new Date(Date.parse(start) + minutes * 60_000).toISOString()
        return run(
          (d) => {
            const old = d.entries.find((e) => e.id === id)
            const task = d.tasks.find((t) => t.id === taskId)
            const entry: Entry = {
              ...(old ?? {
                id,
                email: me.email,
                authorName: me.name,
                mine: true,
                title: "",
                taskId: null,
                labelId: null,
              }),
              ...(task && { taskId: task.id, title: task.title, labelId: task.labelId }),
              note,
              start,
              end,
            }
            const entries = [...d.entries.filter((e) => e.id !== id), entry].sort(
              (a, b) => a.start.localeCompare(b.start)
            )
            const logged = sumOf(entries.filter((e) => e.taskId === taskId))
            return {
              ...d,
              entries,
              tasks:
                left === undefined
                  ? d.tasks
                  : d.tasks.map((t) =>
                      t.id === taskId ? { ...t, effort: left + logged } : t
                    ),
            }
          },
          () => api.saveEntry(id, input)
        )
      },
      removeEntry: (id: string) =>
        run(
          (d) => ({ ...d, entries: d.entries.filter((e) => e.id !== id) }),
          () => api.deleteEntry(id)
        ),
      patch: (id: string, p: Patch) =>
        run(
          onTask(id, (t) => ({
            ...t,
            ...p,
            // a new estimate: the time left is counted from it again
            ...(p.hours !== undefined && p.hours !== t.hours && { effort: null }),
          })),
          () => api.updateTask(id, p)
        ),
      create: (draft: Draft) => {
        const id = crypto.randomUUID()
        const t: Task = {
          ...draft,
          id,
          description: "",
          deliverable: "",
          links: [],
          hours: null,
          effort: null,
          createdAt: new Date().toISOString(),
          checks: [],
          comments: 0,
        }
        void run(
          (d) => ({ ...d, tasks: [...d.tasks, t] }),
          () => api.createTask(id, draft)
        )
        return id
      },
      remove: (id: string) =>
        run(
          (d) => ({
            ...d,
            tasks: d.tasks.filter((t) => t.id !== id),
            entries: d.entries.map((e) =>
              e.taskId === id ? { ...e, taskId: null } : e
            ),
          }),
          () => api.deleteTask(id)
        ),
      addCheck: (id: string, text: string) => {
        const c = { id: crypto.randomUUID(), text, done: false }
        void run(
          onTask(id, (t) => ({ ...t, checks: [...t.checks, c] })),
          () => api.addCheck(id, c.id, text)
        )
      },
      toggleCheck: (id: string, checkId: string, done: boolean) =>
        run(
          onTask(id, (t) => ({
            ...t,
            checks: t.checks.map((c) =>
              c.id === checkId ? { ...c, done } : c
            ),
          })),
          () => api.setCheck(id, checkId, { done })
        ),
      removeCheck: (id: string, checkId: string) =>
        run(
          onTask(id, (t) => ({
            ...t,
            checks: t.checks.filter((c) => c.id !== checkId),
          })),
          () => api.deleteCheck(id, checkId)
        ),
      setComments: (id: string, comments: number) =>
        setData(onTask(id, (t) => ({ ...t, comments }))),
      saveLabel: (o: Option) =>
        run(
          (d) => ({
            ...d,
            labels: d.labels.some((x) => x.id === o.id)
              ? d.labels.map((x) => (x.id === o.id ? o : x))
              : [...d.labels, o],
          }),
          () => api.saveLabel(o.id, { name: o.name, color: o.color })
        ),
      removeLabel: (id: string) =>
        run(
          (d) => ({
            ...d,
            labels: d.labels.filter((x) => x.id !== id),
            tasks: d.tasks.map((t) => (t.labelId === id ? { ...t, labelId: null } : t)),
            entries: d.entries.map((e) => (e.labelId === id ? { ...e, labelId: null } : e)),
          }),
          () => api.deleteLabel(id)
        ),
    }
  }, [data, run, me])
}

export type { Page }
/** Who is signed in */
export type Me = { email: string; name: string }
type Ui = {
  today: string
  openTask: (id: string | null) => void
  newTask: (draft?: Partial<Draft>) => void
  logTime: (target: LogTarget) => void
  goTo: (page: Page) => void
  /** Whose tasks «Задачі» shows, by person id; everyone's when empty. */
  who: string[]
  setWho: (ids: string[]) => void
}
type Shown = {
  /** The signed-in person, as tasks know them */
  myId: string | undefined
  /** The tasks of those picked in the filter */
  shown: Task[]
  /** Who gets a new task until someone else is picked */
  newTaskFor: string
}
const Ctx = React.createContext<(ReturnType<typeof useStore> & Ui & Shown) | null>(null)

export function PlannerProvider({
  initial,
  serverToday,
  me,
  ui,
  children,
}: {
  initial: PlannerData
  serverToday: string
  me: Me
  ui: Omit<Ui, "today">
  children: React.ReactNode
}) {
  const store = useStore(initial, me)
  const today = useToday(serverToday)
  const { tasks, people } = store.data
  const { who } = ui
  const shown = React.useMemo(
    () => (who.length ? tasks.filter((t) => t.personId && who.includes(t.personId)) : tasks),
    [tasks, who]
  )
  const myId = people.find((p) => p.email === me.email)?.id
  // a new task should not vanish behind the filter
  const newTaskFor = (who.length && !(myId && who.includes(myId)) ? who[0] : myId) ?? ""
  return <Ctx value={{ ...store, ...ui, today, myId, shown, newTaskFor }}>{children}</Ctx>
}

export function usePlanner() {
  const value = React.use(Ctx)
  if (!value) throw new Error("usePlanner is used outside PlannerProvider")
  return value
}

const onMinute = (cb: () => void) => {
  const t = setInterval(cb, 60_000)
  document.addEventListener("visibilitychange", cb)
  return () => {
    clearInterval(t)
    document.removeEventListener("visibilitychange", cb)
  }
}
const now = () => toIso(new Date())
// The server's clock may be in another time zone, so the browser's date wins.
function useToday(serverToday: string) {
  return React.useSyncExternalStore(onMinute, now, () => serverToday)
}

const ORDER = { must: 0, should: 1, nice: 2 }
export const byDate = (a: Task, b: Task) =>
  (a.date ?? "9").localeCompare(b.date ?? "9") ||
  ORDER[a.priority] - ORDER[b.priority] ||
  a.createdAt.localeCompare(b.createdAt) ||
  a.id.localeCompare(b.id)

export const isLate = (t: Task, today: string) =>
  t.status !== "done" && !!t.date && lastDay(t)! < today
