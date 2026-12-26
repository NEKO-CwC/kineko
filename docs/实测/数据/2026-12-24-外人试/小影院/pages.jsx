import { useEffect, useState } from "react"
import { ArrowLeft } from "lucide-react"
import { back, Door, go, Landing, page, Spot } from "kineko"
import { films, showtimes } from "./data"
import { FilmCard } from "./FilmCard"

const cardClass = "flex items-center gap-4 rounded-2xl border bg-card p-3"

function FilmDoor({ id }) {
  return <Door to={film} params={{ id }} className={cardClass} aria-label={films[id].title} />
}

function Home() {
  return (
    <main className="grid min-h-full place-items-center bg-background">
      <Spot className="size-64" aria-label="进入影片列表" onPress={() => go(list, {}, { lead: "anchor" })} />
    </main>
  )
}

function FilmList() {
  return (
    <main className="min-h-full bg-background px-6 pt-20 pb-28">
      <div className="mx-auto grid max-w-2xl gap-4">
        {Object.keys(films).map((id) => (
          <FilmDoor key={id} id={id} />
        ))}
      </div>
      <Spot
        className="fixed right-6 bottom-6 size-16"
        aria-label="回到开场页"
        onPress={() => go(home, {}, { lead: "anchor" })}
      />
    </main>
  )
}

function Showtimes() {
  const [items, setItems] = useState(null)
  useEffect(() => {
    const timer = setTimeout(() => setItems(showtimes), 600)
    return () => clearTimeout(timer)
  }, [])

  return (
    <ul className="grid gap-2" aria-busy={!items}>
      {items
        ? items.map((time) => (
            <li key={time} className="h-12 rounded-xl border bg-card px-4 leading-12">
              {time}
            </li>
          ))
        : showtimes.map((time) => <li key={time} className="h-12 animate-pulse rounded-xl bg-muted" />)}
    </ul>
  )
}

function Film({ id }) {
  if (!films[id]) return <NotFound />

  return (
    <main className="min-h-full bg-background px-6 pt-20 pb-12">
      <div className="mx-auto max-w-2xl">
        <button type="button" onClick={back} className="mb-4 flex items-center gap-1 text-sm">
          <ArrowLeft className="size-4" />
          返回
        </button>
        <Landing className="flex flex-col gap-4" />
        <h3 className="mt-8 mb-3 font-semibold">场次</h3>
        <Showtimes key={id} />
        <h3 className="mt-8 mb-3 font-semibold">接着看</h3>
        <div className="grid gap-4">
          {nextTwo(id).map((other) => (
            <FilmDoor key={other} id={other} />
          ))}
        </div>
      </div>
    </main>
  )
}

function nextTwo(id) {
  const ids = Object.keys(films)
  const at = ids.indexOf(id)
  return [1, 2].map((step) => ids[(at + step) % ids.length])
}

function About() {
  return (
    <main className="min-h-full bg-background px-6 pt-24">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-4xl font-bold">关于小影院</h1>
        <p className="mt-4 text-muted-foreground">六部片子，一个小放映厅。</p>
      </div>
    </main>
  )
}

function NotFound() {
  return (
    <main className="grid min-h-full place-items-center bg-background">
      <h1 className="text-2xl">没有这一页</h1>
    </main>
  )
}

export const home = page("/", { view: Home })
export const list = page("/films", { view: FilmList, up: home })
export const film = page("/films/:id", {
  view: Film,
  card: FilmCard,
  up: list,
  between: { poster: [0, 0.6] },
})
export const about = page("/about", {
  view: About,
  up: home,
  enter: (el) =>
    el.querySelector("h1").animate(
      [
        { translate: "0 40px", opacity: 0 },
        { translate: "0 0", opacity: 1 },
      ],
      { duration: 400, easing: "ease-out" }
    ),
})
const missing = page("*", { view: NotFound })

export const pages = [home, list, film, about, missing]
