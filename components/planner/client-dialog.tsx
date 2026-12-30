"use client"

import { CheckIcon, CopyIcon, ExternalLinkIcon, Trash2Icon, XIcon } from "lucide-react"
import * as React from "react"
import { toast } from "sonner"

import { Dot, Linked, PersonAvatar, RichText } from "@/components/planner/bits"
import { useMoveClient } from "@/components/planner/client-move"
import { usePlanner } from "@/components/planner/store"
import { useSavedText } from "@/components/planner/use-saved-text"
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
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import * as api from "@/lib/actions"
import { nextSearch } from "@/lib/client-search"
import { copy } from "@/lib/copy"
import { ago } from "@/lib/format"
import {
  ADVICE,
  CLIENT_STATUS,
  CLIENT_STATUSES,
  type Client,
  type ClientCard,
  type ClientFeedItem,
  type ClientStatus,
  type Finding,
  type Verdict,
} from "@/lib/types"
import { cn } from "@/lib/utils"

/** The next steps offered next to the status. */
const NEXT: Record<ClientStatus, ClientStatus[]> = {
  new: ["sent", "nofit"],
  sent: ["talk"],
  talk: ["client", "refused"],
  client: [],
  refused: [],
  nofit: [],
}
const MAX_WORDS = 80

export function ClientDialog({ clientId, onClose }: { clientId: string | null; onClose: () => void }) {
  const { data } = usePlanner()
  const client = data.clients.find((c) => c.id === clientId)
  return (
    <Dialog
      open={!!client}
      onOpenChange={(open) => {
        if (open) return
        // Escape or a click outside closes before the field loses focus: save it first
        ;(document.activeElement as HTMLElement | null)?.blur?.()
        onClose()
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="flex flex-col gap-0 overflow-hidden p-0 max-sm:inset-0 max-sm:h-dvh max-sm:max-w-none max-sm:translate-none max-sm:rounded-none sm:h-[min(820px,calc(100dvh-3rem))] sm:max-w-[min(1040px,calc(100vw-3rem))]"
      >
        {client && <Content key={client.id} client={client} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}

function Content({ client, onClose }: { client: Client; onClose: () => void }) {
  const { removeClient } = usePlanner()
  const { move, reasonDialog } = useMoveClient()
  const [card, setCard] = React.useState<ClientCard | null>(null)
  const [failed, setFailed] = React.useState(false)
  const waiting = client.waiting && client.status === "new"

  // The board has only the short version. Loaded again after a change, from here or elsewhere.
  const key = [client.status, client.waiting, client.comments, client.updatedAt].join()
  React.useEffect(() => {
    let alive = true
    api.getClient(client.id).then(
      (c) => {
        if (!alive) return
        setCard(c)
        setFailed(false)
      },
      () => alive && setFailed(true)
    )
    return () => {
      alive = false
    }
  }, [client.id, key])

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 border-b py-3 pr-3 pl-4 sm:pl-6">
        <StatusSelect value={client.status} onChange={(s) => move(client.id, s)} />
        <div className="flex gap-2 max-sm:order-last max-sm:w-full max-sm:*:flex-1">
          {NEXT[client.status]
            .filter((s) => !(waiting && s === "sent"))
            .map((s, i) => (
              <Button key={s} size="sm" variant={i || waiting ? "outline" : "default"} onClick={() => move(client.id, s)}>
                {CLIENT_STATUS[s].one}
              </Button>
            ))}
        </div>
        <span className="flex-1" />
        <AlertDialog>
          <AlertDialogTrigger
            render={<Button variant="ghost" size="icon" aria-label="Видалити компанію" className="text-muted-foreground" />}
          >
            <Trash2Icon />
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Видалити компанію?</AlertDialogTitle>
              <AlertDialogDescription>
                Разом з контактами й коментарями. Claude зможе запропонувати її знову. Щоб цього не сталося, обери «Не
                підходить».
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Скасувати</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                onClick={() => {
                  onClose()
                  void removeClient(client.id)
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
      <div className="min-h-0 flex-1 overflow-y-auto md:grid md:grid-cols-[minmax(0,1fr)_320px] md:overflow-hidden">
        <div className="flex flex-col gap-6 p-4 sm:p-6 md:overflow-y-auto">
          <header className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-baseline gap-x-2.5">
              <DialogTitle className="text-xl leading-snug font-semibold tracking-tight wrap-anywhere">
                {client.name}
              </DialogTitle>
              <span className="text-[13px] text-muted-foreground">{client.country}</span>
            </div>
            {waiting ? <Waiting /> : card?.about && <p className="wrap-anywhere">{card.about}</p>}
            {!!card?.links.length && (
              <div className="mt-1 flex flex-wrap gap-x-3.5 gap-y-1.5">
                {card.links.map((l) => (
                  <Source key={l.url} url={l.url}>
                    {l.title}
                  </Source>
                ))}
              </div>
            )}
          </header>
          {card ? (
            <Details client={client} card={card} setCard={setCard} />
          ) : failed ? (
            <p className="text-muted-foreground">Не вдалося відкрити картку. Перевір інтернет і спробуй ще раз.</p>
          ) : (
            <>
              <Skeleton className="h-24" />
              <Skeleton className="h-40" />
            </>
          )}
        </div>
        <Feed client={client} feed={card?.feed ?? null} setFeed={(feed) => setCard((c) => c && { ...c, feed })} />
      </div>
      {reasonDialog}
    </>
  )
}

function StatusSelect({ value, onChange }: { value: ClientStatus; onChange: (v: ClientStatus) => void }) {
  const item = (s: ClientStatus) => (
    <span className="flex items-center gap-2">
      <Dot color={CLIENT_STATUS[s].color} />
      {CLIENT_STATUS[s].one}
    </span>
  )
  return (
    <Select value={value} onValueChange={(v) => v && onChange(v)}>
      <SelectTrigger size="sm" aria-label="Статус">
        <SelectValue>{item}</SelectValue>
      </SelectTrigger>
      <SelectContent align="start" alignItemWithTrigger={false}>
        {CLIENT_STATUSES.map((s) => (
          <SelectItem key={s} value={s}>
            {item(s)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function Waiting() {
  const next = nextSearch(usePlanner().data.clientSearch)
  return (
    <p>
      {next
        ? `Claude перевірить компанію під час наступного пошуку: ${next}.`
        : "Пошук вимкнено. Claude перевірить компанію, коли його ввімкнути."}
    </p>
  )
}

function Source({ url, children }: { url: string; children: React.ReactNode }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 text-[13px] whitespace-nowrap text-muted-foreground underline underline-offset-3 hover:text-foreground"
    >
      {children}
      <ExternalLinkIcon className="size-3" />
    </a>
  )
}

function Section({ title, aside, children }: { title: string; aside?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-medium">{title}</h3>
        {aside && <span className="text-[13px] text-muted-foreground tabular-nums">{aside}</span>}
      </div>
      {children}
    </section>
  )
}

function Details({
  client,
  card,
  setCard,
}: {
  client: Client
  card: ClientCard
  setCard: React.Dispatch<React.SetStateAction<ClientCard | null>>
}) {
  const { setVerdict, saveClientMessage } = usePlanner()
  const ended = client.status === "refused" || client.status === "nofit"
  const advice = client.status === "new" && card.advice && ADVICE[card.advice]
  const judge = (f: Finding, verdict: Verdict) => {
    const next = f.verdict === verdict ? null : verdict
    const put = (v: Verdict | null) =>
      setCard((c) => c && { ...c, findings: c.findings.map((x) => (x.id === f.id ? { ...x, verdict: v } : x)) })
    put(next)
    void setVerdict(client.id, f.id, next).then((ok) => ok || put(f.verdict))
  }
  return (
    <>
      {ended && client.reason && (
        <p className="rounded-lg bg-muted px-3 py-2.5 wrap-anywhere">
          <span className="font-medium">Причина:</span> {client.reason}
        </p>
      )}
      {card.note && (
        <Section title="Що ми розповіли Claude">
          <p className="rounded-lg bg-muted px-3 py-2.5 wrap-anywhere whitespace-pre-wrap">
            <Linked text={card.note} />
          </p>
        </Section>
      )}
      {(advice || card.service) && (
        <section className="flex flex-col gap-2.5 rounded-lg bg-muted p-4">
          <h3 className="font-medium">Що радить Claude</h3>
          <dl className="grid gap-x-5 gap-y-2.5 sm:grid-cols-[auto_minmax(0,1fr)] *:[dt]:text-muted-foreground max-sm:*:[dt]:-mb-2">
            {advice && (
              <>
                <dt>Коли писати</dt>
                <dd>
                  <span className="block font-medium">{advice.name}</span>
                  <span className="text-muted-foreground">{advice.why}</span>
                </dd>
              </>
            )}
            {card.service && (
              <>
                <dt>Чим допомогти</dt>
                <dd>
                  <span className="block font-medium">{card.service}</span>
                  <span className="text-muted-foreground">{card.help}</span>
                </dd>
              </>
            )}
          </dl>
        </section>
      )}
      {card.reasons.length > 0 && (
        <Section title={card.advice === "later" ? "Чому компанія в списку" : "Чому варто написати зараз"}>
          <ul className="flex flex-col gap-2.5">
            {card.reasons.map((r, i) => (
              <li key={i} className="flex gap-2.5">
                <CheckIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <span className="min-w-0 wrap-anywhere">
                  {r.text} {r.url && <Source url={r.url}>джерело</Source>}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {card.contacts.length > 0 && (
        <Section title="Кому писати">
          <ul className="flex flex-col gap-2">
            {card.contacts.map((p, i) => (
              <li key={i} className="flex items-start gap-3 rounded-lg border px-3 py-2.5">
                <div className="min-w-0 flex-1 wrap-anywhere">
                  <span className="font-medium">{p.name}</span> <span className="text-muted-foreground">{p.role}</span>
                  <p className="text-[13px] text-muted-foreground">{p.why}</p>
                </div>
                {p.url && (
                  <Button
                    size="sm"
                    variant="outline"
                    nativeButton={false}
                    render={<a href={p.url} target="_blank" rel="noreferrer" aria-label={`${p.name}, відкрити профіль`} />}
                  >
                    {/(^|\.)linkedin\.com$/.test(new URL(p.url).hostname) ? "LinkedIn" : "Профіль"}
                    <ExternalLinkIcon />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Section>
      )}
      {card.findings.length > 0 && (
        <Section
          title="Що побачили на сайті"
          aside={`підтверджено ${card.findings.filter((f) => f.verdict === "yes").length} з ${card.findings.length}`}
        >
          <ul className="flex flex-col gap-2">
            {card.findings.map((f) => (
              <li
                key={f.id}
                className={cn(
                  "flex items-center gap-x-3.5 gap-y-2 rounded-lg border px-3 py-2.5 max-sm:flex-col max-sm:items-stretch",
                  f.verdict === "yes" && "border-(--status-review)/45"
                )}
              >
                <span className="min-w-0 flex-1 wrap-anywhere">
                  <span className={cn(f.verdict === "no" && "text-muted-foreground line-through")}>{f.text}</span>{" "}
                  {f.url && <Source url={f.url}>сторінка</Source>}
                </span>
                <span className="flex gap-1">
                  <Button
                    size="sm"
                    variant="outline"
                    aria-pressed={f.verdict === "yes"}
                    className="aria-pressed:border-transparent aria-pressed:bg-[color-mix(in_oklab,var(--status-review)_14%,var(--card))]! aria-pressed:text-[#008236] dark:aria-pressed:text-[#05df72]"
                    onClick={() => judge(f, "yes")}
                  >
                    <CheckIcon />
                    Так є
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    aria-pressed={f.verdict === "no"}
                    className="aria-pressed:border-transparent aria-pressed:bg-destructive/10! aria-pressed:text-destructive"
                    onClick={() => judge(f, "no")}
                  >
                    <XIcon />
                    Помилка
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {!client.waiting && (
        <Message
          id={client.id}
          value={card.message}
          onSave={(message) => {
            setCard((c) => c && { ...c, message })
            return saveClientMessage(client.id, message)
          }}
        />
      )}
    </>
  )
}

function Message({ id, value, onSave }: { id: string; value: string; onSave: (text: string) => Promise<boolean> }) {
  const { text, setText, commit } = useSavedText(`client:${id}`, value, onSave)
  const words = text.trim() ? text.trim().split(/\s+/).length : 0
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-medium">Чернетка повідомлення</h3>
        <span className="flex items-center gap-2">
          {words > 0 && (
            <span
              className={cn("text-xs text-muted-foreground tabular-nums", words > MAX_WORDS && "text-(--status-doing)")}
            >
              Слів: {words} із {MAX_WORDS}
            </span>
          )}
          <Button size="xs" variant="outline" disabled={!words} onClick={(e) => void copy(text, e.currentTarget)}>
            <CopyIcon />
            Копіювати
          </Button>
        </span>
      </div>
      <Textarea
        value={text}
        maxLength={5000}
        aria-label="Чернетка повідомлення"
        placeholder="Чернетки ще немає"
        className="min-h-36 text-base leading-relaxed md:text-sm"
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
      />
    </section>
  )
}

function Feed({
  client,
  feed,
  setFeed,
}: {
  client: Client
  feed: ClientFeedItem[] | null
  setFeed: (feed: ClientFeedItem[]) => void
}) {
  const { setClientComments } = usePlanner()
  const [text, setText] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const end = React.useRef<HTMLDivElement>(null)

  const save = async (action: () => Promise<ClientFeedItem[]>) => {
    setBusy(true)
    try {
      const next = await action()
      setFeed(next)
      setClientComments(client.id, next.filter((f) => f.kind === "comment").length)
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
    if (await save(() => api.addClientComment(client.id, body))) {
      setText("")
      end.current?.scrollIntoView({ block: "nearest" })
    }
  }

  return (
    <aside className="flex flex-col border-t bg-sidebar md:min-h-0 md:border-t-0 md:border-l">
      <h3 className="px-4 pt-4 pb-2 font-medium">Коментарі й історія</h3>
      <div className="flex flex-1 flex-col gap-4 px-4 py-2 md:overflow-y-auto">
        {!feed && <Skeleton className="h-12" />}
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
                    onClick={() => save(() => api.deleteClientComment(client.id, f.id))}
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
              {historyText(f, !!client.waiting || feed.some((x) => x.kind === "check"))} · {ago(f.createdAt)}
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

/** `asked`: a person added the company for Claude to check. */
function historyText(f: ClientFeedItem, asked: boolean) {
  switch (f.kind) {
    case "create":
      return asked ? "Передано Claude" : "Claude додав картку"
    case "check":
      return "Claude перевірив компанію"
    case "status":
      return `${CLIENT_STATUS[f.before as ClientStatus]?.one} → ${CLIENT_STATUS[f.body as ClientStatus]?.one}`
  }
}
