import { Star } from 'lucide-react'
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { CARD_LOOK, type GoodsId, type TrackId } from './cards'
import { GoodsPage, PersonPage, PostPage, TrackPage } from './details'
import { LayerContext, M, flush, setOnGone, slow, snap, transition } from './motion'
import { Home, Missing, PlainPage, RtlPage } from './pages'
import { useNav } from './router'
import { cn } from './lib/utils'

type Route = {
  name: string // 从哪张卡片变来
  disc: number // 圆盘直径，0 是没有
  page?: string // 整页底面的样子，也是整页的 testid
}

function route(path: string): Route {
  let m: RegExpMatchArray | null
  if (path === '/') return { name: '', disc: 128 }
  if ((m = path.match(/^\/tracks\/([a-d])$/))) return { name: `track-${m[1]}`, disc: 96 }
  if ((m = path.match(/^\/goods\/(lamp|chair)$/))) return { name: `goods-${m[1]}`, disc: 96 }
  if (path === '/posts/1') return { name: 'post', disc: 0, page: 'bg-card' }
  if (path === '/people/lin') return { name: 'person', disc: 96 }
  if (path === '/plain/1') return { name: 'plain', disc: 0 }
  if (path === '/rtl/1') return { name: 'rtl', disc: 0 }
  return { name: '', disc: 0 }
}

const Content = memo(function Content({ path }: { path: string }) {
  const { name } = route(path)
  const id = name.slice(name.indexOf('-') + 1)
  if (path === '/') return <Home />
  if (name.startsWith('track-')) return <TrackPage t={id as TrackId} />
  if (name.startsWith('goods-')) return <GoodsPage g={id as GoodsId} />
  if (name === 'post') return <PostPage />
  if (name === 'person') return <PersonPage />
  if (name === 'plain') return <PlainPage />
  if (name === 'rtl') return <RtlPage />
  return <Missing />
})

const scrolls = new Map<string, number>() // 按历史记录记滚动位置

function Layer({ path, active, historyKey, register }: {
  path: string; active: boolean; historyKey: string; register: (path: string, el: HTMLElement | null) => void
}) {
  const { name, page } = route(path)
  const context = useMemo(() => ({ key: path, active }), [path, active])
  const ref = useCallback((el: HTMLDivElement | null) => register(path, el), [path, register])
  return (
    <LayerContext.Provider value={context}>
      <div inert={!active} data-testid={active && name ? `${name}-page` : undefined}
        className={cn('absolute inset-x-0 top-12 bottom-0', !active && 'pointer-events-none')}>
        {name && <M kind="surface" id={`${name}/surface`} page className={page ?? 'bg-background'} />}
        <div ref={ref} data-scroll onScroll={e => active && scrolls.set(historyKey, e.currentTarget.scrollTop)}
          className={cn('absolute inset-0 overflow-x-hidden overflow-y-auto', !active && 'pointer-events-none')}>
          <Content path={path} />
        </div>
      </div>
    </LayerContext.Provider>
  )
}

function Disc({ size }: { size: number }) {
  const [n, setN] = useState(0)
  const last = useRef(size || 96)
  if (size) last.current = size
  const d = last.current
  return (
    <button data-testid="disc" onClick={() => setN(n + 1)} inert={!size}
      style={{ width: d, height: d, right: d === 128 ? 40 : 32, bottom: d === 128 ? 40 : 32 }}
      className={cn('fixed z-50 cursor-pointer rounded-full bg-violet-700 text-xl text-white ring-8 ring-violet-300 transition-all duration-(--t) select-none active:scale-90',
        !size && 'pointer-events-none invisible scale-50 opacity-0')}>
      {n}
    </button>
  )
}

function SlowSwitch() {
  const [on, setOn] = useState(() => localStorage.getItem('slow') === '1')
  useLayoutEffect(() => {
    slow.k = on ? 5 : 1
    document.documentElement.style.setProperty('--k', String(slow.k))
    localStorage.setItem('slow', on ? '1' : '0')
  }, [on])
  return (
    <label className={cn('fixed bottom-3 left-3 z-50 flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs shadow-md', CARD_LOOK)}>
      <input data-testid="slow" type="checkbox" checked={on} onChange={e => setOn(e.target.checked)} />
      放慢 5 倍
    </label>
  )
}

export default function App() {
  const nav = useNav()
  const [gone, setGone] = useState(0)
  // 现在这一页，加上还在退场的几页。顺序只追加，不重排（移动 DOM 会丢滚动位置）
  const paths = useRef<string[]>([nav.path])
  if (!paths.current.includes(nav.path)) paths.current = [...paths.current, nav.path]
  const scrollers = useRef(new Map<string, HTMLElement>())
  const register = useCallback((path: string, el: HTMLElement | null) => {
    if (el) scrollers.current.set(path, el)
    else scrollers.current.delete(path)
  }, [])
  const current = useRef(nav)

  useEffect(() => {
    setOnGone(path => {
      if (path === current.current.path) return
      paths.current = paths.current.filter(p => p !== path)
      setGone(g => g + 1)
    })
    addEventListener('resize', snap)
    return () => removeEventListener('resize', snap)
  }, [])

  useLayoutEffect(() => {
    const prev = current.current
    if (prev === nav) return
    current.current = nav
    if (prev.path === nav.path) return
    const el = scrollers.current.get(nav.path)
    if (el) el.scrollTop = nav.pop ? (scrolls.get(nav.key) ?? 0) : 0
    transition(prev.path, nav.path, route(prev.path).name, route(nav.path).name)
    flush()
  }, [nav])

  return (
    <>
      <main>
        {paths.current.map(p => (
          <Layer key={p} path={p} active={p === nav.path} historyKey={nav.key} register={register} />
        ))}
      </main>
      <header data-testid="topbar" className="fixed inset-x-0 top-0 z-50 flex h-12 items-center gap-2 border-b border-border bg-background px-4">
        <Star className="size-4" />顶栏
      </header>
      <Disc size={route(nav.path).disc} />
      <SlowSwitch />
      <span hidden>{gone}</span>
    </>
  )
}
