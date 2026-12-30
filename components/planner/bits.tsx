"use client"

import { CheckIcon, ClockIcon, CopyIcon, MessageSquareIcon, SquareCheckIcon } from "lucide-react"
import * as React from "react"

import { usePlanner } from "@/components/planner/store"
import { Button } from "@/components/ui/button"
import { copy } from "@/lib/copy"
import { duration } from "@/lib/format"
import { STATUS, type Option, type Person, type Task } from "@/lib/types"
import { cn } from "@/lib/utils"
import { sumOf } from "@/lib/worklog"

export const cssColor = (c: string | undefined) => ({ "--c": c ?? "var(--muted-foreground)" }) as React.CSSProperties

export function Dot({ color, className }: { color: string | undefined; className?: string }) {
  return <span aria-hidden style={cssColor(color)} className={cn("size-2 shrink-0 rounded-full bg-(--c)", className)} />
}

type Face = Pick<Option, "name" | "color"> & Partial<Pick<Person, "image">>

/** Their Google photo, over the first letter of their name in case it does not load. */
export function PersonAvatar({ person, className }: { person: Face | undefined; className?: string }) {
  if (!person) return null
  return (
    <span
      title={person.name}
      style={cssColor(person.color)}
      className={cn(
        "relative inline-grid size-5 shrink-0 place-items-center overflow-hidden rounded-full bg-[color-mix(in_oklab,var(--c)_18%,var(--card))] text-[11px] leading-none font-medium text-[color-mix(in_oklab,var(--c)_58%,var(--foreground))]",
        className
      )}
    >
      {person.name.slice(0, 1).toUpperCase()}
      {person.image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={person.image}
          src={person.image}
          alt=""
          referrerPolicy="no-referrer"
          draggable={false}
          className="absolute inset-0 size-full object-cover"
          onError={(e) => (e.currentTarget.hidden = true)}
        />
      )}
    </span>
  )
}

/** Whoever wrote a comment; they may no longer be here. */
export function AuthorAvatar({ name }: { name: string }) {
  const { data } = usePlanner()
  return <PersonAvatar person={data.people.find((p) => p.name === name) ?? { name, color: "#737373" }} />
}

/** The circle in front of a task: one click finishes it. */
export function StatusButton({ task }: { task: Task }) {
  const { patch } = usePlanner()
  const fill = { todo: 0, doing: 50, review: 75, done: 100 }[task.status]
  return (
    <button
      type="button"
      aria-label={`${task.status === "done" ? "Повернути в роботу" : "Позначити готовою"}: ${task.title}`}
      onClick={() => patch(task.id, { status: task.status === "done" ? "todo" : "done" })}
      style={{
        ...cssColor(STATUS[task.status].color),
        background: `conic-gradient(var(--c) ${fill}%, transparent 0)`,
      }}
      className="relative grid size-[18px] shrink-0 place-items-center rounded-full border-[1.5px] border-(--c) text-background outline-none after:absolute after:-inset-3 hover:ring-3 hover:ring-ring/25 focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {task.status === "done" && <CheckIcon className="size-3" strokeWidth={3.5} />}
    </button>
  )
}

export function Counters({ task }: { task: Task }) {
  const { data } = usePlanner()
  const spent = sumOf(data.entries.filter((e) => e.taskId === task.id))
  return (
    <>
      {spent > 0 && (
        <span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums" title="Витрачено часу">
          <ClockIcon className="size-3.5" />
          {duration(spent * 60_000)}
          {task.hours !== null && ` з ${duration(task.hours * 3600_000)}`}
        </span>
      )}
      {task.checks.length > 0 && (
        <span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums" title="Чекліст">
          <SquareCheckIcon className="size-3.5" />
          {task.checks.filter((c) => c.done).length}/{task.checks.length}
        </span>
      )}
      {task.comments > 0 && (
        <span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums" title="Коментарі">
          <MessageSquareIcon className="size-3.5" />
          {task.comments}
        </span>
      )}
    </>
  )
}

export function Linked({ text }: { text: string }) {
  return text.split(/(https?:\/\/[^\s)\]»]+)/g).map((part, i) =>
    i % 2 ? (
      <a key={i} href={part} target="_blank" rel="noreferrer" className="break-all underline underline-offset-3">
        {part}
      </a>
    ) : (
      part
    )
  )
}

const isTemplate = (s: string) => {
  const latin = s.match(/[a-z]/gi)?.length ?? 0
  const cyrillic = s.match(/[а-яіїєґ]/gi)?.length ?? 0
  return latin >= 40 && latin > cyrillic * 2
}

/** Plain text where links open and ready-made English messages get a copy button. */
export function RichText({ text }: { text: string }) {
  return text.split(/«([^»]+)»/g).map((part, i, all) => {
    if (i % 2 === 0) {
      // the full stop that closed a quoted message would hang alone under its box
      const afterBox = i > 0 && isTemplate(all[i - 1])
      return <Linked key={i} text={afterBox ? part.replace(/^[.,;]\s*/, "") : part} />
    }
    if (!isTemplate(part)) return <React.Fragment key={i}>«<Linked text={part} />»</React.Fragment>
    return (
      <span key={i} className="my-2 flex flex-col items-start gap-2 rounded-lg border p-3">
        <span className="whitespace-pre-wrap">{part}</span>
        <Button
          size="xs"
          variant="outline"
          onClick={(e) => void copy(part, e.currentTarget)}
        >
          <CopyIcon />
          Копіювати
        </Button>
      </span>
    )
  })
}
