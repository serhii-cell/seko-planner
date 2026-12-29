"use client"

import { ChevronLeftIcon, ChevronRightIcon, ImageIcon, MessageSquareIcon, PlusIcon } from "lucide-react"
import * as React from "react"

import { cssColor, Dot } from "@/components/planner/bits"
import { usePlanner, type PostDraft } from "@/components/planner/store"
import { dragProps, useDrop } from "@/components/planner/use-drop"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { addDays, fromIso, longDate, monday, monthName, shortDate, toIso, weekRange, WEEKDAYS } from "@/lib/format"
import { picture } from "@/lib/image"
import { CHANNEL, STAGE, STAGES, type Post, type PostChannel } from "@/lib/types"
import { cn } from "@/lib/utils"

export type PostsUi = {
  openPost: (id: string | null) => void
  newPost: (draft?: Partial<PostDraft>) => void
}

/** Earliest date first; posts without a date at the end. */
export const byPostDate = (a: Post, b: Post) =>
  (a.date ?? "9").localeCompare(b.date ?? "9") || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)

export function ChannelTag({ channel, className }: { channel: PostChannel; className?: string }) {
  return (
    <span
      style={cssColor(CHANNEL[channel].color)}
      className={cn(
        "w-fit shrink-0 rounded-sm bg-[color-mix(in_oklab,var(--c)_12%,var(--card))] px-1.5 py-0.5 text-xs font-medium whitespace-nowrap text-[color-mix(in_oklab,var(--c)_70%,var(--foreground))]",
        className
      )}
    >
      {CHANNEL[channel].name}
    </span>
  )
}

function Meta({ post: p }: { post: Post }) {
  const { today } = usePlanner()
  return (
    <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs whitespace-nowrap text-muted-foreground">
      {p.date ? shortDate(p.date, today) : "Без дати"}
      {p.images.length > 0 && (
        <span className="inline-flex items-center gap-1 tabular-nums" title="Картинки">
          <ImageIcon className="size-3.5" />
          {p.images.length}
        </span>
      )}
      {p.comments > 0 && (
        <span className="inline-flex items-center gap-1 tabular-nums" title="Коментарі">
          <MessageSquareIcon className="size-3.5" />
          {p.comments}
        </span>
      )}
    </span>
  )
}

const done = (p: Post) => p.stage === "published"

/** The posts of one channel. */
function useChannelPosts(channel: PostChannel) {
  const { data } = usePlanner()
  return data.posts.filter((p) => p.channel === channel)
}

/** The first picture, or an empty square where it would be. */
function Thumb({ post: p, className }: { post: Post; className?: string }) {
  return (
    <span className={cn("grid shrink-0 place-items-center overflow-hidden rounded-md bg-muted text-muted-foreground/50", className)}>
      {p.images[0] ? (
        // eslint-disable-next-line @next/next/no-img-element -- our own small copy, behind the sign-in
        <img src={picture(p.images[0], true)} alt="" draggable={false} className="size-full object-cover" />
      ) : (
        <ImageIcon className="size-4" />
      )}
    </span>
  )
}

/* ---- Дошка ---- */

export function PostsBoard({ channel, ui }: { channel: PostChannel; ui: PostsUi }) {
  const posts = useChannelPosts(channel)
  return (
    <>
      {posts.length === 0 && <p className="mb-3 text-muted-foreground">{empty(channel)}</p>}
      <div className="-mx-4 flex snap-x scroll-px-4 items-start gap-3 overflow-x-auto px-4 pb-2 md:-mx-px md:grid md:grid-cols-[repeat(6,minmax(176px,1fr))] md:px-px">
      {STAGES.map((s) => (
        <Column key={s} stage={s} posts={posts} ui={ui} />
      ))}
      </div>
    </>
  )
}

