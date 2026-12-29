export type Shrunk = { full: Blob; small: Blob; width: number; height: number }

/** Makes a picture smaller before it is sent: a copy for viewing and a small one for lists. */
export async function shrink(file: Blob): Promise<Shrunk> {
  const bitmap = await createImageBitmap(file)
  const copy = async (longest: number) => {
    const k = Math.min(1, longest / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement("canvas")
    canvas.width = Math.max(1, Math.round(bitmap.width * k))
    canvas.height = Math.max(1, Math.round(bitmap.height * k))
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const as = (type: string, quality: number) =>
      new Promise<Blob | null>((done) => canvas.toBlob(done, type, quality))
    let blob = await as("image/webp", 0.86)
    // a browser that cannot make webp gives a png instead: jpeg is smaller
    if (!blob || blob.type !== "image/webp") blob = await as("image/jpeg", 0.86)
    if (!blob) throw new Error("Cannot read the picture")
    return { blob, width: canvas.width, height: canvas.height }
  }
  try {
    const full = await copy(2000)
    const small = await copy(640)
    // both copies must be of one kind: the server keeps a single type
    if (small.blob.type !== full.blob.type) throw new Error("Mixed types")
    return { full: full.blob, small: small.blob, width: full.width, height: full.height }
  } finally {
    bitmap.close()
  }
}

export const picture = (id: string, small = false) => `/api/files/${id}${small ? "?small" : ""}`
