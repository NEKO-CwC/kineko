// 卡片就写在列表页里，不搬到最外层去渲染，只由引擎把它的盒子挪进整页。列表页盖住以后用什么办法藏，决定卡片还活不活。?way= 选
import { Activity, createContext, useContext, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
const way = new URLSearchParams(location.search).get('way'), Theme = createContext('读不到'), w = window; Object.assign(w, { heard: 0, ticks: 0, built: 0, rows: 0 });
function Card() { const from = useContext(Theme), [on, set] = useState(false), [me] = useState(() => ++w.built); useEffect(() => { const t = setInterval(() => w.ticks++, 50); return () => clearInterval(t); }, []); return <><b id="from">{from}</b><button id="like" onClick={() => set(!on)}>{on ? '已喜欢' : '喜欢'}</button><input id="text" /></>; }
const Row = ({ i }) => { useEffect(() => { const t = setInterval(() => w.rows++, 50); return () => clearInterval(t); }, []); return <li>第 {i} 行</li>; };
// 引擎：只认盒子和空位
const box = () => document.getElementById('box'), go = slot => document.getElementById(slot).moveBefore(box(), null);
function List() { const [v, set] = useState('列表给的'); w.give = set; return <Theme value={v}><section onClick={() => w.heard++}><div id="home"><div id="box"><Card /></div></div><ul>{Array.from({ length: 20 }, (_, i) => <Row key={i} i={i} />)}</ul></section></Theme>; }
const Song = () => <main><div id="slot" /></main>;
function App() { const [open, set] = useState(false); w.set = set; const list = <List />; return <>{way === 'Activity' ? <Activity mode={open ? 'hidden' : 'visible'}>{list}</Activity> : <div id="list" inert={open} style={open ? { contentVisibility: 'hidden', visibility: 'hidden', position: 'absolute', inset: 0 } : {}}>{list}</div>}{open && <Song />}</>; }
w.enter = () => new Promise(r => { w.set(true); const wait = () => (document.getElementById('slot') ? (go('slot'), r()) : setTimeout(wait, 5)); setTimeout(wait, 5); }); w.leave = () => { go('home'); w.set(false); };
createRoot(document.getElementById('root')).render(<App />);
