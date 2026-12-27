// React 适配层：登记组件，按引擎给出的列表渲染页面。位置、动画和阶段由引擎处理
import { Activity, Component, createContext, memo, startTransition, Suspense, useContext, useEffect, useId, useInsertionEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';
import { base, Cell, page, speed, Stage as Engine } from './engine/stage.js';
import { beat } from './engine/beat.js';
import { pace } from './engine/motion.js';

const stage = new Engine(), SceneContext = createContext(null), BoxContext = createContext(null), OPEN = { open: new Cell(true) }, useCell = c => useSyncExternalStore(c.sub, c.get);
export { page };

// 错误边界。页面出错只影响该页，fixed 或 anchor 出错只影响自己
class Guard extends Component { state = { broken: false }; static getDerivedStateFromError() { return { broken: true }; } render() { return this.state.broken ? this.props.fallback ?? null : this.props.children; } }
const Ready = ({ s }) => { useLayoutEffect(() => stage.filled(s), [s]); return null; };
// 一页对应一个窗口：四层裁切容器加一层内容框，由引擎控制，最里面才是应用的内容
const Scene = memo(function Scene({ s, href, mode }) {
  const el = useRef(null), view = useMemo(() => { const params = stage.find(href)?.params ?? {}, View = s.page.view; return <View {...s.page.pick(params)} />; }, [href]);
  return <Activity mode={mode}><Window s={s} el={el}><SceneContext value={s}><Guard fallback={<p>这一页没能显示</p>}><Suspense fallback={null}>{view}<Ready s={s} /></Suspense></Guard></SceneContext></Window></Activity>;
});
const Window = memo(function Window({ s, el, children }) {
  useLayoutEffect(() => { s.win.attach(el.current); el.current.dataset.phase = s.phase.v; return () => s.win.clear(); }, []);
  return <div className="k-win" ref={el}><div><div><div><div><div><div className="k-page" tabIndex={-1}>{children}</div></div></div></div></div></div></div>;
});

// anchor 和 fixed 每次渲染都是新元素。逐个比较属性，未变则沿用旧元素，让 React 跳过更新
function useSame(el) { const old = useRef(el), a = old.current, b = el, k = Object.keys; if (a !== b && !(a && b && a.type === b.type && a.key === b.key && k(a.props).length === k(b.props).length && k(a.props).every(p => Object.is(a.props[p], b.props[p])))) old.current = b; return old.current; }
// 预先渲染的页处于隐藏状态，React 执行 autoFocus 时无法获得焦点，打开时由引擎补上。DOM 上没有这个属性，只能从 React 的内部 props 读取；读不到就不聚焦
const wants = page => [...page.querySelectorAll('input,textarea,select,button,a,[tabindex],[contenteditable]')].find(e => e[Object.keys(e).find(k => k.startsWith('__reactProps$'))]?.autoFocus);
stage.lost = page('*', { view: () => <p>404</p> });
export function Stage({ pages, anchor, fixed, beat: bpm = 60, motion, base: root = '', ...rest }) {
  const [shown, show] = useState(() => { base.v = root.split('/').filter(Boolean).map(v => '/' + v).join(''); return stage.boot(pages); }), el = useRef(null), disc = useRef(null), mid = useRef(null), inner = useRef(null);
  useInsertionEffect(() => { stage.pages = pages; if (motion?.speed) speed(motion.speed); if (motion?.distance != null) pace.far = motion.distance; });
  useLayoutEffect(() => beat.set(bpm), [bpm]);
  useLayoutEffect(() => stage.hold(anchor ? { el: disc.current, mid: mid.current, inner: inner.current, set: false } : null), [!anchor]);
  useLayoutEffect(() => stage.start(el.current, { wants, flush: flushSync, render: (l, now) => (now ? flushSync(() => show(l)) : startTransition(() => show(l))) }), []);
  anchor = useSame(anchor); fixed = useSame(fixed);
  const press = e => { if (!e.target.closest('button,a,input,select,textarea,[role=button],[role=slider]')) stage.top.spot?.press?.(e); };
  return <div data-k-stage="" ref={el} {...rest}>
    {shown.map(x => <Scene key={x.id} s={x.s} href={x.href} mode={x.mode} />)}
    {fixed && <div className="k-fixed"><Guard>{fixed}</Guard></div>}
    {anchor && <div className="k-anchor" ref={disc} onClick={press}><div ref={mid}><div ref={inner}><Guard>{anchor}</Guard></div></div></div>}
  </div>;
}

// 目标页和参数不变时，列表重新渲染不会带动卡片
const Card = memo(({ to, params }) => { const C = to.card; return C ? <C {...to.pick(params)} /> : null; }, (a, b) => a.to === b.to && a.to.url(a.params) === b.to.url(b.params));
// 入口。内容始终由它渲染，打开时引擎把容器移到整页，收回时移回。放在 fixed 或 anchor 里的不属于任何一页，不能展开，按整页切换
export function Door({ to, params = {}, lead: want = 'card', motion, prepare = true, children, ref, 'aria-label': label, ...rest }) {
  const s = useContext(SceneContext), lead = s || want !== 'card' ? want : 'none', id = useId(), el = useRef(null), shell = useRef(null), box = useRef(null), d = useMemo(() => ({ open: new Cell(false) }), []), url = to.url(params);
  useLayoutEffect(() => stage.addDoor(d, { el: el.current, shell: shell.current, box: box.current, scene: s, url: new URL(url, location.href).href, lead, prepare, motion }), [url, lead, prepare, motion?.speed, s]);
  return <div data-k-door="" ref={n => { if (n) el.current = n; if (typeof ref === 'function') ref(n); else if (ref) ref.current = n; }} {...rest}><a className="k-hit" href={url} aria-label={label} aria-labelledby={label ? undefined : id} /><div className="k-shell" ref={shell}><div className="k-box" id={id} data-card="closed" ref={box}><BoxContext value={d}>{children ?? <Card to={to} params={params} />}</BoxContext></div></div></div>;
}
// 落点。没有卡片进来时渲染自己的一份
export function Landing({ children, ...rest }) {
  const s = useContext(SceneContext), slot = useRef(null), l = useMemo(() => ({ guest: new Cell(s.expect) }), [s]), guest = useCell(l.guest);
  useLayoutEffect(() => { stage.land(s, Object.assign(l, { slot: slot.current })); }, [l]);
  return <div {...rest}><div className="k-shell" ref={slot}>{guest ? null : <div className="k-box" data-card="open"><BoxContext value={OPEN}>{children ?? <Card to={s.page} params={stage.find(s.href).params} />}</BoxContext></div>}</div></div>;
}
// 主视觉的空位。位置和大小用 className，点击行为用 onPress
export function Spot({ onPress, ...rest }) {
  const s = useContext(SceneContext), el = useRef(null), me = useMemo(() => ({ press: null }), []); useLayoutEffect(() => { me.press = onPress; });
  useLayoutEffect(() => { s.spot = Object.assign(me, { el: el.current }); stage.spotted(s); return () => { queueMicrotask(() => { if (s.spot === me && !me.el.isConnected) { s.spot = null; s.at = null; stage.seat(); } }); }; }, [s, !onPress]);
  // 有 onPress 时空位本身是按钮，供键盘和读屏使用，名称取自 aria-label；鼠标点的是主视觉，不经过它
  return onPress ? <button type="button" data-k-spot="" ref={el} {...rest} onClick={onPress} /> : <i data-k-spot="" aria-hidden="true" ref={el} {...rest} />;
}

export const useOpen = () => useCell((useContext(BoxContext) ?? OPEN).open), usePhase = () => useCell(useContext(SceneContext)?.phase ?? stage.mood);      // 在 fixed 或 anchor 里调用时，返回当前页的阶段
export const useCurrentPage = () => useCell(stage.here);
// 跟随节拍，不触发渲染
export const useBeat = (ref, frames, beats) => { useEffect(() => beat.follow(ref.current, frames, beats), []); };
export const go = (to, params, { lead = 'none', replace = false } = {}) => { const r = navigation.navigate(to.url(params), { info: { lead }, history: replace ? 'replace' : 'auto' }); r.committed.catch(() => {}); r.finished.catch(() => {}); };
export const back = () => stage.back();

// 样式放在最前面的 @layer，应用的任何类名都能覆盖
const css = `@layer kineko{
[data-k-stage]{position:relative;isolation:isolate;overflow:clip;height:100dvh}
.k-win,.k-win>div,.k-win>div>div,.k-win>div>div>div,.k-win>div>div>div>div,.k-win>div>div>div>div>div{position:absolute;inset:0;pointer-events:none}
.k-win{isolation:isolate}
.k-win[data-phase=under]{content-visibility:hidden;visibility:hidden}
.k-win[data-phase=sleep],.k-wait{visibility:hidden}
.k-page{position:absolute;inset:0;overflow:auto;pointer-events:auto;outline:none}
[data-k-door]{position:relative;isolation:isolate;pointer-events:none}
.k-hit{position:absolute;inset:0;z-index:-1;border-radius:inherit;pointer-events:auto}
.k-shell,.k-box{display:contents}
[data-k-door][data-still]>.k-shell{visibility:hidden}
[data-k-door]>.k-shell :is(a,button,input,select,textarea,label){pointer-events:auto}
[data-k-spot]{display:block;pointer-events:none;appearance:none;margin:0;border:0;padding:0;background:none}
.k-fixed{position:absolute;inset:0;z-index:9000;pointer-events:none}
.k-fixed>*{pointer-events:auto}
.k-anchor{position:absolute;left:0;top:0;width:0;height:0;z-index:8000;visibility:hidden}
.k-anchor>div{position:absolute;width:0;height:0}
.k-anchor>div>div{position:absolute;translate:-50% -50%}
:is(a,abbr,b,cite,code,em,i,kbd,label,mark,q,s,small,span,strong,sub,sup,time,u,var)[data-part]:not([data-scope]){display:inline-block}
[data-still],[data-still] *{transition:none!important}
body[style*="pointer-events: none"] :is(.k-page,.k-fixed>*,.k-hit,.k-shell :is(a,button,input,select,textarea,label)){pointer-events:none}
}`;
if (!document.querySelector('style[data-kineko]')) { const s = document.createElement('style'); s.dataset.kineko = ''; s.textContent = css; document.head.prepend(s); }
globalThis.kineko = { stage, pace, beat };
