"use client"

import {
  CalendarIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockPlusIcon,
  ListIcon,
  TableIcon,
} from "lucide-react"
import * as React from "react"
import { uk } from "react-day-picker/locale"

import { Dot } from "@/components/planner/bits"
import { usePlanner } from "@/components/planner/store"
import {
  AuthorAvatar,
  dayOf,
  LogItem,
  spell,
  useEntryTask,
} from "@/components/planner/time-log"
import { useLive } from "@/components/planner/use-now"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  addDays,
  dayRange,
  daysBetween,
  fromIso,
  hoursMinutes,
  longDate,
  monday,
  toIso,
} from "@/lib/format"
import {
  columnsOf,
  monthEnd,
  shiftRange,
  type Range,
  type Unit,
} from "@/lib/periods"
import type { Entry } from "@/lib/types"
import { cn } from "@/lib/utils"
import { sumOf } from "@/lib/worklog"

const UNITS: Record<Unit, string> = {
  day: "По днях",
  week: "По тижнях",
  month: "По місяцях",
}
const GROUPS = { task: "Задачі", label: "Напрями" } as const
type Group = keyof typeof GROUPS
/** More day columns than this say nothing. */
const MAX_DAYS = 92

export function WorklogPage() {
  const { data, today, logTime, openTask } = usePlanner()
  const live = useLive()
  // null follows the calendar: on Monday "this week" moves on by itself
  const [picked, setPicked] = React.useState<Range | null>(null)
  const [unit, setUnit] = React.useState<Unit>("day")
  const [group, setGroup] = React.useState<Group>("task")
  const [view, setView] = React.useState<"table" | "list">("table")
  const week = { from: monday(today), to: addDays(monday(today), 6) }
  const range = picked ?? week
  const long = daysBetween(range.from, range.to) >= MAX_DAYS
  const by = long && unit === "day" ? "month" : unit
  const entries = live
    ? data.entries.filter((e) => {
        const day = dayOf(e)
        return range.from <= day && day <= range.to
      })
    : []

  return (
    <div className="px-4 pt-4 pb-16 md:px-8 md:pt-6">
      <header className="flex items-center gap-1">
        <SidebarTrigger className="-ml-1.5 md:hidden" />
        <h1 className="flex-1 text-2xl font-semibold tracking-tight">
          Журнал часу
        </h1>
        <Button onClick={() => logTime({ taskId: null })}>
          <ClockPlusIcon />
          Записати час
        </Button>
      </header>
      <Tabs
        value={view}
        onValueChange={(v: "table" | "list") => setView(v)}
        className="gap-0"
      >
        <div className="mt-3 mb-4 flex flex-wrap items-center gap-x-2 gap-y-3 md:mt-4 md:mb-5">
          <RangeField value={range} week={week} onChange={setPicked} />
          {view === "table" && (
            <>
              <Select value={by} onValueChange={(v) => v && setUnit(v as Unit)}>
                <SelectTrigger aria-label="Стовпці">
                  <SelectValue>{(v: Unit) => UNITS[v]}</SelectValue>
                </SelectTrigger>
                <SelectContent align="start" alignItemWithTrigger={false}>
                  {(Object.keys(UNITS) as Unit[]).map((u) => (
                    <SelectItem
                      key={u}
                      value={u}
                      disabled={u === "day" && long}
                    >
                      {UNITS[u]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select
                value={group}
                onValueChange={(v) => v && setGroup(v as Group)}
              >
                <SelectTrigger aria-label="Рядки">
                  <SelectValue>{(v: Group) => GROUPS[v]}</SelectValue>
                </SelectTrigger>
                <SelectContent align="start" alignItemWithTrigger={false}>
                  {(Object.keys(GROUPS) as Group[]).map((g) => (
                    <SelectItem key={g} value={g}>
                      {GROUPS[g]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </>
          )}
          <TabsList className="max-md:h-10! max-md:w-full md:ml-auto">
            <TabsTrigger value="table" className="px-2.5">
              <TableIcon />
              Таблиця
            </TabsTrigger>
            <TabsTrigger value="list" className="px-2.5">
              <ListIcon />
              Хронологія
            </TabsTrigger>
          </TabsList>
        </div>
        {!live ? (
          <Skeleton className="h-96 rounded-xl" />
        ) : !entries.length ? (
          <p className="rounded-xl px-4 py-16 text-center text-muted-foreground ring-1 ring-foreground/10">
            За ці дні часу ще не записано
          </p>
        ) : (
          <>
            <TabsContent value="table">
              <Table entries={entries} range={range} unit={by} group={group} />
            </TabsContent>
            <TabsContent value="list">
              <Timeline
                entries={entries}
                onEdit={(entry) => logTime({ entry })}
                onTask={openTask}
              />
            </TabsContent>
          </>
        )}
      </Tabs>
    </div>
  )
}

function RangeField({
  value,
  week,
  onChange,
}: {
  value: Range
  week: Range
  onChange: (r: Range | null) => void
}) {
  const { today } = usePlanner()
  const [open, setOpen] = React.useState(false)
  // the first day of a new range, until its last one is picked
  const [first, setFirst] = React.useState<string | null>(null)
  const set = (r: Range) => {
    onChange(r.from === week.from && r.to === week.to ? null : r)
    setFirst(null)
    setOpen(false)
  }
  const month = `${today.slice(0, 7)}-01`
  const before = shiftRange({ from: month, to: monthEnd(month) }, -1)
  const ready: [string, Range][] = [
    ["Цей тиждень", week],
    ["Минулий тиждень", shiftRange(week, -1)],
    ["Цей місяць", { from: month, to: monthEnd(month) }],
    ["Минулий місяць", before],
    [
      "Цей рік",
      { from: `${today.slice(0, 4)}-01-01`, to: `${today.slice(0, 4)}-12-31` },
    ],
  ]
  const name = ready.find(
    ([, r]) => r.from === value.from && r.to === value.to
  )?.[0]
  const years =
    value.from.slice(0, 4) !== today.slice(0, 4) ||
    value.to.slice(0, 4) !== today.slice(0, 4)
  return (
    <div className="flex items-center gap-1.5 max-md:w-full">
      <Button
        size="icon"
        variant="outline"
        aria-label="Раніше"
        onClick={() => set(shiftRange(value, -1))}
      >
        <ChevronLeftIcon />
      </Button>
      <Popover
        open={open}
        onOpenChange={(v) => {
          setOpen(v)
          setFirst(null)
        }}
      >
        <PopoverTrigger
          render={
            <Button
              variant="outline"
              aria-label="Дати"
              className="min-w-44 font-normal max-md:flex-1"
            />
          }
        >
          <CalendarIcon className="text-muted-foreground" />
          {name ??
            (value.from === value.to
              ? longDate(value.from)
              : dayRange(value.from, value.to) +
                (years ? ` ${value.to.slice(0, 4)}` : ""))}
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto gap-0 p-0 sm:flex-row">
          <div className="flex flex-col p-1.5 max-sm:border-b sm:border-r">
            {ready.map(([title, r]) => (
              <Button
                key={title}
                size="sm"
                variant={title === name ? "secondary" : "ghost"}
                className="justify-start font-normal"
                onClick={() => set(r)}
              >
                {title}
              </Button>
            ))}
          </div>
          <Calendar
            mode="range"
            locale={uk}
            defaultMonth={fromIso(value.from)}
            selected={
              first
                ? { from: fromIso(first), to: undefined }
                : { from: fromIso(value.from), to: fromIso(value.to) }
            }
            onDayClick={(d) => {
              const day = toIso(d)
              if (!first) setFirst(day)
              else
                set(
                  day < first
                    ? { from: day, to: first }
                    : { from: first, to: day }
                )
            }}
          />
        </PopoverContent>
      </Popover>
      <Button
        size="icon"
        variant="outline"
        aria-label="Пізніше"
        onClick={() => set(shiftRange(value, 1))}
      >
        <ChevronRightIcon />
      </Button>
    </div>
  )
}

function Table({
  entries,
  range,
  unit,
  group,
}: {
  entries: Entry[]
  range: Range
  unit: Unit
  group: Group
}) {
  const { today, openTask } = usePlanner()
  const about = useEntryTask()
  const columns = columnsOf(range, unit)
  const scroller = React.useRef<HTMLDivElement>(null)
  const { from, to } = range
  // a long table opens on today, not on its first day
  React.useLayoutEffect(() => {
    const box = scroller.current
    const now = box?.querySelector<HTMLElement>("[data-now]")
    if (box && now)
      box.scrollLeft = now.offsetLeft + now.offsetWidth - box.clientWidth
  }, [from, to, unit])
  const people = [...Map.groupBy(entries, (e) => e.email).values()].sort(
    (a, b) => a[0].authorName.localeCompare(b[0].authorName, "uk")
  )
  const rowsOf = (list: Entry[]) =>
    [
      ...Map.groupBy(list, (e) =>
        group === "label"
          ? (about(e).label?.id ?? "")
          : (e.taskId ?? `text:${e.title}`)
      ),
    ]
      .map(([key, own]) => ({ key, own, ...about(own[0]) }))
      .sort((a, b) => sumOf(b.own) - sumOf(a.own))

  const cells = (list: Entry[], strong = false) =>
    columns.map((c) => {
      const own = list.filter((e) => c.from <= dayOf(e) && dayOf(e) <= c.to)
      return (
        <td
          key={c.from}
          className={cn(
            "border-t px-1 text-center tabular-nums",
            c.from <= today && today <= c.to && "bg-muted/50"
          )}
        >
          {own.length > 0 &&
            (strong ? (
              <span className="font-medium">
                {hoursMinutes(sumOf(own) * 60_000)}
              </span>
            ) : (
              <Cell entries={own} />
            ))}
        </td>
      )
    })
  // who and what stay in sight while the days scroll; on a phone there is no room for that
  const pinned = "bg-card md:sticky md:z-10"
  const who = `${pinned} md:left-0 md:w-40 md:min-w-40 md:max-w-40`
  const what = `${pinned} md:left-40 md:w-56 md:min-w-56 md:max-w-56`
  const head = "px-3 py-2.5 text-left font-medium whitespace-nowrap"
  const sum =
    "bg-[color-mix(in_oklab,#fe9a00_10%,var(--card))] md:sticky md:left-96 md:z-10"
  const total = `${sum} border-t px-3 text-center font-medium whitespace-nowrap tabular-nums`

  return (
    <div
      ref={scroller}
      className="relative overflow-x-auto rounded-xl bg-card ring-1 ring-foreground/10"
    >
      <table className="w-full border-separate border-spacing-0">
        <thead className="text-muted-foreground">
          <tr>
            <th className={cn(head, who)}>Людина</th>
            <th className={cn(head, what)}>
              {group === "label" ? "Напрям" : "Задача"}
            </th>
            <th className={cn(head, sum, "text-center")}>Разом</th>
            {columns.map((c) => (
              <th
                key={c.from}
                data-now={c.from <= today && today <= c.to ? "" : undefined}
                className={cn(
                  "px-2 py-2 text-center text-xs font-normal whitespace-nowrap",
                  c.from <= today &&
                    today <= c.to &&
                    "bg-muted/50 text-foreground"
                )}
              >
                {c.name}
                {c.sub && <span className="block">{c.sub}</span>}
              </th>
            ))}
          </tr>
        </thead>
        {people.map((list) => {
          const rows = rowsOf(list)
          return (
            <tbody key={list[0].email}>
              {rows.map((r, i) => (
                <tr key={r.key}>
                  {i === 0 && (
                    <th
                      rowSpan={rows.length + (rows.length > 1 ? 1 : 0)}
                      className={cn(
                        who,
                        "border-t px-3 py-3 text-left align-top font-medium whitespace-nowrap"
                      )}
                    >
                      <span className="flex items-center gap-2">
                        <AuthorAvatar entry={list[0]} />
                        <span className="truncate">{list[0].authorName}</span>
                      </span>
                    </th>
                  )}
                  <td className={cn(what, "h-11 border-t px-3")}>
                    <span className="flex min-w-36 items-center gap-2 max-md:max-w-60">
                      <Dot color={r.label?.color} />
                      {group === "label" ? (
                        <span className="truncate">
                          {r.label?.name ?? "Без напряму"}
                        </span>
                      ) : r.task ? (
                        <button
                          type="button"
                          title={r.title}
                          onClick={() => openTask(r.task!.id)}
                          className="truncate rounded-sm text-left underline-offset-3 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
                        >
                          {r.title}
                        </button>
                      ) : (
                        <span className="truncate" title={r.title}>
                          {r.title}
                        </span>
                      )}
                    </span>
                  </td>
                  <td className={total}>{spell(sumOf(r.own))}</td>
                  {cells(r.own)}
                </tr>
              ))}
              {rows.length > 1 && (
                <tr>
                  <td
                    className={cn(
                      what,
                      "h-11 border-t px-3 text-muted-foreground"
                    )}
                  >
                    Усього
                  </td>
                  <td className={total}>{spell(sumOf(list))}</td>
                  {cells(list, true)}
                </tr>
              )}
            </tbody>
          )
        })}
        {people.length > 1 && (
          <tfoot>
            <tr>
              <th className={cn(who, "border-t px-3 text-left font-medium")}>
                Разом
              </th>
              <td
                className={cn(what, "h-11 border-t px-3 text-muted-foreground")}
              >
                Уся команда
              </td>
              <td className={total}>{spell(sumOf(entries))}</td>
              {cells(entries, true)}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  )
}

/** Hours in the table; a click shows what they are made of. */
function Cell({ entries }: { entries: Entry[] }) {
  const { openTask, logTime } = usePlanner()
  const [open, setOpen] = React.useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            size="sm"
            variant="ghost"
            className="px-2 text-[#1a6fe8] tabular-nums dark:text-[#6aa8ff]"
          />
        }
      >
        {hoursMinutes(sumOf(entries) * 60_000)}
      </PopoverTrigger>
      <PopoverContent className="max-h-96 w-80 gap-4 overflow-y-auto p-3">
        {entries.map((e) => (
          <LogItem
            key={e.id}
            entry={e}
            onEdit={(entry) => {
              setOpen(false)
              logTime({ entry })
            }}
            onTask={(id) => {
              setOpen(false)
              openTask(id)
            }}
          />
        ))}
      </PopoverContent>
    </Popover>
  )
}

function Timeline({
  entries,
  onEdit,
  onTask,
}: {
  entries: Entry[]
  onEdit: (e: Entry) => void
  onTask: (id: string) => void
}) {
  const { today } = usePlanner()
  const days = [...Map.groupBy(entries, dayOf)].sort(([a], [b]) =>
    b.localeCompare(a)
  )
  return (
    <div className="flex flex-col gap-4">
      {days.map(([day, list]) => (
        <section
          key={day}
          className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10"
        >
          <h2 className="flex justify-between gap-3 bg-muted/50 px-4 py-2.5 font-medium">
            <span className="first-letter:uppercase">
              {day === today ? "Сьогодні" : longDate(day)}
            </span>
            <span className="tabular-nums">{spell(sumOf(list))}</span>
          </h2>
          {list.toReversed().map((e) => (
            <div key={e.id} className="border-t px-4 py-3">
              <LogItem entry={e} onEdit={onEdit} onTask={onTask} />
            </div>
          ))}
        </section>
      ))}
    </div>
  )
}
