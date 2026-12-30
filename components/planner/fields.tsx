"use client"

import { CalendarIcon, CheckIcon, ChevronDownIcon, FlagIcon, PencilIcon, PlusIcon, Trash2Icon } from "lucide-react"
import * as React from "react"
import { uk } from "react-day-picker/locale"

import { cssColor, Dot, PersonAvatar } from "@/components/planner/bits"
import { usePlanner } from "@/components/planner/store"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Input } from "@/components/ui/input"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { startOn, type Days } from "@/lib/days"
import { addDays, fromIso, shortDate, toIso } from "@/lib/format"
import { COLORS, PRIORITIES, PRIORITY, STATUS, STATUSES, type Option, type Person, type Priority, type Status } from "@/lib/types"
import { cn } from "@/lib/utils"

export function StatusSelect({
  value,
  onChange,
  className,
}: {
  value: Status
  onChange: (v: Status) => void
  className?: string
}) {
  const item = (s: Status) => (
    <span className="flex items-center gap-2">
      <Dot color={STATUS[s].color} />
      {STATUS[s].name}
    </span>
  )
  return (
    <Select value={value} onValueChange={(v) => v && onChange(v)}>
      <SelectTrigger size="sm" aria-label="Статус" className={className}>
        <SelectValue>{item}</SelectValue>
      </SelectTrigger>
      <SelectContent align="start" alignItemWithTrigger={false}>
        {STATUSES.map((s) => (
          <SelectItem key={s} value={s}>
            {item(s)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function PriorityTag({ value }: { value: Priority }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <FlagIcon className="size-3.5" style={{ color: PRIORITY[value].color }} />
      {PRIORITY[value].name}
    </span>
  )
}

export function PrioritySelect({ value, onChange }: { value: Priority; onChange: (v: Priority) => void }) {
  return (
    <Select value={value} onValueChange={(v) => v && onChange(v)}>
      <SelectTrigger aria-label="Пріоритет" className="w-full">
        <SelectValue>{(v: Priority) => <PriorityTag value={v} />}</SelectValue>
      </SelectTrigger>
      <SelectContent align="start" alignItemWithTrigger={false}>
        {PRIORITIES.map((p) => (
          <SelectItem key={p} value={p}>
            <PriorityTag value={p} />
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

const trigger = "w-full justify-between px-2.5 font-normal"

export function DateField({
  label = "Дата",
  value,
  onChange,
  none = "Без дати",
  quick,
  min,
  disabled,
  clearable = true,
}: {
  label?: string
  value: string | null
  onChange: (v: string | null) => void
  /** What no date is called */
  none?: string
  /** Offered in one click; today, unless it says otherwise */
  quick?: { name: string; date: string }
  min?: string | null
  disabled?: boolean
  clearable?: boolean
}) {
  const { today } = usePlanner()
  const [open, setOpen] = React.useState(false)
  const set = (v: string | null) => {
    onChange(v)
    setOpen(false)
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger disabled={disabled} render={<Button variant="outline" aria-label={label} className={trigger} />}>
        {value ? shortDate(value, today) : <span className="text-muted-foreground">{none}</span>}
        <CalendarIcon className="text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto gap-0 p-0">
        <Calendar
          mode="single"
          locale={uk}
          required
          selected={value ? fromIso(value) : undefined}
          defaultMonth={fromIso(value ?? min ?? today)}
          disabled={min ? { before: fromIso(min) } : undefined}
          onSelect={(d: Date) => set(toIso(d))}
        />
        <div className="flex justify-between border-t p-2">
          <Button size="sm" variant="ghost" onClick={() => set(quick?.date ?? today)}>
            {quick?.name ?? "Сьогодні"}
          </Button>
          {clearable && (
            <Button size="sm" variant="ghost" disabled={!value} onClick={() => set(null)}>
              {none}
            </Button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}

/** When the task starts and, if it takes several days, when it ends. */
export function DaysFields({ value, onChange }: { value: Days; onChange: (v: Days) => void }) {
  const { today } = usePlanner()
  const { date, endDate } = value
  return (
    <>
      <Field label="Початок">
        <DateField label="Початок" value={date} onChange={(d) => onChange(startOn(value, d))} />
      </Field>
      <Field label="Кінець">
        <DateField
          label="Кінець"
          value={endDate}
          onChange={(d) => onChange({ date, endDate: d === date ? null : d })}
          none="Один день"
          quick={{ name: "Через тиждень", date: addDays(date ?? today, 7) }}
          min={date}
          disabled={!date}
        />
      </Field>
    </>
  )
}

/** Who does the task. There is always someone, so it cannot be cleared. */
export function PersonSelect({ value, onChange }: { value: string | null; onChange: (v: string) => void }) {
  const { data } = usePlanner()
  const item = (p: Person) => (
    <span className="flex min-w-0 items-center gap-2">
      <PersonAvatar person={p} />
      <span className="truncate">{p.name}</span>
    </span>
  )
  return (
    <Select value={value || null} onValueChange={(v) => v && onChange(v)}>
      <SelectTrigger aria-label="Виконавець" className="w-full">
        <SelectValue>
          {(v: string | null) => {
            const p = data.people.find((p) => p.id === v)
            return p ? item(p) : <span className="text-muted-foreground">Вибери виконавця</span>
          }}
        </SelectValue>
      </SelectTrigger>
      <SelectContent align="start" alignItemWithTrigger={false}>
        {data.people.map((p) => (
          <SelectItem key={p.id} value={p.id}>
            {item(p)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/** Pick a direction, and edit the list of them in place. */
export function LabelField({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  const { data, saveLabel, removeLabel } = usePlanner()
  const [open, setOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<Option | null>(null)
  const options = data.labels
  const current = options.find((o) => o.id === value)
  const isNew = !!editing && !options.some((o) => o.id === editing.id)

  return (
    <Popover
      open={open}
      onOpenChange={(v) => {
        setOpen(v)
        setEditing(null)
      }}
    >
      <PopoverTrigger render={<Button variant="outline" aria-label="Напрям" className={trigger} />}>
        <span className="flex min-w-0 items-center gap-2">
          {current ? (
            <>
              <Dot color={current.color} />
              <span className="truncate">{current.name}</span>
            </>
          ) : (
            <span className="text-muted-foreground">Без напряму</span>
          )}
        </span>
        <ChevronDownIcon className="text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-60 gap-0 p-1">
        {editing ? (
          <form
            className="flex flex-col gap-3 p-1.5"
            onSubmit={(e) => {
              e.preventDefault()
              const name = editing.name.trim()
              if (!name) return
              void saveLabel({ ...editing, name })
              if (isNew) {
                onChange(editing.id)
                setOpen(false)
              }
              setEditing(null)
            }}
          >
            <Input
              autoFocus
              value={editing.name}
              maxLength={60}
              placeholder="Назва"
              aria-label="Назва"
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
            />
            <div className="flex justify-between">
              {COLORS.map((c, i) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`Колір ${i + 1}`}
                  aria-pressed={c === editing.color}
                  style={cssColor(c)}
                  onClick={() => setEditing({ ...editing, color: c })}
                  className="size-5 rounded-full bg-(--c) ring-(--c) ring-offset-2 ring-offset-popover outline-none focus-visible:ring-2 aria-pressed:ring-2"
                />
              ))}
            </div>
            <div className="flex gap-2">
              {!isNew && (
                <Button
                  type="button"
                  variant="destructive"
                  size="icon"
                  aria-label={`Видалити ${editing.name}`}
                  onClick={() => {
                    void removeLabel(editing.id)
                    setEditing(null)
                  }}
                >
                  <Trash2Icon />
                </Button>
              )}
              <Button type="button" variant="outline" className="flex-1" onClick={() => setEditing(null)}>
                Назад
              </Button>
              <Button type="submit" className="flex-1" disabled={!editing.name.trim()}>
                Зберегти
              </Button>
            </div>
          </form>
        ) : (
          <>
            <div className="max-h-64 overflow-y-auto">
              {options.map((o) => (
                <div key={o.id} className="group/option flex items-center rounded-md hover:bg-accent">
                  <button
                    type="button"
                    className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md px-1.5 text-left outline-none focus-visible:bg-accent"
                    onClick={() => {
                      onChange(o.id === value ? null : o.id)
                      setOpen(false)
                    }}
                  >
                    <Dot color={o.color} />
                    <span className="flex-1 truncate">{o.name}</span>
                    {o.id === value && <CheckIcon className="size-4" />}
                  </button>
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label={`Змінити ${o.name}`}
                    className="mr-1 text-muted-foreground focus-visible:opacity-100 pointer-fine:opacity-0 pointer-fine:group-hover/option:opacity-100"
                    onClick={() => setEditing(o)}
                  >
                    <PencilIcon />
                  </Button>
                </div>
              ))}
            </div>
            <button
              type="button"
              className={cn(
                "flex h-8 w-full items-center gap-2 rounded-md px-1.5 text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:bg-accent",
                options.length > 0 && "mt-1"
              )}
              onClick={() =>
                setEditing({ id: crypto.randomUUID(), name: "", color: COLORS[options.length % COLORS.length] })
              }
            >
              <PlusIcon className="size-4" />
              Додати напрям
            </button>
          </>
        )}
      </PopoverContent>
    </Popover>
  )
}

export function Field({
  label,
  className,
  children,
}: {
  label: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <span className="text-xs text-muted-foreground">{label}</span>
      {children}
    </div>
  )
}
