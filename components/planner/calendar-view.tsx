"use client"

import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from "lucide-react"
import * as React from "react"

import { cssColor } from "@/components/planner/bits"
import { byDate, usePlanner } from "@/components/planner/store"
import { dragProps, useDrop } from "@/components/planner/use-drop"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { daysName, isOn, moveTo } from "@/lib/days"
import { addDays, daysBetween, fromIso, longDate, monday, monthName, toIso, WEEKDAYS } from "@/lib/format"
import type { Task } from "@/lib/types"
import { cn } from "@/lib/utils"

export function CalendarView() {
  const { data, shown, today } = usePlanner()
  const [month, setMonth] = React.useState(today.slice(0, 7))
  const [day, setDay] = React.useState<string | null>(null)

  const first = `${month}-01`
  const move = (n: number) => {
    const d = fromIso(first)
    d.setMonth(d.getMonth() + n)
    setMonth(toIso(d).slice(0, 7))
  }
  const start = monday(first)
  const days: string[] = []
  for (let d = start; days.length < 42 && !(days.length % 7 === 0 && d.slice(0, 7) > month); d = addDays(d, 1)) days.push(d)

  const weeks = Array.from({ length: days.length / 7 }, (_, i) => days.slice(i * 7, i * 7 + 7))

  const tasks = [...shown].sort(byDate)
  // The phone's list names a long task where it starts and again under today.
  const listed = days
    .filter((d) => d.startsWith(month))
    .map((d) => ({
      day: d,
      tasks: tasks.filter((t) => t.date === d || ((d === today || d === first) && isOn(t, d))),
    }))
    .filter((d) => d.tasks.length > 0)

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
        {weeks.map((week) => (
          <Week key={week[0]} days={week} month={month} tasks={tasks} onOpen={setDay} />
        ))}
      </div>

      <div className="md:hidden">
        {listed.map(({ day: d, tasks }) => (
          <div key={d} className="flex flex-col gap-2 border-t px-4 py-3">
            <h3 className="font-medium">
              {d === today && "Сьогодні, "}
              {longDate(d)}
            </h3>
            {tasks.map((t) => (
              <Chip key={t.id} task={t} large />
            ))}
          </div>
        ))}
        {listed.length === 0 && <p className="border-t px-4 py-6 text-muted-foreground">У цьому місяці задач немає.</p>}
      </div>

      <div className="flex flex-wrap gap-4 border-t px-4 py-3 text-xs text-muted-foreground">
        {data.people.map((p) => (
          <span key={p.id} className="inline-flex items-center gap-1.5">
            <span style={cssColor(p.color)} className="size-3 rounded-sm bg-[color-mix(in_oklab,var(--c)_28%,var(--card))]" />
            {p.name}
          </span>
        ))}
      </div>

      <DayDialog day={day} tasks={day ? tasks.filter((t) => isOn(t, day)) : []} onClose={() => setDay(null)} />
    </section>
  )
}

/** How many tasks fit in a day before the rest are counted. */
const ROOM = 3

type Bar = { task: Task; from: number; to: number; lane: number }

/** Tasks of several days, as bars across one week. Bars that share a day get different lanes. */
function barsOf(tasks: Task[], days: string[]) {
  const ends = Array<number>(ROOM).fill(-1)
  const bars: Bar[] = []
  for (const task of tasks) {
    const { date, endDate } = task
    if (!date || !endDate || date > days[6] || endDate < days[0]) continue
    const to = Math.min(6, daysBetween(days[0], endDate))
    // it starts where there is room, which on crowded days is later than its first day
    for (let from = Math.max(0, daysBetween(days[0], date)); from <= to; from++) {
      const lane = ends.findIndex((end) => end < from)
      if (lane < 0) continue
      ends[lane] = to
      bars.push({ task, from, to, lane })
      break
    }
  }
  return bars
}

