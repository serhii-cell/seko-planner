"use client"

import {
  BookOpenIcon,
  CalendarIcon,
  ClockIcon,
  ChevronRightIcon,
  ChevronsUpDownIcon,
  ImagesIcon,
  ListIcon,
  ListTodoIcon,
  LogOutIcon,
  MoonIcon,
  PenLineIcon,
  PlugIcon,
  PlusIcon,
  SquareKanbanIcon,
  TargetIcon,
  UserSearchIcon,
} from "lucide-react"
import * as React from "react"

import { AssigneeFilter } from "@/components/planner/assignee-filter"
import { Dot } from "@/components/planner/bits"
import { BoardView } from "@/components/planner/board-view"
import { CalendarView } from "@/components/planner/calendar-view"
import { ClaudeDialog } from "@/components/planner/claude-dialog"
import { ClientsPage } from "@/components/planner/clients-page"
import { ContentPage } from "@/components/planner/content-page"
import { pageFrom } from "@/lib/page"
import { contentStart, type ContentStart, type ContentTab } from "@/lib/content-url"
import { GoalPage } from "@/components/planner/goal-page"
import { ListView } from "@/components/planner/list-view"
import { Logo } from "@/components/planner/logo"
import { NewTaskDialog } from "@/components/planner/new-task-dialog"
import { authClient } from "@/components/planner/sign-in"
import {
  PlannerProvider,
  usePlanner,
  type Draft,
  type Page,
} from "@/components/planner/store"
import { TaskDialog } from "@/components/planner/task-dialog"
import { LogDialog, type LogTarget } from "@/components/planner/time-log"
import { WorklogPage } from "@/components/planner/worklog-page"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { Goal } from "@/lib/goal"
import { CHANNEL, type PlannerData } from "@/lib/types"
import { cn } from "@/lib/utils"

export type View = "list" | "board" | "calendar"
type User = { email: string; name: string; image: string | null }

function setQuery(
  key: string,
  value: string | null,
  how: "pushState" | "replaceState"
) {
  const url = new URL(window.location.href)
  if (value) url.searchParams.set(key, value)
  else url.searchParams.delete(key)
  window.history[how](null, "", url)
}

