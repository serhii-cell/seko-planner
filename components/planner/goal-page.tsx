"use client"

import { MinusIcon, PlusIcon } from "lucide-react"

import { cssColor, Dot } from "@/components/planner/bits"
import { usePlanner } from "@/components/planner/store"
import { RunningPill } from "@/components/planner/timer"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { lastDay } from "@/lib/days"
import { dayMonth, fromIso, shortDate } from "@/lib/format"
import type { Goal } from "@/lib/goal"
import { cn } from "@/lib/utils"

const card = "rounded-xl bg-card p-4 ring-1 ring-foreground/10 md:p-5"
const DAY = 24 * 3600_000

const days = (from: string, to: string) =>
  Math.round((fromIso(to).getTime() - fromIso(from).getTime()) / DAY)
const plural = new Intl.PluralRules("uk")
const daysLeft = (n: number) => {
  const form = plural.select(n)
  if (form === "one") return `Залишився ${n} день`
  return `Залишилось ${n} ${form === "few" ? "дні" : "днів"}`
}

export function GoalPage({ goal }: { goal: Goal }) {
  const { data, today, setGoalCount, goTo } = usePlanner()
  const left = days(today, goal.end)
  const done = data.tasks.filter((t) => t.status === "done").length
  return (
    <div className="max-w-5xl px-4 pt-4 pb-16 md:px-8 md:pt-6">
      <header className="mb-4 flex items-center gap-1 md:mb-5">
        <SidebarTrigger className="-ml-1.5 md:hidden" />
        <h1 className="text-2xl font-semibold tracking-tight">Ціль</h1>
        <RunningPill />
      </header>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={cn(card, "lg:col-span-2")}>
          <p className="text-muted-foreground">До {dayMonth(goal.end)}</p>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-balance md:text-3xl">
            {goal.title}
          </h2>
          <p className="mt-2 max-w-xl text-muted-foreground">{goal.note}</p>
          <div className="mt-5 flex justify-between gap-4 text-xs text-muted-foreground">
            <span>{shortDate(goal.start)}</span>
            <span className="font-medium text-foreground">
              {left > 0
                ? daysLeft(left)
                : left === 0
                  ? "Останній день"
                  : "Зима закінчилась"}
            </span>
            <span>{shortDate(goal.end)}</span>
          </div>
          <Bar className="mt-2" part={1 - left / days(goal.start, goal.end)} />
        </section>

        <section
          aria-label="Скільки вже є"
          className="grid grid-cols-2 gap-4 lg:col-span-2 lg:grid-cols-4"
        >
          {goal.counts.map((c) => {
            const value = data.goal[c.id] ?? 0
            return (
              <div key={c.id} className={card}>
                <h3 className="text-muted-foreground">{c.name}</h3>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <Value now={value} target={c.target} />
                  <span className="-mr-1 flex">
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`${c.name}: менше на 1`}
                      disabled={!value}
                      onClick={() => void setGoalCount(c.id, value - 1)}
                    >
                      <MinusIcon />
                    </Button>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`${c.name}: більше на 1`}
                      onClick={() => void setGoalCount(c.id, value + 1)}
                    >
                      <PlusIcon />
                    </Button>
                  </span>
                </div>
                <Bar className="mt-3" part={value / c.target} />
                <p className="mt-2 text-xs text-muted-foreground">{c.note}</p>
              </div>
            )
          })}
          <button
            type="button"
            onClick={() => goTo("tasks")}
            className={cn(
              card,
              "flex flex-col text-left transition-colors outline-none hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50"
            )}
          >
            <span className="text-muted-foreground">Задачі</span>
            <span className="mt-1 flex min-h-8 items-center">
              <Value now={done} target={data.tasks.length} />
            </span>
            <Bar
              className="mt-3"
              part={data.tasks.length ? done / data.tasks.length : 0}
            />
            <span className="mt-2 text-xs text-muted-foreground">
              рахуються самі
            </span>
          </button>
        </section>

        <section className={cn(card, "lg:col-span-2")}>
          <h2 className="mb-4 font-medium">Що робимо</h2>
          <ol>
            {goal.stages.map((s, i) => {
              const now = s.start <= today && today <= s.end
              const past = s.end < today
              const tasks = data.tasks.filter((t) => {
                const last = lastDay(t)
                return last && s.start <= last && last <= s.end
              })
              return (
                <li
                  key={s.start}
                  className="relative flex gap-3 pb-5 last:pb-0"
                >
                  {i < goal.stages.length - 1 && (
                    <span
                      aria-hidden
                      className="absolute top-6 bottom-0 left-[4.5px] w-px bg-border"
                    />
                  )}
                  <span
                    aria-hidden
                    className={cn(
                      "mt-1.5 size-2.5 shrink-0 rounded-full",
                      now || past
                        ? "bg-primary"
                        : "bg-muted ring-1 ring-border",
                      now && "ring-4 ring-primary/15"
                    )}
                  />
                  <div className="min-w-0 flex-1 md:grid md:grid-cols-[13rem_1fr_auto] md:gap-x-6">
                    <div>
                      <p className="flex items-center gap-2 font-medium">
                        {s.name}
                        {now && <Badge variant="secondary">зараз</Badge>}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {shortDate(s.start)} – {shortDate(s.end)}
                      </p>
                    </div>
                    <p className="text-muted-foreground max-md:mt-1">
                      {s.text}
                    </p>
                    {tasks.length > 0 && (
                      <p className="text-xs whitespace-nowrap text-muted-foreground tabular-nums max-md:mt-1 md:pt-0.5">
                        Задачі:{" "}
                        {tasks.filter((t) => t.status === "done").length} з{" "}
                        {tasks.length}
                      </p>
                    )}
                  </div>
                </li>
              )
            })}
          </ol>
        </section>

        <section className={card}>
          <h2 className="font-medium">Звідки прийдуть клієнти</h2>
          <ul className="mt-1">
            {goal.sources.map((s) => (
              <li key={s.name} className="border-b py-3 last:border-0">
                <p className="flex items-center gap-2">
                  <Dot color={s.color} />
                  <span className="flex-1 font-medium">{s.name}</span>
                  <span className="shrink-0 tabular-nums">{s.result}</span>
                </p>
                <p className="mt-1">{s.what}</p>
                <p className="text-muted-foreground">{s.why}</p>
              </li>
            ))}
          </ul>
          <p className="border-t pt-3 text-right font-medium">{goal.total}</p>
        </section>

        <div className="flex flex-col gap-4">
          <section className={card}>
            <h2 className="font-medium">Скільки людей треба в LinkedIn</h2>
            <p className="text-muted-foreground">Наш прогноз на всю зиму.</p>
            <ul className="mt-4 flex flex-col gap-3.5">
              {goal.funnel.map((f) => (
                <li key={f.name}>
                  <p className="flex justify-between gap-2">
                    <span>{f.name}</span>
                    <span className="font-medium tabular-nums">{f.shown}</span>
                  </p>
                  <Bar
                    className="mt-1.5"
                    color={goal.sources[0].color}
                    part={f.value / goal.funnel[0].value}
                  />
                </li>
              ))}
            </ul>
          </section>
          <section className={card}>
            <h2 className="mb-3 font-medium">Скільки витратимо</h2>
            <ul className="flex flex-col gap-1.5">
              {goal.money.map((m) => (
                <li key={m.name} className="flex justify-between gap-2">
                  <span>{m.name}</span>
                  <span className="font-medium tabular-nums">{m.sum}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-muted-foreground">{goal.moneyNote}</p>
          </section>
          <section className={card}>
            <h2 className="mb-1 font-medium">Чого поки не робимо</h2>
            <p className="text-muted-foreground">{goal.skip}</p>
          </section>
        </div>
      </div>
    </div>
  )
}

function Value({ now, target }: { now: number; target: number }) {
  return (
    <span className="tabular-nums">
      <span className="text-2xl font-semibold">{now}</span>
      <span className="text-muted-foreground"> з {target}</span>
    </span>
  )
}

function Bar({
  part,
  color = "var(--primary)",
  className,
}: {
  part: number
  color?: string
  className?: string
}) {
  return (
    <span
      aria-hidden
      className={cn("block h-1.5 rounded-full bg-muted", className)}
      style={cssColor(color)}
    >
      <span
        className="block h-full rounded-full bg-(--c)"
        style={{ width: `${Math.min(1, Math.max(0, part)) * 100}%` }}
      />
    </span>
  )
}
