"use client"

import { PersonAvatar } from "@/components/planner/bits"
import { usePlanner } from "@/components/planner/store"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"

/** How many faces fit before the rest go into a list. */
const ROOM = 5

const face =
  "relative rounded-full ring-2 ring-background outline-none hover:z-1 focus-visible:z-2 focus-visible:ring-3 focus-visible:ring-ring"

/** As on a Jira board: a click on a face adds that person's tasks or takes them away. */
export function AssigneeFilter() {
  const { data, who, setWho, myId } = usePlanner()
  // you first, then everyone in their usual order
  const people = [...data.people].sort((a, b) => Number(b.id === myId) - Number(a.id === myId))
  const faces = people.slice(0, people.length > ROOM ? ROOM - 1 : ROOM)
  const rest = people.slice(faces.length)
  const toggle = (id: string) => setWho(who.includes(id) ? who.filter((x) => x !== id) : [...who, id])
  const picked = rest.filter((p) => who.includes(p.id)).length

  return (
    <div role="group" aria-label="Фільтр за виконавцем" className="flex h-8 items-center gap-2">
      <div className="flex -space-x-1.5">
        {faces.map((p) => {
          const on = who.includes(p.id)
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={on}
              aria-label={`Задачі: ${p.name}`}
              onClick={() => toggle(p.id)}
              className={cn(face, on && "z-1 ring-blue-500")}
            >
              {/* a gap, so the ring stands out from the photo */}
              <PersonAvatar person={p} className={cn("size-8 text-sm", on && "border-2 border-background")} />
            </button>
          )
        })}
        {rest.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <button
                  type="button"
                  aria-label={`Ще ${rest.length}`}
                  className={cn(
                    face,
                    "grid size-8 place-items-center bg-muted text-xs font-medium text-muted-foreground",
                    picked > 0 && "z-1 ring-blue-500"
                  )}
                />
              }
            >
              +{rest.length}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56">
              {rest.map((p) => (
                <DropdownMenuCheckboxItem
                  key={p.id}
                  checked={who.includes(p.id)}
                  closeOnClick={false}
                  onCheckedChange={() => toggle(p.id)}
                >
                  <PersonAvatar person={p} />
                  <span className="truncate">{p.name}</span>
                </DropdownMenuCheckboxItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      {who.length > 0 && (
        <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => setWho([])}>
          Очистити
        </Button>
      )}
    </div>
  )
}
