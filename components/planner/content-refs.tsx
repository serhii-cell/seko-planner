"use client"

import { ExternalLinkIcon, ImagePlusIcon, LinkIcon, PlusIcon, Trash2Icon } from "lucide-react"
import * as React from "react"

import { usePlanner, type RefDraft } from "@/components/planner/store"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { picture } from "@/lib/image"
import { REF_KIND, REF_KINDS, type Reference, type RefKind } from "@/lib/types"
import { cn } from "@/lib/utils"

const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "")
  } catch {
    return url
  }
}

export function References() {
  const { data } = usePlanner()
  const [kind, setKind] = React.useState<RefKind | null>(null)
  const [editing, setEditing] = React.useState<Reference | "new" | null>(null)
  const shown = data.references.filter((r) => !kind || r.kind === kind).toReversed()
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Показати">
          {[null, ...REF_KINDS].map((k) => (
            <Button
              key={k ?? "all"}
              size="sm"
              variant={kind === k ? "secondary" : "ghost"}
              aria-pressed={kind === k}
              onClick={() => setKind(k)}
            >
              {k ? REF_KIND[k] : "Усі"}
              <span className="text-muted-foreground tabular-nums">
                {data.references.filter((r) => !k || r.kind === k).length}
              </span>
            </Button>
          ))}
        </div>
        <Button className="ml-auto" onClick={() => setEditing("new")}>
          <PlusIcon />
          Додати референс
        </Button>
      </div>

      {data.references.length === 0 ? (
        <div className="flex max-w-xl flex-col items-start gap-2 rounded-xl bg-card p-5 ring-1 ring-foreground/10">
          <h2 className="text-base font-medium">Референсів поки немає</h2>
          <p className="text-muted-foreground">
            Додай 5–10 чужих постів, каруселей чи обкладинок, які тобі подобаються: картинкою або посиланням. До кожного один
            рядок, чим саме подобається. Claude дивиться на них, коли пише пост для того ж каналу.
          </p>
          <Button variant="outline" className="mt-1" onClick={() => setEditing("new")}>
            <PlusIcon />
            Додати перший
          </Button>
        </div>
      ) : (
        <div className="columns-1 gap-4 sm:columns-2 xl:columns-3 2xl:columns-4">
          {shown.map((r) => (
            <Card key={r.id} reference={r} onOpen={() => setEditing(r)} />
          ))}
        </div>
      )}
      <RefDialog editing={editing} onClose={() => setEditing(null)} />
    </div>
  )
}

function Card({ reference: r, onOpen }: { reference: Reference; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="mb-4 flex w-full break-inside-avoid flex-col overflow-hidden rounded-xl bg-card text-left ring-1 ring-foreground/10 outline-none hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {r.image ? (
        // eslint-disable-next-line @next/next/no-img-element -- our own small copy, behind the sign-in
        <img src={picture(r.image, true)} alt="" className="w-full bg-muted" />
      ) : (
        <span className="flex h-24 items-center justify-center gap-2 bg-muted px-4 text-muted-foreground">
          <LinkIcon className="size-4 shrink-0" />
          <span className="truncate">{r.url ? host(r.url) : "Без картинки"}</span>
        </span>
      )}
      <span className="flex flex-col gap-1.5 p-3">
        <span className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="rounded-sm bg-muted px-1.5 py-0.5 font-medium text-foreground">{REF_KIND[r.kind]}</span>
          {r.url && r.image && <span className="truncate">{host(r.url)}</span>}
        </span>
        {r.why ? <span>{r.why}</span> : <span className="text-muted-foreground">Чим подобається — не написано</span>}
      </span>
    </button>
  )
}

function RefDialog({ editing, onClose }: { editing: Reference | "new" | null; onClose: () => void }) {
  return (
    <Dialog open={!!editing} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{editing === "new" ? "Новий референс" : "Референс"}</DialogTitle>
        </DialogHeader>
        {editing && (
          <RefForm key={editing === "new" ? "new" : editing.id} reference={editing === "new" ? null : editing} onClose={onClose} />
        )}
      </DialogContent>
    </Dialog>
  )
}

