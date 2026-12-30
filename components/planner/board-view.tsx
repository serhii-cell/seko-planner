"use client"

import { PlusIcon } from "lucide-react"

import { Counters, Dot, PersonAvatar } from "@/components/planner/bits"
import { byDate, isLate, usePlanner } from "@/components/planner/store"
import { dragProps, useDrop } from "@/components/planner/use-drop"
import { Button } from "@/components/ui/button"
import { daysName } from "@/lib/days"
import { STATUS, STATUSES, type Status, type Task } from "@/lib/types"
import { cn } from "@/lib/utils"

export function BoardView() {
  return (
    <div className="-mx-4 flex snap-x scroll-px-4 items-start gap-3 overflow-x-auto px-4 pb-2 md:-mx-px md:grid md:h-full md:grid-cols-[repeat(4,minmax(168px,1fr))] md:grid-rows-[minmax(0,1fr)] md:items-stretch md:px-px xl:gap-4">
      {STATUSES.map((s) => (
        <Column key={s} status={s} />
      ))}
    </div>
  )
}

function Column({ status }: { status: Status }) {
  const { data, patch, newTask } = usePlanner()
  const drop = useDrop((id) => patch(id, { status }))
  const tasks = data.tasks.filter((t) => t.status === status).sort(byDate)
  return (
    <section
      {...drop.props}
      aria-label={STATUS[status].name}
      className={cn(
        "flex min-w-0 flex-col rounded-xl bg-muted max-md:w-[84vw] max-md:shrink-0 max-md:snap-start",
        drop.over && "ring-2 ring-ring ring-inset"
      )}
    >
      <div className="flex items-center gap-2 px-3.5 pt-3 pb-2 font-medium">
        <Dot color={STATUS[status].color} />
        {STATUS[status].name}
        <span className="ml-auto text-xs font-normal text-muted-foreground tabular-nums">{tasks.length}</span>
      </div>
      <div className="flex min-h-14 flex-col gap-2 overflow-y-auto p-2 pt-1">
        {tasks.map((t) => (
          <Card key={t.id} task={t} />
        ))}
      </div>
      <Button
        variant="ghost"
        className="mx-2 mb-2 justify-start text-muted-foreground hover:bg-border"
        onClick={() => newTask({ status })}
      >
        <PlusIcon />
        Додати
      </Button>
    </section>
  )
}

function Card({ task: t }: { task: Task }) {
  const { data, today, openTask } = usePlanner()
  return (
    <div
      {...dragProps(t.id)}
      role="button"
      tabIndex={0}
      onClick={() => openTask(t.id)}
      onKeyDown={(e) => e.key === "Enter" && openTask(t.id)}
      className="flex cursor-pointer flex-col gap-2 rounded-lg bg-card p-3 ring-1 ring-foreground/10 outline-none hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <span className={cn("font-medium", t.status === "done" && "text-muted-foreground line-through")}>{t.title}</span>
      <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs whitespace-nowrap text-muted-foreground">
        {t.date && <span className={cn(isLate(t, today) && "text-destructive")}>{daysName(t, today)}</span>}
        <Counters task={t} />
        <PersonAvatar person={data.people.find((p) => p.id === t.personId)} className="ml-auto" />
      </span>
    </div>
  )
}
