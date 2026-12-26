// 一层层往里点，最多开五层，底下的都该睡。卡片归谁，决定谁睡得着、谁醒着。?way=页里：卡片写在它自己的页里，只挪盒子；?way=最外层：卡片由最外层渲染，就是舞台现在的做法
import { Activity, createContext, memo, useContext, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
const own = new URLSearchParams(location.search).get('way') === '页里', w = window, Level = createContext('读不到'); w.bad = [];
const t = w.t = { 卡: {}, 行: {}, 建: {} }, hit = (o, k) => { o[k] = (o[k] ?? 0) + 1; };
const Card = memo(function Card({ i }) { const from = useContext(Level), [n, set] = useState(0); useState(() => hit(t.建, i)); useEffect(() => { const a = setInterval(() => hit(t.卡, i), 20); return () => clearInterval(a); }, []); return <b data-from={from} data-n={n} id={'c' + i} onClick={() => set(v => v + 1)}>卡 {i}</b>; });
const Row = ({ i }) => { useEffect(() => { const a = setInterval(() => hit(t.行, i), 20); return () => clearInterval(a); }, []); return <li>行</li>; };
// 第 i 页：上面是别人送来的那张卡的空位，下面是自己的卡和五行带定时器的内容。页和页是并排的，谁也不住在谁里面
const Page = memo(function Page({ i }) { return <Level value={'第' + i + '页'}><main><div id={'slot' + i} /><div id={'home' + i}>{own && <div id={'box' + i}><Card i={i} /></div>}</div>{[0, 1, 2, 3, 4].map(k => <Row key={k} i={i} />)}</main></Level>; });
function App() {
  const [top, set] = useState(0), [seen, see] = useState(0); w.at = top; w.goto = n => { set(n); see(s => Math.max(s, n)); };
  const pages = Array.from({ length: seen + 1 }, (_, i) => { const lent = own && i === top - 1;      // 它的卡正在最上面那页里，它就不能真睡，只能不画
    return <Activity key={i} mode={i === top || lent ? 'visible' : 'hidden'}><div inert={i !== top} style={lent ? { contentVisibility: 'hidden', visibility: 'hidden' } : {}}><Page i={i} /></div></Activity>; });
  const faces = own ? null : <div id="air">{Array.from({ length: seen + 1 }, (_, i) => <div key={i} id={'box' + i}><Activity mode={i === top || i === top - 1 ? 'visible' : 'hidden'}><Card i={i} /></Activity></div>)}</div>;
  return <>{pages}{faces}</>;
}
// 引擎：第 i 张卡，开着就在第 i+1 页的空位里，不然在自己家里
w.place = () => { for (let i = 0; i <= 6; i++) { const box = document.getElementById('box' + i), to = document.getElementById(i < w.at ? 'slot' + (i + 1) : 'home' + i); if (box && to && box.parentNode !== to) to.moveBefore(box, null); } };
createRoot(document.getElementById('root'), { onUncaughtError: e => w.bad.push(String(e)) }).render(<App />);
