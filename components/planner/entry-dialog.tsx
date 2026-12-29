"use client"

import { ListTodoIcon, Trash2Icon } from "lucide-react"
import * as React from "react"

import { Dot } from "@/components/planner/bits"
import { DateField, Field, OptionField } from "@/components/planner/fields"
import { byDate, usePlanner } from "@/components/planner/store"
import { Clock, useEntryName } from "@/components/planner/timer"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { duration, fromIso, timeOfDay, toIso } from "@/lib/format"
import type { Entry } from "@/lib/types"
import { cn } from "@/lib/utils"

export type EntryDraft = Pick<Entry, "title" | "taskId" | "labelId">

/** Free text that offers the tasks from the plan while you type. */
export function TaskInput({
  value,
  onCommit,
  onEnter,
  placeholder,
  className,
  bordered = false,
}: {
  value: string
  onCommit: (p: Partial<EntryDraft>) => void
  onEnter?: (p: Partial<EntryDraft>) => void
  placeholder: string
  className?: string
  bordered?: boolean
}) {
  const { data } = usePlanner()
  const [text, setText] = React.useState(value)
  const [last, setLast] = React.useState(value)
  const [open, setOpen] = React.useState(false)
  const [at, setAt] = React.useState(-1)
  const listId = React.useId()
  if (value !== last) {
    setLast(value)
    setText(value)
  }

  const q = text.trim().toLowerCase()
  const tasks = data.tasks
    .filter(
      (t) =>
        t.status !== "done" &&
        (q === value.trim().toLowerCase() || t.title.toLowerCase().includes(q))
    )
    .sort(
      (a, b) =>
        Number(b.status === "doing") - Number(a.status === "doing") ||
        byDate(a, b)
    )
    .slice(0, 6)
  const pick = (t: (typeof tasks)[number]) => {
    const p = { title: t.title, taskId: t.id, labelId: t.labelId }
    setText(t.title)
    setOpen(false)
    onCommit(p)
    return p
  }
  const commit = () => {
    const title = text.trim()
    if (title === value) return {}
    const p = { title, taskId: null }
    onCommit(p)
    return p
  }

  return (
    <div // on a phone the list hangs under the whole timer bar, so it never covers the start button
      className={cn(
        "min-w-0",
        bordered ? "relative" : "md:relative",
        className
      )}
    >
      <Input
        value={text}
        maxLength={300}
        placeholder={placeholder}
        aria-label={placeholder}
        role="combobox"
        aria-expanded={open && tasks.length > 0}
        aria-controls={listId}
        autoComplete="off"
        className={cn(
          !bordered &&
            "border-transparent shadow-none md:text-base dark:bg-transparent"
        )}
        // in a window the list would cover the other fields
        onFocus={() => !bordered && setOpen(true)}
        onClick={() => setOpen(true)}
        onChange={(e) => {
          setText(e.target.value)
          setOpen(true)
          setAt(-1)
        }}
        onBlur={() => {
          setOpen(false)
          setAt(-1)
          commit()
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (e.key === "Escape" && open) {
            e.stopPropagation()
            setOpen(false)
          } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault()
            setOpen(true)
            const step = e.key === "ArrowDown" ? 1 : -1
            setAt((i) => Math.max(-1, Math.min(tasks.length - 1, i + step)))
          } else if (e.key === "Enter") {
            e.preventDefault()
            const p = open && tasks[at] ? pick(tasks[at]) : commit()
            setOpen(false)
            onEnter?.(p)
          }
        }}
      />
      {open && tasks.length > 0 && (
        <div
          id={listId}
          role="listbox"
          className="absolute inset-x-0 top-full z-30 mt-1 rounded-lg bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10"
        >
          <p className="px-1.5 py-1 text-xs text-muted-foreground">
            Твої задачі
          </p>
          {tasks.map((t, i) => (
            <button
              key={t.id}
              type="button"
              role="option"
              aria-selected={i === at}
              tabIndex={-1}
              // keeps the cursor in the field, so leaving it doesn't save half a word
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(t)}
              className="flex h-8 w-full items-center gap-2 rounded-md px-1.5 text-left hover:bg-accent aria-selected:bg-accent"
            >
              <ListTodoIcon className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 truncate">{t.title}</span>
              <Dot
                color={data.labels.find((l) => l.id === t.labelId)?.color}
                className={cn(!t.labelId && "hidden")}
              />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function EntryDialog({
  entry,
  onClose,
}: {
  entry: Entry | null
  onClose: () => void
}) {
  return (
    <Dialog open={!!entry} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Запис часу</DialogTitle>
        </DialogHeader>
        {entry && <Form key={entry.id} entry={entry} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}

const moment = (day: string, time: string) => {
  const [h, m] = time.split(":").map(Number)
  const d = fromIso(day)
  d.setHours(h, m)
  return d
}

function Form({ entry, onClose }: { entry: Entry; onClose: () => void }) {
  const { data, saveEntry, editEntry, removeEntry } = usePlanner()
  const name = useEntryName()
  const was = {
    day: toIso(new Date(entry.start)),
    from: timeOfDay(new Date(entry.start)),
    to: entry.end ? timeOfDay(new Date(entry.end)) : "",
  }
  const [what, setWhat] = React.useState<EntryDraft>({
    title: name(entry),
    taskId: entry.taskId,
    labelId: entry.labelId,
  })
  const [when, setWhen] = React.useState(was)
  const same =
    when.day === was.day && when.from === was.from && when.to === was.to
  const isNew = !data.entries.some((e) => e.id === entry.id)

  let start: Date | null = null
  let end: Date | null = null
  if (same) {
    start = new Date(entry.start)
    end = entry.end ? new Date(entry.end) : null
  } else if (when.from && (when.to || !entry.end)) {
    start = moment(when.day, when.from)
    if (entry.end) {
      end = moment(when.day, when.to)
      // ended after midnight
      if (end < start) end.setDate(end.getDate() + 1)
    }
  }
  const [now] = React.useState(() => Date.now())
  const ok =
    !!start &&
    (entry.end ? !!end && end > start : start.getTime() <= now + 60_000)

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (!ok || !start) return
        if (same && !isNew) void editEntry(entry.id, what)
        else
          void saveEntry({
            id: entry.id,
            ...what,
            start: start.toISOString(),
            end: end?.toISOString() ?? null,
          })
        onClose()
      }}
    >
      <TaskInput
        bordered
        value={what.title}
        placeholder="Що це за робота"
        onCommit={(p) => setWhat((w) => ({ ...w, ...p }))}
      />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Напрям">
          <OptionField
            kind="label"
            value={what.labelId}
            onChange={(labelId) => setWhat({ ...what, labelId })}
          />
        </Field>
        <Field label="Дата">
          <DateField
            value={when.day}
            onChange={(day) => day && setWhen({ ...when, day })}
          />
        </Field>
        <Field label="Початок">
          <Input
            type="time"
            aria-label="Початок"
            value={when.from}
            onChange={(e) => setWhen({ ...when, from: e.target.value })}
          />
        </Field>
        <Field label="Кінець">
          {entry.end ? (
            <Input
              type="time"
              aria-label="Кінець"
              value={when.to}
              onChange={(e) => setWhen({ ...when, to: e.target.value })}
            />
          ) : (
            <span className="flex h-8 items-center text-muted-foreground">
              Ще триває
            </span>
          )}
        </Field>
      </div>
      <DialogFooter className="items-center">
        {!isNew && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Видалити запис"
            className="text-muted-foreground"
            onClick={() => {
              void removeEntry(entry.id)
              onClose()
            }}
          >
            <Trash2Icon />
          </Button>
        )}
        <span className="text-muted-foreground tabular-nums sm:mr-auto">
          {entry.end ? (
            start &&
            end &&
            end > start &&
            duration(end.getTime() - start.getTime())
          ) : (
            <Clock entry={entry} />
          )}
        </span>
        <Button type="button" variant="outline" onClick={onClose}>
          Скасувати
        </Button>
        <Button type="submit" disabled={!ok}>
          Зберегти
        </Button>
      </DialogFooter>
    </form>
  )
}
