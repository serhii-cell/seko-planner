"use client"

import * as React from "react"
import { toast } from "sonner"

import { usePlanner } from "@/components/planner/store"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import { CLIENT_STATUS, type Client, type ClientStatus } from "@/lib/types"

type Ended = "refused" | "nofit"
const ASK: Record<Ended, { title: (name: string) => string; why: string; often: string[] }> = {
  nofit: {
    title: (name) => `Чому ${name} не підходить?`,
    why: "Claude врахує причину, коли шукатиме далі.",
    often: ["Велика команда дизайну", "Немає грошей", "Не наша галузь", "Це агенція"],
  },
  refused: {
    title: (name) => `Чому ${name} відмовили?`,
    why: "Щоб памʼятати, якщо повернемось до них пізніше.",
    often: ["Взяли людину в штат", "Немає бюджету", "Не зараз", "Обрали інших"],
  },
}

/**
 * Moves a company to another column: asks why when it ends there, and offers to
 * take the move back. Whoever uses it renders `reasonDialog`: opened from the card's
 * window it has to live inside that window.
 */
export function useMoveClient() {
  const { data, patchClient } = usePlanner()
  const [asked, setAsked] = React.useState<{ client: Client; status: Ended } | null>(null)

  const finish = (c: Client, status: ClientStatus, reason?: string) => {
    void patchClient(c.id, { status, ...(reason !== undefined && { reason }) })
    toast(`${c.name}: ${CLIENT_STATUS[status].one}`, {
      action: {
        label: "Повернути",
        onClick: () => void patchClient(c.id, { status: c.status, reason: c.reason }),
      },
    })
  }
  const move = (id: string, status: ClientStatus) => {
    const client = data.clients.find((c) => c.id === id)
    if (!client || client.status === status) return
    if (status === "refused" || status === "nofit") setAsked({ client, status })
    else finish(client, status)
  }
  const reasonDialog = (
    <Dialog open={!!asked} onOpenChange={(o) => !o && setAsked(null)}>
      <DialogContent className="sm:max-w-md">
        {asked && (
          <Reason
            key={asked.client.id + asked.status}
            {...asked}
            onSave={(reason) => {
              finish(asked.client, asked.status, reason)
              setAsked(null)
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
  return { move, reasonDialog }
}

function Reason({
  client,
  status,
  onSave,
}: {
  client: Client
  status: Ended
  onSave: (reason: string) => void
}) {
  const [text, setText] = React.useState(client.reason)
  const { title, why, often } = ASK[status]
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        onSave(text.trim())
      }}
    >
      <DialogHeader>
        <DialogTitle className="pr-6 leading-snug wrap-anywhere">{title(client.name)}</DialogTitle>
        <DialogDescription>{why}</DialogDescription>
      </DialogHeader>
      <div className="flex flex-wrap gap-1.5">
        {often.map((o) => (
          <Button key={o} type="button" variant="outline" aria-pressed={text === o} onClick={() => setText(o)}>
            {o}
          </Button>
        ))}
      </div>
      <Textarea
        autoFocus
        value={text}
        maxLength={1000}
        aria-label="Причина"
        placeholder="Або напиши своїми словами"
        onChange={(e) => setText(e.target.value)}
      />
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>Скасувати</DialogClose>
        <Button type="submit">Зберегти</Button>
      </DialogFooter>
    </form>
  )
}
