"use client"

import { ExternalLinkIcon, Trash2Icon, XIcon } from "lucide-react"
import * as React from "react"
import { toast } from "sonner"

import { PersonAvatar, RichText } from "@/components/planner/bits"
import { DaysFields, Field, OptionField, PrioritySelect, StatusSelect } from "@/components/planner/fields"
import { Spent, TaskTimerButton } from "@/components/planner/timer"
import { usePlanner } from "@/components/planner/store"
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
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import * as api from "@/lib/actions"
import { daysName } from "@/lib/days"
import { ago } from "@/lib/format"
import { PRIORITY, STATUS, type FeedItem, type Priority, type Status, type Task } from "@/lib/types"
import { cn } from "@/lib/utils"

export function TaskDialog({ taskId, onClose }: { taskId: string | null; onClose: () => void }) {
  const { data } = usePlanner()
  const task = data.tasks.find((t) => t.id === taskId)
  return (
    <Dialog open={!!task} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        className="flex flex-col gap-0 overflow-hidden p-0 max-sm:inset-0 max-sm:h-dvh max-sm:max-w-none max-sm:translate-none max-sm:rounded-none sm:h-[min(780px,calc(100dvh-3rem))] sm:max-w-[min(980px,calc(100vw-3rem))]"
      >
        {task && <Content key={task.id} task={task} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}

function Content({ task, onClose }: { task: Task; onClose: () => void }) {
  const { patch, remove } = usePlanner()
  return (
    <>
      <div className="flex items-center gap-2 border-b py-3 pr-3 pl-4 sm:pl-6">
        <StatusSelect value={task.status} onChange={(status) => patch(task.id, { status })} />
        <span className="flex-1" />
        <AlertDialog>
          <AlertDialogTrigger
            render={<Button variant="ghost" size="icon" aria-label="Видалити задачу" className="text-muted-foreground" />}
          >
            <Trash2Icon />
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Видалити задачу?</AlertDialogTitle>
              <AlertDialogDescription>Разом з чеклістом і коментарями. Повернути її не вийде.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Скасувати</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                onClick={() => {
                  onClose()
                  void remove(task.id)
                }}
              >
                Видалити
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
        <DialogClose render={<Button variant="ghost" size="icon" aria-label="Закрити" className="text-muted-foreground" />}>
          <XIcon />
        </DialogClose>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto md:grid md:grid-cols-[minmax(0,1fr)_340px] md:overflow-hidden">
        <Details task={task} />
        <Feed task={task} />
      </div>
    </>
  )
}

function Details({ task }: { task: Task }) {
  const { patch } = usePlanner()
  const set = (p: Parameters<typeof patch>[1]) => patch(task.id, p)
  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6 md:overflow-y-auto">
      <DialogTitle className="sr-only">{task.title}</DialogTitle>
      <SavedText
        multiline={false}
        value={task.title}
        label="Назва задачі"
        maxLength={300}
        className="text-xl font-semibold tracking-tight"
        onSave={(title) => title && set({ title })}
      />
      <div className="grid grid-cols-2 gap-x-3 gap-y-4 lg:grid-cols-12 lg:*:col-span-4">
        <Field label="Виконавець" className="max-lg:col-span-2">
          <OptionField kind="person" value={task.personId} onChange={(personId) => set({ personId })} />
        </Field>
        <DaysFields value={task} onChange={set} />
        <Field label="Пріоритет" className="lg:col-span-3!">
          <PrioritySelect value={task.priority} onChange={(priority) => set({ priority })} />
        </Field>
        <Field label="Напрям">
          <OptionField kind="label" value={task.labelId} onChange={(labelId) => set({ labelId })} />
        </Field>
        <Field label="Години" className="lg:col-span-2!">
          <Hours value={task.hours} onSave={(hours) => set({ hours })} />
        </Field>
        <Field label="Витрачено" className="lg:col-span-3!">
          <div className="flex h-8 items-center justify-between rounded-lg border border-input pr-0.5 pl-2.5 tabular-nums dark:bg-input/30">
            <span className="truncate">
              <Spent task={task} />
            </span>
            <TaskTimerButton task={task} />
          </div>
        </Field>
      </div>
      <SavedText
        value={task.description}
        label="Опис"
        placeholder="Додай опис"
        maxLength={20000}
        onSave={(description) => set({ description })}
      />
      <Checklist task={task} />
      {task.deliverable && (
        <section className="flex flex-col gap-1.5 rounded-lg bg-muted p-3">
          <h3 className="font-medium">Готово, коли</h3>
          <p className="text-muted-foreground">{task.deliverable}</p>
        </section>
      )}
      {task.links.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="font-medium">Посилання</h3>
          {task.links.map((l) => (
            <a
              key={l.url}
              href={l.url}
              target="_blank"
              rel="noreferrer"
              className="flex items-start gap-2 underline-offset-3 hover:underline"
            >
              <ExternalLinkIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              {l.title}
            </a>
          ))}
        </section>
      )}
    </div>
  )
}

