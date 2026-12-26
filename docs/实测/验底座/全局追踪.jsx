// 一千样东西，每样六个阶段：备好、露面、能点、停稳、睡、拆。全局一本账追踪，每 100 毫秒随机改 50 样。账放在哪，React 要跑几次？?way= 选
import { Activity, memo, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client'; import { flushSync } from 'react-dom';
const way = new URLSearchParams(location.search).get('way'), N = 1000, names = ['ready', 'shown', 'live', 'rest', 'sleep', 'gone'], n = window.n = { 跑: 0, 改: 0 };
const book = Array.from({ length: N }, (_, id) => ({ id, phase: 0, el: null, subs: new Set() }));
const look = p => ({ ready: .3, shown: .6, live: 1, rest: .9, sleep: .2, gone: .1 })[names[p]];
document.head.append(Object.assign(document.createElement('style'), { textContent: names.map((s, i) => `[data-phase=${s}]{opacity:${look(i)}}`).join('') }));
// 一、全放在最外层的状态里
const Plain = ({ phase, id }) => { n.跑++; return <i data-phase={names[phase]}>{id} </i>; };
function Top() { const [all, set] = useState(() => book.map(b => b.phase)); window.put = l => flushSync(() => set(a => { const c = [...a]; for (const [id, p] of l) c[id] = p; return c; })); return all.map((p, id) => <Plain key={id} id={id} phase={p} />); }
// 二、每样自己订自己那一条
const Own = memo(function Own({ id }) { n.跑++; const b = book[id], p = useSyncExternalStore(f => (b.subs.add(f), () => b.subs.delete(f)), () => b.phase); return <i data-phase={names[p]}>{id} </i>; });
// 三、账在引擎里，引擎直接在那个节点上换标记，CSS 接着。React 只在头一回把节点搭出来
const Out = memo(function Out({ id }) { n.跑++; return <i ref={el => { if (el) { book[id].el = el; el.dataset.phase = names[book[id].phase]; } }}>{id} </i>; });
const ids = book.map(b => b.id), root = createRoot(document.getElementById('root'));
if (way === '最外层') root.render(<Top />); if (way === '各订各的') root.render(ids.map(id => <Own key={id} id={id} />)); if (way === '引擎') root.render(ids.map(id => <Out key={id} id={id} />));
const write = { 最外层: l => window.put(l), 各订各的: l => flushSync(() => { for (const [id, p] of l) { book[id].phase = p; for (const f of book[id].subs) f(); } }), 引擎: l => { for (const [id, p] of l) { book[id].phase = p; book[id].el.dataset.phase = names[p]; } } }[way];
let seed = 5; const rnd = m => (seed = (seed * 48271) % 2147483647) % m;
window.run = async times => { n.跑 = n.改 = 0; for (let i = 0; i < times; i++) { const l = new Map(); while (l.size < 50) l.set(rnd(N), rnd(6)); write([...l]); n.改 += 50; await new Promise(r => setTimeout(r, 100)); } return n; };
// 另一件事：藏着的页面里，组件一出现就量自己，量到几？
if (way === '藏着量') { const got = window.got = [], Box = () => { const [el, set] = useState(null); useLayoutEffect(() => { if (el) got.push(el.offsetWidth); }, [el]); return <div ref={set} style={{ width: 300, height: 20 }} />; }, Page = () => { const [on, set] = useState(false); window.open_ = () => set(true); return <Activity mode={on ? 'visible' : 'hidden'}><Box /></Activity>; }; root.render(<Page />); }
