import { Heart } from "lucide-react"
import { useFavorites } from "./favorites"
import { films } from "./films"

// 收起时海报在左；打开后自上而下排
export const doorClass =
  "grid grid-cols-[auto_1fr] content-center items-center gap-x-4 gap-y-1 rounded-2xl border bg-card p-3"
export const landingClass = "grid grid-cols-1 justify-items-start gap-4"

export function FilmCard({ id }) {
  const film = films[id]
  const { saved, toggle } = useFavorites()
  if (!film) return null
  const on = saved.has(id)

  return (
    <>
      <div
        data-part="poster"
        className={`${film.color} row-span-3 h-28 w-20 rounded-lg in-data-[card=open]:row-span-1 in-data-[card=open]:h-72 in-data-[card=open]:w-full in-data-[card=open]:rounded-3xl`}
      />
      <h2 data-part="title" className="text-base font-semibold in-data-[card=open]:text-4xl">
        {film.title}
      </h2>
      <p data-part="blurb" className="text-sm text-muted-foreground in-data-[card=open]:text-lg">
        {film.blurb}
      </p>
      <button
        data-part="save"
        type="button"
        aria-pressed={on}
        onClick={() => toggle(id)}
        className="flex items-center gap-1.5 justify-self-start rounded-full border px-3 py-1 text-sm aria-pressed:bg-primary aria-pressed:text-background"
      >
        <Heart className="size-4" fill={on ? "currentColor" : "none"} />
        {on ? "已收藏" : "收藏"}
      </button>
    </>
  )
}
