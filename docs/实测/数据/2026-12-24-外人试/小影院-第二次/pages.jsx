import { useEffect, useState } from "react"
import { back, Door, go, Landing, page, Spot } from "kineko"
import { ArrowLeft } from "lucide-react"
import { doorClass, FilmCard, landingClass } from "./FilmCard"
import { fetchShows, films } from "./films"

function Home() {
  return (
    <main className="grid min-h-full place-items-center pt-14">
      <title>小影院</title>
      <Spot
        aria-label="进入影片列表"
        className="size-48 rounded-full"
        onPress={() => go(filmList, {}, { lead: "anchor" })}
      />
    </main>
  )
}

function FilmList() {
  return (
    <main className="min-h-full px-6 pt-20 pb-28">
      <title>影片 - 小影院</title>
      <h1 className="mb-4 text-2xl font-bold">影片</h1>
      <div className="mx-auto grid max-w-3xl gap-3 sm:grid-cols-2">
        {Object.keys(films).map((id) => (
          <Door key={id} to={film} params={{ id }} aria-label={films[id].title} className={doorClass} />
        ))}
      </div>
      <Spot
        aria-label="回到开场页"
        className="fixed right-6 bottom-6 size-16 rounded-full"
        onPress={() => go(home, {}, { lead: "anchor" })}
      />
    </main>
  )
}

function Shows({ id }) {
  const [shows, setShows] = useState(null)

  useEffect(() => {
    let live = true
    fetchShows(id).then((data) => live && setShows(data))
    return () => {
      live = false
    }
  }, [id])

  return (
    <section className="mt-8">
      <h3 className="mb-3 text-lg font-semibold">场次</h3>
      <ul className="grid gap-2" aria-busy={!shows}>
        {shows
          ? shows.map((s) => (
              <li key={s.time} className="flex h-14 items-center justify-between rounded-xl border bg-card px-4">
                <span className="font-medium">{s.time}</span>
                <span className="text-muted-foreground">{s.hall}</span>
                <span>¥{s.price}</span>
              </li>
            ))
          : [0, 1, 2, 3].map((n) => <li key={n} className="h-14 animate-pulse rounded-xl bg-muted" />)}
      </ul>
    </section>
  )
}

function FilmPage({ id }) {
  if (!films[id]) return <NotFound />

  const ids = Object.keys(films)
  const at = ids.indexOf(id)
  const next = [1, 2].map((n) => ids[(at + n) % ids.length])

  return (
    <main className="min-h-full px-6 pt-20 pb-10">
      <title>{`${films[id].title} - 小影院`}</title>
      <div className="mx-auto max-w-2xl">
        <button type="button" onClick={back} className="mb-4 flex items-center gap-1 rounded-full border px-3 py-1.5 text-sm">
          <ArrowLeft className="size-4" />
          返回
        </button>
        <Landing className={landingClass} />
        <Shows key={id} id={id} />
        <section className="mt-8">
          <h3 className="mb-3 text-lg font-semibold">接着看</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {next.map((other) => (
              <Door key={other} to={film} params={{ id: other }} aria-label={films[other].title} className={doorClass} />
            ))}
          </div>
        </section>
      </div>
    </main>
  )
}

function About() {
  return (
    <main className="min-h-full px-6 pt-24">
      <title>关于 - 小影院</title>
      <h1 className="text-4xl font-bold">关于小影院</h1>
      <p className="mt-4 text-muted-foreground">一间只放六部片子的小影院。</p>
    </main>
  )
}

function NotFound() {
  return (
    <main className="grid min-h-full place-items-center pt-14">
      <title>没有这一页 - 小影院</title>
      <h1 className="text-2xl font-bold">没有这一页</h1>
    </main>
  )
}

export const home = page("/", { view: Home })
export const filmList = page("/films", { view: FilmList, up: home })
export const film = page("/films/:id", {
  view: FilmPage,
  card: FilmCard,
  up: filmList,
  between: { poster: [0, 0.6] },
})
export const about = page("/about", {
  view: About,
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

export const pages = [home, filmList, film, about, missing]
