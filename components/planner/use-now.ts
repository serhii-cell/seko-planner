import * as React from "react"

const never = () => () => {}
/** False on the server, whose clock may be in another time zone. */
export const useLive = () =>
  React.useSyncExternalStore(
    never,
    () => true,
    () => false
  )
