// 四家搭同一个页面。native 原生；react 平常的 React 加 CSS 过渡；motion React 加 Motion；ours React 加我们的内核
// 另有三种细心写法：react-lean 把常变的状态收在小组件里；motion-lean 直接写 transform，Motion 才会交给浏览器放；ours-slice 圆盘先走、内容切片搭（试做，内核里还没有这一层）
import { memo, startTransition, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { motion, useMotionValue, useTransform } from 'motion/react'
import { Engine } from '../../kernel/model.js'
import { Runner } from '../../kernel/run.js'
import { Idle } from '../../kernel/idle.js'
import { CURVE, SPAN } from '../../kernel/compile.js'
import { Host, Place, Stage } from '../20-identity/react.jsx'

const $ = s => document.querySelector(s), mark = n => performance.mark('go:' + n), root = $('#root'), api = window.api = {}
const SPRING = { type: 'spring', stiffness: 196, damping: 28 } // 和内核同一条临界阻尼弹簧：K = 14 每秒
const songs = n => Array.from({ length: n }, (_, i) => ({ id: i, title: 'Song ' + i, by: `Artist ${i * 7 % 97} · 3:${String(i % 60).padStart(2, '0')}` }))
const tpl = document.createElement('template'); tpl.innerHTML = '<li class="card"><i class="cover"></i><b></b><span></span><button>▶</button></li>'
const node = s => { const n = tpl.content.firstChild.cloneNode(true); n.children[1].textContent = s.title; n.children[2].textContent = s.by; return n }
const Inner = ({ s }) => <><i className="cover" /><b>{s.title}</b><span>{s.by}</span><button>▶</button></>
const Card = ({ s, className = 'card' }) => <li className={className}><Inner s={s} /></li>, Still = memo(Card)
const Home = ({ go }) => <div id="home"><button id="go" onClick={go}>选歌</button><button>设置</button><button>联机</button><button>关于</button></div>
const kernel = opts => { const E = new Engine(), R = new Runner(E, opts); return api.kernel = { E, R, host: E.begin({ name: '全局' }) } }
const mount = (el, css) => { root.className = css ? 'css' : ''; const r = createRoot(root); flushSync(() => r.render(el)) }

// ---- 一、边飞边建：点一下，圆盘飞到角上，同时建 n 张卡片 ----
const fly = {
  native(n) {
    const data = songs(n), disc = Object.assign(document.createElement('div'), { id: 'disc' }); root.append(disc)
    const home = () => { root.insertAdjacentHTML('beforeend', '<div id="home"><button id="go">选歌</button><button>设置</button><button>联机</button><button>关于</button></div>'); $('#go').onclick = go }
    const go = () => { mark('点'); api.a = disc.animate([{ translate: '0px 0px', scale: 1 }, { translate: '540px 300px', scale: .3 }], { duration: SPAN, easing: CURVE, fill: 'both' }); $('#home').remove(); const ul = Object.assign(document.createElement('ul'), { className: 'list' }); ul.append(...data.map(node)); root.append(ul) }
    home(); api.reset = () => { api.a?.cancel(); $('.list')?.remove(); home() }
  },
  react(n) { const data = songs(n); mount(<FlyReact data={data} />, true) },
  // 反例：不用我们，把现成的办法用到头。own 分格、屏幕外的先不排；tr 用 React 自己的分段渲染，圆盘那一下不等它
  'native-own'(n) { const data = songs(n), disc = Object.assign(document.createElement('div'), { id: 'disc' }), home = () => { root.insertAdjacentHTML('beforeend', '<div id="home"><button id="go">选歌</button><button>设置</button><button>联机</button><button>关于</button></div>'); $('#go').onclick = go }; root.append(disc)
    const go = () => { mark('点'); api.a = disc.animate([{ translate: '0px 0px', scale: 1 }, { translate: '540px 300px', scale: .3 }], { duration: SPAN, easing: CURVE, fill: 'both' }); $('#home').remove(); const ul = Object.assign(document.createElement('ul'), { className: 'list own' }); ul.append(...all(Math.ceil(n / SIZE), i => { const d = Object.assign(document.createElement('div'), { className: 'chunk' }); d.append(...data.slice(i * SIZE, i * SIZE + SIZE).map(node)); return d })); root.append(ul) }
    home(); api.reset = () => { api.a?.cancel(); $('.list')?.remove(); home() } },
  'react-own'(n) { const data = songs(n); mount(<FlyCare data={data} own />, true) },
  'react-tr'(n) { const data = songs(n); mount(<FlyCare data={data} later />, true) },
  'react-tr-own'(n) { const data = songs(n); mount(<FlyCare data={data} own later />, true) },
  motion(n) { const data = songs(n); mount(<FlyMotion data={data} />) },
  ours(n) { const data = songs(n); mount(<FlyOurs data={data} />) },
  'ours-slice'(n) { const data = songs(n); mount(<FlyOurs data={data} slice />) },
  'ours-tr'(n) { const data = songs(n); mount(<FlyOurs data={data} tr />) }, // 动作归我们，内容交给 React 自己分段搭，不另造切片
  'ours-slice2'(n) { const data = songs(n); mount(<FlyOurs data={data} slice={2} />) }, // 每片自成一格，各排各的版；屏幕外的先不排
}
const List = ({ data }) => <ul className="list">{data.map(s => <Card key={s.id} s={s} />)}</ul>
function FlyReact({ data }) { const [page, set] = useState('home'); api.reset = () => set('home'); return <><div id="disc" className={page === 'songs' ? 'corner' : ''} />{page === 'home' ? <Home go={() => { mark('点'); set('songs') }} /> : <List data={data} />}</> }
function FlyCare({ data, own, later }) {
  const [at, move] = useState('home'), [page, set] = useState('home'); api.reset = () => { move('home'); set('home') }
  const go = () => { mark('点'); move('songs'); later ? startTransition(() => set('songs')) : set('songs') }
  return <><div id="disc" className={at === 'songs' ? 'corner' : ''} />{page === 'home' ? <Home go={go} /> : <ul className={own ? 'list own' : 'list'}>{all(Math.ceil(data.length / SIZE), i => <Chunk key={i} data={data} i={i} own={own} />)}</ul>}</>
}
function FlyMotion({ data }) { const [page, set] = useState('home'); api.reset = () => set('home'); return <><motion.div id="disc" initial={false} animate={page === 'songs' ? { x: 540, y: 300, scale: .3 } : { x: 0, y: 0, scale: 1 }} transition={SPRING} />{page === 'home' ? <Home go={() => { mark('点'); set('songs') }} /> : <List data={data} />}</> }
const SIZE = 12, Chunk = memo(({ data, i, own }) => { const l = data.slice(i * SIZE, i * SIZE + SIZE).map(s => <Card key={s.id} s={s} />); return own ? <div className="chunk">{l}</div> : l })
function FlyOurs({ data, slice, tr }) {
  const [page, set] = useState('home'), [chunks, grow] = useState(0), ref = useRef(null), my = useMemo(() => ({ ...kernel(), idle: new Idle() }), [])
  useLayoutEffect(() => { my.disc = my.E.element('disc', { role: 'anchor' }).attach(ref.current) }, [])
  const away = () => { my.act = my.host.begin({ name: '选歌' }); my.act.to(my.disc.cell('x'), 540).to(my.disc.cell('y'), 300).to(my.disc.cell('scale'), .3) }
  const go = () => {
    mark('点')
    if (tr) { my.E.batch(away); return startTransition(() => set('songs')) }
    if (!slice) return my.E.batch(() => { flushSync(() => set('songs')); $('.list').getBoundingClientRect(); away() }) // 现在的接头：整页一次渲染完、量完，才开始动
    my.E.batch(away); flushSync(() => { set('songs'); grow(0) }); const all = Math.ceil(data.length / SIZE); let c = 0
    my.job = my.idle.add((function* () { while (c < all) yield { kind: '卡片', max: all - c, run: k => { c += k; flushSync(() => grow(c)); $('.list').offsetHeight; if (c >= all) performance.mark('done'); return k } } })())
  }
  api.reset = () => { my.job?.cancel(); my.act?.end('返回'); flushSync(() => { set('home'); grow(0) }) }
  return <><div id="disc" ref={ref} />{page === 'home' ? <Home go={go} /> : slice ? <ul className={slice === 2 ? 'list own' : 'list'}>{Array.from({ length: chunks }, (_, i) => <Chunk key={i} data={data} i={i} own={slice === 2} />)}</ul> : tr ? <ul className="list own">{all(Math.ceil(data.length / SIZE), i => <Chunk key={i} data={data} i={i} own />)}</ul> : <List data={data} />}</>
}

// ---- 二、冷热：50 个每帧跟着一个现场的值变，旁边有 n 张不动的卡片 ----
const HOT = 50, live = () => Math.sin(performance.now() / 300), size = (v, i) => 1 + .06 * v * (i % 5 + 1), loop = f => { let id; const go = () => { f(); id = requestAnimationFrame(go) }; go(); return () => cancelAnimationFrame(id) }
const hot = {
  native(n) { root.innerHTML = '<div id="hots"></div><ul class="list"></ul>'; const l = Array.from({ length: HOT }, () => Object.assign(document.createElement('i'), { className: 'hot' })); $('#hots').append(...l); $('.list').append(...songs(n).map(node)); loop(() => { const v = live(); for (let i = 0; i < HOT; i++) l[i].style.scale = size(v, i) }) },
  react(n) { mount(<HotAll data={songs(n)} />) },
  'react-lean'(n) { mount(<><HotOnly /><Cold data={songs(n)} /></>) },
  motion(n) { mount(<><HotMotion /><Cold data={songs(n)} /></>) },
  ours(n) { mount(<HotOurs data={songs(n)} />) },
}
const Cold = memo(List), Dots = ({ v }) => <div id="hots">{Array.from({ length: HOT }, (_, i) => <i key={i} className="hot" style={{ scale: size(v, i) }} />)}</div>
function HotAll({ data }) { const [v, set] = useState(0); useEffect(() => loop(() => set(live())), []); return <><Dots v={v} /><List data={data} /></> }
function HotOnly() { const [v, set] = useState(0); useEffect(() => loop(() => set(live())), []); return <Dots v={v} /> }
const Dot = ({ v, i }) => <motion.i className="hot" style={{ scale: useTransform(v, x => size(x, i)) }} />
function HotMotion() { const v = useMotionValue(0); useEffect(() => loop(() => v.set(live())), []); return <div id="hots">{Array.from({ length: HOT }, (_, i) => <Dot key={i} v={v} i={i} />)}</div> }
function HotOurs({ data }) {
  useLayoutEffect(() => { const { E, host } = kernel(), v = E.value('level'); E.batch(() => { // 冷的也全部登记成“东西”，停着
    host.feed(v, { read: live }, { change: 'now' }); document.querySelectorAll('.hot').forEach((n, i) => host.rule({ on: E.element('h' + i).attach(n).cell('scale'), op: 'mul', inputs: [v], fn: x => size(x, i), change: 'now' }))
    document.querySelectorAll('.card').forEach((n, i) => { const e = E.element('c' + i).attach(n); for (const [k, x] of [['x', 0], ['y', 0], ['opacity', 1]]) host.to(e.cell(k), x, { from: x }) }) }) }, [])
  return <><Dots v={0} /><List data={data} /></>
}

// ---- 三、打断：n 个一起飞 600 像素，每 120 毫秒全体掉头，共 8 次 ----
const spot = i => ({ left: 20 + (i % 40) * 14, top: 90 + Math.floor(i / 40) * 14 }), storm = flip => { let k = 0; const go = () => { mark('改' + k); flip(k % 2 === 0); if (++k < 8) setTimeout(go, 120); else setTimeout(() => mark('改完'), 120) }; go() }
const Start = ({ go }) => <div id="home"><button id="go" onClick={go}>开始</button></div>
const turn = {
  native(n) { root.innerHTML = '<div id="home"><button id="go">开始</button></div>'; root.className = 'css'; for (let i = 0; i < n; i++) { const e = Object.assign(document.createElement('i'), { className: 'm' }), p = spot(i); e.style.left = p.left + 'px'; e.style.top = p.top + 'px'; root.append(e) } $('#go').onclick = () => storm(on => root.classList.toggle('on', on)) },
  react(n) { mount(<TurnReact n={n} />, true) }, motion(n) { mount(<TurnMotion n={n} />) }, 'motion-lean'(n) { mount(<TurnMotion n={n} lean />) }, ours(n) { mount(<TurnOurs n={n} />) }, 'ours-loop'(n) { mount(<TurnOurs n={n} mode="loop" />) }, // 一直自己逐帧画，不交给浏览器
}
const all = (n, f) => Array.from({ length: n }, (_, i) => f(i))
function TurnReact({ n }) { const [on, set] = useState(false); return <><Start go={() => storm(set)} />{all(n, i => <i key={i} className={on ? 'm on' : 'm'} style={spot(i)} />)}</> }
function TurnMotion({ n, lean }) { const [on, set] = useState(false); return <><Start go={() => storm(set)} />{all(n, i => <motion.i key={i} className="m" style={spot(i)} initial={false} animate={lean ? { transform: `translateX(${on ? 600 : 0}px)` } : { x: on ? 600 : 0 }} transition={SPRING} />)}</> }
function TurnOurs({ n, mode }) { const my = useMemo(() => kernel({ mode }), []); useLayoutEffect(() => { my.xs = [...document.querySelectorAll('.m')].map((d, i) => my.E.element('m' + i).attach(d).cell('x')) }, []); return <><Start go={() => storm(on => my.E.batch(() => { for (const x of my.xs) my.host.to(x, on ? 600 : 0) }))} />{all(n, i => <i key={i} className="m" style={spot(i)} />)}</> }

// ---- 四、一起出场：点一下，n 张卡片同时淡入、上移 ----
const enter = {
  native(n) { const data = songs(n); root.innerHTML = '<div id="home"><button id="go">开始</button></div>'; $('#go').onclick = () => { mark('点'); const ul = Object.assign(document.createElement('ul'), { className: 'list' }); ul.append(...data.map(s => { const c = node(s); c.className = 'card in'; return c })); root.append(ul) }; api.reset = () => $('.list')?.remove() },
  react(n) { mount(<Enter data={songs(n)} item={s => <Card key={s.id} s={s} className="card in" />} />) },
  motion(n) { mount(<Enter data={songs(n)} item={s => <motion.li key={s.id} className="card" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={SPRING}><Inner s={s} /></motion.li>} />) },
  'ours-loop'(n) { enter.ours(n, { mode: 'loop' }) },
  ours(n, opts) { const my = kernel(opts); mount(<Enter data={songs(n)} item={s => <Card key={s.id} s={s} />} after={() => { my.act = my.host.begin(); my.els = [...document.querySelectorAll('.card')].map((d, i) => my.E.element('c' + i).attach(d)); my.E.batch(() => { for (const e of my.els) my.act.to(e.cell('opacity'), 1, { from: 0 }).to(e.cell('y'), 0, { from: 24 }) }) }} before={() => { for (const e of my.els ?? []) e.release(); my.act?.end() }} />) },
}
function Enter({ data, item, after, before }) { const [on, set] = useState(false); api.reset = () => { before?.(); set(false) }; return <><Start go={() => { mark('点'); if (after) { flushSync(() => set(true)); after() } else set(true) }} />{on && <ul className="list">{data.map(item)}</ul>}</> }

// ---- 五、搬家：n 个带输入框的组件，从 A 页的格子搬进 B 页的格子 ----
const Item = ({ id }) => <div className="item"><b>{id}</b><input aria-label={String(id)} /></div>, ids = n => all(n, i => 'i' + i), Go = ({ go }) => <div id="home"><button id="go" onClick={go}>换页</button></div>
const move = {
  native(n) { root.innerHTML = '<div id="home"><button id="go">换页</button></div><div class="grid a"></div>'; $('.grid').append(...ids(n).map(id => { const d = document.createElement('div'); d.className = 'item'; d.innerHTML = `<b>${id}</b><input>`; return d })); const go = () => { mark('点'); const l = [...document.querySelectorAll('.item')], was = l.map(e => e.getBoundingClientRect()), old = $('.grid'), to = Object.assign(document.createElement('div'), { className: old.classList.contains('a') ? 'grid b' : 'grid a' }); root.append(to); for (const e of l) to.moveBefore(e, null); old.remove(); const is = l.map(e => e.getBoundingClientRect()); l.forEach((e, i) => e.animate({ translate: [`${was[i].x - is[i].x}px ${was[i].y - is[i].y}px`, '0px 0px'] }, { duration: SPAN, easing: CURVE })) }; $('#go').onclick = go; api.reset = go },
  react(n) { mount(<MoveReact list={ids(n)} item={id => <Item key={id} id={id} />} />) },
  motion(n) { mount(<MoveReact list={ids(n)} item={id => <motion.div key={id} layoutId={id} transition={SPRING}><Item id={id} /></motion.div>} />) },
  ours(n) { mount(<MoveOurs list={ids(n)} />) },
}
const A = ({ children }) => <div className="grid a">{children}</div>, B = ({ children }) => <div className="grid b">{children}</div>
function MoveReact({ list, item }) { const [page, set] = useState('A'), go = () => { mark('点'); set(p => p === 'A' ? 'B' : 'A') }; api.reset = go; const P = page === 'A' ? A : B; return <><Go go={go} /><P>{list.map(item)}</P></> }
function MoveOurs({ list }) {
  const [page, set] = useState('A'), my = useMemo(() => { const k = kernel(), stage = new Stage(k.E, k.host); stage.page = k.host.begin({ name: 'A' }); return { ...k, stage } }, []), items = useMemo(() => list.map(id => ({ id, role: 'secondary', node: <Item id={id} /> })), [list])
  const go = () => { mark('点'); const old = my.stage.page; my.stage.change({ page: my.host.begin({ name: '页' }), react: () => set(p => p === 'A' ? 'B' : 'A') }); old.end() }; api.reset = go; const P = page === 'A' ? A : B
  return <Host stage={my.stage} items={items}><Go go={go} /><P>{list.map((id, i) => <Place key={id} id={id} at={i} />)}</P></Host>
}

// ---- 六、动和搭抢同一条主线程：n 个东西每帧跟着现场的值变，浏览器代放不了；这时搭 3000 张卡片 ----
const CHUNKS = 250, CARDS = songs(CHUNKS * SIZE), Swarm = ({ n }) => <div id="swarm">{all(n, i => <i key={i} className="hot" />)}</div>
const SwarmMotion = ({ n }) => { const v = useMotionValue(0); useEffect(() => loop(() => v.set(live())), []); return <div id="swarm">{all(n, i => <Dot key={i} v={v} i={i} />)}</div> }
const swarm = n => { const { E, host } = kernel(), v = E.value('level'); E.batch(() => { host.feed(v, { read: live }, { change: 'now' }); document.querySelectorAll('.hot').forEach((d, i) => host.rule({ on: E.element('h' + i).attach(d).cell('scale'), op: 'mul', inputs: [v], fn: x => size(x, i), change: 'now' })) }) }
// 看这一帧动作花剩多少，剩多少搭多少；连着三帧都没剩，也搭一格，免得永远搭不完
const fit = run => { let one = 1.5, poor = 0; const next = () => requestAnimationFrame(ts => scheduler.postTask(() => { let k = Math.floor((15 - (performance.now() - ts)) / one); if (k < 1 && ++poor >= 3) k = 1; if (k >= 1) { poor = 0; const t = performance.now(), more = run(k); one = Math.max((performance.now() - t) / k, one * .7); if (!more) return } next() }, { priority: 'user-visible' })); next() }
function Clash({ things, own, sync }) {
  const [c, grow] = useState(0); api.reset = () => flushSync(() => grow(0))
  api.build = () => { if (sync) return flushSync(() => grow(CHUNKS)); if (!own) return startTransition(() => grow(CHUNKS)); let k = 0; fit(n => { k = Math.min(CHUNKS, k + n); flushSync(() => grow(k)); $('.list').offsetHeight; return k < CHUNKS }) }
  return <>{things}{c > 0 && <ul className="list own">{all(c, i => <Chunk key={i} data={CARDS} i={i} own />)}</ul>}</>
}
const clash = {
  control(n) { clash.react(n, true) }, // 对照：故意一口气搭完，量具应该数得出漏帧
  react(n, sync) { mount(<Clash things={<Swarm n={n} />} sync={sync} />); const l = [...document.querySelectorAll('.hot')]; loop(() => { const v = live(); for (let i = 0; i < l.length; i++) l[i].style.scale = size(v, i) }) }, // 最省的写法：绕开 React，自己逐帧写
  motion(n) { mount(<Clash things={<SwarmMotion n={n} />} />) },
  'ours-tr'(n) { mount(<Clash things={<Swarm n={n} />} />); swarm(n) },
  'ours-fit'(n) { mount(<Clash things={<Swarm n={n} />} own />); swarm(n) },
}
// 数漏了几帧：先空跑一秒看动作自己漏不漏，再搭，搭完多看 100 毫秒
api.clash = async build => { const raf = () => new Promise(r => requestAnimationFrame(r)), ts = [await raf()], t0 = ts[0]; let done = 0; if (build) api.build(); while (build ? !done || performance.now() - done < 100 : performance.now() - t0 < 1000) { ts.push(await raf()); if (build && !done && $('.list')?.childElementCount === CHUNKS) done = performance.now() } const gaps = ts.slice(1).map((t, i) => t - ts[i]); return { missed: gaps.reduce((a, g) => a + Math.max(0, Math.round(g / (1000 / 60)) - 1), 0), worst: Math.max(...gaps), done: done && done - t0 } }

window.start = (scene, who, n) => { ({ fly, hot, turn, enter, move, clash })[scene][who](n) }
window.ready = true
