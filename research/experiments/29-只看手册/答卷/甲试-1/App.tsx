import { useState } from 'react'
import { Stage, Thing } from 'kineko'
import { Star } from 'lucide-react'
import { goods, tracks } from './data'
import { GoodsPage, Home, Missing, PersonPage, PlainPage, PostPage, RtlPage, TrackPage } from './pages'
import { SharedProvider } from './state'

function view({ pathname }: URL) {
  if (pathname === '/') return <Home />
  const track = tracks.find((t) => pathname === `/tracks/${t.id}`)
  if (track) return <TrackPage key={track.id} track={track} />
  const item = goods.find((g) => pathname === `/goods/${g.id}`)
  if (item) return <GoodsPage key={item.id} item={item} />
  if (pathname === '/posts/1') return <PostPage />
  if (pathname === '/people/lin') return <PersonPage />
  if (pathname === '/plain/1') return <PlainPage />
  if (pathname === '/rtl/1') return <RtlPage />
  return <Missing />
}

// 歌曲之间、商品之间版面一样
const kind = (pathname: string) => pathname.replace(/^\/(tracks|goods)\/.*/, '/$1')
const manners = { panel: 48 }

function Disc() {
  const [count, setCount] = useState(0)
  return (
    <button type="button" data-testid="disc" onClick={() => setCount((n) => n + 1)} className="size-32 rounded-full border-8 border-violet-300 bg-violet-700 text-xl text-white active:brightness-125">
      {count}
    </button>
  )
}

const SLOW_KEY = 'slow'

export default function App() {
  const [slow, setSlow] = useState(() => localStorage.getItem(SLOW_KEY) === '1')
  const change = (on: boolean) => {
    setSlow(on)
    localStorage.setItem(SLOW_KEY, on ? '1' : '0')
  }
  return (
    <SharedProvider>
      <div className="grid h-dvh grid-cols-[minmax(0,1fr)] grid-rows-[48px_minmax(0,1fr)]">
        <header data-testid="topbar" className="flex items-center gap-2 border-b bg-background px-4">
          <Star className="size-4" />
          顶栏
        </header>
        <Stage view={view} kind={kind} manners={manners} slow={slow ? 5 : 1} className="h-full">
          <Thing id="disc">
            <Disc />
          </Thing>
        </Stage>
      </div>
      <label className="fixed bottom-3 left-3 z-50 flex items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-sm shadow-sm">
        <input type="checkbox" data-testid="slow" checked={slow} onChange={(event) => change(event.target.checked)} />
        放慢 5 倍
      </label>
    </SharedProvider>
  )
}
