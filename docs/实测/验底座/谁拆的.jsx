// 换一次页，React 到底拆了几个、建了几个。内容完全一样：一个圆盘、一条顶栏、每页 100 行，只换"页面怎么摆"的写法。?way= 选哪种
import { Activity, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { createBrowserRouter, Outlet, RouterProvider, useParams } from 'react-router';
import { Door, page, Stage } from 'kineko';

const way = new URLSearchParams(location.search).get('way'), n = window.n = { 建: 0, 跑: 0, 停: 0, 醒: 0 }, all = window.all = new Set();
// 建：组件真的从头造了一个（状态的初始值只在这时算）。拆：它的节点已经不在文档里了。停和醒：副作用收了、又开了，人还在
const useLife = () => { n.跑++; const [me] = useState(() => { n.建++; return { node: null }; }); useEffect(() => { n.醒++; return () => { n.停++; }; }, []); return e => { if (e) { me.node = e; all.add(me); } }; };
const Row = ({ i }) => <li ref={useLife()}>第 {i} 行</li>;
const Rows = () => Array.from({ length: 100 }, (_, i) => <Row key={i} i={i} />);
const Disc = () => { const ref = useLife(), [x, set] = useState(0); return <button ref={ref} id="disc" onClick={() => set(x + 1)}>{x}</button>; };
const Bar = () => <header ref={useLife()}>顶栏</header>, A = () => <main ref={useLife()} id="a"><Rows /></main>, B = () => <main ref={useLife()} id="b"><Rows /></main>;
const Song = () => { const ref = useLife(), { id } = useParams(); return <main ref={ref} id={'s' + id}><Rows /></main>; };

function 每页自带全套() { const [at, go] = useState('a'); window.go = to => flushSync(() => go(to)); return at === 'a' ? <div key="a"><Bar /><A /><Disc /></div> : <div key="b"><Bar /><B /><Disc /></div>; }
function 留着不拆() { const [at, go] = useState('a'), [seen, see] = useState(['a']); window.go = to => flushSync(() => { go(to); see(s => (s.includes(to) ? s : [...s, to])); }); return <>{fixed[0]}{seen.map(k => <Activity key={k} mode={k === at ? 'visible' : 'hidden'}>{pages[k]}</Activity>)}{fixed[1]}</>; }
const pages = { a: <A />, b: <B /> }, fixed = [<Bar key="bar" />, <Disc key="disc" />];
const Shell = () => <><Bar /><Outlet /><Disc /></>, routed = (...children) => { const r = createBrowserRouter([{ element: <Shell />, children }]); window.go = to => r.navigate(to); return <RouterProvider router={r} />; };
const b = page('/b', { Face: () => <b>去乙页</b>, View: B }), a = page('/', { View: () => <><A /><Door to={b} id="door" /></> });

const root = createRoot(document.getElementById('root'));
if (way === '全套') root.render(<每页自带全套 />);
if (way === '路由') root.render(routed({ path: '/', element: <A /> }, { path: '/b', element: <B /> }));
if (way === '同页换参数') root.render(routed({ path: '/', element: <A /> }, { path: '/songs/:id', element: <Song /> }));
if (way === '留着') root.render(<留着不拆 />);
if (way === '舞台') root.render(<Stage pages={[a, b]} always={<><Bar /><Disc /></>} />);
