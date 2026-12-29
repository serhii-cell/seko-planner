import { createMcpHandler } from "@modelcontextprotocol/server"

import { ownerOf } from "@/lib/claude-key"
import { plannerServer } from "@/lib/mcp"

/** Where Claude connects. Only a key from «Підключити Claude» opens it, never a signed-in browser. */
async function handle(request: Request) {
  const key = /^Bearer (\S+)$/i.exec(
    request.headers.get("authorization")?.trim() ?? ""
  )?.[1]
  const owner = key ? await ownerOf(key) : null
  if (!owner)
    return Response.json(
      { error: "Потрібен ключ: планер → меню під імʼям → Підключити Claude" },
      { status: 401, headers: { "WWW-Authenticate": "Bearer" } }
    )
  const site = new URL(request.url).origin
  return createMcpHandler(
    () => plannerServer(owner.member, owner.timeZone, site),
    {
      // nothing here changes while Claude is connected, so no line is kept open
      maxSubscriptions: 0,
      maxRequestBodySize: 256 * 1024,
      onerror: (e) => console.error("mcp", e.message),
    }
  ).fetch(request)
}

export { handle as GET, handle as POST, handle as DELETE }
