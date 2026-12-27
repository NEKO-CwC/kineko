// 舞台接到 React 上的那一层，只做两件事：把页、东西、位子、面板画出来，把它们的节点交给 stage.js。
// 没有随时间变的状态；React 只在换页、收拾的时候更新，走 startTransition，可以被打断。
import { flushSync } from 'react-dom'
import { Activity, Component, createContext, memo, startTransition, Suspense, useContext, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import { Stage as Core } from './stage.js'

const StageContext = createContext(null), PageContext = createContext(null)
export function useStage() { const s = useContext(StageContext); if (!s) throw new Error('Thing、Spot、Panel 和 useStage 要写在 <Stage> 里面'); return s }

// slow：放慢几倍，调动效时看得清楚。view(url) 还这个网址的页；还 null 的不归舞台管，照浏览器原来的走。children 里直接写的 Thing 归舞台，换页不拆。其余的属性落在最外层的 div 上，不占满一屏的在这里写大小
export function Stage({ view, kind, keep, ahead, manners, slow = 1, children, ...rest }) {
  const [s] = useState(() => new Core({ kind, keep, ahead, manners })), root = useRef(null), [pages, set] = useState(() => s.list())
  useLayoutEffect(() => { s.slow(slow) }, [s, slow]); useLayoutEffect(() => { s.owns = url => view(url) != null }, [s, view]); useLayoutEffect(() => s.open(root.current, (l, now) => now ? flushSync(() => set(l)) : startTransition(() => set(l))), [s])
  return <StageContext value={s}><div data-k-root="" {...rest} ref={root}>{pages.map(({ page, live, bare, url }) => <Page key={page.n} page={page} live={live} bare={bare} url={url} view={view} />)}<div data-k-home="">{children}</div></div></StageContext>
}
// 页外面一层层的盒子平时不占地方；从一扇门打开的，这几层就是窗（door.js）：底板、左上边、右下边、整页、整页里的内容、飞着的脸
// 页自己进来、离开时浮的那几像素在 float 上，只带着页里的内容。飞着的脸和窗在它外面，它怎么动都不跟着偏
const Page = memo(function Page({ page, live, bare, url, view }) {
  const body = !bare && <Activity mode={live ? 'visible' : 'hidden'}><div data-k-body="" tabIndex={-1}><PageContext value={page}><Guard page={page}><Suspense fallback={null}><View view={view} url={url} /><End page={page} /></Suspense></Guard></PageContext></div></Activity>
  return <div data-k-page="" ref={page.hold}><div data-k-back="" /><div data-k-pane="tl"><div><div data-k-pane="br"><div><div data-k-pane="all"><div><div data-k-float=""><div data-k-sheet=""><div data-k-slide=""><div>{body}</div></div></div></div><div data-k-loft="" /></div></div></div></div></div></div></div>
})
const View = memo(({ view, url }) => view(url)) // 页藏起来、露出来，内容都不重新渲染
// 排在最后：它的 effect 跑的时候，这一页的内容已经在了
function End({ page }) { const s = useStage(); useLayoutEffect(() => { s.filled(page) }, [s, page]); return <i data-k-end="" hidden /> }
// 一页出错只空这一页，照常报出来；下次再来重新试
class Guard extends Component { state = {}; static getDerivedStateFromError = () => ({ broken: true }); componentDidMount() { if (this.back && this.state.broken) this.setState({ broken: false }); this.back = true } render() { return this.state.broken ? <End page={this.props.page} /> : this.props.children } }

// 会飞的东西。id 在一页里不重复；role：anchor 主视觉、primary、secondary、control
export function Thing({ id, role = 'primary', children }) { const s = useStage(); return useContext(PageContext) ? <div data-k-shell={id} data-k-role={role} {...relays(s)}><div data-k-box="">{children}</div></div> : <Own id={id} role={role}>{children}</Own> }
// 点开变成整页的卡片。href 是那一页；children 是卡片里的内容，点开以后就坐进那一页同名的位子里，一直是同一个。
// 底色、边框、圆角写在 className 上：它们是窗的样子。里面的按钮、输入框照常能用，别处点下去都算点开
export function Door({ id, href, label, children, ...rest }) {
  const s = useStage(); if (!useContext(PageContext)) throw new Error('Door 要写在页里，也就是 view 返回的内容里'); const link = useRef(null), box = useRef(null)
  useLayoutEffect(() => { const n = link.current.parentNode; return () => s.doors.drop(n) }, [s])
  useLayoutEffect(() => { link.current.ariaLabel = label ?? ((box.current.querySelector('h1,h2,h3,h4,h5,h6') ?? box.current).textContent.trim().slice(0, 80) || href) })
  return <div data-k-door={id} data-door="" {...rest}><a data-k-link="" href={href} draggable={false} ref={link} /><div data-k-box="" ref={box}>{children}</div></div>
}
// 坐在别处的位子里时，位子上写的点击之类由这里转过去。全场共用一份，几百张卡片也不多造函数
const EVENTS = ['onClick', 'onDoubleClick', 'onContextMenu', 'onPointerDown', 'onPointerUp', 'onPointerOver', 'onPointerOut', 'onKeyDown', 'onKeyUp']
const relays = s => s.relays ??= Object.fromEntries(EVENTS.map(k => [k, e => s.relay(e.currentTarget, k, e)]))
function Own({ id, role, children }) {
  const s = useStage(), shell = useRef(null), [on, set] = useState(true); useLayoutEffect(() => s.adopt({ id, role, shell: shell.current, wake: v => startTransition(() => set(v)) }), [s, id, role])
  return <div data-k-shell={id} ref={shell} {...relays(s)}><div data-k-box=""><Activity mode={on ? 'visible' : 'hidden'}><div data-k-wrap="">{children}</div></Activity></div></div>
}
// 位子：大小和排法由使用者写，没写大小就照东西本来的大小。children 是东西不在时的替身（直接打开这一页的时候）。
// 点击之类写在这里：同一个圆盘，在哪一页点就做哪一页的事。只转给位子自己，不再往外冒
export function Spot({ of, children, ref: given, ...rest }) {
  const s = useStage(), page = useContext(PageContext), ref = useRef(null); if (!page) throw new Error('Spot 要写在页里，也就是 view 返回的内容里'); useImperativeHandle(given, () => ref.current, []); useLayoutEffect(() => { s.hands.set(ref.current, rest); s.filled(page) }); useLayoutEffect(() => { const n = ref.current; return () => s.vacate(n) }, [s, of])
  return <div data-k-spot={of} data-spot="" {...rest} ref={ref}>{children}</div>
}
// 开开关关的一块。className 这些落在直接包着内容的那一层
export function Panel({ open, children, ...rest }) {
  const s = useStage(), [Q] = useState(() => s.panel(open)), [on, set] = useState(open), box = useRef(null); Q.wake = v => startTransition(() => set(v)); if (open && !on) set(true)
  useLayoutEffect(() => { s.hold(Q, box.current); return () => s.hold(Q, null) }, [s, Q]); useLayoutEffect(() => { s.toggle(Q, open) }, [s, Q, open])
  return <div data-k-panel="" ref={box}><div data-k-leaf=""><Activity mode={open || on ? 'visible' : 'hidden'}><div data-k-wrap="" {...rest}>{children}</div></Activity></div></div>
}