/** Text that is edited where it stands and saved when you leave it. */
export function SavedText({
  value,
  label,
  onSave,
  multiline = true,
  className,
  ...props
}: {
  value: string
  label: string
  onSave: (v: string) => void
  multiline?: boolean
  className?: string
  placeholder?: string
  maxLength: number
}) {
  const [text, setText] = React.useState(value)
  const [last, setLast] = React.useState(value)
  if (value !== last) {
    setLast(value)
    setText(value)
  }
  return (
    <textarea
      {...props}
      rows={1}
      value={text}
      aria-label={label}
      className={cn(
        "-mx-2 -my-1 field-sizing-content shrink-0 resize-none rounded-lg px-2 py-1 outline-none placeholder:text-muted-foreground hover:bg-muted/60 focus:bg-transparent focus:ring-3 focus:ring-ring/50",
        className
      )}
      onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => {
        if (e.key !== "Enter" || multiline || e.nativeEvent.isComposing) return
        e.preventDefault()
        e.currentTarget.blur()
      }}
      onBlur={() => {
        const next = text.trim()
        setText(next || (multiline ? "" : value))
        if (next !== value) onSave(next)
      }}
    />
  )
}

function Hours({ value, onSave }: { value: number | null; onSave: (v: number | null) => void }) {
  const [text, setText] = React.useState(value?.toString() ?? "")
  const [last, setLast] = React.useState(value)
  if (value !== last) {
    setLast(value)
    setText(value?.toString() ?? "")
  }
  return (
    <Input
      type="number"
      inputMode="decimal"
      min={0}
      max={999}
      step={0.5}
      placeholder="—"
      aria-label="Години"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        const n = text === "" ? null : Number(text)
        if (n !== value && (n === null || (n >= 0 && n <= 999))) onSave(n)
      }}
    />
  )
}

function Checklist({ task }: { task: Task }) {
  const { addCheck, toggleCheck, removeCheck } = usePlanner()
  const [text, setText] = React.useState("")
  const done = task.checks.filter((c) => c.done).length
  return (
    <section className="flex flex-col gap-2">
      <h3 className="flex justify-between font-medium">
        Чекліст
        {task.checks.length > 0 && (
          <span className="font-normal text-muted-foreground tabular-nums">
            {done} з {task.checks.length}
          </span>
        )}
      </h3>
      <ul className="flex flex-col gap-1">
        {task.checks.map((c) => (
          <li key={c.id} className="group/check -mx-2 flex items-start gap-2.5 rounded-lg px-2 py-1.5 hover:bg-muted/60">
            <Checkbox
              checked={c.done}
              onCheckedChange={(v) => toggleCheck(task.id, c.id, v)}
              aria-label={c.text}
              className="mt-0.5 bg-background"
            />
            <div className={cn("min-w-0 flex-1 wrap-anywhere", c.done && "text-muted-foreground")}>
              <RichText text={c.text} />
            </div>
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label="Видалити пункт"
              className="-my-0.5 text-muted-foreground focus-visible:opacity-100 pointer-fine:opacity-0 pointer-fine:group-hover/check:opacity-100"
              onClick={() => removeCheck(task.id, c.id)}
            >
              <XIcon />
            </Button>
          </li>
        ))}
      </ul>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!text.trim()) return
          addCheck(task.id, text.trim())
          setText("")
        }}
      >
        <Input
          value={text}
          maxLength={2000}
          placeholder="Додати пункт, потім Enter"
          aria-label="Новий пункт чекліста"
          onChange={(e) => setText(e.target.value)}
        />
      </form>
    </section>
  )
}

