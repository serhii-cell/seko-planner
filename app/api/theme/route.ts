import { cookies } from "next/headers"

/** Remembers the theme on this device. Set from the server: Safari drops cookies set by a page after a week. */
export async function POST(request: Request) {
  const { dark } = (await request.json().catch(() => ({}))) as { dark?: unknown }
  ;(await cookies()).set("theme", dark === true ? "dark" : "light", {
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    path: "/",
  })
  return new Response(null, { status: 204 })
}
