import { toast } from "sonner"

/** Copies on a click. `near` is the button: the helper field has to sit inside the same window. */
export async function copy(text: string, near: HTMLElement) {
  // The old way first: some built-in browsers refuse the new one, and it only
  // works while the click is still being handled.
  const field = document.createElement("textarea")
  field.value = text
  field.readOnly = true
  field.style.cssText =
    "position:absolute;opacity:0;width:1px;height:1px;pointer-events:none"
  near.after(field)
  field.select()
  let ok = document.execCommand("copy")
  field.remove()
  near.focus()
  if (!ok)
    ok = await navigator.clipboard.writeText(text).then(
      () => true,
      () => false
    )
  if (ok) toast.success("Скопійовано")
  else toast.error("Не вдалося. Виділи текст і натисни ⌘C.")
}
