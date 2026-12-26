// 点一下，圆盘朝右下角飞，同时搭一页 3000 张卡片；页排好版才知道落点在右上角，当场改。只差“怎么改”
import { memo, startTransition, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { animate } from 'motion/react'
import { Engine } from '../../kernel/model.js'
import { Runner } from '../../kernel/run.js'
import { Two } from './two.js'

const SPRING = { type: 'spring', stiffness: 196, damping: 28 }, $ = s => document.querySelector(s), mark = n => performance.mark('go:' + n), api = window.api = {}
const all = (n, f) => Array.from({ length: n }, (_, i) => f(i)), SIZE = 12, N = 3000, songs = all(N, i => ({ id: i, title: 'Song ' + i, by: `Artist ${i * 7 % 97}` }))
const Card = ({ s }) => <li className="card"><i className="cover" /><b>{s.title}</b><span>{s.by}</span><button>▶</button></li>
const Chunk = memo(({ i, own }) => { const l = songs.slice(i * SIZE, i * SIZE + SIZE).map(s => <Card key={s.id} s={s} />); return own ? <div className="chunk">{l}</div> : l })
// 落点是页里的一个空位，排好版才知道在哪
function Spot({ found }) { const ref = useRef(null); useLayoutEffect(() => { const r = ref.current.getBoundingClientRect(); found(r.x + r.width / 2 - 640, r.y + r.height / 2 - 400) }, []); return <div id="spot" ref={ref} /> }
const Page = ({ found, own }) => <><Spot found={found} /><ul className={own ? 'list own' : 'list'}>{all(N / SIZE, i => <Chunk key={i} i={i} own={own} />)}</ul></>

// 几种改法。go(x, y)：朝那里去，在动就从眼下接着
const HOW = {
  swap() { const E = new Engine(), R = new Runner(E), a = E.begin({ name: '飞' }), e = E.element('disc').attach($('#outer')); api.kernel = { E, R }; return { go: (x, y) => E.batch(() => a.to(e.cell('x'), x).to(e.cell('y'), y)), stop() { E.batch(() => a.to(e.cell('x'), 0, { from: 0 }).to(e.cell('y'), 0, { from: 0 })) } } }, // 只有一层盒子时内核的接法：整段换掉，写明起点
  engine() { const E = new Engine(), R = new Runner(E), a = E.begin({ name: '飞' }), e = E.element('disc').attach($('#outer'), $('#inner')), home = () => E.batch(() => a.to(e.cell('x'), 0, { from: 0 }).to(e.cell('y'), 0, { from: 0 })); home(); api.kernel = { E, R }; api.two = { book: () => E.log.filter(l => l.step && l.t > api.log.click).map(({ step, t0, seen }) => ({ d: [step.x ?? 0, step.y ?? 0], t0, seen })) }; return { go: (x, y) => E.batch(() => a.to(e.cell('x'), x).to(e.cell('y'), y)), stop: home } }, // 内核第 4 版，两层盒子：自己另起一条
  layer() { const t = api.two = new Two($('#outer'), $('#inner')); return { go: (x, y) => t.go(x, y), stop: () => t.stop() } },
  motion() { let l = []; return { go(x, y) { l.push(animate($('#outer'), { x, y }, SPRING)) }, stop() { for (const a of l) a.cancel(); l = []; animate($('#outer'), { x: 0, y: 0 }, { duration: 0 }) } } },
}
HOW.wait = HOW.layer; HOW.right = HOW.layer // wait：不猜，知道了才走。right：一开始就猜对，不用改

function App({ how, build, disc }) {
  const [page, set] = useState(false); api.show = set
  api.go = () => {
    mark('点'); api.log = { click: performance.now() }; const real = [540, -300], guess = how === 'right' ? real : [540, 300]; if (how !== 'wait') disc.go(...guess)
    const open = () => { api.log.build = performance.now(); build === 'tr' ? startTransition(() => set(true)) : flushSync(() => set(true)) }
    build === 'tr' ? open() : requestAnimationFrame(() => setTimeout(open)) // 一口气搭的：先让圆盘那一帧出去
  }
  const found = (x, y) => { mark('改'); api.log.known = document.timeline.currentTime; api.log.at = performance.now(); if (how !== 'right') disc.go(x, y); for (const [ms, a, b] of api.more ?? []) setTimeout(() => { mark('又改'); (api.log.more ??= []).push([document.timeline.currentTime, a, b]); disc.go(a, b) }, ms) }
  return <><div id="outer"><div id="inner"><div id="disc" /></div></div><button id="go" onClick={() => api.go()}>选歌</button>{page && <Page found={found} own={build === 'tr'} />}</>
}
window.start = (how, build, more) => { api.more = more; const disc = { go: (...a) => api.disc.go(...a) }; flushSync(() => createRoot($('#root')).render(<App how={how} build={build} disc={disc} />)); api.disc = HOW[how]() }
api.reset = () => { flushSync(() => api.show(false)); api.disc.stop() }
window.ready = true
