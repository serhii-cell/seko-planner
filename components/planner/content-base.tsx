"use client"


import { cssColor } from "@/components/planner/bits"
import { SekoMark } from "@/components/planner/logo"
import { usePlanner } from "@/components/planner/store"
import { useSavedText } from "@/components/planner/use-saved-text"
import { Textarea } from "@/components/ui/textarea"
import { BASE_FIELDS, type BaseField } from "@/lib/types"
import { cn } from "@/lib/utils"

const FIELDS: Record<BaseField, { label: string; hint: string; placeholder: string; wide?: boolean }> = {
  audience: {
    label: "Для кого пишемо",
    hint: "Хто читає: ким працює, яка в нього компанія, що йому болить.",
    placeholder: "Фаундери й продакт-менеджери технічних продуктів: сервіси для розробників, дані, інфраструктура.",
  },
  topics: {
    label: "Про що пишемо",
    hint: "3–5 тем, кожна з нового рядка.",
    placeholder: "UX для технічних продуктів\nNDA-кейси: до і після\nМіні-аудити",
  },
  voice: {
    label: "Як звучимо",
    hint: "2–3 речення: як ти говориш із клієнтом.",
    placeholder: "Просто й по суті, як інженер з інженером. Показуємо на прикладі, а не обіцяємо.",
  },
  avoid: {
    label: "Чого не пишемо",
    hint: "Слова й прийоми, яких не вживаємо.",
    placeholder: "Без «революційний», «синергія», «унікальний підхід». Без емодзі через слово.",
  },
  ours: {
    label: "Наші пости",
    hint: "Встав 3–5 своїх старих постів, щоб Claude чув, як ти пишеш. Між постами залиш порожній рядок.",
    placeholder: "Встав сюди свої пости…",
    wide: true,
  },
  brand: {
    label: "Бренд: кольори й шрифти",
    hint: "Коди кольорів і назви шрифтів. Лого завжди «S» зі слова Seko.",
    placeholder: "#111111 текст\n#FFFFFF фон\n#2B7FFF акцент\nШрифт: Geist",
  },
}

export function ContentBase() {
  const { data } = usePlanner()
  const needs = [
    !data.base.voice?.trim() && "2–3 речення про те, як ти хочеш звучати, у поле «Як звучимо»",
    !data.base.ours?.trim() && "3–5 твоїх старих постів, у поле «Наші пости»",
  ].filter(Boolean)
  return (
    <div className="flex max-w-5xl flex-col gap-4">
      {needs.length > 0 && (
        <div className="rounded-xl bg-muted p-4">
          <p className="font-medium">Що мені від тебе треба для початку:</p>
          <ul className="mt-1 list-disc pl-5 text-muted-foreground">
            {needs.map((n) => (
              <li key={n as string}>{n}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        {BASE_FIELDS.map((f) => (
          <Card key={f} field={f} />
        ))}
      </div>
    </div>
  )
}

function Card({ field }: { field: BaseField }) {
  const { data, setBase } = usePlanner()
  const { text, setText, commit } = useSavedText(`base:${field}`, data.base[field] ?? "", (t) => setBase(field, t))
  const f = FIELDS[field]
  const colors = field === "brand" ? [...new Set(text.match(/#(?:[0-9a-f]{6}|[0-9a-f]{3})\b/gi) ?? [])] : []
  return (
    <section
      className={cn("flex flex-col gap-2 rounded-xl bg-card p-4 ring-1 ring-foreground/10 md:p-5", f.wide && "lg:row-span-2")}
    >
      <label htmlFor={`base-${field}`} className="font-medium">
        {f.label}
      </label>
      <p className="-mt-1 text-xs text-muted-foreground">{f.hint}</p>
      {field === "brand" && (
        <div className="flex flex-wrap items-center gap-2 py-1">
          <span className="grid size-10 place-items-center rounded-lg bg-foreground text-background">
            <SekoMark className="h-5" />
          </span>
          {colors.map((c) => (
            <span
              key={c}
              title={c}
              style={cssColor(c)}
              className="size-10 rounded-lg bg-(--c) ring-1 ring-foreground/10"
            />
          ))}
        </div>
      )}
      <Textarea
        id={`base-${field}`}
        value={text}
        maxLength={40000}
        placeholder={f.placeholder}
        className={cn("leading-relaxed", f.wide ? "min-h-72 lg:flex-1" : "min-h-24")}
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
      />
    </section>
  )
}
