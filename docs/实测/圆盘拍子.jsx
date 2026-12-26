// 圆盘里放 BPM：数字写在圆盘里，圆盘上的加减号改它，别处的数字和跳动都跟着变。接在 舞台.jsx 上，舞台一个字没改。
// 给 圆盘拍子.mjs 用。?mode= 换几种写法：
//   line    数字用 useBpm，跳动用 useBeat。提议的写法
//   mixed   数字走 React 的 context，跳动还是 useBeat
//   context 数字和跳动都走 context，Provider 单独包一层。平常认真写 React 的写法
//   top     数字和跳动都走 context，状态放在应用最外层。最常见的写法
//   raw     反例：渲染的时候直接去读外面的 tempo.bpm
//   frame   反例：脚本每一帧自己算、自己写样式
import { createContext, startTransition, StrictMode, use, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { Anchor, Door, page, PageFace, Part, Spot, Stage } from 'kineko';

// ---------- 一、拍子。不认识 React，也没有东西在一直跑 ----------
// 时间用浏览器自带的那一个（document.timeline），页面上所有动画本来就挂在它上面。这里只记两个数：从哪一刻起、多快。
const now = () => document.timeline.currentTime;
export const tempo = {
  bpm: 120, origin: 0, moving: new Set(), told: new Set(),
  set(bpm, at = now()) {                                                             // at 是该从哪一刻换起。主线程卡住、换晚了，也照那一刻算
    const beats = (at - this.origin) * this.bpm / 60000;                            // 已经走了几拍，换速度前后不变，所以不会跳一下
    this.bpm = bpm; this.origin = at - beats * 60000 / bpm;
    for (const a of this.moving) this.align(a); for (const f of this.told) f();
  },
  align(a) { a.playbackRate = this.bpm / 60; a.startTime = this.origin; },          // 关键帧一律按"一拍一秒"写
  pulse(el, frames) { const a = el.animate(frames, { duration: 1000, iterations: Infinity }); this.align(a); this.moving.add(a); return () => { this.moving.delete(a); a.cancel(); }; },
  listen: f => { tempo.told.add(f); return () => tempo.told.delete(f); },
};

// ---------- 二、和 React 接上的薄薄一层，就这两个 ----------
const useBpm = () => useSyncExternalStore(tempo.listen, () => tempo.bpm);            // 要把数字写出来
const useBeat = (ref, frames, on = true) => useLayoutEffect(() => on ? tempo.pulse(ref.current, frames) : undefined, [on]);      // 要跟着跳，不渲染

// ---------- 三、应用 ----------
const q = new URLSearchParams(location.search), mode = sessionStorage.mode ??= q.get('mode') ?? 'line', viaContext = mode === 'context' || mode === 'top';
const Bpm = createContext(null), press = [{ scale: 1.15 }, { scale: 1 }], blink = [{ opacity: 1 }, { opacity: .3 }];
const useNumber = { line: useBpm, frame: useBpm, raw: () => tempo.bpm }[mode] ?? (() => use(Bpm).bpm);
const outside = () => v => tempo.set(v), change = { line: outside, frame: outside, raw: outside }[mode] ?? (() => use(Bpm).set);
// 跟着跳的东西。走 context 的那两种，时长要写进样式，所以自己也得读 BPM
function Clocked({ frames, name, ...rest }) { const ref = useRef(null); useBeat(ref, frames); return <i ref={ref} {...rest} />; }
function Styled({ frames, name, ...rest }) { return <i {...rest} style={{ animation: `${name} ${60 / use(Bpm).bpm}s linear infinite` }} />; }
function Framed({ frames, name, ...rest }) { const ref = useRef(null); useLayoutEffect(() => { let id; const f = () => { const p = ((now() - tempo.origin) * tempo.bpm / 60000) % 1, k = Object.keys(frames[0])[0]; ref.current.style[k] = frames[0][k] + (frames[1][k] - frames[0][k]) * p; id = requestAnimationFrame(f); }; f(); return () => cancelAnimationFrame(id); }, []); return <i ref={ref} {...rest} />; }
const Follow = viaContext ? Styled : mode === 'frame' ? Framed : Clocked;
document.head.append(Object.assign(document.createElement('style'), { textContent: '@keyframes press{from{scale:1.15}to{scale:1}}@keyframes blink{from{opacity:1}to{opacity:.3}}' }));

function Num(props) { return <b {...props}>{useNumber()}</b>; }
function Dot() { return <Follow data-dot="" frames={blink} name="blink" className="m-1 inline-block size-3 rounded-full bg-primary" />; }
function Disc() {
  const bpm = useNumber(), set = change(), [likes, like] = useState(0);
  return <div id="disc" className="relative grid size-32 place-items-center"><Follow data-ring="" frames={press} name="press" className="absolute inset-0 rounded-full bg-primary" />
    <div className="relative grid grid-cols-3 items-center gap-1 text-background"><button id="down" onClick={() => set(bpm - 10)}>−</button><b id="num" className="text-2xl tabular-nums">{bpm}</b><button id="up" onClick={() => set(bpm + 10)}>+</button><button id="like" className="col-span-3" onClick={() => like(likes + 1)}>{likes}</button></div></div>;
}
const TopBar = () => <header className="fixed inset-x-0 top-0 z-50 flex h-12 items-center gap-2 px-6"><span>顶栏</span><Num id="top" /></header>;
const card = 'flex items-center gap-4 rounded-xl border bg-card p-3';
const song = page('/song/:id', {
  Face: ({ id }) => <Part name="title" className={open => (open ? 'text-4xl' : 'text-base')}>第 {id} 首</Part>,
  View: ({ id }) => <main className="min-h-full bg-background p-12 pt-20"><PageFace /><p>这一页也写着 <Num id="here" /></p><Dot /><a id="home" href="/">回列表</a><Spot className="absolute right-12 bottom-12 size-16" /></main>,
});
const list = page('/', { View: () => <main className="min-h-full bg-background p-12 pt-20"><div id="dots">{Array.from({ length: 20 }, (_, i) => <Dot key={i} />)}</div><div className="mt-4 grid w-96 gap-2">{Array.from({ length: 24 }, (_, i) => <Door key={i} to={song} params={{ id: i }} data-testid={`card-${i}`} className={card} />)}</div><Spot className="fixed top-40 right-40 size-32" /></main> });
// 一大块要慢慢渲染的东西：六十行，每行忙四毫秒，React 会切成一小段一小段做。做到一半时改 BPM，看它们写的是不是同一个数
function Slow() { const n = useNumber(), end = performance.now() + 4; while (performance.now() < end); return <li data-n={n}>{n}</li>; }
const Lone = () => { const end = performance.now() + 4; while (performance.now() < end); return <li>不看 BPM 的</li>; };
const big = page('/big', { View: () => { const [on, set] = useState(null); window.show = what => startTransition(() => set(what)); const put = change(); window.gently = v => startTransition(() => put(v)); return <main className="min-h-full bg-background p-12 pt-20"><ul id="big">{on && Array.from({ length: 60 }, (_, i) => on === 'read' ? <Slow key={i} /> : <Lone key={i} />)}</ul></main>; } });
// ?clash：在 Anchor 自己身上写 scale。引擎也在这个元素上写 scale，看谁盖掉谁
function Held() { const [on, set] = useState(false); window.hold = set; return <Anchor style={{ scale: on ? .9 : 1 }}><Disc /></Anchor>; }
const pages = [list, song, big], stay = <><TopBar />{q.has('clash') ? <Held /> : <Anchor><Disc /></Anchor>}</>;

// 源头在 React 里的接法：状态照旧放在 React 里，用一个 effect 告诉拍子。mixed 走的就是这条
const useTempo = bpm => useLayoutEffect(() => { if (mode === 'mixed') tempo.set(bpm); }, [bpm]);
function Provider({ children }) { const [bpm, set] = useState(120); useTempo(bpm); return <Bpm value={{ bpm, set }}>{children}</Bpm>; }
function Top() { const [bpm, set] = useState(120); return <Bpm value={{ bpm, set }}><Stage pages={pages} className="bg-background text-foreground" always={<><TopBar /><Anchor><Disc /></Anchor></>} /></Bpm>; }
const stage = <Stage pages={pages} className="bg-background text-foreground" always={stay} />;
const app = mode === 'top' ? <Top /> : ['line', 'raw', 'frame'].includes(mode) ? stage : <Provider>{stage}</Provider>;
window.tempo = tempo;
createRoot(document.getElementById('root')).render(q.has('strict') ? <StrictMode>{app}</StrictMode> : app);
