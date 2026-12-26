// 预备.mjs 使用的应用：一页很多张卡片，海报两头长宽比不同，卡片里有自己的状态和按钮，整页里数 effect 跑了几次
//   ?n=40 几张卡片；?active 按下时缩小；?tick 列表每 40 毫秒变一次
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { back, Door, go, Landing, page, Spot, Stage, useOpen } from 'kineko';
const q = new URLSearchParams(location.search), n = +(q.get('n') ?? 8), colors = ['bg-amber-400', 'bg-fuchsia-500', 'bg-orange-400', 'bg-emerald-400', 'bg-violet-400', 'bg-rose-400'];
window.fx = { 进: 0, 出: 0, 画: 0 };
function Card({ id }) {
  const open = useOpen(), [liked, like] = useState(false);
  return <>
    <div data-part="pic" className={`shrink-0 ${colors[id % 6]} ${open ? 'h-72 w-full rounded-3xl' : 'h-24 w-16 rounded-lg'}`} />
    <div className="flex-1"><h2 data-part="name" className={`font-semibold ${open ? 'text-4xl' : 'text-base'}`}>第 {+id + 1} 号</h2><p data-part="note" className="text-sm text-muted-foreground">一句说明</p></div>
    <button data-like={id} className="rounded-full border bg-card px-3 py-1 text-sm" onClick={() => like(v => !v)}>{liked ? '已收藏' : '收藏'}</button>
  </>;
}
const look = `flex items-center gap-4 rounded-2xl border bg-card p-3 hover:bg-accent ${q.has('active') ? 'transition-transform duration-150 active:scale-90' : ''}`;
function List() {
  const [ids, set] = useState(() => Array.from({ length: n }, (_, i) => String(i))), [tick, step] = useState(0);
  useEffect(() => { window.toss = id => set(l => l.filter(x => x !== id)); if (!q.has('tick')) return; const t = setInterval(() => step(k => k + 1), 40); return () => clearInterval(t); }, []);
  return <main className="min-h-full bg-background px-6 pt-20 pb-10"><p className="mx-auto mb-4 max-w-3xl text-sm">{q.has('tick') ? `变了 ${tick} 次` : '列表'}</p><div className="mx-auto grid max-w-3xl grid-cols-2 gap-4">{ids.map(id => <Door key={id} to={item} params={{ id }} data-testid={'c' + id} className={look} />)}</div></main>;
}
function Item({ id }) {
  window.fx.画++;
  useEffect(() => { window.fx.进++; window.fx.地址 = location.pathname; return () => { window.fx.出++; }; }, []);
  return <main className="min-h-full bg-background px-6 pt-20 pb-12"><div className="mx-auto max-w-2xl"><button onClick={back} className="mb-4 text-sm">返回</button><Landing className="flex flex-col gap-4" /><div className="mt-6 flex items-center gap-6"><Spot data-testid="spot" className="size-32" /><p>空位在卡片下面</p></div>{Array.from({ length: 12 }, (_, i) => <p key={i} className="mt-3 rounded-xl border bg-card p-4">第 {i + 1} 段</p>)}</div></main>;
}
const Menu = () => <main className="min-h-full bg-background px-6 pt-24"><div className="mx-auto grid max-w-xl gap-4"><Spot className="size-40" onPress={() => go(list)} /><Door to={list} lead="anchor" data-testid="byanchor" className="rounded-xl border bg-card p-4">主视觉带路</Door><Door to={about} lead="none" data-testid="bynone" className="rounded-xl border bg-card p-4">整页切换</Door></div></main>;
const About = () => <main className="min-h-full bg-background px-6 pt-24"><h1 className="text-3xl">关于</h1></main>;
const menu = page('/', { view: Menu }), list = page('/list', { view: List, up: menu }), item = page('/list/:id', { view: Item, card: Card, up: list }), about = page('/about', { view: About, up: menu });
createRoot(document.getElementById('root')).render(<Stage pages={[menu, list, item, about]} anchor={<div id="disc" className="size-40 rounded-full bg-primary" />} fixed={<nav className="absolute inset-x-0 top-0 flex h-14 items-center gap-6 border-b bg-card px-6"><a href={list.url()}>列表</a><a href={about.url()}>关于</a></nav>} />);
