import { z } from "zod"

import { getMember } from "@/lib/access"
import { savePicture } from "@/lib/content"

const base64 = async (f: FormDataEntryValue | null) =>
  f instanceof Blob ? Buffer.from(await f.arrayBuffer()).toString("base64") : ""

/** A picture for a post or a reference, already made smaller in the browser. */
export async function POST(request: Request) {
  const m = await getMember()
  if (!m) return new Response(null, { status: 401 })
  try {
    const form = await request.formData()
    const full = form.get("full")
    const target = z
      .object({ to: z.enum(["post", "reference"]), toId: z.string().min(1).max(64) })
      .parse({ to: form.get("to"), toId: form.get("toId") })
    const id = z.uuid().parse(form.get("id"))
    await savePicture(m, target.to === "post" ? { post: target.toId } : { reference: target.toId }, {
      id,
      type: (full instanceof Blob ? full.type : "") as "image/webp",
      width: Number(form.get("width")),
      height: Number(form.get("height")),
      data: await base64(full),
      small: await base64(form.get("small")),
    })
    return Response.json({ id })
  } catch (e) {
    const tooMany = e instanceof Error && e.message === "Too many"
    if (!(e instanceof z.ZodError) && !tooMany && !(e instanceof Error && e.message === "Not found"))
      console.error("upload", e)
    return Response.json({ error: tooMany ? "too many" : "bad" }, { status: 400 })
  }
}
