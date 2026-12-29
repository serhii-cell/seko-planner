"use client"

import {
  ChartColumnIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ListIcon,
  PlayIcon,
  PlusIcon,
  SquareIcon,
} from "lucide-react"
import * as React from "react"

import { Dot } from "@/components/planner/bits"
import {
  EntryDialog,
  TaskInput,
  type EntryDraft,
} from "@/components/planner/entry-dialog"
import { OptionField } from "@/components/planner/fields"
import { usePlanner } from "@/components/planner/store"
import { Clock, length, useEntryName } from "@/components/planner/timer"
import { TrackerReport } from "@/components/planner/tracker-report"
import { useLive, useNow } from "@/components/planner/use-now"
import { Button } from "@/components/ui/button"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  addDays,
  duration,
  longDate,
  monday,
  timeOfDay,
  toIso,
  weekRange,
} from "@/lib/format"
import type { Entry } from "@/lib/types"

export const dayOf = (e: Entry) => toIso(new Date(e.start))

export function Tracker() {
  const { data, today } = usePlanner()
  const live = useLive()
  // null follows the calendar: on Monday "this week" moves on by itself
  const [picked, setPicked] = React.useState<string | null>(null)
  const thisWeek = monday(today)
  const week = picked ?? thisWeek
  const setWeek = (w: string) => setPicked(w === thisWeek ? null : w)
  const [editing, setEditing] = React.useState<Entry | null>(null)
  const entries = live
    ? data.entries.filter((e) => monday(dayOf(e)) === week)
    : []

  return (
    <div className="px-4 pt-4 pb-16 md:px-8 md:pt-6">
      <header className="flex items-center gap-1">
        <SidebarTrigger className="-ml-1.5 md:hidden" />
        <h1 className="text-2xl font-semibold tracking-tight">Трекер</h1>
      </header>
      <TimerBar
        onManual={() => {
          const end = new Date()
          end.setSeconds(0, 0)
          setEditing({
            ...EMPTY,
            id: crypto.randomUUID(),
            start: new Date(end.getTime() - 3600_000).toISOString(),
            end: end.toISOString(),
          })
        }}
      />
      <Tabs defaultValue="list" className="gap-0">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <div className="flex min-w-0 items-center gap-1.5 max-md:w-full">
            <Button
              size="icon"
              variant="outline"
              aria-label="Попередній тиждень"
              onClick={() => setWeek(addDays(week, -7))}
            >
              <ChevronLeftIcon />
            </Button>
            <Button
              variant="outline"
              className="min-w-32 font-normal"
              onClick={() => setPicked(null)}
            >
              {week === thisWeek ? "Цей тиждень" : weekRange(week)}
            </Button>
            <Button
              size="icon"
              variant="outline"
              aria-label="Наступний тиждень"
              onClick={() => setWeek(addDays(week, 7))}
            >
              <ChevronRightIcon />
            </Button>
            <span className="ml-2 truncate text-muted-foreground max-md:ml-auto">
              <span className="max-sm:hidden">За тиждень </span>
              <span className="font-medium text-foreground tabular-nums">
                <Total entries={entries} />
              </span>
            </span>
          </div>
          <TabsList className="max-md:h-10! max-md:w-full">
            <TabsTrigger value="list" className="px-2.5">
              <ListIcon />
              Список
            </TabsTrigger>
            <TabsTrigger value="report" className="px-2.5">
              <ChartColumnIcon />
              Звіт
            </TabsTrigger>
          </TabsList>
        </div>
        {!live ? (
          <Skeleton className="h-96 rounded-xl" />
        ) : (
          <>
            <TabsContent value="list">
              <EntryList entries={entries} onOpen={setEditing} />
            </TabsContent>
            <TabsContent value="report">
              <TrackerReport week={week} entries={entries} />
            </TabsContent>
          </>
        )}
      </Tabs>
      <EntryDialog entry={editing} onClose={() => setEditing(null)} />
    </div>
  )
}

const EMPTY: EntryDraft = { title: "", taskId: null, labelId: null }

