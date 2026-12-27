import { useState } from 'react'
import { Stage, Thing } from 'kineko'
import { Star } from 'lucide-react'
import { goods, tracks } from './data'
import { GoodsPage, Home, Missing, PersonPage, PlainPage, PostPage, RtlPage, TrackPage } from './pages'
import { Shared } from './shared'

function view(url: URL) {
  const path = url.pathname
  if (path === '/') return <Home />
  if (path === '/posts/1') return <PostPage />
  if (path === '/people/lin') return <PersonPage />
  if (path === '/plain/1') return <PlainPage />
  if (path === '/rtl/1') return <RtlPage />
  const track = tracks.find((track) => path === `/tracks/${track.id}`)
  if (track) return <TrackPage track={track} />
  const item = goods.find((item) => path === `/goods/${item.id}`)
  if (item) return <GoodsPage item={item} />
  return <Missing />
}

// 歌曲之间、商品之间算同一种页
const kind = (path: string) => path.replace(/^\/(tracks|goods)\/.*/, '/$1')

function Disc() {
  const [count, setCount] = useState(0)
  return (
    <button
      type="button"
      data-testid="disc"
      onClick={() => setCount((count) => count + 1)}
      className="grid size-32 cursor-pointer place-items-center rounded-full border-8 border-violet-300 bg-violet-700 text-xl text-white tabular-nums select-none"
    >
      {count}
    </button>
  )
}

const SLOW_KEY = 'slow'

export default function App() {
  const [liked, setLiked] = useState<string[]>([])
  const [following, setFollowing] = useState(false)
  const [slow, setSlow] = useState(() => localStorage.getItem(SLOW_KEY) === '1')
  const toggleLike = (id: string) => setLiked((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))

  return (
    <Shared value={{ liked, toggleLike, following, setFollowing }}>
      <div className="grid h-dvh grid-cols-[minmax(0,1fr)] grid-rows-[48px_minmax(0,1fr)]">
        <header data-testid="topbar" className="flex items-center gap-2 border-b bg-background px-4">
          <Star className="size-4" />
          顶栏
        </header>
        <Stage view={view} kind={kind} slow={slow ? 5 : 1} className="h-full">
          <Thing id="disc" role="secondary">
            <Disc />
          </Thing>
        </Stage>
      </div>
      <label className="fixed bottom-3 left-3 flex cursor-pointer items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-sm shadow-sm">
        <input
          type="checkbox"
          data-testid="slow"
          checked={slow}
          onChange={(event) => {
            setSlow(event.target.checked)
            localStorage.setItem(SLOW_KEY, event.target.checked ? '1' : '0')
          }}
        />
        放慢 5 倍
      </label>
    </Shared>
  )
}
