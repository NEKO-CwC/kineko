import { Heart } from "lucide-react"
import { useOpen } from "kineko"
import { films } from "./data"
import { useFavorites } from "./favorites"

export function FilmCard({ id }) {
  const open = useOpen()
  const { ids, toggle } = useFavorites()
  const film = films[id]
  if (!film) return null
  const liked = ids.has(id)

  return (
    <>
      <div
        data-part="poster"
        className={`h-24 w-16 shrink-0 rounded-lg in-data-[state=open]:h-80 in-data-[state=open]:w-full in-data-[state=open]:rounded-3xl ${film.poster}`}
      />
      <div className="min-w-0 flex-1">
        <h2 data-part="title" className="text-base font-semibold in-data-[state=open]:text-4xl">
          {film.title}
        </h2>
        <p data-part="blurb" className="text-sm text-muted-foreground in-data-[state=open]:text-lg">
          {film.blurb}
        </p>
      </div>
      <button
        type="button"
        data-part="favorite"
        aria-pressed={liked}
        onClick={() => toggle(id)}
        className={`flex items-center gap-1 rounded-full border px-3 py-1.5 text-sm ${open ? "self-start" : ""} ${liked ? "bg-primary text-background" : "bg-card"}`}
      >
        <Heart className="size-4" fill={liked ? "currentColor" : "none"} />
        {liked ? "已收藏" : "收藏"}
      </button>
    </>
  )
}
