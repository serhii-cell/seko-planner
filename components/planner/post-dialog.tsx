"use client"

import { CopyIcon, ImagePlusIcon, Trash2Icon, XIcon } from "lucide-react"
import * as React from "react"
import { toast } from "sonner"

import { Dot, PersonAvatar, RichText } from "@/components/planner/bits"
import { BlogText } from "@/components/planner/blog-editor"
import { DateField, Field } from "@/components/planner/fields"
import { ChannelTag } from "@/components/planner/posts-views"
import { usePlanner, type PostDraft } from "@/components/planner/store"
import { SavedText } from "@/components/planner/task-dialog"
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
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import * as api from "@/lib/actions"
import { copy } from "@/lib/copy"
import { ago } from "@/lib/format"
import { picture } from "@/lib/image"
import { plainText } from "@/lib/plain-text"
import { CHANNELS, STAGE, STAGES, type Post, type PostChannel, type PostComment, type PostStage } from "@/lib/types"
import { cn } from "@/lib/utils"

/** How long a post may be, where the network sets a limit. */
const LIMIT: Partial<Record<PostChannel, number>> = { linkedin: 3000, instagram: 2200 }

export function StageSelect({ value, onChange }: { value: PostStage; onChange: (v: PostStage) => void }) {
  const item = (s: PostStage) => (
    <span className="flex items-center gap-2">
      <Dot color={STAGE[s].color} />
      {STAGE[s].name}
    </span>
  )
  return (
    <Select value={value} onValueChange={(v) => v && onChange(v)}>
      <SelectTrigger size="sm" aria-label="Етап">
        <SelectValue>{item}</SelectValue>
      </SelectTrigger>
      <SelectContent align="start" alignItemWithTrigger={false}>
        {STAGES.map((s) => (
          <SelectItem key={s} value={s}>
            {item(s)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function ChannelSelect({ value, onChange }: { value: PostChannel; onChange: (v: PostChannel) => void }) {
  return (
    <Select value={value} onValueChange={(v) => v && onChange(v)}>
      <SelectTrigger aria-label="Канал" className="w-full">
        <SelectValue>{(v: PostChannel) => <ChannelTag channel={v} />}</SelectValue>
      </SelectTrigger>
      <SelectContent align="start" alignItemWithTrigger={false}>
        {CHANNELS.map((c) => (
          <SelectItem key={c} value={c}>
            <ChannelTag channel={c} />
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function PostDialog({ postId, onClose }: { postId: string | null; onClose: () => void }) {
  const { data } = usePlanner()
  const post = data.posts.find((p) => p.id === postId)
  return (
    <Dialog
      open={!!post}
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
        {post && <Content key={post.id} post={post} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}

function Content({ post, onClose }: { post: Post; onClose: () => void }) {
  const { patchPost, removePost } = usePlanner()
  return (
    <>
      <div className="flex items-center gap-2 border-b py-3 pr-3 pl-4 sm:pl-6">
        <StageSelect value={post.stage} onChange={(stage) => patchPost(post.id, { stage })} />
        <span className="flex-1" />
        <AlertDialog>
          <AlertDialogTrigger
            render={<Button variant="ghost" size="icon" aria-label="Видалити пост" className="text-muted-foreground" />}
          >
            <Trash2Icon />
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Видалити пост?</AlertDialogTitle>
              <AlertDialogDescription>Разом з текстом, картинками й коментарями. Повернути його не вийде.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Скасувати</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                onClick={() => {
                  onClose()
                  void removePost(post.id)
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
        <Details post={post} />
        <Comments post={post} />
      </div>
    </>
  )
}

/**
 * The text a post had before it moved between the blog and LinkedIn or Instagram,
 * and the text it got. Moved straight back with that text untouched, it gets the
 * old one again: an article keeps its headings and pictures, a post its own marks.
 * Kept for the whole visit, so closing the window in between does not lose it.
 */
const moved = new Map<string, { blog: boolean; text: string; became: string }>()

function Details({ post }: { post: Post }) {
  const { patchPost } = usePlanner()
  const set = (p: Parameters<typeof patchPost>[1]) => patchPost(post.id, p)
  const moveTo = (channel: PostChannel) => {
    const from = post.channel === "blog"
    const to = channel === "blog"
    if (from === to) {
      if (channel !== post.channel) set({ channel })
      return
    }
    const before = moved.get(post.id)
    const text =
      before && before.blog === to && before.became === post.text
        ? before.text
        : // LinkedIn and Instagram show Markdown as it is: an article goes over as plain text
          to
          ? post.text
          : plainText(post.text)
    moved.set(post.id, { blog: from, text: post.text, became: text })
    set({ channel, text })
  }
  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6 md:overflow-y-auto">
      <DialogTitle className="sr-only">{post.title}</DialogTitle>
      <SavedText
        multiline={false}
        value={post.title}
        label="Назва поста"
        maxLength={300}
        className="text-xl font-semibold tracking-tight"
        onSave={(title) => title && set({ title })}
      />
      <div className="grid grid-cols-2 gap-3 sm:max-w-md">
        <Field label="Канал">
          <ChannelSelect value={post.channel} onChange={moveTo} />
        </Field>
        <Field label="Дата">
          <DateField value={post.date} onChange={(date) => set({ date })} />
        </Field>
      </div>
      {post.channel === "blog" ? (
        <BlogText post={post} onSave={(text) => set({ text })} />
      ) : (
        <>
          <PostText post={post} onSave={(text) => set({ text })} />
          <Pictures post={post} />
        </>
      )}
    </div>
  )
}

function PostText({ post, onSave }: { post: Post; onSave: (text: string) => Promise<boolean> }) {
  const { text, setText, commit } = useSavedText(`post:${post.id}`, post.text, onSave)
  const limit = LIMIT[post.channel]
  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-medium">Текст</h3>
        <span className="flex items-center gap-2">
          <span
            className={cn("text-xs text-muted-foreground tabular-nums", limit && text.length > limit && "text-destructive")}
          >
            {text.length.toLocaleString("uk")}
            {limit && ` з ${limit.toLocaleString("uk")}`} знаків
          </span>
          <Button size="xs" variant="outline" disabled={!text.trim()} onClick={(e) => void copy(text, e.currentTarget)}>
            <CopyIcon />
            Копіювати
          </Button>
        </span>
      </div>
      <Textarea
        value={text}
        maxLength={40000}
        aria-label="Текст поста"
        placeholder="Текст поста. Можна написати самому або попросити Claude зробити чернетку."
        className="min-h-56 text-base leading-relaxed md:text-sm"
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
      />
    </section>
  )
}

const images = (list: FileList | DataTransferItemList | null | undefined) =>
  [...(list ?? [])]
    .map((x) => (x instanceof File ? x : x.kind === "file" ? x.getAsFile() : null))
    .filter((f): f is File => !!f && f.type.startsWith("image/"))

function Pictures({ post }: { post: Post }) {
  const { addPostImages, removePostImage } = usePlanner()
  const [busy, setBusy] = React.useState(false)
  const [over, setOver] = React.useState(false)
  const input = React.useRef<HTMLInputElement>(null)
  const add = async (files: File[]) => {
    if (!files.length || busy) return
    setBusy(true)
    await addPostImages(post.id, files)
    setBusy(false)
  }
  return (
    <section
      className={cn("-m-2 flex flex-col gap-2 rounded-lg p-2", over && "bg-muted")}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setOver(false)}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return
        e.preventDefault()
        setOver(false)
        void add(images(e.dataTransfer.files))
      }}
      onPaste={(e) => {
        const files = images(e.clipboardData.items)
        if (!files.length) return
        e.preventDefault()
        void add(files)
      }}
    >
      <h3 className="font-medium">Картинки</h3>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {post.images.map((id, i) => (
          <div key={id} className="group/pic relative aspect-square overflow-hidden rounded-lg bg-muted ring-1 ring-foreground/10">
            <a href={picture(id)} target="_blank" rel="noreferrer" aria-label={`Картинка ${i + 1}, відкрити велику`}>
              {/* eslint-disable-next-line @next/next/no-img-element -- our own small copy, behind the sign-in */}
              <img src={picture(id, true)} alt="" className="size-full object-cover" />
            </a>
            <Button
              size="icon-xs"
              variant="secondary"
              aria-label={`Прибрати картинку ${i + 1}`}
              className="absolute top-1.5 right-1.5 focus-visible:opacity-100 pointer-fine:opacity-0 pointer-fine:group-hover/pic:opacity-100"
              onClick={() => removePostImage(post.id, id)}
            >
              <XIcon />
            </Button>
          </div>
        ))}
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed px-2 text-center text-xs text-muted-foreground outline-none hover:bg-muted/50 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60"
        >
          <ImagePlusIcon className="size-5" />
          {busy ? "Завантажую…" : "Додати"}
        </button>
      </div>
      <p className="text-xs text-muted-foreground">Можна перетягнути сюди або вставити з буфера (Cmd+V).</p>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          void add(images(e.target.files))
          e.target.value = ""
        }}
      />
    </section>
  )
}

function Comments({ post }: { post: Post }) {
  const { setPostComments } = usePlanner()
  const [list, setList] = React.useState<PostComment[] | null>(null)
  const [text, setText] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const end = React.useRef<HTMLDivElement>(null)

  // Reload when a comment came from elsewhere, from Claude for one.
  React.useEffect(() => {
    let alive = true
    api.getPostComments(post.id).then(
      (c) => alive && setList(c),
      () => alive && setList((c) => c ?? [])
    )
    return () => {
      alive = false
    }
  }, [post.id, post.comments])

  const save = async (action: () => Promise<PostComment[]>) => {
    setBusy(true)
    try {
      const next = await action()
      setList(next)
      setPostComments(post.id, next.length)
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
    if (await save(() => api.addPostComment(post.id, body))) {
      setText("")
      end.current?.scrollIntoView({ block: "nearest" })
    }
  }

  return (
    <aside className="flex flex-col border-t bg-sidebar md:min-h-0 md:border-t-0 md:border-l">
      <h3 className="px-4 pt-4 pb-2 font-medium">Коментарі</h3>
      <div className="flex flex-1 flex-col gap-4 px-4 py-2 md:overflow-y-auto">
        {!list && <Skeleton className="h-12" />}
        {list?.length === 0 && <p className="text-muted-foreground">Поки порожньо.</p>}
        {list?.map((c) => (
          <div key={c.id} className="group/comment flex flex-col gap-1">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <PersonAvatar person={{ id: "", name: c.authorName, color: "#737373" }} />
              <span className="font-medium text-foreground">{c.authorName}</span>
              {ago(c.createdAt)}
              {c.mine && (
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label="Видалити коментар"
                  className="ml-auto focus-visible:opacity-100 pointer-fine:opacity-0 pointer-fine:group-hover/comment:opacity-100"
                  onClick={() => save(() => api.deletePostComment(post.id, c.id))}
                >
                  <Trash2Icon />
                </Button>
              )}
            </div>
            <div className="rounded-lg bg-background px-3 py-2 wrap-anywhere whitespace-pre-wrap ring-1 ring-foreground/10">
              <RichText text={c.body} />
            </div>
          </div>
        ))}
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

export function NewPostDialog({ draft, onClose }: { draft: Partial<PostDraft> | null; onClose: () => void }) {
  return (
    <Dialog open={!!draft} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{draft?.channel === "blog" ? "Нова стаття" : "Новий пост"}</DialogTitle>
        </DialogHeader>
        {draft && <NewForm draft={draft} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}

function NewForm({ draft, onClose }: { draft: Partial<PostDraft>; onClose: () => void }) {
  const { createPost } = usePlanner()
  const [post, setPost] = React.useState<PostDraft>({
    title: "",
    channel: "linkedin",
    stage: "idea",
    date: null,
    ...draft,
  })
  const set = (p: Partial<PostDraft>) => setPost((x) => ({ ...x, ...p }))
  const title = post.title.trim()
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (!title) return
        createPost({ ...post, title })
        onClose()
      }}
    >
      <Input
        autoFocus
        value={post.title}
        maxLength={300}
        placeholder={post.channel === "blog" ? "Про що стаття" : "Про що пост"}
        aria-label="Назва поста"
        onChange={(e) => set({ title: e.target.value })}
      />
      <div className="grid grid-cols-2 gap-3">
        <Field label="Канал">
          <ChannelSelect value={post.channel} onChange={(channel) => set({ channel })} />
        </Field>
        <Field label="Дата">
          <DateField value={post.date} onChange={(date) => set({ date })} />
        </Field>
        <Field label="Етап" className="col-span-2">
          <StageSelect value={post.stage} onChange={(stage) => set({ stage })} />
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
