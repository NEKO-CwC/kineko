// 全局节拍放进 React：200 个跟拍的组件，换一次速度，React 要重新渲染几次。
import { createContext, memo, use, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';

// ---------- 我们的做法：起点和速度放在 React 外面，跟拍的动画自己登记 ----------
const tempo = { bpm: 120, origin: 0, all: new Set(), heard: new Set(),
  set(bpm) {
    const t = document.timeline.currentTime, beats = (t - this.origin) * this.bpm / 60000;   // 已经走了几拍
    this.bpm = bpm; this.origin = t - beats * 60000 / bpm;                                   // 换速度时相位不跳
    for (const a of this.all) this.align(a); this.heard.forEach(f => f());
  },
  align(a) { a.playbackRate = this.bpm / 60; a.startTime = this.origin; },                   // 关键帧按一拍一秒写
};
function useBeat(ref, frames) {
  useLayoutEffect(() => {
    const a = ref.current.animate(frames, { duration: 1000, iterations: Infinity }); tempo.align(a); tempo.all.add(a);
    return () => { tempo.all.delete(a); a.cancel(); };
  }, []);
}
const beat = [{ scale: 1.15 }, { scale: 1 }];
function Ours() { const ref = useRef(null); useBeat(ref, beat); return <i ref={ref} className="d" />; }
const Text = () => <b>{useSyncExternalStore(f => (tempo.heard.add(f), () => tempo.heard.delete(f)), () => tempo.bpm)} BPM</b>;

// ---------- 对照：放进 context ----------
const Bpm = createContext(120), Phase = createContext(0);
const ByContext = memo(function ByContext() { return <i className="d" style={{ animation: `beat ${60 / use(Bpm)}s linear infinite` }} />; });
const ByFrame = memo(function ByFrame() { return <i className="d" style={{ scale: 1.15 - use(Phase) * .15 }} />; });

const mode = new URLSearchParams(location.search).get('mode'), n = 200;
function App() {
  const [bpm, setBpm] = useState(120), [phase, setPhase] = useState(0);
  window.setBpm = v => mode === 'ours' ? tempo.set(v) : setBpm(v);
  useEffect(() => { if (mode !== 'frame') return; let id; const f = t => { setPhase((t % 500) / 500); id = requestAnimationFrame(f); }; id = requestAnimationFrame(f); return () => cancelAnimationFrame(id); }, []);
  const One = { ours: Ours, context: ByContext, frame: ByFrame }[mode];
  return <Bpm value={bpm}><Phase value={phase}>{mode === 'ours' && <Text />}<div>{Array.from({ length: n }, (_, i) => <One key={i} />)}</div></Phase></Bpm>;
}
createRoot(document.getElementById('root')).render(<App />);
window.phases = () => { const p = document.getAnimations().map(a => (a.currentTime % 1000) / 1000); return [Math.min(...p), Math.max(...p)]; };
