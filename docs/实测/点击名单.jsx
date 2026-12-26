// 点击名单的 Hook：每样能点的东西登记一行，按下的那一刻才查。看组件渲染几次、平时占不占主线程。
// ?mode=ours 是名单；state 是平常的写法，"能不能点"做成一个状态；scan 是名单加上每帧扫一遍。不是库的代码。
import { createContext, memo, StrictMode, useContext, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';

const LAG = 350, AGAIN = 500, NEAR = 24, K = 14, N = 200, mode = new URLSearchParams(location.search).get('mode') ?? 'ours';
// 一条进度：任意时刻走到几成都能直接算，不用等下一帧
const progress = v => { let x0 = v, v0 = 0, to = v, t0 = 0; const s = t => Math.max(0, t - t0) / 1000, b = () => v0 + K * (x0 - to), at = t => to + (x0 - to + b() * s(t)) * Math.exp(-K * s(t)), speed = t => (b() - K * (x0 - to + b() * s(t))) * Math.exp(-K * s(t));
  return { at, get to() { return to; }, go(n) { const t = document.timeline.currentTime, x = at(t), v = speed(t); x0 = x; v0 = v; to = n; t0 = t; } }; };

// ---------- 名单，在 React 外面，全应用一份 ----------
const book = new Set(), inside = (r, x, y) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
let last = null, held = null;
const outward = function* (it) { for (let l = it.layer; l; l = l.outer) yield l; };
const shown = (it, t) => { let v = 1; for (const l of outward(it)) v = Math.min(v, l.p.at(t)); return v; };   // 自己和外面每一层，取露得最少的
// 锁：none 不锁，shake 只防手抖，clear 露到八成才算。写在层上，离得最近的那层说了算；个别东西可以自己另写。
// 只在按下那一刻读，所以改锁不用通知谁，也就不会引起渲染
const NEED = { none: -1, shake: .001, clear: .8 }, lockOf = it => { if (it.lock) return it.lock; for (const l of outward(it)) if (l.lock) return l.lock; return 'shake'; };
const leaving = it => { for (const l of outward(it)) if (!l.p.to) return true; return false; };
export function pick(t, x, y) {
  const again = last && t - last.t < AGAIN && Math.hypot(x - last.x, y - last.y) < NEAR; let got = null;
  for (const it of book) if (!leaving(it) && inside(it.el.getBoundingClientRect(), x, y) && (!got || it.depth > got.depth)) got = it;
  // 刚退场的同级，0.35 秒内按它刚才的位置算。新的一层不锁，就是人已经知道会变，按新的算
  if (last && t - last.t < LAG && (!got || lockOf(got) !== 'none')) for (const [it, r] of last.sibs) if (leaving(it) && inside(r, x, y)) got = it;
  if (!got) return { why: '这里没有能点的' };
  const lock = lockOf(got); if (again && got !== last.it && lock !== 'none') return { why: '同一个地方连点两下，底下换成了别的' };
  return leaving(got) || shown(got, t) >= NEED[lock] ? { it: got } : { why: `${got.name}才露出 ${Math.round(shown(got, t) * 100)}%` };
}
const said = window.said = [];
addEventListener('pointerdown', e => { const g = pick(e.timeStamp, e.clientX, e.clientY); held = g.it ?? null; if (g.why) said.push(`没算：${g.why}`); }, true);
addEventListener('click', e => { const it = held; held = null; if (!it) return; const sibs = [...book].filter(o => o.group === it.group).map(o => [o, o.el.getBoundingClientRect()]); said.push(`归${it.name}`); if (it.act() !== false) last = { t: e.timeStamp, x: e.clientX, y: e.clientY, it, sibs }; }, true);

// ---------- Hook ----------
const Layer = createContext(null);
export function usePress({ name, group, lock, do: act }) {
  const ref = useRef(null), layer = useContext(Layer), latest = useEffectEvent(act);
  useLayoutEffect(() => {
    let depth = 0; for (let l = layer; l; l = l.outer) depth++;
    const it = { el: ref.current, layer, depth, name, group, lock, act: () => latest() };
    book.add(it); return () => { book.delete(it); };
  }, [layer, name, group, lock]);
  return ref;
}

// ---------- 一个小应用：菜单，200 张卡片，其中一块里面还套着一层 ----------
const menu = { p: progress(1), lock: 'none' }, list = window.list = { p: progress(0), lock: 'clear' }, inner = { p: progress(1), outer: list }, picked = window.picked = [];
const show = (a, b) => { for (const [l, n] of [[a, 0], [b, 1]]) { l.p.go(n); l.el.animate([{ opacity: 1 - n }, { opacity: n }], { duration: 400, fill: 'both' }); } };
window.home = () => { show(list, menu); last = null; };
const Ready = createContext(true);
const Start = () => { const ref = usePress({ name: '开始', group: '菜单', do: () => show(menu, list) }); return <div ref={ref} id="start">开始</div>; };
const Item = memo(({ i }) => { const ref = usePress({ name: `第 ${i} 张`, group: '歌', do: () => { picked.push(i); } }); return <div ref={ref} className="it">{i}</div>; });
const Deep = () => { const ref = usePress({ name: '里面那层的按钮', do: () => { picked.push('里面'); return false; } }); return <div ref={ref} id="deep">里面</div>; };
const PlainItem = ({ i }) => { const ready = useContext(Ready); return <button className="it" disabled={!ready} onClick={() => picked.push(i)}>{i}</button>; };
function App() {
  const [ready, set] = useState(false);
  if (mode === 'state') return <><div ref={el => { menu.el = el; }}><div id="start" onClick={() => { show(menu, list); setTimeout(() => set(true), 214); }}>开始</div></div><Ready value={ready}><main ref={el => { list.el = el; }}>{Array.from({ length: N }, (_, i) => <PlainItem key={i} i={i} />)}</main></Ready></>;
  return <><Layer value={menu}><div ref={el => { menu.el = el; }}><Start /></div></Layer><Layer value={list}><main ref={el => { list.el = el; }}>{Array.from({ length: N }, (_, i) => <Item key={i} i={i} />)}<Layer value={inner}><Deep /></Layer></main></Layer></>;
}
const root = createRoot(document.getElementById('root')); root.render(process.env.NODE_ENV === 'development' ? <StrictMode><App /></StrictMode> : <App />);
if (mode === 'scan') (function look() { const t = performance.now(); for (const it of book) it.ready = !leaving(it) && shown(it, t) >= NEED[lockOf(it)]; window.looked = (window.looked ?? 0) + 1; requestAnimationFrame(look); })();
window.cost = () => { const m = []; for (let k = 0; k < 41; k++) { document.body.style.setProperty('--x', k); const t = performance.now(); pick(t, 300, 300); m.push(performance.now() - t); } return m.sort((a, b) => a - b)[20]; };
window.size = () => book.size; window.quit = () => root.unmount();
