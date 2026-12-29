"use client"

import { ChevronRightIcon, PlusIcon } from "lucide-react"
import * as React from "react"

import {
  Counters,
  Dot,
  PersonAvatar,
  StatusButton,
} from "@/components/planner/bits"
import { PriorityTag, StatusSelect } from "@/components/planner/fields"
import { TaskTimerButton } from "@/components/planner/timer"
import { byDate, isLate, usePlanner } from "@/components/planner/store"
import { Badge } from "@/components/ui/badge"
import { daysName, lastDay } from "@/lib/days"
import { addDays, monday, weekRange } from "@/lib/format"
import { STATUS, type Task } from "@/lib/types"
import { cn } from "@/lib/utils"

const COLUMNS =
  "grid grid-cols-[18px_minmax(0,1fr)] items-center gap-3 px-4 md:grid-cols-[18px_minmax(0,1fr)_112px_100px_152px] xl:grid-cols-[18px_minmax(0,1fr)_112px_100px_108px_152px]"
const NO_DATE = "none"

export function ListView() {
  const { data, today } = usePlanner()
  const [folds, setFolds] = React.useState<Record<string, boolean>>({})
  const thisWeek = monday(today)

  const groups = new Map<string, Task[]>(
    data.weeks.map((w) => [w.startsOn, []])
  )
  groups.set(thisWeek, [])
  for (const t of [...data.tasks].sort(byDate)) {
    const key = t.date ? monday(nearest(t, today)) : NO_DATE
    groups.set(key, [...(groups.get(key) ?? []), t])
  }

  return (
    <div className="flex flex-col gap-4">
      {[...groups.keys()].sort().map((key) => {
        const tasks = groups.get(key)!
        const n = data.weeks.findIndex((w) => w.startsOn === key)
        const soon = key === thisWeek || key === addDays(thisWeek, 7)
        const unfinished =
          key < thisWeek && tasks.some((t) => t.status !== "done")
        const open = folds[key] ?? (soon || unfinished || key === NO_DATE)
        return (
          <Group
            key={key}
            weekStart={key === NO_DATE ? null : key}
            title={
              key === NO_DATE
                ? "Без дати"
                : n < 0
                  ? weekRange(key)
                  : `Тиждень ${n + 1}`
            }
            range={n < 0 ? "" : weekRange(key)}
            note={data.weeks[n]?.title}
            now={key === thisWeek}
            tasks={tasks}
            open={open}
            onToggle={() => setFolds({ ...folds, [key]: !open })}
          />
        )
      })}
    </div>
  )
}

/** The day of a task that is closest to today: a long task stays in sight. */
function nearest(t: Task, today: string) {
  const [first, last] = [t.date!, lastDay(t)!]
  return today < first ? first : today > last ? last : today
}

function Group({
  weekStart,
  title,
  range,
  note,
  now,
  tasks,
  open,
  onToggle,
}: {
  weekStart: string | null
  title: string
  range: string
  note: string | undefined
  now: boolean
  tasks: Task[]
  open: boolean
  onToggle: () => void
}) {
  const done = tasks.filter((t) => t.status === "done").length
  return (
    <section className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
      >
        <ChevronRightIcon
          className={cn(
            "size-4 shrink-0 text-muted-foreground transition-transform",
            open && "rotate-90"
          )}
        />
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 font-medium">
            {title}
            {range && (
              <span className="font-normal text-muted-foreground">{range}</span>
            )}
            {now && <Badge variant="secondary">зараз</Badge>}
          </span>
          {note && (
            <span className="block text-muted-foreground md:truncate">
              {note}
            </span>
          )}
        </span>
        <span className="flex shrink-0 items-center gap-2.5 text-xs text-muted-foreground tabular-nums">
          {done}/{tasks.length}
          <span className="hidden h-1 w-18 overflow-hidden rounded-full bg-muted md:block">
            <span
              className="block h-full rounded-full bg-primary transition-[width]"
              style={{
                width: `${tasks.length ? (done / tasks.length) * 100 : 0}%`,
              }}
            />
          </span>
        </span>
      </button>
      {open && (
        <>
          {tasks.length > 0 && (
            <div
              aria-hidden
              className={cn(
                COLUMNS,
                "h-10 border-t bg-muted/50 font-medium max-md:hidden"
              )}
            >
              <span />
              <span>Назва</span>
              <span>Виконавець</span>
              <span>Дата</span>
              <span className="max-xl:hidden">Пріоритет</span>
              <span>Статус</span>
            </div>
          )}
          {tasks.map((t) => (
            <Row key={t.id} task={t} />
          ))}
          <AddRow weekStart={weekStart} />
        </>
      )}
    </section>
  )
}

