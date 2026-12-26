// 拿来撞协议的小应用：一页里有两张一样的卡片、卡片上有按钮、有的在等数据、有的会报错。
import { createContext, StrictMode, Suspense, use, useContext, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { A, Door, PageFace, root } from '协议';

const q = new URLSearchParams(location.search), never = new Promise(() => {});
window.noMoveBefore = q.has('manual');
// 两个上下文：一个在舞台外面，一个在列表页里面。脸只拿得到前一个，这是 portal 的本性
const Outside = createContext('没拿到'), Inside = createContext('没拿到');
const count = window.count = { 挂载: {}, 渲染: {} };
const add = (k, id) => { count[k][id] = (count[k][id] ?? 0) + 1; };
const song = {
  path: '/song/:id', url: p => `/song/${p.id}`,
  Face({ id }) {
    add('渲染', id);
    const [n, set] = useState(0);
    useEffect(() => add('挂载', id), []);
    window.contexts = [useContext(Outside), useContext(Inside)];
    if (id === 108) use(never);
    if (id === 109) throw new Error('这张卡片坏了');
    return <div data-id={id} className="face"><b>歌 {id}</b><input /><button className="like" onClick={() => set(n + 1)}>{n}</button><i className="spin" /><div className="box"><div style={{ height: 400 }} /></div></div>;
  },
};
const bad = q.get('bad') === 'wait' ? [108] : q.get('bad') === 'throw' ? [109] : [];
const many = +(q.get('many') ?? 3);
function List() {
  const [hide, setHide] = useState(false), [typed, setTyped] = useState('');
  window.hide2 = () => setHide(true); window.type = setTyped;
  const ids = [...Array.from({ length: many }, (_, i) => i + 1), ...bad].filter(id => !(hide && id === 2));
  return <Inside value="拿到"><main data-page="列表"><i>{typed}</i>
    {ids.map(id => <Door key={id} to={song} params={{ id }} />)}
    <section>最近听过<Door to={song} params={{ id: 2 }} /></section>
    <a id="plain" href="/song/2">没经过路由的普通链接</a>
  </main></Inside>;
}
function Song({ id }) {
  return <main data-page={`歌 ${id}`}><PageFace key={id} page={song} params={{ id }} /><A id="next" to={`/song/${id + 1}`}>下一首</A> <A id="home" to="/">回列表</A> <A id="tab" to="?tab=2">换一栏</A></main>;
}
const Root = root({ List, Song, song });
const app = <Suspense fallback={<p id="loading">整个应用加载中</p>}><Outside value="拿到"><Root /></Outside></Suspense>;
document.id = Math.random();
createRoot(document.getElementById('root'), { onUncaughtError(e) { (window.errors ??= []).push(String(e)); }, onCaughtError() {} }).render(q.has('strict') ? <StrictMode>{app}</StrictMode> : app);
