"use client"

import Image from "@tiptap/extension-image"
import { TableKit } from "@tiptap/extension-table"
import { Placeholder } from "@tiptap/extensions"
import { Markdown } from "@tiptap/markdown"
import { EditorState } from "@tiptap/pm/state"
import { createDocument, EditorContent, useEditor, useEditorState, type Editor, type JSONContent } from "@tiptap/react"
import StarterKit from "@tiptap/starter-kit"
import {
  BoldIcon,
  CopyIcon,
  Heading2Icon,
  Heading3Icon,
  ImagePlusIcon,
  ItalicIcon,
  ListIcon,
  ListOrderedIcon,
  QuoteIcon,
  XIcon,
} from "lucide-react"
import * as React from "react"

import { usePlanner } from "@/components/planner/store"
import { MAX_TEXT } from "@/lib/types"
import { useSavedText } from "@/components/planner/use-saved-text"
import { Button } from "@/components/ui/button"
import { copy } from "@/lib/copy"
import { picture } from "@/lib/image"
import type { Post } from "@/lib/types"
import { cn } from "@/lib/utils"

const images = (list: FileList | DataTransferItemList | null | undefined) =>
  [...(list ?? [])]
    .map((x) => (x instanceof File ? x : x.kind === "file" ? x.getAsFile() : null))
    .filter((f): f is File => !!f && f.type.startsWith("image/"))

/** Words a reader reads: pictures and markup do not count. */
const words = (md: string) =>
  md
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .split(/\s+/)
    .filter((w) => /\p{L}/u.test(w)).length

/** The place right after the block the cursor is in, where a picture goes. */
const afterBlock = (editor: Editor, pos?: number) => {
  const $pos = editor.state.doc.resolve(Math.min(pos ?? editor.state.selection.to, editor.state.doc.content.size))
  // already between two blocks: a picture is selected, or a file was dropped on one
  return $pos.depth ? $pos.after(1) : $pos.pos
}

const blank = (n: JSONContent) => n.type === "hardBreak" || (n.type === "text" && !n.text?.trim())

/**
 * A picture is a block of its own, but Markdown that puts one next to a line of
 * text reads as a paragraph holding it, which the editor cannot change. Splits
 * such paragraphs around their pictures.
 */
function liftPictures(node: JSONContent): JSONContent {
  if (!node.content) return node
  const out: JSONContent[] = []
  for (const child of node.content.map(liftPictures)) {
    const holds = (child.type === "paragraph" || child.type === "heading") && child.content?.some((c) => c.type === "image")
    if (!holds) {
      out.push(child)
      continue
    }
    let run: JSONContent[] = []
    const end = () => {
      while (run.length && blank(run[0])) run.shift()
      while (run.length && blank(run[run.length - 1])) run.pop()
      // the line break that stood next to the picture goes with it
      const first = run[0]
      const last = run[run.length - 1]
      if (first?.type === "text") run[0] = { ...first, text: first.text!.replace(/^\s+/, "") }
      if (last?.type === "text") run[run.length - 1] = { ...run[run.length - 1], text: run[run.length - 1].text!.replace(/\s+$/, "") }
      if (run.length) out.push({ ...child, content: run })
      run = []
    }
    for (const c of child.content!) {
      if (c.type !== "image") run.push(c)
      else {
        end()
        out.push(c)
      }
    }
    end()
  }
  // a list item starts with a paragraph
  if (node.type === "listItem" && out[0]?.type !== "paragraph") out.unshift({ type: "paragraph" })
  return { ...node, content: out }
}

/**
 * Shows the text as a fresh document: undo starts here, so it can never go back past
 * this text, to an older or an empty article, after Claude changed it.
 */
function show(editor: Editor, md: string) {
  if (!editor.markdown) {
    editor.chain().setMeta("addToHistory", false).setContent(md, { contentType: "markdown", emitUpdate: false }).run()
    return
  }
  // a table cell with a picture is saved as "text<br>![](…)"; read that <br> as a space,
  // or it comes back as text and grows by one on every save
  const cells = md.replace(/<br>(?=!\[)|(?<=!\[[^\]\n]*\]\([^)\n]*\))<br>/g, " ")
  const doc = createDocument(liftPictures(editor.markdown.parse(cells)), editor.schema)
  editor.view.updateState(EditorState.create({ doc, plugins: editor.state.plugins }))
}