function Row({ task: t }: { task: Task }) {
  const { data, today, patch, openTask } = usePlanner()
  const person = data.people.find((p) => p.id === t.personId)
  const label = data.labels.find((l) => l.id === t.labelId)
  const late = isLate(t, today)
  const date = daysName(t, today) || "—"
  return (
    <div
      className={cn(COLUMNS, "group/row min-h-14 border-t hover:bg-muted/50")}
    >
      <StatusButton task={t} />
      <div className="flex min-w-0 items-center gap-2">
        <button
          type="button"
          onClick={() => openTask(t.id)}
          className="flex min-w-0 flex-1 flex-col items-start gap-0.5 rounded-md py-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <span
            className={cn(
              "font-medium",
              t.status === "done" && "text-muted-foreground line-through"
            )}
          >
            {t.title}
          </span>
          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
            {label && (
              <span className="inline-flex items-center gap-1.5">
                <Dot color={label.color} />
                {label.name}
              </span>
            )}
            <Counters task={t} />
            <PersonAvatar person={person} className="md:hidden" />
            {t.date && (
              <span className={cn("md:hidden", late && "text-destructive")}>
                {date}
              </span>
            )}
            {(t.status === "doing" || t.status === "review") && (
              <span className="inline-flex items-center gap-1.5 md:hidden">
                <Dot color={STATUS[t.status].color} />
                {STATUS[t.status].name}
              </span>
            )}
          </span>
        </button>
        <TaskTimerButton
          task={t}
          className="focus-visible:opacity-100 max-md:hidden pointer-fine:opacity-0 pointer-fine:group-hover/row:opacity-100"
        />
      </div>
      <span className="flex min-w-0 items-center gap-2 max-md:hidden">
        <PersonAvatar person={person} />
        <span className="truncate">{person?.name ?? "—"}</span>
      </span>
      <span
        className={cn(
          "tabular-nums max-md:hidden",
          late && "text-destructive"
        )}
      >
        {date}
      </span>
      <span className="max-xl:hidden">
        <PriorityTag value={t.priority} />
      </span>
      <span className="max-md:hidden">
        <StatusSelect
          value={t.status}
          onChange={(status) => patch(t.id, { status })}
        />
      </span>
    </div>
  )
}

function AddRow({ weekStart }: { weekStart: string | null }) {
  const { data, today, create } = usePlanner()
  const [title, setTitle] = React.useState<string | null>(null)
  const date = weekStart && monday(today) === weekStart ? today : weekStart

  if (title === null)
    return (
      <button
        type="button"
        onClick={() => setTitle("")}
        className="flex h-11 w-full items-center gap-3 border-t px-4 text-muted-foreground outline-none hover:bg-muted/50 hover:text-foreground focus-visible:bg-muted/50"
      >
        <PlusIcon className="mx-px size-4" />
        Додати задачу
      </button>
    )
  return (
    <form
      className="flex h-11 items-center gap-3 border-t px-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (!title.trim()) return
        create({
          title: title.trim(),
          status: "todo",
          priority: "should",
          date,
          endDate: null,
          personId: data.people[0]?.id ?? null,
          labelId: null,
        })
        setTitle("")
      }}
    >
      <PlusIcon className="mx-px size-4 text-muted-foreground" />
      <input
        autoFocus
        value={title}
        maxLength={300}
        placeholder="Назва задачі, потім Enter"
        aria-label="Назва задачі"
        className="min-w-0 flex-1 bg-transparent font-medium outline-none placeholder:font-normal placeholder:text-muted-foreground"
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => e.key === "Escape" && setTitle(null)}
        onBlur={() => !title.trim() && setTitle(null)}
      />
    </form>
  )
}
