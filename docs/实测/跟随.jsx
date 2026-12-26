// 一个值，来源是某个组件自己的状态（一根滑块），200 个东西跟着它变。拖的时候 React 要重新渲染多少。
import { createContext, memo, useContext, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';

// ---------- 线：值放在 React 外面。传数字是定死，传线就是跟随 ----------
class Line {
  constructor(value) { this.value = value; this.ends = new Set(); }
  set(v) { if (Object.is(v, this.value)) return; this.value = v; for (const f of this.ends) f(v); }
  follow(f) { this.ends.add(f); f(this.value); return () => this.ends.delete(f); }
  to(fn) { const l = new Line(fn(this.value)); this.follow(v => l.set(fn(v))); return l; }
}
// 组件的属性里收到线，就直接接到节点上；收到数字，就照常渲染
function Box({ scale, children, className }) {
  const ref = useRef(null), live = scale instanceof Line;
  useLayoutEffect(() => live ? scale.follow(v => { ref.current.style.scale = v; }) : undefined, [scale]);
  return <i ref={ref} className={className} style={live ? undefined : { scale }}>{children}</i>;
}
const Text = ({ value }) => { const ref = useRef(null); useLayoutEffect(() => value.follow(v => { ref.current.textContent = v; }), [value]); return <b ref={ref} />; };
// 滑块的状态就是这根线，自己不再另存一份
function Slider({ value }) { const ref = useRef(null); useLayoutEffect(() => value.follow(v => { ref.current.value = v; }), [value]); return <input ref={ref} id="slider" type="range" min="60" max="240" onInput={e => value.set(+e.currentTarget.value)} />; }

const n = 200, rows = 400, mode = new URLSearchParams(location.search).get('mode');
const Row = ({ i }) => <p>第 {i} 行</p>, Rows = () => <div>{Array.from({ length: rows }, (_, i) => <Row key={i} i={i} />)}</div>, StillRows = memo(Rows);

// 一、状态提到最上面，往下传。最常见的写法
function Lifted() { const [bpm, set] = useState(120); return <><input id="slider" type="range" min="60" max="240" value={bpm} onChange={e => set(+e.target.value)} /><b>{bpm}</b><div>{Array.from({ length: n }, (_, i) => <Box key={i} className="d" scale={bpm / 120} />)}</div><Rows /></>; }
// 二、放进 context，别的地方都挡住了，只有用到的重新渲染
const Bpm = createContext(120), Follower = memo(function Follower() { return <Box className="d" scale={useContext(Bpm) / 120} />; });
const Followers = memo(() => <div>{Array.from({ length: n }, (_, i) => <Follower key={i} />)}</div>), Num = () => <b>{useContext(Bpm)}</b>;
function ByContext() { const [bpm, set] = useState(120); return <Bpm value={bpm}><input id="slider" type="range" min="60" max="240" value={bpm} onChange={e => set(+e.target.value)} /><Num /><Followers /><StillRows /></Bpm>; }
// 三、线
const bpm = new Line(120), scale = bpm.to(v => v / 120);
const ByLine = () => <><Slider value={bpm} /><Text value={bpm} /><div>{Array.from({ length: n }, (_, i) => <Box key={i} className="d" scale={scale} />)}</div><Rows /></>;

const App = { lifted: Lifted, context: ByContext, line: ByLine }[mode];
createRoot(document.getElementById('root')).render(<App />);
