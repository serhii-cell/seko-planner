"use client"

import { CheckIcon, ChevronDownIcon, ClockPlusIcon } from "lucide-react"
import * as React from "react"

import { Dot, PersonAvatar, RichText } from "@/components/planner/bits"
import { DateField, Field } from "@/components/planner/fields"
import { byDate, usePlanner } from "@/components/planner/store"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Textarea } from "@/components/ui/textarea"
import { duration, fromIso, shortDate, timeOfDay, toIso } from "@/lib/format"
import { COLORS, type Entry, type Task } from "@/lib/types"
import { cn } from "@/lib/utils"
import {
  estimateOf,
  leftOf,
  minutesOf,
  parseMinutes,
  sumOf,
} from "@/lib/worklog"

/** Minutes as "1 год 20 хв" */
export const spell = (minutes: number) => duration(minutes * 60_000)

/** The day a log belongs to: the one it started on. */
export const dayOf = (e: Entry) => toIso(new Date(e.start))

/** What the time went on; a deleted task keeps its name here. */
export function useEntryTask() {
  const { data } = usePlanner()
  return (e: Entry) => {
    const task = data.tasks.find((t) => t.id === e.taskId)
    const labelId = task ? task.labelId : e.labelId
    return {
      task,
      title: (task?.title ?? e.title) || "Без назви",
      label: data.labels.find((l) => l.id === labelId),
    }
  }
}

/** The same colour for the same person everywhere: their own, if the plan has them. */
export function AuthorAvatar({ entry }: { entry: Entry }) {
  const { data } = usePlanner()
  const same = data.people.find((p) => p.name === entry.authorName)
  const n = [...entry.email].reduce((sum, c) => sum + c.charCodeAt(0), 0)
  return (
    <PersonAvatar
      person={{
        id: entry.email,
        name: entry.authorName,
        color: same?.color ?? COLORS[n % COLORS.length],
      }}
    />
  )
}

/** The bar with what is logged and what is left. */
export function TimeBar({
  task,
  logged,
  left,
}: {
  task: Pick<Task, "hours"> | undefined
  logged: number
  left: number | null
}) {
  const estimate = task ? estimateOf(task) : null
  const over = estimate !== null && logged > estimate ? logged - estimate : 0
  const whole = logged + (left ?? 0)
  return (
    <span className="flex flex-col gap-1.5">
      <span
        aria-hidden
        className="flex h-1.5 overflow-hidden rounded-full bg-muted-foreground/20"
      >
        <span
          className={cn("rounded-full", over ? "bg-[#fe9a00]" : "bg-[#2b7fff]")}
          style={{ width: `${whole ? (logged / whole) * 100 : 0}%` }}
        />
      </span>
      <span className="flex justify-between gap-3 text-xs text-muted-foreground tabular-nums">
        <span>
          {logged ? `Записано ${spell(logged)}` : "Часу ще не записано"}
        </span>
        {left !== null && (left > 0 || !over) ? (
          <span>Лишилось {spell(left)}</span>
        ) : over ? (
          <span>На {spell(over)} довше за оцінку</span>
        ) : null}
      </span>
    </span>
  )
}

/** The bar on the task card. A click logs time, as in Jira. */
export function TaskTime({ task, onLog }: { task: Task; onLog: () => void }) {
  const { data } = usePlanner()
  const logged = sumOf(data.entries.filter((e) => e.taskId === task.id))
  return (
    <button
      type="button"
      title="Записати час"
      onClick={onLog}
      className="rounded-lg border border-input px-2.5 py-2 text-left outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30 dark:hover:bg-input/50"
    >
      <TimeBar task={task} logged={logged} left={leftOf(task, logged)} />
    </button>
  )
}

/** An entry to change, or the task to log new time on; null lets one pick it. */
export type LogTarget = { entry: Entry } | { taskId: string | null }

