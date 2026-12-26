// 开着的时候，列表页自己又去等数据，或者自己报错，留在列表页里的卡片会怎样？?strict 是开发版加严格模式
import { Component, StrictMode, Suspense, use, useState } from 'react';
import { createRoot } from 'react-dom/client';
const w = window; Object.assign(w, { built: 0, bad: [], cleaned: 0 });
function Card() { const [me] = useState(() => ++w.built); return <><input id="text" /><b>{me}</b></>; }
const mark = el => { w.box = el; return () => { w.cleaned++; w.shellThere = !!document.getElementById('home')?.isConnected; }; };
function List() { const [p, set] = useState(null), [boom, blow] = useState(false); w.wait = ms => set(new Promise(r => setTimeout(r, ms))); w.blow = () => blow(true); if (boom) throw new Error('列表坏了'); if (p) use(p); return <section><div id="home"><div id="box" ref={mark}><Card /></div></div></section>; }
class Guard extends Component { state = { e: 0 }; static getDerivedStateFromError() { return { e: 1 }; } render() { return this.state.e ? <p id="broken">列表坏了</p> : this.props.children; } }
function App() { return <><Guard><Suspense fallback={<i id="loading">加载中</i>}><List /></Suspense></Guard><main><div id="slot" /></main></>; }
createRoot(document.getElementById('root'), { onUncaughtError: e => w.bad.push(String(e)), onCaughtError: () => {} }).render(new URLSearchParams(location.search).has('strict') ? <StrictMode><App /></StrictMode> : <App />);
