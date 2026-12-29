"use client"

import * as React from "react"

import { DaysFields, Field, OptionField, PrioritySelect } from "@/components/planner/fields"
import { usePlanner, type Draft } from "@/components/planner/store"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"

export function NewTaskDialog({ draft, onClose }: { draft: Partial<Draft> | null; onClose: () => void }) {
  return (
    <Dialog open={!!draft} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Нова задача</DialogTitle>
        </DialogHeader>
        {draft && <Form draft={draft} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}

function Form({ draft, onClose }: { draft: Partial<Draft>; onClose: () => void }) {
  const { data, today, create } = usePlanner()
  const [task, setTask] = React.useState<Draft>({
    title: "",
    status: "todo",
    priority: "should",
    date: today,
    endDate: null,
    personId: data.people[0]?.id ?? null,
    labelId: null,
    ...draft,
  })
  const set = (p: Partial<Draft>) => setTask((t) => ({ ...t, ...p }))
  const title = task.title.trim()
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (!title) return
        create({ ...task, title })
        onClose()
      }}
    >
      <Input
        autoFocus
        value={task.title}
        maxLength={300}
        placeholder="Що треба зробити"
        aria-label="Назва задачі"
        onChange={(e) => set({ title: e.target.value })}
      />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Виконавець" className="col-span-2">
          <OptionField kind="person" value={task.personId} onChange={(personId) => set({ personId })} />
        </Field>
        <DaysFields value={task} onChange={set} />
        <Field label="Пріоритет">
          <PrioritySelect value={task.priority} onChange={(priority) => set({ priority })} />
        </Field>
        <Field label="Напрям">
          <OptionField kind="label" value={task.labelId} onChange={(labelId) => set({ labelId })} />
        </Field>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Скасувати
        </Button>
        <Button type="submit" disabled={!title}>
          Створити
        </Button>
      </DialogFooter>
    </form>
  )
}