function Column({ stage, posts: all, ui }: { stage: Post["stage"]; posts: Post[]; ui: PostsUi }) {
  const { data, patchPost } = usePlanner()
  const drop = useDrop((id) => data.posts.find((p) => p.id === id && p.stage !== stage) && patchPost(id, { stage }))
  const posts = all.filter((p) => p.stage === stage).sort(byPostDate)
  return (
    <section
      {...drop.props}
      aria-label={STAGE[stage].name}
      className={cn(
        "flex min-w-0 flex-col rounded-xl bg-muted max-md:w-[78vw] max-md:shrink-0 max-md:snap-start md:max-h-[calc(100dvh-14rem)]",
        drop.over && "ring-2 ring-ring ring-inset"
      )}
    >
      <div className="flex items-center gap-2 px-3.5 pt-3 pb-2 font-medium">
        <Dot color={STAGE[stage].color} />
        {STAGE[stage].name}
        <span className="ml-auto text-xs font-normal text-muted-foreground tabular-nums">{posts.length}</span>
      </div>
      <div className="flex min-h-14 flex-col gap-2 overflow-y-auto p-2 pt-1">
        {posts.map((p) => (
          <Card key={p.id} post={p} ui={ui} />
        ))}
      </div>
      <Button
        variant="ghost"
        className="mx-2 mb-2 justify-start text-muted-foreground hover:bg-border"
        onClick={() => ui.newPost({ stage })}
      >
        <PlusIcon />
        Додати
      </Button>
    </section>
  )
}

function Card({ post: p, ui }: { post: Post; ui: PostsUi }) {
  return (
    <div
      {...dragProps(p.id)}
      role="button"
      tabIndex={0}
      onClick={() => ui.openPost(p.id)}
      onKeyDown={(e) => e.key === "Enter" && ui.openPost(p.id)}
      className="flex cursor-pointer flex-col gap-2.5 rounded-lg bg-card p-3 ring-1 ring-foreground/10 outline-none hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <span className={cn("font-medium wrap-anywhere", done(p) && "text-muted-foreground")}>{p.title}</span>
      {p.images[0] && (
        // eslint-disable-next-line @next/next/no-img-element -- our own small copy, behind the sign-in
        <img
          src={picture(p.images[0], true)}
          alt=""
          draggable={false}
          className="max-h-40 w-full rounded-md bg-muted object-cover"
        />
      )}
      <Meta post={p} />
    </div>
  )
}

/* ---- Список ---- */

const NO_DATE = "none"

export function PostsList({ channel, ui }: { channel: PostChannel; ui: PostsUi }) {
  const { today } = usePlanner()
  const all = useChannelPosts(channel)
  const thisWeek = monday(today)
  const groups = new Map<string, Post[]>([[thisWeek, []]])
  for (const p of [...all].sort(byPostDate)) {
    const key = p.date ? monday(p.date) : NO_DATE
    groups.set(key, [...(groups.get(key) ?? []), p])
  }
  if (all.length === 0)
    return <p className="rounded-xl bg-card px-4 py-6 text-muted-foreground ring-1 ring-foreground/10">{empty(channel)}</p>
  return (
    <div className="flex flex-col gap-4">
      {[...groups.keys()].sort().map((key) => {
        const posts = groups.get(key)!
        if (key < thisWeek && posts.every(done)) return null
        return (
          <section key={key} className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
            <h2 className="flex items-center gap-2 px-4 py-3 font-medium">
              {key === NO_DATE ? "Без дати" : weekRange(key)}
              {key === thisWeek && <span className="font-normal text-muted-foreground">цей тиждень</span>}
            </h2>
            {posts.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => ui.openPost(p.id)}
                className="flex w-full items-center gap-3 border-t px-4 py-3 text-left outline-none hover:bg-muted/50 focus-visible:bg-muted/50"
              >
                <Thumb post={p} className="size-11" />
                <span className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] gap-x-3 gap-y-0.5 md:grid-cols-[minmax(0,1fr)_132px_72px] md:items-center">
                  <span className={cn("font-medium wrap-anywhere", done(p) && "text-muted-foreground")}>{p.title}</span>
                  <span className="flex items-center gap-2 text-muted-foreground md:text-foreground">
                    <Dot color={STAGE[p.stage].color} />
                    {STAGE[p.stage].name}
                    <span className="text-muted-foreground tabular-nums md:hidden">
                      · {p.date ? shortDate(p.date, today) : "без дати"}
                    </span>
                  </span>
                  <span className="tabular-nums max-md:hidden">{p.date ? shortDate(p.date, today) : "—"}</span>
                </span>
              </button>
            ))}
            {posts.length === 0 && <p className="border-t px-4 py-3 text-muted-foreground">На цей тиждень {channel === "blog" ? "статей" : "постів"} немає.</p>}
          </section>
        )
      })}
    </div>
  )
}