function Feed({ task }: { task: Task }) {
  const { setComments } = usePlanner()
  const [feed, setFeed] = React.useState<FeedItem[] | null>(null)
  const [text, setText] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const end = React.useRef<HTMLDivElement>(null)

  // Reload after a change that leaves a line in the history, or a comment from elsewhere.
  const key = [task.id, task.status, task.date, task.endDate, task.personId, task.priority, task.comments].join()
  React.useEffect(() => {
    let alive = true
    const load = () =>
      api.getFeed(task.id).then(
        (f) => alive && setFeed(f),
        () => alive && setFeed((f) => f ?? [])
      )
    void load()
    return () => {
      alive = false
    }
  }, [key, task.id])

  const save = async (action: () => Promise<FeedItem[]>) => {
    setBusy(true)
    try {
      const next = await action()
      setFeed(next)
      setComments(task.id, next.filter((f) => f.kind === "comment").length)
      return true
    } catch {
      toast.error("Не збереглося. Спробуй ще раз.")
      return false
    } finally {
      setBusy(false)
    }
  }
  const send = async () => {
    const body = text.trim()
    if (!body || busy) return
    if (await save(() => api.addComment(task.id, body))) {
      setText("")
      end.current?.scrollIntoView({ block: "nearest" })
    }
  }

  return (
    <aside className="flex flex-col border-t bg-sidebar md:min-h-0 md:border-t-0 md:border-l">
      <h3 className="px-4 pt-4 pb-2 font-medium">Коментарі й історія</h3>
      <div className="flex flex-1 flex-col gap-4 px-4 py-2 md:overflow-y-auto">
        {!feed && <Skeleton className="h-12" />}
        {feed?.length === 0 && <p className="text-muted-foreground">Поки порожньо.</p>}
        {feed?.map((f) =>
          f.kind === "comment" ? (
            <div key={f.id} className="group/comment flex flex-col gap-1">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <PersonAvatar person={{ id: "", name: f.authorName, color: "#737373" }} />
                <span className="font-medium text-foreground">{f.authorName}</span>
                {ago(f.createdAt)}
                {f.mine && (
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label="Видалити коментар"
                    className="ml-auto focus-visible:opacity-100 pointer-fine:opacity-0 pointer-fine:group-hover/comment:opacity-100"
                    onClick={() => save(() => api.deleteComment(task.id, f.id))}
                  >
                    <Trash2Icon />
                  </Button>
                )}
              </div>
              <div className="rounded-lg bg-background px-3 py-2 wrap-anywhere whitespace-pre-wrap ring-1 ring-foreground/10">
                <RichText text={f.body} />
              </div>
            </div>
          ) : (
            <p key={f.id} className="text-xs text-muted-foreground">
              {historyText(f)} · {ago(f.createdAt)}
            </p>
          )
        )}
        <div ref={end} />
      </div>
      <form
        className="flex flex-col gap-2 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
        onSubmit={(e) => {
          e.preventDefault()
          void send()
        }}
      >
        <Textarea
          value={text}
          maxLength={5000}
          placeholder="Напиши коментар"
          aria-label="Коментар"
          className="min-h-16 bg-background"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void send()
          }}
        />
        <Button type="submit" className="self-end" disabled={!text.trim() || busy}>
          Надіслати
        </Button>
      </form>
    </aside>
  )
}

function historyText(f: FeedItem) {
  const days = (s: string) => {
    const [date, endDate = null] = s.split("/")
    return daysName({ date, endDate }) || "без дати"
  }
  switch (f.kind) {
    case "create":
      return "Задачу створено"
    case "status":
      return `Статус: ${STATUS[f.before as Status]?.name} → ${STATUS[f.body as Status]?.name}`
    case "priority":
      return `Пріоритет: ${PRIORITY[f.before as Priority]?.name} → ${PRIORITY[f.body as Priority]?.name}`
    case "date":
      return `Дата: ${days(f.before)} → ${days(f.body)}`
    case "person":
      return `Виконавець: ${f.before || "ніхто"} → ${f.body || "ніхто"}`
  }
}