export function Planner({
  data,
  today,
  view: startView,
  page: startPage,
  task: startTask,
  client,
  assignee,
  dark,
  workspace,
  user,
  goal,
  content,
}: {
  data: PlannerData
  goal: Goal
  content: ContentStart
  today: string
  view: View
  page: Page
  task: string | null
  client: string | null
  /** Whose tasks to show, by person id */
  assignee: string[]
  dark: boolean
  workspace: string
  user: User
}) {
  const [view, setView] = React.useState<View>(startView)
  const [page, setPage] = React.useState<Page>(startPage)
  const [contentTab, setContentTab] = React.useState<ContentTab>(content.tab)
  const [taskId, setTaskId] = React.useState<string | null>(startTask)
  const [who, setWho] = React.useState(assignee)
  const [draft, setDraft] = React.useState<Partial<Draft> | null>(null)
  const [log, setLog] = React.useState<LogTarget | null>(null)
  const [claude, setClaude] = React.useState(false)

  // The server may have picked the page from the post in the address: write it down,
  // so a reload after the post is closed comes back to the same page.
  React.useEffect(() => {
    if (startPage === "content") setQuery("tab", content.tab === "linkedin" ? null : content.tab, "replaceState")
  }, [startPage, content.tab])

  // An open task is part of the address, so "back" on a phone closes it.
  React.useEffect(() => {
    const onPop = () => {
      const q = new URLSearchParams(window.location.search)
      const p = q.get("page")
      setTaskId(q.get("task"))
      setPage(pageFrom(p))
      setContentTab(contentStart((k) => q.get(k)).tab)
    }
    window.addEventListener("popstate", onPop)
    return () => window.removeEventListener("popstate", onPop)
  }, [])

  const ui = React.useMemo(
    () => ({
      openTask: (id: string | null) => {
        setTaskId(id)
        setQuery("task", id, id ? "pushState" : "replaceState")
      },
      newTask: (d?: Partial<Draft>) => setDraft(d ?? {}),
      logTime: setLog,
      setWho: (ids: string[]) => {
        setWho(ids)
        setQuery("assignee", ids.join(",") || null, "replaceState")
      },
      goTo: (p: Page) => {
        setPage(p)
        setQuery("page", p === "tasks" ? null : p, "replaceState")
        window.scrollTo(0, 0)
      },
      openContent: (tab: ContentTab) => {
        setPage("content")
        setContentTab(tab)
        setQuery("page", "content", "replaceState")
        setQuery("tab", tab === "linkedin" ? null : tab, "replaceState")
        window.scrollTo(0, 0)
      },
    }),
    []
  )

  return (
    <PlannerProvider initial={data} serverToday={today} me={user} ui={{ ...ui, who }}>
      <SidebarProvider>
        <AppSidebar
          workspace={workspace}
          user={user}
          page={page}
          contentTab={contentTab}
          onContent={ui.openContent}
          dark={dark}
          onClaude={() => setClaude(true)}
        />
        <SidebarInset className="min-w-0">
          {page === "worklog" ? (
            <WorklogPage />
          ) : page === "goal" ? (
            <GoalPage goal={goal} />
          ) : page === "content" ? (
            <ContentPage tab={contentTab} start={content} />
          ) : page === "clients" ? (
            <ClientsPage start={client} />
          ) : (
            <Tabs
              value={view}
              onValueChange={(v: View) => {
                setView(v)
                setQuery("view", v === "board" ? null : v, "replaceState")
                window.scrollTo(0, 0)
              }}
              className={cn(
                "gap-0 px-4 pt-4 pb-28 md:px-8 md:pt-6 md:pb-16",
                // the board fills the screen, so a card can be dropped anywhere in a column
                view === "board" && "md:h-dvh md:min-h-96 md:pb-4"
              )}
            >
              <header className="flex items-center gap-1">
                <SidebarTrigger className="-ml-1.5 md:hidden" />
                <h1 className="text-2xl font-semibold tracking-tight">
                  Задачі
                </h1>
              </header>
              <div className="mt-3 mb-4 flex flex-wrap items-center gap-x-4 gap-y-3 md:mt-4 md:mb-5">
                <TabsList className="max-md:h-10! max-md:w-full">
                  <TabsTrigger value="board" className="px-2.5">
                    <SquareKanbanIcon />
                    Дошка
                  </TabsTrigger>
                  <TabsTrigger value="list" className="px-2.5">
                    <ListIcon />
                    Список
                  </TabsTrigger>
                  <TabsTrigger value="calendar" className="px-2.5">
                    <CalendarIcon />
                    Календар
                  </TabsTrigger>
                </TabsList>
                <AssigneeFilter />
                <Button
                  onClick={() => setDraft({})}
                  className="md:ml-auto max-md:fixed max-md:right-4 max-md:bottom-[calc(1rem+env(safe-area-inset-bottom))] max-md:z-20 max-md:h-11 max-md:px-4 max-md:shadow-lg"
                >
                  <PlusIcon />
                  Нова задача
                </Button>
              </div>
              <TabsContent value="list">
                <ListView />
              </TabsContent>
              <TabsContent value="board" className="md:min-h-0">
                <BoardView />
              </TabsContent>
              <TabsContent value="calendar">
                <CalendarView />
              </TabsContent>
            </Tabs>
          )}
        </SidebarInset>
      </SidebarProvider>
      <TaskDialog taskId={taskId} onClose={() => ui.openTask(null)} />
      <NewTaskDialog draft={draft} onClose={() => setDraft(null)} />
      <LogDialog target={log} onClose={() => setLog(null)} />
      <ClaudeDialog open={claude} onClose={() => setClaude(false)} />
    </PlannerProvider>
  )
}

const CONTENT_LINKS: { tab: ContentTab; name: string; icon: React.ReactNode }[] = [
  ...(["linkedin", "instagram", "blog"] as const).map((c) => ({
    tab: c,
    name: CHANNEL[c].name,
    icon: <Dot color={CHANNEL[c].color} className="mx-0.5" />,
  })),
  { tab: "base", name: "База", icon: <BookOpenIcon /> },
  { tab: "refs", name: "Референси", icon: <ImagesIcon /> },
]

