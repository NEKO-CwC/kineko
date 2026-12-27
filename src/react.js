// 舞台接到 React 上的那一层，只做两件事：把页、东西、位子、面板画出来，把它们的节点交给 stage.js。
// 没有随时间变的状态；React 只在换页、收拾的时候更新，走 startTransition，可以被打断。
// 不写 JSX：包不用构建，发出去的就是这份源码
import { flushSync } from 'react-dom'
import { Activity, Component, createContext, createElement as h, memo, startTransition, Suspense, useContext, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { Stage as Core } from './stage/stage.js'
import { tell } from './stage/tell.js'

const StageContext = createContext(null), PageContext = createContext(null), HeldContext = createContext(null) // Held：在 Door、Thing 里面，或者在 Spot 的替身里
const useAlone = what => { if (useContext(HeldContext)?.inside) throw new Error(`${what} 不能放在 Thing、Door 里面`) }
export function useStage() { const s = useContext(StageContext); if (!s) throw new Error('Thing、Spot、Panel 和 useStage 要写在 <Stage> 里面'); return s }

// slow：放慢几倍，调动效时看得清楚。view(url) 还这个网址的页；还 null 的不归舞台管，照浏览器原来的走。children 里直接写的 Thing 归舞台，换页不拆。其余的属性落在最外层的 div 上，不占满一屏的在这里写大小
export function Stage({ view, kind, keep, ahead, manners, slow = 1, children, ...rest }) {
  const [s] = useState(() => new Core({ kind, keep, ahead, manners })), root = useRef(null), [pages, set] = useState(() => s.list())
  if (process.env.NODE_ENV !== 'production') { const seen = useRef([view, 0]); useLayoutEffect(() => { const [old, n] = seen.current; seen.current = old === view ? [view, n] : [view, String(old) === String(view) ? n + 1 : 0]; if (seen.current[1] > 2) tell('view', 'Stage 的 view 每次渲染都是一个新函数，留着的页会跟着全部重新渲染。写在组件外面，或者用 useCallback 包住。') }) }
  useLayoutEffect(() => { s.slow(slow) }, [s, slow]); useLayoutEffect(() => { s.tune({ kind, keep, ahead, manners }) })
  // 点了链接，先问一声 view 这个网址归不归我们。这时不在渲染里，里面写了 Hook 的会报错：当成归我们，留给渲染那一次
  useLayoutEffect(() => { s.owns = url => { try { return view(url) != null } catch (e) { if (process.env.NODE_ENV !== 'production') tell('view 报错', `view 在渲染以外也会被调用，用来看一个网址归不归 Stage，那时它报了错：${e?.message}。里面不要用 Hook，写到页的组件里。`); return true } } }, [s, view]); useLayoutEffect(() => s.open(root.current, (l, now) => now ? flushSync(() => set(l)) : startTransition(() => set(l))), [s])
  return h(StageContext, { value: s }, h('div', { 'data-k-root': '', ...rest, ref: root }, pages.map(({ page, live, bare, url }) => h(Page, { key: page.n, page, live, bare, url, view })), h('div', { 'data-k-home': '' }, children)))
}
// 页外面一层层的盒子平时不占地方；从一扇门打开的，这几层就是窗（door.js）：底板、左上边、右下边、整页、整页里的内容、飞着的脸
// 页自己进来、离开时浮的那几像素在 float 上，只带着页里的内容。飞着的脸和窗在它外面，它怎么动都不跟着偏
const box = (name, ...kids) => h('div', { ['data-k-' + name]: '' }, ...kids), pane = (name, ...kids) => h('div', { 'data-k-pane': name }, h('div', { 'data-k-cut': name }, ...kids))
const Page = memo(function Page({ page, live, bare, url, view }) {
  const body = !bare && h(Activity, { mode: live ? 'visible' : 'hidden' }, h('div', { 'data-k-body': '', 'data-page': '', tabIndex: -1 }, h(PageContext, { value: page }, h(Guard, { page }, h(Suspense, { fallback: null }, h(View, { view, url }), h(End, { page }))))))
  return h('div', { 'data-k-page': '', ref: page.hold }, box('back'), pane('tl', pane('br', pane('all', box('float', box('sheet', box('slide', box('nest', body)))), box('loft')))))
})
const View = memo(({ view, url }) => view(url)) // 页藏起来、露出来，内容都不重新渲染
// 排在最后：它的 effect 跑的时候，这一页的内容已经在了
function End({ page }) { const s = useStage(); useLayoutEffect(() => { s.filled(page) }, [s, page]); return h('i', { 'data-k-end': '', hidden: true }) }
// 一页出错只空这一页，照常报出来；正看着它的，舞台按来路退回去。下次再来重新试
class Guard extends Component { state = {}; static contextType = StageContext; static getDerivedStateFromError = () => ({ broken: true }); componentDidCatch() { this.context.broke(this.props.page) } componentDidMount() { if (this.back && this.state.broken) this.setState({ broken: false }); this.back = true } render() { return this.state.broken ? h(End, { page: this.props.page }) : this.props.children } }

// 会飞的东西。id 在一页里不重复；role：anchor 主视觉、primary、secondary、control
export function Thing({ id, role = 'primary', children }) { const s = useStage(); useAlone('Thing'); const kids = h(HeldContext, { value: THING }, children); return useContext(PageContext) ? h('div', { 'data-k-shell': id, 'data-k-role': role, ...relays(s) }, box('box', kids)) : h(Own, { id, role }, kids) }
const THING = { inside: true, open: false }
const holder = () => { const o = { inside: true, open: false, heard: new Set(), say: v => { if (o.open !== v) { o.open = v; for (const f of o.heard) f(v) } } }; o.say.heard = o.heard; return o }
// 点开变成整页的卡片。href 是那一页；children 是卡片里的内容，点开以后就坐进那一页同名的位子里，一直是同一个。
// 底色、边框、圆角写在 className 上：它们是窗的样子。里面的按钮、输入框照常能用，别处点下去都算点开
export function Door({ id, href, 'aria-label': label, children, ...rest }) {
  const s = useStage(); useAlone('Door'); if (!useContext(PageContext)) throw new Error('Door 要写在页里，也就是 view 返回的内容里'); const link = useRef(null), inner = useRef(null), [held] = useState(holder)
  useLayoutEffect(() => s.doors.tell(link.current.parentNode, held.say), [s, held])
  useLayoutEffect(() => { const n = link.current.parentNode; return () => s.doors.drop(n) }, [s])
  useLayoutEffect(() => { link.current.ariaLabel = label ?? ((inner.current.querySelector('h1,h2,h3,h4,h5,h6') ?? inner.current).textContent.trim().slice(0, 80) || href) })
  return h('div', { 'data-k-door': id, 'data-door': '', ...rest }, h('a', { 'data-k-link': '', href, draggable: false, ref: link }), h('div', { 'data-k-box': '', ref: inner, ...relays(s) }, h(HeldContext, { value: held }, children)))
}
// 从点开起，到收回原处为止，都是 true。直接打开的整页里顶着的替身也是 true；背后备着的、有卡片坐进来的不是，不然没点开就下载了。只有用到它的组件重新渲染，等动起来的头一帧出去以后
export function useOpen() {
  const held = useContext(HeldContext), [open, set] = useState(held?.open ?? false)
  useLayoutEffect(() => { if (!held?.heard) return; const f = v => startTransition(() => set(v)); held.heard.add(f); if (held.open !== open) f(held.open); return () => { held.heard.delete(f) } }, [held]); return open
}
// 眼前这一页的网址。Stage 外面也能用
const heard = new Set(), moved = () => { for (const f of heard) f() }, hear = f => { if (!heard.size) navigation.addEventListener('currententrychange', later); heard.add(f); return () => { heard.delete(f); if (!heard.size) navigation.removeEventListener('currententrychange', later) } }, later = () => { document.hidden ? moved() : requestAnimationFrame(() => setTimeout(moved)) } // 动起来的头一帧先出去
export function useUrl() { const href = useSyncExternalStore(hear, () => location.href); return useMemo(() => new URL(href), [href]) }
// 坐在别处的位子里时，位子上写的点击之类由这里转过去。全场共用一份，几百张卡片也不多造函数
const EVENTS = ['onClick', 'onDoubleClick', 'onContextMenu', 'onPointerDown', 'onPointerUp', 'onPointerOver', 'onPointerOut', 'onKeyDown', 'onKeyUp']
const relays = s => s.relays ??= Object.fromEntries(EVENTS.map(k => [k, e => s.relay(e.currentTarget, k, e)]))
// 每一页都在的东西出错，只空它自己，不连累页面；错照常报出来
class Hold extends Component { state = {}; static getDerivedStateFromError = () => ({ broken: true }); render() { return this.state.broken ? null : this.props.children } }
function Own({ id, role, children }) {
  const s = useStage(), shell = useRef(null), [on, set] = useState(true); useLayoutEffect(() => s.adopt({ id, role, shell: shell.current, wake: v => startTransition(() => set(v)) }), [s, id, role])
  return h('div', { 'data-k-shell': id, ref: shell, ...relays(s) }, box('box', h(Hold, null, h(Activity, { mode: on ? 'visible' : 'hidden' }, box('wrap', children)))))
}
// 位子：大小和排法由使用者写，没写大小就照东西本来的大小。children 是东西不在时的替身（直接打开这一页的时候）。
// 点击之类写在这里：同一个圆盘，在哪一页点就做哪一页的事。只转给位子自己，不再往外冒
export function Spot({ of, children, ref: given, ...rest }) {
  const s = useStage(), page = useContext(PageContext), ref = useRef(null); useAlone('Spot'); if (!page) throw new Error('Spot 要写在页里，也就是 view 返回的内容里'); useImperativeHandle(given, () => ref.current, []); const [held] = useState(holder); useLayoutEffect(() => { s.hands.set(ref.current, rest); s.filled(page) }); useLayoutEffect(() => { held.say(s.at === page && !s.doors.faces.get(page)) }, [s, page, held]); useLayoutEffect(() => { const n = ref.current; return () => s.vacate(n) }, [s, of])
  return h('div', { 'data-k-spot': of, 'data-spot': '', ...rest, ref }, children == null || children === false ? null : box('stand', h(HeldContext, { value: held }, children))) // 替身也包一层，和坐进来的那份一样深；直接写的字才藏得住
}
// 开开关关的一块。className 这些落在直接包着内容的那一层
export function Panel({ open, from = 'bottom', children, ...rest }) {
  const s = useStage(), [Q] = useState(() => s.panel(open)), [on, set] = useState(open), ref = useRef(null); Q.from = from; Q.wake = v => startTransition(() => set(v)); if (open && !on) set(true)
  useLayoutEffect(() => { s.hold(Q, ref.current); return () => s.hold(Q, null) }, [s, Q]); useLayoutEffect(() => { s.toggle(Q, open) }, [s, Q, open])
  return h('div', { 'data-k-panel': '', ref }, box('leaf', h(Activity, { mode: open || on ? 'visible' : 'hidden' }, h('div', { 'data-k-wrap': '', ...rest }, children))))
}
