// 手册里教的写法，类型都要过
import { cycle, Door, func, Panel, Spot, Stage, Thing, useOpen, useStage, useUrl, type Manners } from 'kineko'
import { useEffect, useRef, useState } from 'react'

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