const empty = (c: PostChannel) =>
  `${c === "blog" ? "Статей" : "Постів"} поки немає. Додай ${c === "blog" ? "першу" : "перший"} сам або попроси Claude написати чернетку: він візьме теми й тон із Бази.`

/* ---- Стрічка: як пости стоятимуть у профілі, нові зверху ---- */

export function PostsGrid({ channel, ui }: { channel: PostChannel; ui: PostsUi }) {
  const { today } = usePlanner()
  const posts = [...useChannelPosts(channel)].sort((a, b) => byPostDate(b, a))
  if (posts.length === 0)
    return <p className="rounded-xl bg-card px-4 py-6 text-muted-foreground ring-1 ring-foreground/10">{empty(channel)}</p>
  return (
    <div className="flex max-w-xl flex-col gap-3">
      <p className="text-sm text-muted-foreground">Так пости стоятимуть у профілі: нові зверху, без дати ще вище.</p>
      <div className="grid grid-cols-3 gap-0.5 overflow-hidden rounded-lg">
        {posts.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => ui.openPost(p.id)}
            aria-label={p.title}
            className="group/tile relative aspect-[3/4] overflow-hidden bg-muted text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
          >
            {p.images[0] ? (
              // eslint-disable-next-line @next/next/no-img-element -- our own small copy, behind the sign-in
              <img src={picture(p.images[0], true)} alt="" className="size-full object-cover" />
            ) : (
              <span className="line-clamp-5 p-2.5 text-xs font-medium wrap-anywhere text-muted-foreground sm:text-sm">
                {p.title}
              </span>
            )}
            <span className="absolute inset-x-0 bottom-0 flex items-center gap-1.5 bg-linear-to-t from-black/60 to-transparent px-2 pt-5 pb-1.5 text-[11px] font-medium text-white">
              <Dot color={STAGE[p.stage].color} className="ring-1 ring-white/70" />
              <span className="truncate">{p.date ? shortDate(p.date, today) : STAGE[p.stage].name}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  )
}

/* ---- Календар ---- */