function Week({
  days,
  month,
  tasks,
  onOpen,
}: {
  days: string[]
  month: string
  tasks: Task[]
  onOpen: (day: string) => void
}) {
  const { data, today, patch } = usePlanner()
  const [hovered, setHovered] = React.useState("")
  const dayAt = (e: React.MouseEvent) => {
    const box = e.currentTarget.getBoundingClientRect()
    return days[Math.min(6, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * 7)))]
  }
  const drop = useDrop((id, e, heldDay) => {
    const task = data.tasks.find((t) => t.id === id)
    const date = addDays(dayAt(e), -heldDay)
    if (task && date !== task.date) void patch(id, moveTo(task, date))
  })

  const bars = barsOf(tasks, days)
  const lanes = Math.max(0, ...bars.map((b) => b.lane + 1))

  return (
    <div
      {...drop.props}
      onDragOver={(e) => {
        drop.props.onDragOver?.(e)
        setHovered(dayAt(e))
      }}
      onClick={(e) => !(e.target as Element).closest("button, [role=button]") && onOpen(dayAt(e))}
      className="grid min-h-30 cursor-pointer grid-cols-7 gap-y-1"
      // the day's number, the bars, then whatever else the days hold
      style={{ gridTemplateRows: `30px ${"auto ".repeat(lanes)}1fr` }}
    >
      {days.map((d, i) => {
        const here = bars.filter((b) => b.from <= i && i <= b.to)
        const single = tasks.filter((t) => t.date === d && !t.endDate)
        const rest = tasks.filter((t) => isOn(t, d)).length - here.length
        const room = ROOM - here.length
        const shown = rest > room ? single.slice(0, Math.max(0, room - 1)) : single
        const column = i + 1
        return (
          <React.Fragment key={d}>
            <div
              style={{ gridColumn: column, gridRow: "1 / -1" }}
              className={cn(
                "border-t p-1.5 hover:bg-muted/50",
                i < 6 && "border-r",
                drop.over && hovered === d && "bg-muted"
              )}
            >
              <button
                type="button"
                onClick={() => onOpen(d)}
                aria-label={longDate(d)}
                className={cn(
                  "grid size-6 place-items-center rounded-md text-xs font-medium tabular-nums outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                  !d.startsWith(month) && "text-muted-foreground/70",
                  d === today && "bg-primary text-primary-foreground"
                )}
              >
                {fromIso(d).getDate()}
              </button>
            </div>
            {here
              .filter((b) => b.from === i)
              .map((b) => (
                <Chip key={b.task.id} task={b.task} bar={{ ...b, days }} />
              ))}
            <div
              style={{ gridColumn: column, gridRow: `${2 + Math.max(0, ...here.map((b) => b.lane + 1))} / -1` }}
              className="pointer-events-none z-1 flex min-w-0 flex-col gap-1 px-1.5 pb-1.5 *:pointer-events-auto"
            >
              {shown.map((t) => (
                <Chip key={t.id} task={t} />
              ))}
              {rest > shown.length && (
                <button
                  type="button"
                  onClick={() => onOpen(d)}
                  className="px-1.5 text-left text-xs font-medium text-muted-foreground"
                >
                  ще {rest - shown.length}
                </button>
              )}
            </div>
          </React.Fragment>
        )
      })}
    </div>
  )
}

// Not a <button>: Firefox does not drag those.
function Chip({ task: t, large, bar }: { task: Task; large?: boolean; bar?: Bar & { days: string[] } }) {
  const { data, openTask } = usePlanner()
  const color = cssColor(t.status === "done" ? undefined : data.people.find((p) => p.id === t.personId)?.color)
  const held = (e: React.DragEvent<HTMLElement>) => {
    if (!bar) return 0
    const box = e.currentTarget.getBoundingClientRect()
    const n = bar.to - bar.from + 1
    const at = Math.min(n - 1, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * n)))
    return daysBetween(t.date!, bar.days[bar.from + at])
  }
  return (
    <div
      role="button"
      tabIndex={0}
      {...dragProps(t.id, held)}
      onClick={() => openTask(t.id)}
      onKeyDown={(e) => {
        if (e.key !== "Enter" && e.key !== " ") return
        e.preventDefault()
        e.currentTarget.click()
      }}
      style={bar ? { ...color, gridColumn: `${bar.from + 1} / ${bar.to + 2}`, gridRow: bar.lane + 2 } : color}
      className={cn(
        "cursor-pointer rounded-sm bg-[color-mix(in_oklab,var(--c)_14%,var(--card))] px-1.5 py-0.5 text-left text-xs font-medium text-[color-mix(in_oklab,var(--c)_62%,var(--foreground))] outline-none hover:bg-[color-mix(in_oklab,var(--c)_22%,var(--card))] focus-visible:ring-3 focus-visible:ring-ring/50",
        large && "rounded-md px-2.5 py-2 text-sm",
        t.status === "done" && "bg-muted text-muted-foreground line-through hover:bg-border",
        bar && "z-1 min-w-0",
        // round where the task starts and ends, cut where it goes on
        bar && (t.date! < bar.days[bar.from] ? "rounded-l-none" : "ml-1.5"),
        bar && (t.endDate! > bar.days[6] ? "rounded-r-none" : "mr-1.5")
      )}
    >
      <span className={bar ? "block truncate" : "line-clamp-2 wrap-anywhere"}>{t.title}</span>
      {large && t.endDate && <span className="block text-xs font-normal opacity-80">{daysName(t)}</span>}
    </div>
  )
}

function DayDialog({ day, tasks, onClose }: { day: string | null; tasks: Task[]; onClose: () => void }) {
  const { newTask } = usePlanner()
  return (
    <Dialog open={!!day} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{day && longDate(day)}</DialogTitle>
        </DialogHeader>
        <div className="flex flex-col gap-2" onClick={(e) => (e.target as Element).closest("button, [role=button]") && onClose()}>
          {tasks.map((t) => (
            <Chip key={t.id} task={t} large />
          ))}
          {tasks.length === 0 && <p className="text-muted-foreground">Задач немає.</p>}
          <Button variant="outline" onClick={() => newTask({ date: day })}>
            <PlusIcon />
            Додати задачу
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
