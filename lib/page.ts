const PAGES = ["tasks", "tracker", "content", "clients", "goal"] as const
export type Page = (typeof PAGES)[number]

/** The section named in the address, ?page= */
export const pageFrom = (value: unknown): Page =>
  PAGES.find((p) => p === value) ?? "tasks"
