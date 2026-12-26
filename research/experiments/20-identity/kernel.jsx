// 用内核和接头写的三个页面。换页是一个活着的动作：打开就 begin，返回就 end
import { useMemo, useSyncExternalStore } from 'react'
import { Engine } from '../../kernel/model.js'
import { cycle } from '../../kernel/motion.js'
import { Runner } from '../../kernel/run.js'
import { Bar, Card, CARDS, Disc, PageName, ran } from './parts.jsx'
import { probe } from './probe.js'
import { Host, Place, Stage } from './react.jsx'

let E, R, host, stage, beat, open, disc, hidden = null
const stack = [] // 开着的页，每一页是一个动作，最上面的是眼前这页
let state = { page: 'A', order: CARDS, content: null, tick: 0, erased: null }
const heard = new Set(), get = () => state, sub = f => { heard.add(f); return () => heard.delete(f) }
const set = part => { state = { ...state, ...part }; for (const f of heard) f() }

// 每一页对主视觉的态度。A 留了位子，不用说；B 要它缩到角上；C 不要它
const asks = {
  A: () => ({}),
  B: () => ({ disc: { x: innerWidth - 176, y: -20, scale: .3, opacity: 1 } }),
  C: () => ({ disc: { opacity: 0 } }),
}
const MANNER = (a, plan) => { for (const [id, want] of Object.entries(a.asks())) for (const k in want) a.to(stage.all.get(id).el.cell(k), want[k], { delay: plan.delay[id] ?? 0 }) }

function go(page) {
  hidden?.end(); hidden = null
  const at = stack.findIndex(a => a.name === page)
  if (at >= 0) { // 已经开着：返回到它，上面的全撤
    const over = stack.splice(at + 1); if (!over.length) return
    stage.change({ page: stack[at], react: () => set({ page, content: null }), act: plan => { for (const a of over.reverse()) a.end('返回', { delay: c => plan.delay[c.element?.key] ?? 0 }) } })
    return
  }
  const a = stack.at(-1).begin({ name: page }); a.asks = asks[page]; stack.push(a) // 从哪页打开的，就挂在哪页底下
  if (page === 'B') probe.load().then(a.late(x => { set({ content: x }); a.to(disc.cell('y'), x.top) }, '内容')) // 内容什么时候来都行：这一次打开已经结束，就丢掉
  stage.change({ page: a, react: () => set({ page, content: null }), act: plan => { MANNER(a, plan); a.to(open, 1) } })
}
const DO = {
  A: () => go('A'), B: () => go('B'), C: () => go('C'),
  shuffle: () => stage.change({ react: () => set({ order: probe.shuffle(state.order) }) }),
  drop: () => stage.change({ react: () => set({ order: state.order.filter(id => id !== probe.pick) }) }),
  restore: () => stage.change({ react: () => set({ order: state.order.toSpliced(3, 0, probe.pick) }) }),
  hide: () => { hidden ??= stack.at(-1).begin({ name: '藏起' }); stage.change({ act: () => hidden.to(disc.cell('opacity'), 0) }) },
  show: () => { stage.change({ act: () => hidden?.end('回来') }); hidden = null },
  render: () => set({ tick: state.tick + 1 }),
}
export function setup({ move, mode }) {
  E = new Engine(); R = new Runner(E, { mode }); host = E.begin({ name: '全局' }); beat = E.value('beat'); open = E.value('open')
  stage = new Stage(E, host, { move }); host.feed(beat, cycle(500, p => Math.cos(2 * Math.PI * p)))
  const a = host.begin({ name: 'A' }); a.asks = asks.A; stack.push(a); stage.page = a
  const m = stage.mark('disc', 'anchor'); disc = m.el
  E.batch(() => { m.own.rule({ on: disc.cell('scale'), op: 'mul', inputs: [beat], fn: b => 1 + .02 * b, purpose: 'decor' }); m.own.rule({ on: disc.cell('brightness'), op: 'mul', inputs: [open], fn: o => 1 - .3 * o }) }) // 跟着拍子缩放；别的页盖上来就暗一点
  Object.assign(probe, { engine: E, runner: R, stage, stack, host })
  // 同一个数变 200 次：一半是节拍，一半是展开几成
  probe.change = (i, a = probe.hand ??= host.begin({ name: '手调' })) => i % 2 ? a.feed(beat, Math.sin(i)) : a.to(open, (i % 20) / 20)
  probe.done = () => { probe.hand?.end(); probe.hand = null }
  probe.erase = id => set({ erased: id, order: id ? state.order.filter(x => x !== id) : [...state.order, state.erased] }) // 真的删掉：从名单里拿掉；再加回来是新的一个
  // 内核里还活着的动作：从根往下数
  probe.actions = () => { let n = 0; const walk = a => { n++; for (const k of a.kids) walk(k) }; walk(host); return n }
}

const useNav = () => useSyncExternalStore(sub, get)
const List = ({ ids }) => <div className="list">{ids.map((id, i) => <Place key={id} id={id} at={i} />)}</div>
function PageA() { ran('Page'); const { order } = useNav(); return <main data-page="A"><div className="hero"><Place id="disc" at={0} /></div><List ids={order} /></main> }
function PageB() { ran('Page'); const { order, content } = useNav(); return <main data-page="B"><article>{content?.text ?? '...'}</article><List ids={order.filter(probe.inB)} /></main> }
function PageC() { ran('Page'); const { order } = useNav(); return <main data-page="C"><List ids={order.toReversed()} /></main> }
const PAGES = { A: PageA, B: PageB, C: PageC }
const ITEMS = [{ id: 'disc', role: 'anchor', node: <Disc /> }, ...CARDS.map(id => ({ id, role: 'secondary', node: <Card id={id} /> }))]
export function App() {
  ran('App'); const { page, erased } = useNav(), Page = PAGES[page], items = useMemo(() => ITEMS.filter(i => i.id !== erased), [erased])
  return <Host stage={stage} items={items}><Bar on={k => { probe.mark(k); DO[k]() }} /><PageName value={page}><div onClick={() => { probe.bubbled++ }}><Page /></div></PageName></Host>
}
