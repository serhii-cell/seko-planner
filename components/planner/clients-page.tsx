"use client"

import {
  CalendarClockIcon,
  ChevronDownIcon,
  HistoryIcon,
  MessageSquareIcon,
  PlusIcon,
  SearchIcon,
  XIcon,
} from "lucide-react"
import * as React from "react"
import { toast } from "sonner"

import { Dot } from "@/components/planner/bits"
import { ClientDialog } from "@/components/planner/client-dialog"
import { useMoveClient } from "@/components/planner/client-move"
import { Field } from "@/components/planner/fields"
import { usePlanner } from "@/components/planner/store"
import { RunningPill } from "@/components/planner/timer"
import { dragProps, useDrop } from "@/components/planner/use-drop"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { Textarea } from "@/components/ui/textarea"
import { kyivTime, nextSearch, searchTimes, TIMES } from "@/lib/client-search"
import { WEEKDAYS } from "@/lib/format"
import { ADVICE, ADVICES, CLIENT_STATUS, CLIENT_STATUSES, type Client, type ClientStatus } from "@/lib/types"
import { cn } from "@/lib/utils"

const setQuery = (id: string | null) => {
  const url = new URL(window.location.href)
  if (id) url.searchParams.set("client", id)
  else url.searchParams.delete("client")
  window.history[id ? "pushState" : "replaceState"](null, "", url)
}

export function ClientsPage({ start }: { start: string | null }) {
  // The address knows what is open; the prop only knows the first page load.
  const [openId, setOpenId] = React.useState(() =>
    typeof window === "undefined" ? start : new URLSearchParams(window.location.search).get("client")
  )
  const [search, setSearch] = React.useState("")
  const [adding, setAdding] = React.useState(false)
  const { move, reasonDialog } = useMoveClient()

  // An open card is part of the address, so "back" on a phone closes it.
  React.useEffect(() => {
    const onPop = () => {
      // a field still in focus saves on blur, which must happen before the window goes
      ;(document.activeElement as HTMLElement | null)?.blur?.()
      setOpenId(new URLSearchParams(window.location.search).get("client"))
    }
    window.addEventListener("popstate", onPop)
    return () => window.removeEventListener("popstate", onPop)
  }, [])
  const open = (id: string | null) => {
    setOpenId(id)
    setQuery(id)
  }

  return (
    <div className="flex flex-col px-4 pt-4 pb-28 md:h-dvh md:min-h-96 md:px-8 md:pt-6 md:pb-4">
      <header className="flex flex-wrap items-center gap-x-1">
        <SidebarTrigger className="-ml-1.5 md:hidden" />
        <h1 className="text-2xl font-semibold tracking-tight">Пошук клієнтів</h1>
        <RunningPill />
        <LastRun />
      </header>
      <div className="mt-3 mb-4 flex flex-wrap items-center gap-2 md:mt-4 md:mb-5">
        <Schedule />
        <div className="relative max-md:w-full md:w-56">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={search}
            placeholder="Знайти компанію"
            aria-label="Знайти компанію"
            className="pl-8 max-md:h-10"
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Button
          onClick={() => setAdding(true)}
          className="ml-auto max-md:fixed max-md:right-4 max-md:bottom-[calc(1rem+env(safe-area-inset-bottom))] max-md:z-20 max-md:h-11 max-md:px-4 max-md:shadow-lg"
        >
          <PlusIcon />
          Додати компанію
        </Button>
      </div>
      <div className="-mx-4 flex snap-x scroll-px-4 items-start gap-3 overflow-x-auto px-4 pb-2 md:-mx-8 md:grid md:min-h-0 md:flex-1 md:scroll-px-8 md:grid-cols-[repeat(6,minmax(172px,1fr))] md:grid-rows-[minmax(0,1fr)] md:items-stretch md:px-8 md:pt-px">
        {CLIENT_STATUSES.map((s) => (
          <Column key={s} status={s} search={search} onOpen={open} onMove={move} />
        ))}
      </div>
      {reasonDialog}
      <ClientDialog clientId={openId} onClose={() => open(null)} />
      <AddDialog open={adding} onClose={() => setAdding(false)} onOpen={open} />
    </div>
  )
}

/* ---- Board ---- */

const rank = (c: Client) => (c.waiting ? -1 : c.advice ? ADVICES.indexOf(c.advice) : ADVICES.length)

