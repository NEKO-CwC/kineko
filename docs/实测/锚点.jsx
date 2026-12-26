// 圆盘和顶栏一直在台上，来回换十次页，看它们渲染几次、是不是同一个节点、有没有走到新页面留的空位。
// ?bad 是故意写坏的：圆盘和顶栏都盯着网址，每换一页就跟着重跑一次。计数器抓不住它，就是计数器不灵。
import { useEffect, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { A, Anchor, Door, PageFace, rootWith, Spot } from '协议';

const watch = f => { navigation.addEventListener('currententrychange', f); return () => navigation.removeEventListener('currententrychange', f); }, useWhere = new URLSearchParams(location.search).has('bad') ? () => useSyncExternalStore(watch, () => location.pathname) : () => {};
function Disc() { const [n, set] = useState(0); useWhere(); useEffect(() => { window.mounted = (window.mounted ?? 0) + 1; }, []); return <button id="disc" onClick={() => set(n + 1)}>{n}</button>; }
const TopBar = () => { useWhere(); return <header id="top">顶栏</header>; };
const song = { path: '/song/:id', url: p => `/song/${p.id}`, Face: ({ id }) => <b>歌 {id}</b> };
const List = () => <main><Spot style={{ position: 'absolute', left: 100, top: 200, width: 80, height: 80 }} />{Array.from({ length: 24 }, (_, i) => <Door key={i} to={song} params={{ id: i }} />)}</main>;
const Song = ({ id }) => <main><Spot style={{ position: 'absolute', left: 600, top: 500, width: 40, height: 40 }} /><PageFace key={id} page={song} params={{ id }} /><A id="home" to="/">回列表</A></main>;
const Root = rootWith(<><TopBar /><Anchor><Disc /></Anchor></>, { List, Song, song });
createRoot(document.getElementById('root')).render(<Root />);
