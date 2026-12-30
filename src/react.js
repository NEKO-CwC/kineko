// 舞台接到 React 上的那一层，只做两件事：把页、东西、位子、面板画出来，把它们的节点交给 stage.js。
// 没有随时间变的状态；React 只在换页、收拾的时候更新，走 startTransition，可以被打断。
// 不写 JSX：包不用构建，发出去的就是这份源码
import { flushSync } from 'react-dom'
import { Activity, Component, createContext, createElement as h, memo, startTransition, Suspense, useCallback, useContext, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Stage as Core } from './stage/stage.js'
import { tell } from './stage/tell.js'

const StageContext = createContext(null), PageContext = createContext(null), UrlContext = createContext(null), HeldContext = createContext(null) // Held：在 Door、Thing 里面，或者在 Spot 的替身里
// 会来会走的都要说得出为什么有它：页和一直在的东西写在来去表里，页里会飞的、会开合的写在自己身上。漏了，开发时当场报
const reason = (what, why) => { if (process.env.NODE_ENV !== 'production' && !(typeof why === 'string' && why.trim())) throw new Error(`${what} 没写 why：为什么要有它，写一句。说不出来，多半就不该有`) }
const useAlone = what => { if (useContext(HeldContext)?.inside) throw new Error(`${what} 不能放在 Thing、Door 里面`) }
export function useStage() { const s = useContext(StageContext); if (!s) throw new Error('Door、Spot、Thing、Panel、Back、Follow 和 useStage 要写在 <Stage> 里面'); return s }