function Column({
  status,
  search,
  onOpen,
  onMove,
}: {
  status: ClientStatus
  search: string
  onOpen: (id: string) => void
  onMove: (id: string, status: ClientStatus) => void
}) {
  const { data } = usePlanner()
  const drop = useDrop((id) => onMove(id, status))
  const { name, color, empty } = CLIENT_STATUS[status]
  const all = data.clients.filter((c) => c.status === status)
  const words = search.toLowerCase().split(/\s+/).filter(Boolean)
  const shown = all
    .filter((c) => {
      const text = [c.name, c.country, c.service, c.signal].join(" ").toLowerCase()
      return words.every((w) => text.includes(w))
    })
    .sort(
      (a, b) =>
        // the advice is about writing first: later on only the date matters
        (status === "new" ? rank(a) - rank(b) : 0) || b.createdAt.localeCompare(a.createdAt)
    )
  return (
    <section
      {...drop.props}
      aria-label={name}
      className={cn(
        "flex min-w-0 flex-col rounded-xl bg-muted max-md:w-[84vw] max-md:shrink-0 max-md:snap-start",
        drop.over && "ring-2 ring-ring ring-inset"
      )}
    >
      <div className="flex items-center gap-2 px-3.5 pt-3 pb-2 font-medium whitespace-nowrap">
        <Dot color={color} />
        {name}
        <span className="ml-auto text-xs font-normal text-muted-foreground tabular-nums">{shown.length}</span>
      </div>
      <div className="flex min-h-14 flex-col gap-2 overflow-y-auto p-2 pt-1">
        {shown.map((c) => (
          <Card key={c.id} client={c} onOpen={() => onOpen(c.id)} />
        ))}
        {!shown.length && (
          <p className="px-1.5 text-[13px] text-muted-foreground">{all.length ? "Нічого не знайшлося" : empty}</p>
        )}
      </div>
    </section>
  )
}

function Card({ client: c, onOpen }: { client: Client; onOpen: () => void }) {
  const ended = c.status === "refused" || c.status === "nofit"
  return (
    <div
      {...dragProps(c.id)}
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return
        e.preventDefault()
        onOpen()
      }}
      className="flex cursor-pointer flex-col gap-2 rounded-lg bg-card p-3 ring-1 ring-foreground/10 outline-none hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <span className="font-medium wrap-anywhere">{c.name}</span>
      {c.status === "new" && <AdviceTag client={c} />}
      <span className="line-clamp-3 text-[13px] wrap-anywhere text-muted-foreground">
        {(ended && c.reason) || c.signal || "Лише назва, без опису"}
      </span>
      {(c.service || c.country || c.comments > 0) && (
        <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
          {c.service && <span>{c.service}</span>}
          {c.country && <span>{c.country}</span>}
          {c.comments > 0 && (
            <span className="inline-flex items-center gap-1 tabular-nums" title="Коментарі">
              <MessageSquareIcon className="size-3.5" />
              {c.comments}
            </span>
          )}
        </span>
      )}
    </div>
  )
}

function AdviceTag({ client: c }: { client: Client }) {
  if (!c.waiting && !c.advice) return null
  return (
    <span
      className={cn(
        "self-start rounded-md bg-muted px-1.5 text-xs leading-5 font-medium",
        c.waiting
          ? "bg-[color-mix(in_oklab,#2b7fff_13%,var(--card))] text-[#1d5fd0] dark:text-[#7fb0ff]"
          : c.advice === "now"
            ? "bg-[color-mix(in_oklab,var(--status-review)_13%,var(--card))] text-[#008236] dark:text-[#05df72]"
            : c.advice === "later" && "text-muted-foreground"
      )}
    >
      {c.waiting ? "Чекає на Claude" : ADVICE[c.advice!].name}
    </span>
  )
}

/* ---- When Claude searches ---- */