/**
 * The text of a blog article, edited as it will look. It is kept as Markdown, so
 * Claude reads and writes the same thing; pictures sit in it as ![](/api/files/id).
 */
export function BlogText({ post, onSave }: { post: Post; onSave: (text: string) => Promise<boolean> }) {
  const { addPostImages, removePostImage } = usePlanner()
  const { text, setText, commit } = useSavedText(`post:${post.id}`, post.text, onSave)
  const [busy, setBusy] = React.useState(0)
  const [flush, setFlush] = React.useState(0)
  const input = React.useRef<HTMLInputElement>(null)
  // the Markdown the editor shows; anything else in `text` came from elsewhere
  const shown = React.useRef<string | null>(null)
  // pictures go in one batch after another, in the order they came
  const queue = React.useRef(Promise.resolve())

  // The editor keeps its first options; these always reach the latest ones.
  const commitRef = React.useRef(commit)
  const insertRef = React.useRef<(files: File[], at?: number) => void>(() => {})
  React.useEffect(() => {
    commitRef.current = commit
  })

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        link: { openOnClick: false, autolink: true },
      }),
      // a block of its own: that is how the Markdown reads a picture on its own line
      Image,
      // Claude may write a table; without it, it would be lost on the first edit
      TableKit.configure({ table: { resizable: false } }),
      Markdown,
      Placeholder.configure({
        placeholder: "Пиши статтю тут. Заголовки, списки й картинки — кнопками зверху. Картинку можна й перетягнути.",
      }),
    ],
    editorProps: {
      attributes: { class: "blog-text", "aria-label": "Текст статті" },
      handleDrop: (view, event, _slice, moved) => {
        const files = images(event.dataTransfer?.files)
        if (moved || !files.length) return false
        event.preventDefault()
        const at = view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos
        insertRef.current(files, at)
        return true
      },
      handlePaste: (_view, event) => {
        const files = images(event.clipboardData?.items)
        if (!files.length) return false
        event.preventDefault()
        insertRef.current(files)
        return true
      },
    },
    onUpdate: ({ editor }) => {
      const md = editor.getMarkdown()
      shown.current = md
      setText(md)
    },
    // now, in case the window is closing; and again once the last change has rendered
    onBlur: () => {
      commitRef.current()
      setFlush((n) => n + 1)
    },
  })

  const insert = (files: File[], at?: number) => {
    if (!editor || editor.isDestroyed || !files.length) return
    // where it goes moves along with whatever is typed while the pictures upload
    let where = afterBlock(editor, at)
    const follow = ({ transaction }: { transaction: { mapping: { map: (pos: number) => number } } }) => {
      where = transaction.mapping.map(where)
    }
    editor.on("transaction", follow)
    setBusy((n) => n + 1)
    queue.current = queue.current.then(async () => {
      try {
        const ids = await addPostImages(post.id, files)
        if (!ids.length || editor.isDestroyed) return
        editor
          .chain()
          .insertContentAt(
            afterBlock(editor, where),
            ids.map((id) => ({ type: "image", attrs: { src: picture(id), alt: "" } })),
            // the cursor stays where the writing goes on
            { updateSelection: false }
          )
          .run()
        setFlush((n) => n + 1)
      } finally {
        editor.off("transaction", follow)
        setBusy((n) => n - 1)
      }
    })
  }

  React.useEffect(() => {
    insertRef.current = insert
  })

  // A picture went in, or the editor lost focus: save what the text is now.
  React.useEffect(() => {
    if (flush) commit()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when asked to save
  }, [flush])

  // First the saved text, then any that came from elsewhere (Claude, another tab).
  // useSavedText hands that over only when nothing typed here is unsaved.
  React.useEffect(() => {
    if (!editor || editor.isDestroyed || text === shown.current) return
    shown.current = text
    show(editor, text)
  }, [editor, text])

  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      h2: !!e?.isActive("heading", { level: 2 }),
      h3: !!e?.isActive("heading", { level: 3 }),
      bold: !!e?.isActive("bold"),
      italic: !!e?.isActive("italic"),
      bullet: !!e?.isActive("bulletList"),
      ordered: !!e?.isActive("orderedList"),
      quote: !!e?.isActive("blockquote"),
    }),
  })

  const tools: { name: string; icon: React.ReactNode; on?: boolean; run: (e: Editor) => void }[] = [
    { name: "Заголовок", icon: <Heading2Icon />, on: state?.h2, run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run() },
    { name: "Підзаголовок", icon: <Heading3Icon />, on: state?.h3, run: (e) => e.chain().focus().toggleHeading({ level: 3 }).run() },
    { name: "Жирний", icon: <BoldIcon />, on: state?.bold, run: (e) => e.chain().focus().toggleBold().run() },
    { name: "Курсив", icon: <ItalicIcon />, on: state?.italic, run: (e) => e.chain().focus().toggleItalic().run() },
    { name: "Список", icon: <ListIcon />, on: state?.bullet, run: (e) => e.chain().focus().toggleBulletList().run() },
    { name: "Нумерований список", icon: <ListOrderedIcon />, on: state?.ordered, run: (e) => e.chain().focus().toggleOrderedList().run() },
    { name: "Цитата", icon: <QuoteIcon />, on: state?.quote, run: (e) => e.chain().focus().toggleBlockquote().run() },
  ]

  const n = words(text)
  const over = text.length > MAX_TEXT
  // while pictures upload, the ones already sent are on their way into the text
  const loose = busy > 0 ? [] : post.images.filter((id) => !text.includes(id))

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-medium">Текст</h3>
        <span className="flex items-center gap-2">
          <span className={cn("text-xs text-muted-foreground tabular-nums", over && "text-destructive")}>
            {over
              ? `Задовга: ${text.length.toLocaleString("uk")} з ${MAX_TEXT.toLocaleString("uk")} знаків, не збережеться`
              : `${n.toLocaleString("uk")} слів${n > 0 ? ` · ${Math.max(1, Math.round(n / 200))} хв читати` : ""}`}
          </span>
          <Button
            size="xs"
            variant="outline"
            disabled={!text.trim()}
            title="Текст у Markdown"
            onClick={(e) => void copy(text, e.currentTarget)}
          >
            <CopyIcon />
            Копіювати
          </Button>
        </span>
      </div>
      <div className="rounded-lg ring-1 ring-input focus-within:ring-3 focus-within:ring-ring/50">
        <div
          role="toolbar"
          aria-label="Оформлення"
          className="sticky top-0 z-10 flex flex-wrap md:-top-6 items-center gap-0.5 rounded-t-lg border-b bg-background/95 p-1 backdrop-blur"
        >
          {tools.map((t) => (
            <Button
              key={t.name}
              type="button"
              size="icon-sm"
              variant="ghost"
              title={t.name}
              aria-label={t.name}
              aria-pressed={!!t.on}
              disabled={!editor}
              className={cn(t.on && "bg-muted text-foreground")}
              // keeps the cursor in the text
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor && t.run(editor)}
            >
              {t.icon}
            </Button>
          ))}
          <span aria-hidden className="mx-1 h-5 w-px bg-border" />
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={!editor}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => input.current?.click()}
          >
            <ImagePlusIcon />
            {busy > 0 ? "Завантажую…" : "Картинка"}
          </Button>
        </div>
        <EditorContent editor={editor} className="min-h-80 px-4 py-3 sm:px-5" />
      </div>
      <p className="text-xs text-muted-foreground">
        Картинка стає після абзацу, де курсор. Можна перетягнути її в потрібне місце або вставити з буфера (Cmd+V).
        Прибрати: клікни на неї й натисни Backspace.
      </p>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          insertRef.current(images(e.target.files))
          e.target.value = ""
        }}
      />
      {loose.length > 0 && (
        <div className="mt-2 flex flex-col gap-2">
          <h4 className="text-sm font-medium">Картинки поза текстом</h4>
          <p className="-mt-1 text-xs text-muted-foreground">Вони в пості, але не в тексті. Встав куди треба або прибери.</p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {loose.map((id, i) => (
              <div key={id} className="group/pic relative aspect-square overflow-hidden rounded-lg bg-muted ring-1 ring-foreground/10">
                <button
                  type="button"
                  aria-label={`Вставити картинку ${i + 1} в текст`}
                  title="Вставити в текст"
                  className="size-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
                  onClick={() => {
                    if (!editor) return
                    editor
                      .chain()
                      .insertContentAt(
                        afterBlock(editor),
                        { type: "image", attrs: { src: picture(id), alt: "" } },
                        { updateSelection: false }
                      )
                      .run()
                    setFlush((x) => x + 1)
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- our own small copy, behind the sign-in */}
                  <img src={picture(id, true)} alt="" className="size-full object-cover" />
                </button>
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
          </div>
        </div>
      )}
    </section>
  )
}