function RefForm({ reference, onClose }: { reference: Reference | null; onClose: () => void }) {
  const { saveReference, removeReference } = usePlanner()
  const [ref, setRef] = React.useState<RefDraft>(() =>
    reference
      ? { id: reference.id, kind: reference.kind, url: reference.url, why: reference.why }
      : { id: crypto.randomUUID(), kind: "linkedin", url: null, why: "" }
  )
  // the save can outlive the window: then it must not close the next one
  const alive = React.useRef(true)
  React.useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  const [file, setFile] = React.useState<File | null>(null)
  const [preview, setPreview] = React.useState<string | null>(null)
  const [busy, setBusy] = React.useState(false)
  const [sure, setSure] = React.useState(false)
  const input = React.useRef<HTMLInputElement>(null)
  React.useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview])

  const choose = (f: File | null | undefined) => {
    if (!f || !f.type.startsWith("image/")) return
    setFile(f)
    setPreview(URL.createObjectURL(f))
  }
  const url = ref.url?.trim() ?? ""
  const badUrl = !!url && !/^https?:\/\/\S+\.\S+/.test(url)
  const image = preview ?? (reference?.image ? picture(reference.image, true) : null)
  const ok = (!!url || !!image) && !badUrl

  return (
    <form
      className="flex flex-col gap-4"
      onPaste={(e) => choose([...e.clipboardData.files].find((f) => f.type.startsWith("image/")))}
      onSubmit={async (e) => {
        e.preventDefault()
        if (!ok || busy) return
        setBusy(true)
        const saved = await saveReference({ ...ref, url: url || null, why: ref.why.trim() }, file ?? undefined)
        if (!alive.current) return
        if (saved) onClose()
        else setBusy(false)
      }}
    >
      <div
        className="relative overflow-hidden rounded-lg border border-dashed"
        onDragOver={(e) => e.dataTransfer.types.includes("Files") && e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          choose(e.dataTransfer.files[0])
        }}
      >
        {image ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- a local preview or our own small copy */}
            <img src={image} alt="" className="max-h-72 w-full object-contain" />
            <Button
              type="button"
              size="xs"
              variant="secondary"
              className="absolute right-2 bottom-2"
              onClick={() => input.current?.click()}
            >
              Замінити
            </Button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => input.current?.click()}
            className="flex h-36 w-full flex-col items-center justify-center gap-1.5 text-muted-foreground outline-none hover:bg-muted/50 hover:text-foreground focus-visible:bg-muted/50"
          >
            <ImagePlusIcon className="size-5" />
            Вибери картинку, перетягни або встав (Cmd+V)
          </button>
        )}
        <input ref={input} type="file" accept="image/*" hidden onChange={(e) => choose(e.target.files?.[0])} />
      </div>

      <label className="flex flex-col gap-1.5">
        <span className="text-xs text-muted-foreground">Посилання {image ? "(можна без нього)" : ""}</span>
        <Input
          value={ref.url ?? ""}
          inputMode="url"
          placeholder="https://www.linkedin.com/posts/…"
          aria-invalid={badUrl}
          maxLength={2000}
          onChange={(e) => setRef({ ...ref, url: e.target.value })}
        />
      </label>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs text-muted-foreground">Що це</span>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Що це">
          {REF_KINDS.map((k) => (
            <Button
              key={k}
              type="button"
              size="sm"
              role="radio"
              aria-checked={ref.kind === k}
              variant={ref.kind === k ? "default" : "outline"}
              onClick={() => setRef({ ...ref, kind: k })}
            >
              {REF_KIND[k]}
            </Button>
          ))}
        </div>
      </div>

      <label className="flex flex-col gap-1.5">
        <span className="text-xs text-muted-foreground">Чим подобається</span>
        <Input
          value={ref.why}
          maxLength={500}
          placeholder="Один рядок: заголовок, структура, як подано цифри…"
          onChange={(e) => setRef({ ...ref, why: e.target.value })}
        />
      </label>

      <DialogFooter className={cn(reference && "sm:justify-between")}>
        {reference &&
          (sure ? (
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                void removeReference(reference.id)
                onClose()
              }}
            >
              <Trash2Icon />
              Так, видалити
            </Button>
          ) : (
            <Button type="button" variant="ghost" className="text-muted-foreground" onClick={() => setSure(true)}>
              <Trash2Icon />
              Видалити
            </Button>
          ))}
        <div className="flex gap-2 max-sm:flex-col-reverse">
          {reference?.url && (
            <Button
              type="button"
              variant="outline"
              nativeButton={false}
              render={<a href={reference.url} target="_blank" rel="noreferrer" />}
            >
              <ExternalLinkIcon />
              Відкрити
            </Button>
          )}
          <Button type="submit" disabled={!ok || busy}>
            {busy ? "Зберігаю…" : "Зберегти"}
          </Button>
        </div>
      </DialogFooter>
      {!ok && !badUrl && <p className="-mt-2 text-xs text-muted-foreground">Потрібна картинка або посилання.</p>}
      {badUrl && <p className="-mt-2 text-xs text-destructive">Посилання має починатися з https://</p>}
    </form>
  )
}