function Schedule() {
  const { data, setClientSearch } = usePlanner()
  const { days, times } = data.clientSearch
  const next = nextSearch(data.clientSearch)
  const save = (p: { days?: number[]; times?: string[] }) =>
    setClientSearch({ days: [...(p.days ?? days)].sort(), times: [...(p.times ?? times)].sort() })
  const addTime = () => {
    // two hours after the last one, or the first that is free
    const from = TIMES.indexOf(times[times.length - 1]) + 4
    const free = [...TIMES.slice(from), ...TIMES].find((t) => !times.includes(t))
    if (free) save({ times: [...times, free] })
  }
  return (
    <Popover>
      <PopoverTrigger
        render={<Button variant="outline" className="max-md:h-10 max-md:w-full max-md:justify-start" />}
      >
        <CalendarClockIcon />
        {days.length ? `Claude шукає: ${searchTimes(data.clientSearch)}` : "Пошук вимкнено"}
        <ChevronDownIcon className="size-3.5 text-muted-foreground max-md:ml-auto" />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="max-h-(--available-height) w-[min(20rem,calc(100vw-2rem))] gap-3.5 overflow-y-auto p-4"
      >
        <PopoverTitle>Коли Claude шукає клієнтів</PopoverTitle>
        <div className="flex flex-col gap-1.5">
          <h3 className="text-[13px] text-muted-foreground">Дні</h3>
          <div className="grid grid-cols-7 gap-1">
            {WEEKDAYS.map((name, d) => {
              const on = days.includes(d)
              return (
                <Button
                  key={d}
                  variant={on ? "default" : "secondary"}
                  aria-pressed={on}
                  className={cn("px-0 max-md:h-10", !on && "text-muted-foreground")}
                  onClick={() => save({ days: on ? days.filter((x) => x !== d) : [...days, d] })}
                >
                  {name}
                </Button>
              )
            })}
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <h3 className="text-[13px] text-muted-foreground">Час за Києвом</h3>
          {times.map((time) => (
            <div key={time} className="flex gap-1.5">
              <Select
                value={time}
                onValueChange={(v) => v && save({ times: times.map((t) => (t === time ? v : t)) })}
              >
                <SelectTrigger aria-label="Час пошуку" className="flex-1 max-md:h-10!">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TIMES.map((t) => (
                    <SelectItem key={t} value={t} disabled={t !== time && times.includes(t)}>
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {times.length > 1 && (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Прибрати ${time}`}
                  className="text-muted-foreground max-md:size-10"
                  onClick={() => save({ times: times.filter((t) => t !== time) })}
                >
                  <XIcon />
                </Button>
              )}
            </div>
          ))}
          <Button variant="ghost" className="-ml-2 self-start text-muted-foreground" onClick={addTime}>
            <PlusIcon />
            Додати час
          </Button>
        </div>
        <p className="border-t pt-3 text-[13px] text-muted-foreground">
          {next ? `Наступний пошук: ${next}` : "Пошук вимкнено. Обери хоча б один день."}
        </p>
      </PopoverContent>
    </Popover>
  )
}

function LastRun() {
  const run = usePlanner().data.clientRun
  const [open, setOpen] = React.useState(false)
  if (!run) return null
  return (
    <>
      <Button
        variant="ghost"
        className="font-normal text-muted-foreground max-md:-ml-2.5 md:ml-auto"
        onClick={() => setOpen(true)}
      >
        <HistoryIcon />
        Останній пошук: {kyivTime(run.at)} · додано {run.added}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Останній пошук</DialogTitle>
          </DialogHeader>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 *:[dt]:text-muted-foreground">
            <dt>Коли</dt>
            <dd>{kyivTime(run.at)}</dd>
            <dt>Перевірено</dt>
            <dd className="tabular-nums">{run.checked}</dd>
            <dt>Додано</dt>
            <dd className="tabular-nums">{run.added}</dd>
          </dl>
          {run.note && <p className="wrap-anywhere whitespace-pre-wrap">{run.note}</p>}
          {run.skipped.length > 0 && (
            <section className="flex flex-col gap-1.5">
              <h3 className="font-medium">Не підійшли</h3>
              <ul className="flex flex-col gap-1.5">
                {run.skipped.map((s, i) => (
                  <li key={i} className="wrap-anywhere text-muted-foreground">
                    <span className="text-foreground">{s.name}</span>: {s.why}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

/* ---- A company we found ourselves ---- */

function AddDialog({
  open,
  onClose,
  onOpen,
}: {
  open: boolean
  onClose: () => void
  onOpen: (id: string) => void
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Додати компанію</DialogTitle>
        </DialogHeader>
        <AddForm onClose={onClose} onOpen={onOpen} />
      </DialogContent>
    </Dialog>
  )
}

function AddForm({ onClose, onOpen }: { onClose: () => void; onOpen: (id: string) => void }) {
  const { data, askAboutClient } = usePlanner()
  const [name, setName] = React.useState("")
  const [note, setNote] = React.useState("")
  const title = name.trim()
  const there = data.clients.find((c) => c.name.toLowerCase() === title.toLowerCase())
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (!title) return
        askAboutClient(title, note.trim())
        toast(`${title}: передано Claude`)
        onClose()
      }}
    >
      <Field label="Назва">
        <Input autoFocus value={name} maxLength={120} aria-label="Назва" onChange={(e) => setName(e.target.value)} />
        {there && (
          <p className="text-[13px]">
            Така компанія вже є в «{CLIENT_STATUS[there.status].name}».{" "}
            <button
              type="button"
              className="underline underline-offset-3"
              onClick={() => {
                onClose()
                onOpen(there.id)
              }}
            >
              Відкрити картку
            </button>
          </p>
        )}
      </Field>
      <Field label="Розкажи Claude про компанію">
        <Textarea
          value={note}
          maxLength={5000}
          aria-label="Розкажи Claude про компанію"
          placeholder="Наприклад: у LinkedIn є допис засновника, їм потрібен дизайнер. Ось посилання: …"
          className="max-h-[40dvh] min-h-36"
          onChange={(e) => setNote(e.target.value)}
        />
        <p className="text-[13px] text-muted-foreground">
          Напиши, звідки ця компанія і що важливо, додай посилання. Claude сам усе перевірить і заповнить картку.
        </p>
      </Field>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>Скасувати</DialogClose>
        <Button type="submit" disabled={!title}>
          Передати Claude
        </Button>
      </DialogFooter>
    </form>
  )
}