export function LogDialog({
  target,
  onClose,
}: {
  target: LogTarget | null
  onClose: () => void
}) {
  return (
    <Dialog open={!!target} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {target && "entry" in target
              ? "Змінити запис часу"
              : "Записати час"}
          </DialogTitle>
        </DialogHeader>
        {target && <Form target={target} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}

function Form({ target, onClose }: { target: LogTarget; onClose: () => void }) {
  const { data, saveEntry } = usePlanner()
  const entry = "entry" in target ? target.entry : null
  const givenTask = entry
    ? entry.taskId
    : "taskId" in target
      ? target.taskId
      : null
  const [taskId, setTaskId] = React.useState(givenTask)
  const [spent, setSpent] = React.useState(entry ? spell(minutesOf(entry)) : "")
  // null follows the time spent by itself, until something is typed
  const [leftText, setLeftText] = React.useState<string | null>(null)
  const [begun] = React.useState(() =>
    entry ? new Date(entry.start) : new Date()
  )
  const [day, setDay] = React.useState(() => toIso(begun))
  const [time, setTime] = React.useState(() => timeOfDay(begun))
  const [note, setNote] = React.useState(entry?.note ?? "")
  const [tried, setTried] = React.useState(false)

  const task = data.tasks.find((t) => t.id === taskId)
  const minutes = parseMinutes(spent)
  const others = sumOf(
    data.entries.filter(
      (e) => e.taskId === taskId && taskId && e.id !== entry?.id
    )
  )
  const logged = others + (minutes ?? 0)
  const autoLeft = task ? leftOf(task, logged) : null
  const typedLeft = leftText?.trim() ? parseMinutes(leftText) : null
  const badLeft = !!leftText?.trim() && typedLeft === null
  const left = typedLeft ?? autoLeft

  const badSpent = !minutes && (tried || !!spent.trim())
  const noTask = !task && !entry
  const ok = !!minutes && !badLeft && !!time && !noTask

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        setTried(true)
        if (!ok || !minutes) return
        const start = fromIso(day)
        const [h, m] = time.split(":").map(Number)
        // untouched, it keeps its seconds and so its place among the others
        const same = day === toIso(begun) && time === timeOfDay(begun)
        start.setHours(h, m)
        void saveEntry(entry?.id ?? crypto.randomUUID(), {
          taskId: task?.id ?? null,
          note: note.trim(),
          start: (same ? begun : start).toISOString(),
          minutes,
          ...(task && typedLeft !== null && { left: typedLeft }),
        })
        onClose()
      }}
    >
      {givenTask && task ? (
        <p className="-mt-2 text-muted-foreground">{task.title}</p>
      ) : (
        <Field label="Задача">
          <TaskPicker value={taskId} was={entry?.title} onChange={setTaskId} />
          {tried && noTask && <Wrong>Обери задачу</Wrong>}
        </Field>
      )}
      <TimeBar task={task} logged={logged} left={left} />
      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Витрачено">
            <Input
              autoFocus
              value={spent}
              maxLength={40}
              placeholder="4г 30хв"
              aria-label="Витрачено"
              aria-invalid={badSpent}
              onChange={(e) => setSpent(e.target.value)}
            />
          </Field>
          <Field label="Лишилось">
            <Input
              value={leftText ?? (autoLeft === null ? "" : spell(autoLeft))}
              maxLength={40}
              placeholder="—"
              aria-label="Лишилось"
              aria-invalid={badLeft}
              disabled={!task}
              onChange={(e) => setLeftText(e.target.value)}
              // left empty, it counts by itself again
              onBlur={() => !leftText?.trim() && setLeftText(null)}
            />
          </Field>
        </div>
        {badSpent || badLeft ? (
          <Wrong>Напиши час так: 2т 4д 6г 45хв</Wrong>
        ) : (
          <p className="text-xs text-muted-foreground">
            Формат: 2т 4д 6г 45хв. Тиждень це 5 днів, день це 8 годин.
          </p>
        )}
      </div>
      <Field label="Коли почато">
        <div className="grid grid-cols-2 gap-3">
          <DateField
            label="Дата початку"
            value={day}
            clearable={false}
            onChange={(d) => d && setDay(d)}
          />
          <Input
            type="time"
            aria-label="Час початку"
            value={time}
            required
            onChange={(e) => setTime(e.target.value)}
          />
        </div>
      </Field>
      <Field label="Опис роботи">
        <Textarea
          value={note}
          maxLength={5000}
          placeholder="Що зроблено"
          aria-label="Опис роботи"
          className="min-h-24"
          onChange={(e) => setNote(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey))
              e.currentTarget.form?.requestSubmit()
          }}
        />
      </Field>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Скасувати
        </Button>
        <Button type="submit">Зберегти</Button>
      </DialogFooter>
    </form>
  )
}

const Wrong = ({ children }: { children: React.ReactNode }) => (
  <p role="alert" className="text-xs text-destructive">
    {children}
  </p>
)

