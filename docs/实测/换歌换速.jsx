// 一次更新里又换歌又换 BPM。BPM 放在 React 外面，和跟着歌放在 React 里，圆盘各渲染几次、画出过什么
import { startTransition, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
const out = new URLSearchParams(location.search).has('out'), store = { bpm: 120, f: new Set(), set(v) { this.bpm = v; this.f.forEach(f => f()); } }, seen = window.seen = [];
const useBpm = () => useSyncExternalStore(f => (store.f.add(f), () => store.f.delete(f)), () => store.bpm);
function Disc({ song }) { const outside = useBpm(), bpm = out ? outside : song.bpm; seen.push(`${song.name} ${bpm}`); return <b id="disc">{song.name} {bpm}</b>; }
function Slow() { const e = performance.now() + 60; while (performance.now() < e); return null; }
function App() { const [song, set] = useState({ name: '旧歌', bpm: 120 }); window.go = () => startTransition(() => { set({ name: '新歌', bpm: 170 }); if (out) store.set(170); }); return <><Disc song={song} /><Slow key={song.name} /></>; }
createRoot(document.getElementById('root')).render(<App />);
