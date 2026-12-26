// React 这一层：把组件登记给引擎，把引擎说的"台上有谁"摆出来。位置、动画、阶段一概不管
import { Activity, Component, createContext, memo, startTransition, Suspense, useContext, useEffect, useInsertionEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { base, Cell, page, speed, Stage as Engine } from './engine/stage.js';
import { beat } from './engine/beat.js';
import { pace } from './engine/motion.js';

const stage = new Engine(), SceneContext = createContext(null), BoxContext = createContext(null), OPEN = { open: new Cell(true) }, useCell = c => useSyncExternalStore(c.sub, c.get);
export { page };

// 一页坏了只坏一页
class Guard extends Component { state = { broken: false }; static getDerivedStateFromError() { return { broken: true }; } render() { return this.state.broken ? <p>这一页没能显示</p> : this.props.children; } }
const Ready = ({ s }) => { useLayoutEffect(() => stage.filled(s), [s]); return null; };
// 一页住在一扇窗里：四层盒子加一层框，都是引擎的，里面才是用的人写的
const Scene = memo(function Scene({ s, href, mode }) {
  const el = useRef(null), view = useMemo(() => { const { params } = stage.find(href), View = s.page.view; return <View {...s.page.pick(params)} />; }, [href]);
  return <Activity mode={mode}><Window s={s} el={el}><SceneContext value={s}><Guard><Suspense fallback={null}>{view}<Ready s={s} /></Suspense></Guard></SceneContext></Window></Activity>;
});
const Window = memo(function Window({ s, el, children }) {
  useLayoutEffect(() => { s.win.attach(el.current); el.current.dataset.phase = s.phase.v; return () => s.win.clear(); }, []);
  return <div className="k-win" ref={el}><div><div><div><div><div><div className="k-page">{children}</div></div></div></div></div></div></div>;
});

// 圆盘和顶栏：写的人每次渲染都会给一份新的，内容其实没变。逐个属性比过，没变就还用原来那份，React 在门口就跳过
function useSame(el) { const old = useRef(el), a = old.current, b = el, k = Object.keys; if (a !== b && !(a && b && a.type === b.type && a.key === b.key && k(a.props).length === k(b.props).length && k(a.props).every(p => Object.is(a.props[p], b.props[p])))) old.current = b; return old.current; }
export function Stage({ pages, anchor, fixed, beat: bpm, motion, base: root = '', ...rest }) {
  const [shown, show] = useState(() => { base.v = root; return stage.boot(pages); }), el = useRef(null), disc = useRef(null), mid = useRef(null), inner = useRef(null);
  useInsertionEffect(() => { stage.pages = pages; if (motion?.speed) speed(motion.speed); if (motion?.spring) pace.K = motion.spring; if (motion?.distance != null) pace.far = motion.distance; });
  useLayoutEffect(() => { if (bpm != null) beat.set(bpm); }, [bpm]);
  useLayoutEffect(() => { stage.anchor = anchor ? { el: disc.current, mid: mid.current, inner: inner.current, set: false } : null; return stage.start(el.current, { flush: flushSync, render: (l, now) => (now ? flushSync(() => show(l)) : startTransition(() => show(l))) }); }, []);
  anchor = useSame(anchor); fixed = useSame(fixed);
  const press = e => { if (!e.target.closest('button,a,input,select,textarea,[role=button],[role=slider]')) stage.top.spot?.press?.(e); };
  return <div data-k-stage="" ref={el} {...rest}>
    {shown.map(x => <Scene key={x.id} s={x.s} href={x.href} mode={x.mode} />)}
    {fixed && <div className="k-fixed">{fixed}</div>}
    {anchor && <div className="k-anchor" ref={disc} onClick={press}><div ref={mid}><div ref={inner}>{anchor}</div></div></div>}
  </div>;
}

// 去处和参数没变，列表再怎么重新渲染，卡片里面都不跟着跑
const Card = memo(({ to, params }) => { const C = to.card; return C ? <C {...to.pick(params)} /> : null; }, (a, b) => a.to === b.to && a.to.url(a.params) === b.to.url(b.params));
// 入口。里面的内容一直归这里，点开时引擎把盒子挪去整页，收回来再挪回来
export function Door({ to, params = {}, lead = 'card', motion, prepare = true, children, ref, ...rest }) {
  const s = useContext(SceneContext), el = useRef(null), shell = useRef(null), box = useRef(null), d = useMemo(() => ({ open: new Cell(false) }), []), url = to.url(params);
  useLayoutEffect(() => stage.addDoor(d, { el: el.current, shell: shell.current, box: box.current, scene: s, url: new URL(url, location.href).href, lead, prepare, motion }), [url, lead, prepare, motion?.speed, s]);
  return <div data-k-door="" ref={n => { if (n) el.current = n; if (typeof ref === 'function') ref(n); else if (ref) ref.current = n; }} {...rest}><a className="k-hit" href={url} aria-label={rest['aria-label']} /><div className="k-shell" ref={shell}><div className="k-box" data-state="closed" ref={box}><BoxContext value={d}>{children ?? <Card to={to} params={params} />}</BoxContext></div></div></div>;
}
// 点进来的卡片落在这。没人来，就显示自己这份
export function Landing({ children, ...rest }) {
  const s = useContext(SceneContext), slot = useRef(null), l = useMemo(() => ({ guest: new Cell(s.expect) }), [s]), guest = useCell(l.guest);
  useLayoutEffect(() => { stage.land(s, Object.assign(l, { slot: slot.current })); }, [l]);
  return <div {...rest}><div className="k-shell" ref={slot}>{guest ? null : <div className="k-box" data-state="open"><BoxContext value={OPEN}>{children ?? <Card to={s.page} params={stage.find(s.href).params} />}</BoxContext></div>}</div></div>;
}
// 给圆盘留的空位：站哪、多大，用类名写；点了干什么，写 onPress
export function Spot({ onPress, ...rest }) {
  const s = useContext(SceneContext), el = useRef(null), me = useMemo(() => ({ press: null }), []); useLayoutEffect(() => { me.press = onPress; });
  useLayoutEffect(() => { s.spot = Object.assign(me, { el: el.current }); stage.spotted(s); return () => { queueMicrotask(() => { if (s.spot === me && !me.el.isConnected) { s.spot = null; s.at = null; stage.seat(); } }); }; }, [s]);
  return <i data-k-spot="" aria-hidden="true" ref={el} {...rest} />;
}

export const useOpen = () => useCell((useContext(BoxContext) ?? OPEN).open), usePhase = () => useCell(useContext(SceneContext).phase);
// 跟着拍子动，登记一次，不渲染
export const useBeat = (ref, frames, beats) => { useEffect(() => beat.follow(ref.current, frames, beats), []); };
export const go = (to, params, { lead = 'none', replace = false } = {}) => { const r = navigation.navigate(to.url(params), { info: { lead }, history: replace ? 'replace' : 'auto' }); r.committed.catch(() => {}); r.finished.catch(() => {}); };
export const back = () => stage.back();

// 样式放进自己的层，插在最前面：用的人随便一个类名都压得过它
const css = `@layer kineko{
[data-k-stage]{position:relative;overflow:clip;height:100dvh}
.k-win,.k-win>div,.k-win>div>div,.k-win>div>div>div,.k-win>div>div>div>div,.k-win>div>div>div>div>div{position:absolute;inset:0;pointer-events:none}
.k-win{isolation:isolate}
.k-win[data-phase=under]{content-visibility:hidden;visibility:hidden}
.k-win[data-phase=sleep],.k-wait{visibility:hidden}
.k-page{position:absolute;inset:0;overflow:auto;pointer-events:auto}
[data-k-door]{position:relative;isolation:isolate}
.k-hit{position:absolute;inset:0;z-index:-1;border-radius:inherit}
.k-shell,.k-box{display:contents}
[data-k-door]>.k-shell{pointer-events:none}
[data-k-door]>.k-shell :is(a,button,input,select,textarea,label){pointer-events:auto}
[data-k-spot]{pointer-events:none}
.k-fixed{position:absolute;inset:0;z-index:9000;pointer-events:none}
.k-fixed>*{pointer-events:auto}
.k-anchor{position:absolute;left:0;top:0;width:0;height:0;z-index:8000;visibility:hidden}
.k-anchor>div{position:absolute;width:0;height:0}
.k-anchor>div>div{position:absolute;translate:-50% -50%}
:is(a,abbr,b,cite,code,em,i,kbd,label,mark,q,s,small,span,strong,sub,sup,time,u,var)[data-part]{display:inline-block}
[data-still],[data-still] *{transition:none!important}
}`;
if (!document.querySelector('style[data-kineko]')) { const s = document.createElement('style'); s.dataset.kineko = ''; s.textContent = css; document.head.prepend(s); }
globalThis.kineko = { stage, pace, beat };