function TaskPicker({
  value,
  was,
  onChange,
}: {
  value: string | null
  /** What an old log without a task was called */
  was?: string
  onChange: (id: string) => void
}) {
  const { data } = usePlanner()
  const [open, setOpen] = React.useState(false)
  const [q, setQ] = React.useState("")
  const current = data.tasks.find((t) => t.id === value)
  const find = q.trim().toLowerCase()
  const order = { doing: 0, review: 1, todo: 2, done: 3 }
  const tasks = data.tasks
    .filter((t) => t.title.toLowerCase().includes(find))
    .sort((a, b) => order[a.status] - order[b.status] || byDate(a, b))
  const pick = (t: Task) => {
    onChange(t.id)
    setOpen(false)
    setQ("")
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            aria-label="Задача"
            className="w-full justify-between px-2.5 font-normal"
          />
        }
      >
        <span className={cn("truncate", !current && "text-muted-foreground")}>
          {current?.title ?? (was || "Обери задачу")}
        </span>
        <ChevronDownIcon className="text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--anchor-width) gap-1 p-1">
        <Input
          autoFocus
          value={q}
          placeholder="Знайти задачу"
          aria-label="Знайти задачу"
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return
            e.preventDefault()
            if (tasks[0]) pick(tasks[0])
          }}
        />
        <div className="max-h-60 overflow-y-auto">
          {tasks.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => pick(t)}
              className="flex min-h-8 w-full items-center gap-2 rounded-md px-1.5 py-1 text-left outline-none hover:bg-accent focus-visible:bg-accent"
            >
              <Dot color={data.labels.find((l) => l.id === t.labelId)?.color} />
              <span
                className={cn(
                  "min-w-0 flex-1 truncate",
                  t.status === "done" && "text-muted-foreground"
                )}
              >
                {t.title}
              </span>
              {t.id === value && <CheckIcon className="size-4 shrink-0" />}
            </button>
          ))}
          {!tasks.length && (
            <p className="px-1.5 py-2 text-muted-foreground">
              Нічого не знайдено
            </p>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}

/** One log: who, how long, when, what was done. One's own can be changed. */
export function LogItem({
  entry: e,
  onEdit,
  onTask,
}: {
  entry: Entry
  onEdit: (e: Entry) => void
  /** Shows the task as well, and opens it */
  onTask?: (id: string) => void
}) {
  const { today, removeEntry } = usePlanner()
  const { task, title, label } = useEntryTask()(e)
  const link =
    "rounded-sm underline-offset-3 outline-none hover:text-foreground hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
        <AuthorAvatar entry={e} />
        <span className="font-medium text-foreground">{e.authorName}</span>
        <span className="font-medium text-foreground tabular-nums">
          {spell(minutesOf(e))}
        </span>
        <span className="tabular-nums">
          · {onTask ? "" : `${shortDate(dayOf(e), today)}, `}
          {timeOfDay(new Date(e.start))}
        </span>
      </div>
      <div className="flex flex-col gap-1 pl-6.5">
        {onTask && (
          <span className="flex min-w-0 items-center gap-2">
            <Dot color={label?.color} />
            {task ? (
              <button
                type="button"
                onClick={() => onTask(task.id)}
                className={cn(link, "truncate text-left font-medium")}
              >
                {title}
              </button>
            ) : (
              <span className="truncate font-medium">{title}</span>
            )}
          </span>
        )}
        {e.note && (
          <div className="wrap-anywhere whitespace-pre-wrap">
            <RichText text={e.note} />
          </div>
        )}
        {e.mine && (
          <div className="flex gap-1.5 text-xs text-muted-foreground">
            <button type="button" className={link} onClick={() => onEdit(e)}>
              Змінити
            </button>
            ·
            <AlertDialog>
              <AlertDialogTrigger
                render={<button type="button" className={link} />}
              >
                Видалити
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Видалити запис часу?</AlertDialogTitle>
                  <AlertDialogDescription>
                    {spell(minutesOf(e))} зникне з журналу
                    {task && leftOf(task, 0) !== null
                      ? " і повернеться до часу, що лишився"
                      : ""}
                    .
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Скасувати</AlertDialogCancel>
                  <AlertDialogAction
                    variant="destructive"
                    onClick={() => void removeEntry(e.id)}
                  >
                    Видалити
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        )}
      </div>
    </div>
  )
}

/** The small button on a row of the task list. */
export function LogButton({
  task,
  className,
}: {
  task: Task
  className?: string
}) {
  const { logTime } = usePlanner()
  return (
    <Button
      size="icon-sm"
      variant="ghost"
      aria-label={`Записати час: ${task.title}`}
      title="Записати час"
      className={cn("text-muted-foreground", className)}
      onClick={() => logTime({ taskId: task.id })}
    >
      <ClockPlusIcon />
    </Button>
  )
}