function AppSidebar({
  workspace,
  user,
  page,
  contentTab,
  onContent,
  dark,
  onClaude,
}: {
  workspace: string
  user: User
  page: Page
  contentTab: ContentTab
  onContent: (tab: ContentTab) => void
  dark: boolean
  onClaude: () => void
}) {
  const [contentOpen, setContentOpen] = React.useState(true)
  const { data, goTo } = usePlanner()
  const { setOpenMobile } = useSidebar()
  const show = (p: Page) => {
    goTo(p)
    setOpenMobile(false)
  }
  const open = data.tasks.filter((t) => t.status !== "done").length
  const fresh = data.clients.filter((c) => c.status === "new").length
  return (
    <Sidebar>
      <SidebarHeader className="px-4 pt-5 pb-3">
        <Logo />
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>{workspace}</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={page === "tasks"}
                  onClick={() => show("tasks")}
                >
                  <ListTodoIcon />
                  Задачі
                </SidebarMenuButton>
                <SidebarMenuBadge>{open}</SidebarMenuBadge>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={page === "worklog"}
                  onClick={() => show("worklog")}
                >
                  <ClockIcon />
                  Журнал часу
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  aria-expanded={contentOpen}
                  isActive={page === "content" && !contentOpen}
                  onClick={() => setContentOpen((o) => !o)}
                >
                  <PenLineIcon />
                  <span className="flex-1">Контент</span>
                  <ChevronRightIcon
                    className={cn(
                      "text-muted-foreground transition-transform",
                      contentOpen && "rotate-90"
                    )}
                  />
                </SidebarMenuButton>
                {contentOpen && (
                  <SidebarMenuSub>
                    {CONTENT_LINKS.map((l) => (
                      <SidebarMenuSubItem key={l.tab}>
                        <SidebarMenuSubButton
                          render={<button type="button" />}
                          isActive={page === "content" && contentTab === l.tab}
                          className="w-full"
                          onClick={() => {
                            onContent(l.tab)
                            setOpenMobile(false)
                          }}
                        >
                          {l.icon}
                          <span>{l.name}</span>
                        </SidebarMenuSubButton>
                      </SidebarMenuSubItem>
                    ))}
                  </SidebarMenuSub>
                )}
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={page === "clients"}
                  onClick={() => show("clients")}
                >
                  <UserSearchIcon />
                  Пошук клієнтів
                </SidebarMenuButton>
                {fresh > 0 && (
                  <SidebarMenuBadge title="Нові">{fresh}</SidebarMenuBadge>
                )}
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton
                  isActive={page === "goal"}
                  onClick={() => show("goal")}
                >
                  <TargetIcon />
                  Ціль
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <ClaudeStatus
          onOpen={() => {
            setOpenMobile(false)
            onClaude()
          }}
        />
        <ThemeSwitch dark={dark} />
        <DropdownMenu>
          <DropdownMenuTrigger render={<SidebarMenuButton size="lg" />}>
            <Avatar>
              {user.image && (
                <AvatarImage
                  src={user.image}
                  alt=""
                  referrerPolicy="no-referrer"
                />
              )}
              <AvatarFallback>
                {user.name.slice(0, 1).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <span className="flex-1 truncate font-medium">{user.name}</span>
            <ChevronsUpDownIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top">
            <DropdownMenuItem
              onClick={() => {
                setOpenMobile(false)
                onClaude()
              }}
            >
              <PlugIcon />
              Підключити Claude
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={async () => {
                await authClient.signOut()
                window.location.assign("/login")
              }}
            >
              <LogOutIcon />
              Вийти
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarFooter>
    </Sidebar>
  )
}

/** Shows up once there is a key; green after Claude has come in with it. */
function ClaudeStatus({ onOpen }: { onOpen: () => void }) {
  const { claude } = usePlanner().data
  if (!claude) return null
  return (
    <SidebarMenuButton onClick={onOpen}>
      <PlugIcon />
      <span className="flex-1">
        {claude.lastUsedAt ? "Claude підключено" : "Claude ще не зайшов"}
      </span>
      <span
        aria-hidden
        className={
          claude.lastUsedAt
            ? "mr-1 size-2 rounded-full bg-(--status-review)"
            : "mr-1 size-2 rounded-full bg-(--status-todo)"
        }
      />
    </SidebarMenuButton>
  )
}

function ThemeSwitch({ dark }: { dark: boolean }) {
  // the phone menu mounts this again each time it opens
  const [on, setOn] = React.useState(() =>
    typeof document === "undefined"
      ? dark
      : document.documentElement.classList.contains("dark")
  )
  return (
    <label className="flex h-8 cursor-pointer items-center gap-2 rounded-md px-2 text-sm hover:bg-sidebar-accent">
      <MoonIcon className="size-4" />
      <span className="flex-1">Темна тема</span>
      <Switch
        size="sm"
        checked={on}
        onCheckedChange={(v) => {
          setOn(v)
          document.documentElement.classList.toggle("dark", v)
          document
            .querySelector("meta[name=theme-color]")
            ?.setAttribute("content", v ? "#0a0a0a" : "#ffffff")
          void fetch("/api/theme", {
            method: "POST",
            body: JSON.stringify({ dark: v }),
          }).catch(() => {})
        }}
      />
    </label>
  )
}
