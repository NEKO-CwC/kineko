// 卡片留在列表页里、只挪盒子，扛不扛得住列表自己变。?bare 是反例：不留外壳，直接把 React 摆在列表里的那个节点挪走
import { createContext, useContext, useState } from 'react';
import { createRoot } from 'react-dom/client';
const bare = new URLSearchParams(location.search).has('bare'), Theme = createContext('读不到'), w = window; Object.assign(w, { heard: 0, built: 0, bad: [] });
// 卡片真被删掉时，React 只拿走外壳，盒子还在台上，得自己收。写在外面，不然列表每渲染一次都会被当成删了一回
const gone = el => () => { if (el.parentNode && el.parentNode.id !== 'home') el.remove(); };
function Card() { const from = useContext(Theme), [me] = useState(() => ++w.built), [x, set] = useState(0); w.add = () => set(v => v + 1); return <><b id="from">{from}</b><em id="count">{x}</em><input id="text" /></>; }
function List() {
  const [ids, set] = useState(['a', 'x', 'b', 'c']), [v, give] = useState(0); w.edit = set; w.give = () => give(g => g + 1);
  return <Theme value={'第' + v + '版'}><section onClick={() => w.heard++}>{ids.map(id => (id !== 'x' ? <p key={id}>{id}</p> : bare ? <div key="x" id="box"><Card /></div> : <div key="x" id="home"><div id="box" ref={gone}><Card /></div></div>))}</section></Theme>;
}
function App() { const [open, set] = useState(false); w.set = set; return <><div inert={open} style={open ? { contentVisibility: 'hidden', visibility: 'hidden', position: 'absolute', inset: 0 } : {}}><List /></div><main style={{ display: open ? '' : 'none' }}><div id="slot" /></main></>; }
const box = () => document.getElementById('box');
w.enter = () => { w.set(true); if (box()) document.getElementById('slot').moveBefore(box(), null); };
w.leave = () => { if (box()) { const home = bare ? document.querySelector('section') : document.getElementById('home'); home?.moveBefore(box(), null); } w.set(false); };
createRoot(document.getElementById('root'), { onUncaughtError: e => w.bad.push(e.name) }).render(<App />);
