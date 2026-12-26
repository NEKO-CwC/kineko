// 平常的 React 写法：每一页自己渲染自己要的组件，地址一变，同一个位置换另一种页面组件
import { useEffect, useState, useSyncExternalStore } from 'react'
import { Bar, Card, CARDS, Disc, PageName, ran } from './parts.jsx'
import { probe } from './probe.js'

let state = { page: 'A', order: CARDS, hidden: false, tick: 0, beat: 0, open: 0 }
const heard = new Set(), sub = f => { heard.add(f); return () => heard.delete(f) }
const set = part => { state = { ...state, ...part }; for (const f of heard) f() }
const use = k => useSyncExternalStore(sub, () => state[k]) // 只有用到这一项的组件才重新渲染

const DO = {
  A: () => set({ page: 'A', hidden: false }), B: () => set({ page: 'B', hidden: false }), C: () => set({ page: 'C', hidden: false }),
  shuffle: () => set({ order: probe.shuffle(state.order) }), drop: () => set({ order: state.order.filter(id => id !== probe.pick) }), restore: () => set({ order: state.order.toSpliced(3, 0, probe.pick) }),
  hide: () => set({ hidden: true }), show: () => set({ hidden: false }), render: () => set({ tick: state.tick + 1 }),
}
probe.change = i => i % 2 ? set({ beat: Math.sin(i) }) : set({ open: (i % 20) / 20 })

// 跟着拍子缩放：值放在状态里，写进 style
function Beating() { ran('Beating'); const b = use('beat'), o = use('open'); return <div style={{ scale: 1 + .02 * b, filter: `brightness(${1 - .3 * o})` }}><Disc /></div> }
const List = ({ ids }) => <div className="list">{ids.map(id => <div className="place" key={id}><Card id={id} /></div>)}</div>
function PageA() { ran('Page'); const order = use('order'), hidden = use('hidden'); return <main data-page="A"><div className="hero">{!hidden && <Beating />}</div><List ids={order} /></main> }
function PageB() {
  ran('Page'); const order = use('order'), [content, fill] = useState(null)
  useEffect(() => { let on = true; probe.load().then(x => { if (on) fill(x) }); return () => { on = false } }, [])
  return <main data-page="B"><article>{content?.text ?? '...'}</article><div className="corner"><Beating /></div><List ids={order.filter(probe.inB)} /></main>
}
function PageC() { ran('Page'); const order = use('order'); return <main data-page="C"><List ids={order.toReversed()} /></main> }
const PAGES = { A: PageA, B: PageB, C: PageC }
export function App() {
  ran('App'); const page = use('page'), Page = PAGES[page]; use('tick')
  return <><Bar on={k => { probe.mark(k); DO[k]() }} /><PageName value={page}><div onClick={() => { probe.bubbled++ }}><Page /></div></PageName></>
}
