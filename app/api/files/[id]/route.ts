import { getMember } from "@/lib/access"
import { readPicture } from "@/lib/content"

/** A picture, for whoever may open its workspace. `?small` gives the small copy. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const m = await getMember()
  if (!m) return new Response(null, { status: 401 })
  const row = await readPicture(m, (await params).id).catch(() => null)
  if (!row) return new Response(null, { status: 404 })
  const small = new URL(request.url).searchParams.has("small")
  return new Response(Buffer.from(small ? row.small : row.data, "base64"), {
    headers: {
      "Content-Type": row.type,
      // a picture never changes: a new one gets a new address
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  })
}
