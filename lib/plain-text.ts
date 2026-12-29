const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", nbsp: " " }

/** Undoes the escapes and entities the editor writes into Markdown. */
const decode = (s: string) =>
  s
    .replace(/\\([\\`*_{}[\]()#+\-.!>~|&<])/g, "$1")
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, e: string) => ENTITIES[e])

/** Bold, italic, strikethrough, underline and line breaks, gone; then the escapes. */
const words = (s: string) =>
  decode(
    s
      .replace(/<\/?u>/g, "")
      .replace(/<br\s*\/?>/g, " ")
      .replace(/~~(?=\S)(.+?)(?<=\S)~~/g, "$1")
      .replace(/(\*\*|__)(?=\S)(.+?)(?<=\S)\1/g, "$2")
      .replace(/(?<![\\\w*])\*(?=\S)(.+?)(?<=\S)\*(?!\*)/g, "$1")
      .replace(/(?<![\\\w])_(?=\S)(.+?)(?<=\S)_(?!\w)/g, "$1")
  )

// code, a picture, a link (its address may hold one pair of brackets, and a title), or an address;
// the limits keep a line full of [ from taking seconds
const PIECE =
  /`([^`]+)`|(?<!\\)!\[[^\]]{0,500}\]\([^)]{0,2000}\)|\[((?:\\.|[^\]\\]){0,500})\]\(((?:[^()\s]|\([^()\s]*\))*)(?:\s+"[^"]*")?\)|(https?:\/\/[^\s<>()]+)/g

// stand-ins for the pieces while the rest of the line loses its markup
const HOLD = (i: number) => `\uE000${i}\uE001`

const inline = (line: string) => {
  const pieces: string[] = []
  const held = line.replace(PIECE, (_, code?: string, text?: string, href?: string, url?: string) => {
    let piece = ""
    if (code !== undefined) piece = code
    else if (href !== undefined) {
      const t = words(text!)
      // an address shown as itself, with or without http:// or mailto:
      const same = t === href || t === href.replace(/^(mailto:|https?:\/\/)/i, "")
      piece = !t ? href : same ? t : `${t} (${href})`
    } else if (url !== undefined) piece = decode(url)
    // a picture: nothing
    pieces.push(piece)
    return HOLD(pieces.length - 1)
  })
  return words(held).replace(/\uE000(\d+)\uE001/g, (_, i: string) => pieces[Number(i)])
}

/**
 * A blog article's Markdown as plain text for LinkedIn or Instagram, which show
 * Markdown as it is: no #, **, \_ or &amp; left to paste, and no pictures.
 * Code keeps its lines as they are.
 */
export function plainText(md: string) {
  let code = false
  const out: string[] = []
  for (const line of md.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) {
      code = !code
      continue
    }
    if (code) out.push(line)
    // a table's --- row and lines of --- go
    else if (!/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(line))
      out.push(inline(line.replace(/^#{1,6}\s+/, "").replace(/^\s*>\s?/, "")).replace(/[ \t]+$/, ""))
  }
  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim()
}
