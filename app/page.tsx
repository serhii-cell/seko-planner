import { Planner, type View } from "@/components/planner/planner"
import { requireMember } from "@/lib/access"
import { contentStart } from "@/lib/content-url"
import { toIso } from "@/lib/format"
import { GOAL } from "@/lib/goal"
import { loadPlanner } from "@/lib/queries"
import { pageFrom } from "@/lib/page"
import { isDark } from "@/lib/theme"

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export default async function Page({ searchParams }: Props) {
  const me = await requireMember()
  const params = await searchParams
  const { view, task, page, client, assignee } = params
  // the board is the first view: it opens when the address names no other
  const start: View = view === "list" || view === "calendar" ? view : "board"
  const data = await loadPlanner(me)
  const content = contentStart((key) => {
    const v = params[key]
    return typeof v === "string" ? v : null
  })
  // a post in the address opens on its own channel's page
  const post = content.post && data.posts.find((p) => p.id === content.post)
  if (post) content.tab = post.channel
  const asked = typeof assignee === "string" ? assignee.split(",") : []
  return (
    <Planner
      data={data}
      today={toIso(new Date())}
      view={start}
      page={pageFrom(page)}
      task={typeof task === "string" ? task : null}
      client={typeof client === "string" ? client : null}
      assignee={data.people.map((p) => p.id).filter((id) => asked.includes(id))}
      dark={await isDark()}
      goal={GOAL}
      workspace={me.workspaceName}
      user={{ email: me.email, name: me.name, image: me.image }}
      content={content}
    />
  )
}