function TimerBar({ onManual }: { onManual: () => void }) {
  const { running, startTimer, stopTimer, editEntry } = usePlanner()
  const name = useEntryName()
  const [draft, setDraft] = React.useState(EMPTY)
  const set = (p: Partial<EntryDraft>) =>
    running
      ? void editEntry(running.id, {
          title: running.title,
          taskId: running.taskId,
          labelId: running.labelId,
          ...p,
        })
      : setDraft({ ...draft, ...p })
  const start = (p: EntryDraft) => {
    void startTimer(p)
    setDraft(EMPTY)
  }
  return (
    <div className="relative mt-3 mb-5 flex flex-wrap items-center gap-2 rounded-xl bg-card p-2 ring-1 ring-foreground/10 md:mt-4">
      <TaskInput
        key={running?.id}
        value={running ? name(running) : draft.title}
        placeholder="Над чим працюєш?"
        className="max-md:basis-full md:flex-1"
        onCommit={set}
        onEnter={(p) => !running && start({ ...draft, ...p })}
      />
      <div className="min-w-0 max-md:flex-1 md:w-44">
        <OptionField
          kind="label"
          value={running ? running.labelId : draft.labelId}
          onChange={(labelId) => set({ labelId })}
        />
      </div>
      <span className="w-20 text-center text-base font-medium">
        {running ? (
          <Clock entry={running} />
        ) : (
          <span className="text-muted-foreground tabular-nums">0:00:00</span>
        )}
      </span>
      <Button
        size="icon-lg"
        aria-label={running ? "Зупинити таймер" : "Почати таймер"}
        className={
          running
            ? "rounded-full bg-destructive text-white hover:bg-destructive/85"
            : "rounded-full"
        }
        onClick={() => (running ? stopTimer() : start(draft))}
      >
        {running ? (
          <SquareIcon className="fill-current" />
        ) : (
          <PlayIcon className="fill-current" />
        )}
      </Button>
      <Button
        size="icon"
        variant="ghost"
        aria-label="Додати час вручну"
        title="Додати час вручну"
        className="text-muted-foreground"
        onClick={onManual}
      >
        <PlusIcon />
      </Button>
    </div>
  )
}

export function Total({ entries }: { entries: Entry[] }) {
  const now = useNow()
  return duration(now ? entries.reduce((sum, e) => sum + length(e, now), 0) : 0)
}

function EntryList({
  entries,
  onOpen,
}: {
  entries: Entry[]
  onOpen: (e: Entry) => void
}) {
  const { data, today, startTimer } = usePlanner()
  const name = useEntryName()
  const days = [...new Set(entries.map(dayOf))].sort().reverse()
  if (!days.length)
    return (
      <p className="rounded-xl py-16 text-center text-muted-foreground ring-1 ring-foreground/10">
        За цей тиждень ще немає записів
      </p>
    )
  return (
    <div className="flex flex-col gap-4">
      {days.map((day) => {
        const list = entries.filter((e) => dayOf(e) === day).reverse()
        return (
          <section
            key={day}
            className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10"
          >
            <h2 className="flex justify-between gap-3 bg-muted/50 px-4 py-2.5 font-medium">
              <span className="first-letter:uppercase">
                {day === today ? "Сьогодні" : longDate(day)}
              </span>
              <span className="tabular-nums">
                <Total entries={list} />
              </span>
            </h2>
            {list.map((e) => {
              const label = data.labels.find((l) => l.id === e.labelId)
              return (
                <div
                  key={e.id}
                  className="flex min-h-14 items-center gap-2 border-t pr-2 hover:bg-muted/50"
                >
                  <button
                    type="button"
                    onClick={() => onOpen(e)}
                    className="flex min-w-0 flex-1 items-center gap-4 rounded-md py-2 pl-4 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset"
                  >
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="truncate font-medium">
                        {name(e) || "Без назви"}
                      </span>
                      <span className="flex items-center gap-2.5 text-xs text-muted-foreground">
                        {label && (
                          <span className="inline-flex items-center gap-1.5">
                            <Dot color={label.color} />
                            {label.name}
                          </span>
                        )}
                        <span className="tabular-nums sm:hidden">
                          <Range entry={e} />
                        </span>
                      </span>
                    </span>
                    <span className="text-muted-foreground tabular-nums max-sm:hidden">
                      <Range entry={e} />
                    </span>
                    <span className="min-w-20 text-right font-medium tabular-nums">
                      <Total entries={[e]} />
                    </span>
                  </button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Продовжити: ${name(e) || "без назви"}`}
                    title="Продовжити"
                    className="text-muted-foreground"
                    disabled={!e.end}
                    onClick={() =>
                      startTimer({
                        title: name(e),
                        taskId: e.taskId,
                        labelId: e.labelId,
                      })
                    }
                  >
                    <PlayIcon className="fill-current" />
                  </Button>
                </div>
              )
            })}
          </section>
        )
      })}
    </div>
  )
}

const Range = ({ entry: e }: { entry: Entry }) =>
  `${timeOfDay(new Date(e.start))} – ${e.end ? timeOfDay(new Date(e.end)) : "зараз"}`
