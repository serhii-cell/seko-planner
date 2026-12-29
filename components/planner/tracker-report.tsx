"use client"

import * as React from "react"

import { cssColor, Dot } from "@/components/planner/bits"
import { usePlanner } from "@/components/planner/store"
import { length, useEntryName } from "@/components/planner/timer"
import { dayOf } from "@/components/planner/tracker"
import { useNow } from "@/components/planner/use-now"
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import {
  addDays,
  duration,
  hoursMinutes,
  longDate,
  WEEKDAYS,
} from "@/lib/format"
import type { Entry } from "@/lib/types"
import { cn } from "@/lib/utils"

const card = "rounded-xl bg-card p-4 ring-1 ring-foreground/10 md:p-5"

export function TrackerReport({
  week,
  entries,
}: {
  week: string
  entries: Entry[]
}) {
  const { data, openTask } = usePlanner()
  const now = useNow()
  const name = useEntryName()
  const sum = (list: Entry[]) => list.reduce((ms, e) => ms + length(e, now), 0)
  const total = sum(entries)
  if (!total)
    return (
      <p className="rounded-xl py-16 text-center text-muted-foreground ring-1 ring-foreground/10">
        За цей тиждень ще немає записів
      </p>
    )

  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i)).map(
    (day) => ({
      day,
      ms: sum(entries.filter((e) => dayOf(e) === day)),
    })
  )
  const most = Math.max(...days.map((d) => d.ms))
  const groups = (key: (e: Entry) => string) =>
    [...Map.groupBy(entries, key)]
      .map(([id, list]) => ({ id, ms: sum(list), entry: list[0] }))
      .sort((a, b) => b.ms - a.ms)

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className={cn(card, "lg:col-span-2")}>
        <h2 className="font-medium">По днях</h2>
        <TooltipProvider>
          <div className="mt-4 grid h-48 grid-cols-7 gap-2 border-b">
            {days.map(({ day, ms }) => (
              <Tooltip key={day}>
                <TooltipTrigger
                  render={
                    <div
                      tabIndex={0}
                      className="group/bar flex h-full flex-col items-center justify-end gap-1.5 rounded-t outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                    />
                  }
                >
                  {ms > 0 && (
                    <span className="text-xs tabular-nums">
                      {hoursMinutes(ms)}
                    </span>
                  )}
                  <span
                    className="w-full max-w-10 rounded-t bg-primary transition-opacity group-hover/bar:opacity-80"
                    style={{ height: `${(ms / most) * 82}%` }}
                  />
                </TooltipTrigger>
                <TooltipContent>
                  {longDate(day)}: {duration(ms)}
                </TooltipContent>
              </Tooltip>
            ))}
          </div>
        </TooltipProvider>
        <div
          aria-hidden
          className="mt-2 grid grid-cols-7 gap-2 text-center text-xs text-muted-foreground"
        >
          {WEEKDAYS.map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
      </section>

      <section className={card}>
        <h2 className="mb-3 font-medium">По напрямах</h2>
        <ul className="flex flex-col gap-3.5">
          {groups((e) => e.labelId ?? "").map(({ id, ms }) => {
            const label = data.labels.find((l) => l.id === id)
            return (
              <li key={id} className="flex flex-col gap-1.5">
                <span className="flex items-center gap-2">
                  <Dot color={label?.color} />
                  <span className="min-w-0 flex-1 truncate">
                    {label?.name ?? "Без напряму"}
                  </span>
                  <span className="font-medium tabular-nums">
                    {duration(ms)}
                  </span>
                  <span className="w-10 text-right text-muted-foreground tabular-nums">
                    {Math.round((ms / total) * 100)}%
                  </span>
                </span>
                <span
                  aria-hidden
                  className="h-1.5 rounded-full bg-muted"
                  style={cssColor(label?.color)}
                >
                  <span
                    className="block h-full rounded-full bg-(--c)"
                    style={{ width: `${(ms / total) * 100}%` }}
                  />
                </span>
              </li>
            )
          })}
        </ul>
      </section>

      <section className={card}>
        <h2 className="mb-1 font-medium">По задачах</h2>
        <ul>
          {groups((e) => e.taskId ?? `text:${e.title}`).map(
            ({ id, ms, entry }) => {
              const task = data.tasks.find((t) => t.id === entry.taskId)
              return (
                <li
                  key={id}
                  className="flex items-center gap-3 border-b py-2.5 last:border-0 last:pb-0"
                >
                  {task ? (
                    <button
                      type="button"
                      onClick={() => openTask(task.id)}
                      className="min-w-0 flex-1 truncate rounded-sm text-left underline-offset-3 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                      {task.title}
                    </button>
                  ) : (
                    <span className="min-w-0 flex-1 truncate">
                      {name(entry) || "Без назви"}
                    </span>
                  )}
                  <span className="shrink-0 tabular-nums">
                    <span className="font-medium">{duration(ms)}</span>
                    {task?.hours != null && (
                      <span className="text-muted-foreground">
                        {" "}
                        з {task.hours} год
                      </span>
                    )}
                  </span>
                </li>
              )
            }
          )}
        </ul>
      </section>
    </div>
  )
}
