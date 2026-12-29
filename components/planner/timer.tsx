"use client"

import { PlayIcon, SquareIcon } from "lucide-react"
import * as React from "react"

import { usePlanner } from "@/components/planner/store"
import { useNow } from "@/components/planner/use-now"
import { Button } from "@/components/ui/button"
import { clock, duration } from "@/lib/format"
import type { Entry, Task } from "@/lib/types"
import { cn } from "@/lib/utils"

/** How long an entry lasted, or has lasted so far. */
export const length = (e: Entry, now: number) =>
  (e.end ? Date.parse(e.end) : Math.max(now, Date.parse(e.start))) -
  Date.parse(e.start)

export function useEntryName() {
  const { data } = usePlanner()
  return (e: Entry) =>
    data.tasks.find((t) => t.id === e.taskId)?.title ?? e.title
}

export function Clock({
  entry,
  className,
}: {
  entry: Entry
  className?: string
}) {
  const now = useNow()
  return (
    <span className={cn("tabular-nums", className)}>
      {clock(now ? length(entry, now) : 0)}
    </span>
  )
}

/** Time spent on a task, "1 год 20 хв". */
export function Spent({ task }: { task: Task }) {
  const { data } = usePlanner()
  const now = useNow()
  const entries = data.entries.filter((e) => e.taskId === task.id)
  return duration(
    entries.reduce((sum, e) => sum + (now || e.end ? length(e, now) : 0), 0)
  )
}

/** Start or stop the timer on a task. */
export function TaskTimerButton({
  task,
  className,
}: {
  task: Task
  className?: string
}) {
  const { running, startTimer, stopTimer } = usePlanner()
  const on = running?.taskId === task.id
  return (
    <Button
      size="icon-sm"
      variant={on ? "destructive" : "ghost"}
      aria-label={`${on ? "Зупинити" : "Почати"} таймер: ${task.title}`}
      title={on ? "Зупинити таймер" : "Почати таймер"}
      className={cn(!on && "text-muted-foreground", !on && className)}
      onClick={() =>
        on
          ? stopTimer()
          : startTimer({
              title: task.title,
              taskId: task.id,
              labelId: task.labelId,
            })
      }
    >
      {on ? (
        <SquareIcon className="fill-current" />
      ) : (
        <PlayIcon className="fill-current" />
      )}
    </Button>
  )
}

/** Shown above the tasks while something is being tracked. */
export function RunningPill() {
  const { running, stopTimer, goTo } = usePlanner()
  const name = useEntryName()
  if (!running) return null
  return (
    <div className="ml-auto flex min-w-0 items-center gap-1 rounded-full py-1 pr-1 pl-3 ring-1 ring-foreground/10">
      <button
        type="button"
        onClick={() => goTo("tracker")}
        className="flex min-w-0 items-center gap-2 rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <span
          aria-hidden
          className="size-2 shrink-0 animate-pulse rounded-full bg-destructive"
        />
        <span className="max-w-60 truncate text-muted-foreground max-sm:hidden">
          {name(running) || "Без назви"}
        </span>
        <Clock entry={running} className="font-medium" />
      </button>
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label="Зупинити таймер"
        className="rounded-full text-destructive"
        onClick={stopTimer}
      >
        <SquareIcon className="fill-current" />
      </Button>
    </div>
  )
}
