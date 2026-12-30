const PAGES = ["tasks", "worklog", "content", "clients", "goal"] as const
export type Page = (typeof PAGES)[number]

/** The section named in the address, ?page= */
export const pageFrom = (value: unknown): Page =>
  // the time tracker used to live there
  value === "tracker"
    ? "worklog"
    : (PAGES.find((p) => p === value) ?? "tasks")