export function PostsCalendar({ channel, ui }: { channel: PostChannel; ui: PostsUi }) {
  const { today } = usePlanner()
  const all = useChannelPosts(channel)
  const [month, setMonth] = React.useState(today.slice(0, 7))
  const [day, setDay] = React.useState<string | null>(null)
  const first = `${month}-01`
  const move = (n: number) => {
    const d = fromIso(first)
    d.setMonth(d.getMonth() + n)
    setMonth(toIso(d).slice(0, 7))
  }
  const days: string[] = []
  for (let d = monday(first); days.length < 42 && !(days.length % 7 === 0 && d.slice(0, 7) > month); d = addDays(d, 1))
    days.push(d)
  const on = (d: string) => all.filter((p) => p.date === d).sort(byPostDate)
  const busy = days.filter((d) => d.startsWith(month) && on(d).length)

  return (
    <section className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
      <div className="flex items-center gap-2 px-4 py-3">
        <h2 className="flex-1 text-base font-medium">{monthName(month)}</h2>
        <Button variant="outline" size="icon" aria-label="Попередній місяць" onClick={() => move(-1)}>
          <ChevronLeftIcon />
        </Button>
        <Button variant="outline" onClick={() => setMonth(today.slice(0, 7))}>
          Сьогодні
        </Button>
        <Button variant="outline" size="icon" aria-label="Наступний місяць" onClick={() => move(1)}>
          <ChevronRightIcon />
        </Button>
      </div>
      <div className="max-md:hidden">
        <div aria-hidden className="grid grid-cols-7 border-t text-center text-xs text-muted-foreground">
          {WEEKDAYS.map((d) => (
            <span key={d} className="py-1.5">
              {d}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {days.map((d) => (
            <Cell key={d} day={d} month={month} posts={on(d)} ui={ui} onOpen={() => setDay(d)} />
          ))}
        </div>
      </div>
      <div className="md:hidden">
        {busy.map((d) => (
          <div key={d} className="flex flex-col gap-2 border-t px-4 py-3">
            <h3 className="font-medium">
              {d === today && "Сьогодні, "}
              {longDate(d)}
            </h3>
            {on(d).map((p) => (
              <Chip key={p.id} post={p} ui={ui} large />
            ))}
          </div>
        ))}
        {busy.length === 0 && <p className="border-t px-4 py-6 text-muted-foreground">У цьому місяці постів немає.</p>}
      </div>
      <Dialog open={!!day} onOpenChange={(open) => !open && setDay(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{day && longDate(day)}</DialogTitle>
          </DialogHeader>
          <div
            className="flex flex-col gap-2"
            onClick={(e) => (e.target as Element).closest("button, [role=button]") && setDay(null)}
          >
            {day && on(day).map((p) => <Chip key={p.id} post={p} ui={ui} large />)}
            {day && on(day).length === 0 && <p className="text-muted-foreground">Постів немає.</p>}
            <Button variant="outline" onClick={() => ui.newPost({ date: day })}>
              <PlusIcon />
              Додати пост
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </section>
  )
}

function Cell({
  day,
  month,
  posts,
  ui,
  onOpen,
}: {
  day: string
  month: string
  posts: Post[]
  ui: PostsUi
  onOpen: () => void
}) {
  const { today, data, patchPost } = usePlanner()
  const drop = useDrop((id) => data.posts.find((p) => p.id === id && p.date !== day) && patchPost(id, { date: day }))
  const shown = posts.length > 3 ? posts.slice(0, 2) : posts
  return (
    <div
      {...drop.props}
      onClick={(e) => !(e.target as Element).closest("button, [role=button]") && onOpen()}
      className={cn(
        "flex min-h-30 min-w-0 cursor-pointer flex-col gap-1 border-t border-r p-1.5 hover:bg-muted/50 nth-[7n]:border-r-0",
        drop.over && "bg-muted"
      )}
    >
      <button
        type="button"
        onClick={onOpen}
        aria-label={longDate(day)}
        className={cn(
          "grid size-6 place-items-center rounded-md text-xs font-medium tabular-nums outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
          !day.startsWith(month) && "text-muted-foreground/70",
          day === today && "bg-primary text-primary-foreground"
        )}
      >
        {fromIso(day).getDate()}
      </button>
      {shown.map((p) => (
        <Chip key={p.id} post={p} ui={ui} />
      ))}
      {posts.length > shown.length && (
        <button type="button" onClick={onOpen} className="px-1.5 text-left text-xs font-medium text-muted-foreground">
          ще {posts.length - shown.length}
        </button>
      )}
    </div>
  )
}

// Not a <button>: Firefox does not drag those.
function Chip({ post: p, ui, large }: { post: Post; ui: PostsUi; large?: boolean }) {
  return (
    <div
      role="button"
      tabIndex={0}
      {...dragProps(p.id)}
      onClick={() => ui.openPost(p.id)}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return
        e.preventDefault()
        e.currentTarget.click()
      }}
      style={cssColor(done(p) ? undefined : STAGE[p.stage].color)}
      className={cn(
        "cursor-pointer rounded-sm bg-[color-mix(in_oklab,var(--c)_12%,var(--card))] px-1.5 py-0.5 text-left text-xs font-medium text-[color-mix(in_oklab,var(--c)_70%,var(--foreground))] outline-none hover:bg-[color-mix(in_oklab,var(--c)_20%,var(--card))] focus-visible:ring-3 focus-visible:ring-ring/50",
        large && "rounded-md px-2.5 py-2 text-sm",
        done(p) && "bg-muted text-muted-foreground hover:bg-border"
      )}
    >
      <span className="line-clamp-2 wrap-anywhere">{p.title}</span>
      {large && (
        <span className="mt-0.5 flex items-center gap-1.5 text-xs font-normal opacity-80">
          {STAGE[p.stage].name}
        </span>
      )}
    </div>
  )
}

