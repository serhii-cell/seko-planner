import type { PostChannel } from "@/lib/types"

/** The pages under «Контент»: one per channel, then the shared Base and References. */
export type ContentTab = PostChannel | "base" | "refs"
export type PostsView = "board" | "list" | "calendar" | "grid"
/** view is null until one is chosen: each channel then opens on its own. */
export type ContentStart = { tab: ContentTab; view: PostsView | null; post: string | null }

const TABS: ContentTab[] = ["linkedin", "instagram", "blog", "base", "refs"]

/** Where «Контент» opens, from the address: ?tab=, ?pview= and ?post=. */
export function contentStart(get: (key: string) => string | null | undefined): ContentStart {
  const tab = get("tab")
  const view = get("pview")
  return {
    tab: TABS.find((t) => t === tab) ?? "linkedin",
    view: view === "board" || view === "list" || view === "calendar" || view === "grid" ? view : null,
    post: get("post") || null,
  }
}
