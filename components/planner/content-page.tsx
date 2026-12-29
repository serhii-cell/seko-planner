"use client"

import { CalendarIcon, LayoutGridIcon, ListIcon, PlusIcon, SquareKanbanIcon } from "lucide-react"
import * as React from "react"

import { ContentBase } from "@/components/planner/content-base"
import { References } from "@/components/planner/content-refs"
import { NewPostDialog, PostDialog } from "@/components/planner/post-dialog"
import {
  PostsBoard,
  PostsCalendar,
  PostsGrid,
  PostsList,
  type PostsUi,
} from "@/components/planner/posts-views"
import type { PostDraft } from "@/components/planner/store"
import { RunningPill } from "@/components/planner/timer"
import { Button } from "@/components/ui/button"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { contentStart, type ContentStart, type ContentTab, type PostsView } from "@/lib/content-url"
import { CHANNEL, CHANNELS, type PostChannel } from "@/lib/types"

const setQuery = (key: string, value: string | null, how: "pushState" | "replaceState") => {
  const url = new URL(window.location.href)
  if (value) url.searchParams.set(key, value)
  else url.searchParams.delete(key)
  window.history[how](null, "", url)
}

/** The views each channel has, the first one is where it opens. */
const VIEWS: Record<PostChannel, PostsView[]> = {
  linkedin: ["board", "list", "calendar"],
  instagram: ["board", "grid", "list", "calendar"],
  blog: ["list", "board", "calendar"],
}
const VIEW: Record<PostsView, { name: string; icon: React.ReactNode }> = {
  board: { name: "Дошка", icon: <SquareKanbanIcon /> },
  grid: { name: "Стрічка", icon: <LayoutGridIcon /> },
  list: { name: "Список", icon: <ListIcon /> },
  calendar: { name: "Календар", icon: <CalendarIcon /> },
}

const isChannel = (t: ContentTab): t is PostChannel => (CHANNELS as readonly string[]).includes(t)

export function ContentPage({ tab, start: first }: { tab: ContentTab; start: ContentStart }) {
  // Opened again after another section: the address knows where it was left,
  // the props only know the first page load.
  const [start] = React.useState(() =>
    typeof window === "undefined" ? first : contentStart((k) => new URLSearchParams(window.location.search).get(k))
  )
  const [view, setView] = React.useState(start.view)
  const [postId, setPostId] = React.useState(start.post)
  const [draft, setDraft] = React.useState<Partial<PostDraft> | null>(null)
  const channel = isChannel(tab) ? tab : null

  // An open post is part of the address, so "back" on a phone closes it.
  React.useEffect(() => {
    const onPop = () => {
      // a field still in focus saves on blur, which must happen before the window goes
      ;(document.activeElement as HTMLElement | null)?.blur?.()
      setPostId(new URLSearchParams(window.location.search).get("post"))
    }
    window.addEventListener("popstate", onPop)
    return () => window.removeEventListener("popstate", onPop)
  }, [])

  const ui: PostsUi = React.useMemo(
    () => ({
      openPost: (id) => {
        setPostId(id)
        setQuery("post", id, id ? "pushState" : "replaceState")
      },
      newPost: (d) => setDraft({ ...(channel && { channel }), ...d }),
    }),
    [channel]
  )

  const title = channel ? CHANNEL[channel].name : tab === "base" ? "База" : "Референси"
  const views = channel && VIEWS[channel]
  const shown = views && (view && views.includes(view) ? view : views[0])

  return (
    <div className="px-4 pt-4 pb-28 md:px-8 md:pt-6 md:pb-16">
      <header className="flex items-center gap-1">
        <SidebarTrigger className="-ml-1.5 md:hidden" />
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <RunningPill />
      </header>
      <p className="mt-1 mb-4 text-muted-foreground md:mb-5">
        {tab === "base"
          ? "Одна на всі канали. Claude читає її перед кожним постом. Зберігається саме, коли виходиш із поля."
          : tab === "refs"
            ? "Що подобається й чому. Claude дивиться сюди, коли пише."
            : tab === "blog"
              ? "Статті для сайту, з картинками всередині тексту."
              : `Пости для ${CHANNEL[tab].name} разом з візуалами.`}
      </p>

      {channel && views && shown ? (
        <Tabs
          value={shown}
          onValueChange={(v: PostsView) => {
            setView(v)
            setQuery("pview", v, "replaceState")
          }}
          className="gap-0"
        >
          <div className="mb-4 flex items-center justify-between gap-4 md:mb-5">
            <TabsList className="max-md:h-10! max-md:w-full">
              {views.map((v) => (
                <TabsTrigger key={v} value={v} className="px-2.5">
                  {VIEW[v].icon}
                  {VIEW[v].name}
                </TabsTrigger>
              ))}
            </TabsList>
            <Button
              onClick={() => ui.newPost()}
              className="max-md:fixed max-md:right-4 max-md:bottom-[calc(1rem+env(safe-area-inset-bottom))] max-md:z-20 max-md:h-11 max-md:px-4 max-md:shadow-lg"
            >
              <PlusIcon />
              {channel === "blog" ? "Нова стаття" : "Новий пост"}
            </Button>
          </div>
          <TabsContent value="board">
            <PostsBoard channel={channel} ui={ui} />
          </TabsContent>
          <TabsContent value="grid">
            <PostsGrid channel={channel} ui={ui} />
          </TabsContent>
          <TabsContent value="list">
            <PostsList channel={channel} ui={ui} />
          </TabsContent>
          <TabsContent value="calendar">
            <PostsCalendar channel={channel} ui={ui} />
          </TabsContent>
        </Tabs>
      ) : tab === "base" ? (
        <ContentBase />
      ) : (
        <References />
      )}

      <PostDialog postId={postId} onClose={() => ui.openPost(null)} />
      <NewPostDialog draft={draft} onClose={() => setDraft(null)} />
    </div>
  )
}
