// 手册里教的写法，类型都要过
import { cycle, Door, func, Panel, Spot, Stage, Thing, useOpen, useStage, useUrl, type Manners } from 'kineko'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'

const view = (url: URL) => (url.pathname === '/' ? <Home /> : null)
const manners: Partial<Manners> = { page: 24, press: 0 }
export const App = () => <Stage view={view} slow={3} keep={2} ahead={false} kind={p => p} manners={manners} className="h-full"><Thing id="timer" role="anchor"><b>1</b></Thing><Pulse /></Stage>
function Home() {
  const [open, set] = useState(false), spot = useRef<HTMLDivElement>(null), { pathname } = useUrl()
  return <main><Door id="a" href="/a" className="card" aria-label="名字" data-testid="a"><Photo /></Door><Spot of="a" ref={spot} onClick={e => e.currentTarget.id} data-testid="b"><Photo /></Spot><Spot of="timer" className="fixed" /><button onClick={() => set(!open)}>{pathname}</button><Panel open={open} from="left" className="box"><p>内容</p></Panel></main>
}
function Photo() { const open: boolean = useOpen(); return open ? <img alt="" /> : null }
function Pulse() {
  const stage = useStage()
  useEffect(() => {
    const action = stage.engine.begin({ purpose: 'decor' }), beat = stage.engine.value('beat')
    action.feed(beat, cycle(500, p => Math.cos(2 * Math.PI * p))); action.feed(beat, func(t => (t - stage.engine.now()) / 1000, { rest: 4000 })); action.feed(beat, { read: () => Math.random() })
    action.rule({ on: stage.cell('timer', 'scale'), op: 'mul', inputs: [beat], fn: b => 1 + 0.02 * b }); action.rule({ on: stage.cell('timer', 'y'), op: 'clamp', fn: () => [0, 100] })
    stage.after(() => {}); stage.prepare('/a'); return () => action.end()
  }, [stage])
  return null
}
// 点了才下载的页；位子写名字、点击；提前备一页收字符串，也收 URL；代码里跳转；喂一个固定的数
const Far = lazy(async () => ({ default: ({ id }: { id: string }) => <main><Spot of={id} aria-label="返回" onClick={() => navigation.navigate('/', { history: 'replace' })} /></main> }))
export const Lazy = () => <Stage view={url => (url.pathname.startsWith('/x/') ? <Suspense fallback={<p aria-busy="true">在读</p>}><Far id={url.pathname.slice(3)} /></Suspense> : null)} onClick={e => e.currentTarget.id} data-testid="stage" />
export function Bar() {
  const stage = useStage(), url: URL = useUrl(), go = (to: string) => { stage.prepare(new URL(to, url)); navigation.navigate(to) }
  useEffect(() => { const action = stage.engine.begin(), level = stage.engine.value('level', { initial: 1 }); action.feed(level, 3); const rule = action.rule({ on: stage.cell('timer', 'brightness'), op: 'add', inputs: [level], fn: (v: number) => v }); return () => { rule.drop(); action.end() } }, [stage])
  return <nav>{(['top', 'right', 'bottom', 'left'] as const).map(from => <Panel key={from} open={url.searchParams.has(from)} from={from} aria-label={from}><button onClick={() => go('/a?' + from)}>{from}</button></Panel>)}</nav>
}