// pages：来去表（pages.js）。表里没有的网址不归舞台管，照浏览器原来的走。slow：放慢几倍，调动效时看得清楚。children 里放不画东西的组件。其余的属性落在最外层的 div 上，不占满一屏的在这里写大小
export function Stage({ pages: site, keep, ahead, manners, slow = 1, children, ...rest }) {
  if (process.env.NODE_ENV !== 'production' && !site?.rows) throw new Error('Stage 没写 pages：把每一页写成一张表，const site = pages({ … })，再写 <Stage pages={site} />')
  const [s] = useState(() => new Core({ site, keep, ahead, manners })), root = useRef(null), [pages, set] = useState(() => s.list())
  // 连着三次都是新表，每次隔不到三秒：是写在组件里面了。开发时改文件热更新，也会换一张新表，没这么密
  if (process.env.NODE_ENV !== 'production') { const seen = useRef([site, 0, 0]); useLayoutEffect(() => { const [old, n, t] = seen.current, now = performance.now(); if (old === site) return; seen.current = [site, now - t < 3000 ? n + 1 : 1, now]; if (seen.current[1] > 2) tell('来去表', 'Stage 的 pages 每次渲染都是一张新表，留着的页会跟着全部重新渲染。把 pages({ … }) 写到组件外面。') }) }
  useLayoutEffect(() => { s.slow(slow) }, [s, slow]); useLayoutEffect(() => { s.tune({ site, keep, ahead, manners }) })
  useLayoutEffect(() => s.open(root.current, (l, now) => now ? flushSync(() => set(l)) : startTransition(() => set(l))), [s])
  return h(StageContext, { value: s }, h('div', { 'data-k-root': '', ...rest, ref: root }, pages.map(({ page, live, bare, url }) => h(Page, { key: page.n, page, live, bare, url, site })), h('div', { 'data-k-home': '' }, h(Things, { site }), children)))
}
// 一个网址照表画哪一页，网址里的 :id 当属性给它。一直在的东西照表各来一份
const Leaf = memo(({ site, url }) => { const { row, params } = site.match(url) ?? { row: site.lost, params: {} }; return row ? h(row.page, params) : null }) // 页藏起来、露出来，内容都不重新渲染
const Things = memo(({ site }) => [...site.things].map(([id, { thing, leads, moves }]) => h(Own, { key: id, id, role: leads ? 'anchor' : 'primary' }, moves && h(Moves, { id, moves }), h(HeldContext, { value: THING }, h(thing)))))
// 放在它里面：它藏起来的时候 effect 停下，跟着的也就停了
function Moves({ id, moves: { value, as } }) { const s = useStage(); useLayoutEffect(() => s.follow(k => s.cell(id, k), value, as).end, [s, id, value, as]); return null }
// 返回：使用者放在页里，或者放在一直在的东西里，字和样子自己写。去哪、怎么回照来去表（stage.js 的 returns），没有地方可回的时候不出现。是真的链接，右键、中键照常
export function Back({ children, onClick, ...rest }) {
  const s = useStage(), page = useContext(PageContext) ?? undefined, look = () => s.returns(page), to = useSyncExternalStore(useCallback(f => { s.turns.add(f); return () => { s.turns.delete(f) } }, [s]), look); if (!to) return null
  return h('a', { 'data-k-back-to': to.name, 'data-back': '', href: to.href, ...rest, onClick: e => { onClick?.(e); if (s.plain || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; e.preventDefault(); s.leave() } }, typeof children === 'function' ? children(to) : children)
}
// 页外面一层层的盒子平时不占地方；从一扇门打开的，这几层就是窗（door.js）：左上边、右下边、整页那么大的一层；里面从下往上是卡片的底板、整页（自己的底板、内容）、飞着的脸
// 页自己进来、离开时浮的那几像素在 float 上，只带着页里的内容。飞着的脸和窗在它外面，它怎么动都不跟着偏
const box = (name, ...kids) => h('div', { ['data-k-' + name]: '' }, ...kids), pane = (name, ...kids) => h('div', { 'data-k-pane': name }, h('div', { 'data-k-cut': name }, ...kids))
const Page = memo(function Page({ page, live, bare, url, site }) {
  const body = !bare && h(Activity, { mode: live ? 'visible' : 'hidden' }, h('div', { 'data-k-body': '', 'data-page': '', tabIndex: -1 }, h(PageContext, { value: page }, h(UrlContext, { value: url }, h(Guard, { page }, h(Suspense, { fallback: null }, h(Leaf, { site, url }), h(End, { page })))))))
  return h('div', { 'data-k-page': '', ref: page.hold }, pane('tl', pane('br', pane('all', box('back'), box('float', box('sheet', box('base'), box('slide', box('nest', body)))), box('loft')))))
})
// 排在最后：它的 effect 跑的时候，这一页的内容已经在了
function End({ page }) { const s = useStage(); useLayoutEffect(() => { s.filled(page) }, [s, page]); return h('i', { 'data-k-end': '', hidden: true }) }
// 一页出错只空这一页，照常报出来；表里写了 broken 的，换成它；没写的，正看着它的，舞台按来路退回去。下次再来重新试
class Guard extends Component { state = {}; static contextType = StageContext; static getDerivedStateFromError = () => ({ broken: true }); componentDidCatch() { const { page } = this.props; page.broken = true; this.context.site.broken || this.context.broke(page) } componentDidMount() { if (this.back && this.state.broken) { this.props.page.broken = false; this.setState({ broken: false }) } this.back = true } render() { const { page } = this.props, sad = this.context.site.broken?.page; return this.state.broken ? [sad && h(sad, { key: 'sad' }), h(End, { key: 'end', page })] : this.props.children } }

// 会飞的东西。id 在一页里不重复；role：anchor 主视觉、primary、secondary、control
export function Thing({ id, why, role = 'primary', children }) { const s = useStage(); useAlone('Thing'); const kids = h(HeldContext, { value: THING }, children), inside = useContext(PageContext); reason(`Thing "${id}"`, why); if (!inside) throw new Error(`Thing "${id}" 写在了页外面。一直在的东西写进来去表的 things，写明为什么留着、在哪几页有位子`); return h('div', { 'data-k-shell': id, 'data-k-role': role, ...relays(s) }, box('box', kids)) }
const THING = { inside: true, open: false }
function channel() {
  const listeners = new Set()
  let current
  return {
    read: () => current,
    subscribe(f) { listeners.add(f); return () => listeners.delete(f) },
    send(data) {
      if (Object.is(data, current)) return
      current = data
      for (const f of listeners) f()
    }
  }
}
const empty = channel()
export function useSpotData() {
  const data = useContext(HeldContext)?.data ?? empty
  return useSyncExternalStore(data.subscribe, data.read, data.read)
}
const holder = () => { const o = { inside: true, open: false, heard: new Set(), say: v => { if (o.open !== v) { o.open = v; for (const f of o.heard) f(v) } } }; o.say.heard = o.heard; o.data = channel(); o.say.data = o.data.send; return o }
// 点开变成整页的卡片。href 是那一页；children 是卡片里的内容，点开以后就坐进那一页同名的位子里，一直是同一个。
// 底色、边框、圆角写在 className 上：它们是窗的样子。里面的按钮、输入框照常能用，别处点下去都算点开
export function Door({ href, id, 'aria-label': label, children, ...rest }) {
  const s = useStage(); id ??= s.site.route(href); useAlone('Door'); if (!useContext(PageContext)) throw new Error('Door 要写在页里，不能写在一直在的东西里'); children ??= face(s, href, `去 ${href} 的 Door`); const link = useRef(null), inner = useRef(null), [held] = useState(holder)
  useLayoutEffect(() => s.doors.tell(link.current.parentNode, held.say), [s, held])
  useLayoutEffect(() => { const n = link.current.parentNode; return () => s.doors.drop(n) }, [s])
  useLayoutEffect(() => { link.current.ariaLabel = label ?? ((inner.current.querySelector('h1,h2,h3,h4,h5,h6,[role=heading]') ?? inner.current).textContent.trim().slice(0, 80) || inner.current.querySelector('img[alt]:not([alt=""])')?.alt || href) })
  return h('div', { 'data-k-door': id, 'data-door': '', ...rest }, h('a', { 'data-k-link': '', href, draggable: false, ref: link }), h('div', { 'data-k-box': '', ref: inner, ...relays(s) }, h(HeldContext, { value: held }, children)))
}
// 卡片和整页用同一份内容：表上那一页的 card，网址里的 :id 照样给它
const face = (s, href, who) => { const hit = s.site.match(href); if (hit?.row.card) return h(hit.row.card, hit.params); if (process.env.NODE_ENV !== 'production' && who) throw new Error(`${who} 里面没有内容。在来去表那一页写 card，或者把内容写在 Door 里面。`) }
// 从点开起，到收回原处为止，都是 true。直接打开的整页里顶着的替身也是 true；背后备着的、有卡片坐进来的不是，不然没点开就下载了。只有用到它的组件重新渲染，等动起来的头一帧出去以后
export function useOpen() {
  const held = useContext(HeldContext), [open, set] = useState(held?.open ?? false)
  useLayoutEffect(() => { if (!held?.heard) return; const f = v => startTransition(() => set(v)); held.heard.add(f); if (held.open !== open) f(held.open); return () => { held.heard.delete(f) } }, [held]); return open
}
// 写在页里的，给的是这一页自己的网址，离开以后不变：不然正在退场的那页会照下一页的参数当场换个样子。写在页外面的，给眼前这一页的
const heard = new Set(), moved = () => { for (const f of heard) f() }, hear = f => { const nav = window.navigation; if (!heard.size) nav?.addEventListener('currententrychange', later); heard.add(f); return () => { heard.delete(f); if (!heard.size) nav?.removeEventListener('currententrychange', later) } }, later = () => { document.hidden ? moved() : requestAnimationFrame(() => setTimeout(moved)) } // 动起来的头一帧先出去
const deaf = () => () => {}
export function useUrl() { const mine = useContext(UrlContext), href = useSyncExternalStore(mine ? deaf : hear, () => mine?.href ?? location.href); return useMemo(() => new URL(href), [href]) }
// 眼前这一页到了、都停稳了，才是 true，离开就变回来。写在卡片内容里的，坐在整页里时也算到了
export function useSettled() { const s = useStage(), page = useContext(PageContext), held = useContext(HeldContext); return useSyncExternalStore(useCallback(f => { s.turns.add(f); return () => { s.turns.delete(f) } }, [s]), () => !!s.at.settled && (!page || page === s.at || !!held?.open)) }
// 页里的内容读自己的滚动，常驻元素读当前页。换页和滚动只唤醒跟随者。
export function usePageScroll(axis = 'y') {
  const stage = useStage(), page = useContext(PageContext)
  return useMemo(() => {
    const body = () => (page ?? stage.at).body
    return {
      read: () => body()?.[axis === 'x' ? 'scrollLeft' : 'scrollTop'] ?? 0,
      wake(resume) {
        const root = stage.root
        const scroll = event => { if (event.target === body()) resume() }
        root.addEventListener('scroll', scroll, true)
        if (!page) stage.turns.add(resume)
        return () => {
          root.removeEventListener('scroll', scroll, true)
          stage.turns.delete(resume)
        }
      }
    }
  },[stage,page,axis])
}
// 一块跟着一个值动的，值变了不重新渲染。as 每次渲染都是新函数也不要紧，用的总是最近那个
let blocks = 0
export function Follow({ value, as, children, ref: given, ...rest }) {
  const s = useStage(), node = useRef(null), last = useRef(null), on = useRef(null), kind = typeof value === 'function' ? 'live' : value; useImperativeHandle(given, () => node.current, []); useLayoutEffect(() => { last.current = { value, as } })
  useLayoutEffect(() => {
    if (process.env.NODE_ENV !== 'production' && node.current.querySelector('[data-k-door],[data-k-spot],[data-k-shell]')) tell('跟着 ' + node.current.className, 'Follow 里面套着 Door、Spot 或者 Thing。它们的位置要照排版量，外面一直在动就量不准：把 Follow 写到它们里面去。', node.current)
    const el = s.engine.element('block ' + ++blocks, { flat: true }).attach(node.current), { value, as } = last.current, live = v => typeof v === 'function' ? () => last.current.value() : v, f = s.follow(k => el.cell(k), live(value), x => last.current.as(x)); on.current = { was: kind, set: v => f.set(live(v)) }; return () => { on.current = null; f.end(); el.release() }
  }, [s])
  useLayoutEffect(() => { const o = on.current; if (o && o.was !== kind) { o.was = kind; o.set(value) } }, [kind]); return h('div', { 'data-k-follow': '', ...rest, ref: node }, children)
}
// 坐在别处的位子里时，位子上写的点击之类由这里转过去。全场共用一份，几百张卡片也不多造函数
const EVENTS = ['onClick', 'onDoubleClick', 'onContextMenu', 'onPointerDown', 'onPointerUp', 'onPointerOver', 'onPointerOut', 'onKeyDown', 'onKeyUp']
const relays = s => s.relays ??= Object.fromEntries(EVENTS.map(k => [k, e => s.relay(e.currentTarget, k, e)]))
// 每一页都在的东西出错，只空它自己，不连累页面；错照常报出来
class Hold extends Component { state = {}; static getDerivedStateFromError = () => ({ broken: true }); render() { return this.state.broken ? null : this.props.children } }
function Own({ id, role, children }) {
  const s = useStage(), shell = useRef(null), [on, set] = useState(true); useLayoutEffect(() => s.adopt({ id, role, shell: shell.current, wake: v => startTransition(() => set(v)) }), [s, id, role])
  return h('div', { 'data-k-shell': id, ref: shell, ...relays(s) }, box('box', h(Hold, null, h(Activity, { mode: on ? 'visible' : 'hidden' }, box('wrap', children)))))
}
// 位子：不写 of 的，是这一页自己那张卡片的。大小和排法由使用者写，没写大小就照东西本来的大小。children 是东西不在时的替身（直接打开这一页的时候）。
// 点击之类写在这里：同一个圆盘，在哪一页点就做哪一页的事。只转给位子自己，不再往外冒
export function Spot({ of: id, data, children, ref: given, ...rest }) {
  const s = useStage(), page = useContext(PageContext), ref = useRef(null); useAlone('Spot'); if (!page) throw new Error('Spot 要写在页里，不能写在一直在的东西里'); const of = id ?? page.route; if (id === undefined) children ??= face(s, page.url); useImperativeHandle(given, () => ref.current, []); const [held] = useState(holder); useLayoutEffect(() => { s.hands.set(ref.current, rest); s.filled(page) }); useLayoutEffect(() => { held.say(s.at === page && !s.doors.faces.get(page)) }, [s, page, held]); useLayoutEffect(() => { const n = ref.current; return () => s.vacate(n) }, [s, of])
  useLayoutEffect(() => {
    const n = ref.current
    s.doors.register(n,held.data)
    return () => s.doors.unregister(n)
  },[s,held,of])
  useLayoutEffect(() => s.doors.publish(ref.current,data),[s,data,of])
  return h('div', { 'data-k-spot': of, 'data-spot': '', ...rest, ref }, children == null || children === false ? null : box('stand', h(HeldContext, { value: held }, children))) // 替身也包一层，和坐进来的那份一样深；直接写的字才藏得住
}
// 开开关关的一块。className 这些落在直接包着内容的那一层
export function Panel({ open, why, from = 'bottom', children, ...rest }) {
  const s = useStage(); reason('Panel', why); const [Q] = useState(() => s.panel(open)), [on, set] = useState(open), ref = useRef(null); Q.from = from; Q.wake = v => startTransition(() => set(v)); if (open && !on) set(true)
  useLayoutEffect(() => { s.hold(Q, ref.current); return () => s.hold(Q, null) }, [s, Q]); useLayoutEffect(() => { s.toggle(Q, open) }, [s, Q, open])
  return h('div', { 'data-k-panel': '', ref }, box('leaf', h(Activity, { mode: open || on ? 'visible' : 'hidden' }, h('div', { 'data-k-wrap': '', ...rest }, children))))
}
