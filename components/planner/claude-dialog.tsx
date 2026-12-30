"use client"

import { CopyIcon } from "lucide-react"
import * as React from "react"
import { toast } from "sonner"

import { usePlanner } from "@/components/planner/store"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import * as api from "@/lib/actions"
import { copy } from "@/lib/copy"
import { ago } from "@/lib/format"

type Status = Awaited<ReturnType<typeof api.claudeKey>>

export function ClaudeDialog({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Підключити Claude</DialogTitle>
          <DialogDescription>
            Claude зможе переглядати, створювати й змінювати задачі, пости й
            картки компаній, а перед постом читати Базу й референси. Видаляти
            він нічого не може.
          </DialogDescription>
        </DialogHeader>
        {/* the content is gone once the window closes, and the key with it */}
        <Body />
      </DialogContent>
    </Dialog>
  )
}

function Body() {
  const [status, setStatus] = React.useState<Status>()
  const [key, setKey] = React.useState("")
  const [busy, setBusy] = React.useState(false)

  const attempt = async (work: () => Promise<void>) => {
    setBusy(true)
    try {
      await work()
    } catch {
      toast.error("Не вийшло. Перевір інтернет і спробуй ще раз.")
    }
    setBusy(false)
  }
  React.useEffect(() => {
    let here = true
    api.claudeKey().then(
      (s) => here && setStatus(s),
      () => here && toast.error("Не вийшло. Перевір інтернет і спробуй ще раз.")
    )
    return () => {
      here = false
    }
  }, [])

  const create = () =>
    attempt(async () =>
      setKey(
        await api.createClaudeKey(
          Intl.DateTimeFormat().resolvedOptions().timeZone
        )
      )
    )
  const remove = () =>
    attempt(async () => {
      await api.removeClaudeKey()
      setStatus(null)
      toast.success("Claude відключено")
    })

  if (key) return <Steps apiKey={key} again={!!status} />
  if (status === undefined) return <Skeleton className="h-8 w-full" />
  if (!status)
    return (
      <DialogFooter>
        <Button disabled={busy} onClick={create}>
          Створити ключ
        </Button>
      </DialogFooter>
    )
  return (
    <>
      <p>
        {status.lastUsedAt
          ? `Підключено. Claude заходив ${ago(status.lastUsedAt)}.`
          : "Ключ створено, але Claude ще не заходив."}
        <span className="mt-1 block text-muted-foreground">
          Якщо створити новий ключ, старий перестане працювати і Claude
          доведеться підключити ще раз.
        </span>
      </p>
      <DialogFooter>
        <Button
          variant="destructive"
          disabled={busy}
          onClick={remove}
          className="sm:mr-auto"
        >
          Відключити
        </Button>
        <Button variant="outline" disabled={busy} onClick={create}>
          Створити новий ключ
        </Button>
      </DialogFooter>
    </>
  )
}

function Steps({ apiKey, again }: { apiKey: string; again: boolean }) {
  const { claude } = usePlanner().data
  const [since] = React.useState(() => Date.now() - 10_000)
  const connected =
    !!claude?.lastUsedAt && Date.parse(claude.lastUsedAt) > since
  const url = `${window.location.origin}/api/mcp`
  const link = new URL("https://claude.ai/customize/connectors")
  link.search = new URLSearchParams({
    modal: "add-custom-connector",
    connectorName: "Seko Workspace",
    connectorUrl: url,
  })
    .toString()
    .replaceAll("+", "%20")
  return (
    <ol className="flex flex-col gap-4">
      <Step n={1} title="Скопіюй ключ">
        <Copy label="Ключ" value={apiKey} />
        <p className="text-muted-foreground">
          Його видно лише зараз. Нікому не надсилай, і в чат Claude теж.
        </p>
      </Step>
      <Step n={2} title="Відкрий Claude">
        <Button
          variant="outline"
          nativeButton={false}
          render={<a href={link.href} target="_blank" rel="noreferrer" />}
        >
          Відкрити Claude
        </Button>
        {again && (
          <p className="text-muted-foreground">
            Спершу видали там старе підключення «Seko Workspace».
          </p>
        )}
        <p className="text-muted-foreground">
          Якщо він попросить адресу, вона тут:
        </p>
        <Copy label="Адреса" value={url} />
      </Step>
      <Step n={3} title="Встав ключ">
        <p className="text-muted-foreground">
          У «Sign-in method» вибери «API key», встав ключ, «Send as» не чіпай і
          натисни «Add».
        </p>
        <p role="status" className="flex items-center gap-2 font-medium">
          <span
            className={
              connected
                ? "size-2 rounded-full bg-(--status-review)"
                : "size-2 animate-pulse rounded-full bg-(--status-todo)"
            }
          />
          {connected ? "Готово, Claude підключено" : "Чекаю на Claude…"}
        </p>
      </Step>
    </ol>
  )
}

function Step({
  n,
  title,
  children,
}: {
  n: number
  title: string
  children: React.ReactNode
}) {
  return (
    <li className="flex gap-3">
      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-muted text-xs font-medium">
        {n}
      </span>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
        <span className="leading-6 font-medium">{title}</span>
        {children}
      </div>
    </li>
  )
}

function Copy({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex w-full gap-2">
      <Input
        readOnly
        aria-label={label}
        value={value}
        onFocus={(e) => e.target.select()}
        className="min-w-0 flex-1"
      />
      <Button
        variant="outline"
        onClick={(e) => void copy(value, e.currentTarget)}
      >
        <CopyIcon />
        Копіювати
      </Button>
    </div>
  )
}
