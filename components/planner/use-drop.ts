"use client"

import * as React from "react"

const TYPE = "application/x-planner-task"
const HELD = "application/x-planner-held-day"

/** `heldDay` tells which of a long task's days was picked up, from 0. */
export const dragProps = (
  taskId: string,
  heldDay?: (e: React.DragEvent<HTMLElement>) => number
): React.HTMLAttributes<HTMLElement> => ({
  draggable: true,
  onDragStart: (e) => {
    e.dataTransfer.setData(TYPE, taskId)
    if (heldDay) e.dataTransfer.setData(HELD, String(heldDay(e)))
    e.dataTransfer.effectAllowed = "move"
  },
})

/** Makes an element accept dragged tasks. `over` is true while one hovers it. */
export function useDrop(onTask: (taskId: string, e: React.DragEvent<HTMLElement>, heldDay: number) => void) {
  const [over, setOver] = React.useState(false)
  const props: React.HTMLAttributes<HTMLElement> = {
    onDragOver: (e) => {
      if (!e.dataTransfer.types.includes(TYPE)) return
      e.preventDefault()
      setOver(true)
    },
    onDragLeave: (e) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false)
    },
    onDrop: (e) => {
      const id = e.dataTransfer.getData(TYPE)
      setOver(false)
      if (!id) return
      e.preventDefault()
      onTask(id, e, Number(e.dataTransfer.getData(HELD)))
    },
  }
  return { over, props }
}
