import * as React from "react"

const everySecond = (cb: () => void) => {
  const t = setInterval(cb, 1000)
  return () => clearInterval(t)
}
const second = () => Math.floor(Date.now() / 1000) * 1000

/** The time in ms, once a second. 0 until the page is live in the browser. */
export const useNow = () =>
  React.useSyncExternalStore(everySecond, second, () => 0)

const never = () => () => {}
/** False on the server, whose clock may be in another time zone. */
export const useLive = () =>
  React.useSyncExternalStore(
    never,
    () => true,
    () => false
  )
