// 跟得上.mjs 使用的应用：七种卡片和整页的排列、长列表、横向滚动的列表、随页面滚动的空位
//   ?k=0..6 选择排列；?first 图片提前；?img 使用图片；?ease 卡片里的元素自带 transition
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { back, Door, go, Landing, page, Spot, Stage, useOpen } from 'kineko';
const q = new URLSearchParams(location.search), K = +(q.get('k') ?? 1), first = q.has('first'), pic = q.has('img'), ease = q.has('ease') ? 'transition-all duration-500' : '';
// [入口的排列, 收起时图片的大小, 落点的排列, 打开时图片的大小]
export const kinds = [
  ['左图右字→左图右字', 'flex items-center gap-4', 'h-24 w-24', 'flex items-center gap-8', 'h-48 w-48'],
  ['左图右字→上图下字', 'flex items-center gap-4', 'h-24 w-16', 'flex flex-col gap-4', 'h-80 w-full'],
  ['上图下字→上图下字', 'flex flex-col gap-2 w-60', 'h-32 w-full', 'flex flex-col gap-4', 'h-80 w-full'],
  ['上图下字→左图右字', 'flex flex-col gap-2 w-60', 'h-32 w-full', 'flex items-center gap-8', 'h-48 w-32'],
  ['字在图上→字在图上', 'relative grid w-60', 'h-32 w-full col-start-1 row-start-1', 'relative grid', 'h-80 w-full col-start-1 row-start-1'],
  ['图铺满卡片的顶→上图下字', 'flex flex-col gap-2 w-60 overflow-hidden p-0! pb-3!', 'h-32 w-full rounded-none!', 'flex flex-col gap-4', 'h-80 w-full'],
  ['图在右边→图在上面', 'flex flex-row-reverse items-center gap-4', 'h-24 w-24', 'flex flex-col gap-4', 'h-64 w-full'],
], [name, shut, small, opened, large] = kinds[K];
window.kind = name;
const colors = ['bg-amber-300', 'bg-fuchsia-500', 'bg-orange-400', 'bg-emerald-400', 'bg-violet-400', 'bg-rose-400'], ids = [...Array(14).keys()].map(String);
// 600×900 的测试图，每格 60 像素，颜色自上而下变化，可以看出裁切的位置和缩放
const photo = (() => { if (!pic) return; const c = document.createElement('canvas'); c.width = 600; c.height = 900; const g = c.getContext('2d'); for (let y = 0; y < 15; y++) for (let x = 0; x < 10; x++) { g.fillStyle = `hsl(${y * 22} ${x % 2 ? 85 : 55}% ${(x + y) % 2 ? 45 : 65}%)`; g.fillRect(x * 60, y * 60, 60, 60); } g.fillStyle = '#fff'; g.beginPath(); g.arc(300, 450, 110, 0, 7); g.fill(); return c.toDataURL(); })();
function Card({ id }) {
  const open = useOpen(), size = open ? large : small, box = `shrink-0 ${ease} ${open ? 'rounded-3xl' : 'rounded-lg'} ${size}`;
  return <>
    {pic ? <img data-part="pic" src={photo} alt="" className={box + ' object-cover'} /> : <div data-part="pic" className={`${box} ${colors[id % 6]}`} />}
    <div className={`min-w-0 flex-1 ${name.startsWith('字在') ? 'col-start-1 row-start-1 self-end p-3' : ''}`}><h2 data-part="name" className={`font-semibold ${ease} ${open ? 'text-4xl' : 'text-base'}`}>第 {+id + 1} 号</h2><p data-part="note" className={`text-muted-foreground ${open ? 'text-lg' : 'text-sm'}`}>一句短短的说明。</p></div>
    <button data-part="like" className={`rounded-full border bg-card px-3 py-1.5 text-sm ${open || shut.includes('flex-col') ? 'self-start' : ''}`}>收藏</button>
  </>;
}
const door = 'rounded-2xl border bg-card p-3 ' + shut;
const List = () => <main className="min-h-full bg-background px-6 pt-20 pb-10"><div className="mx-auto grid max-w-2xl justify-items-stretch gap-4">{ids.map(id => <Door key={id} to={item} params={{ id }} data-testid={'c' + id} className={door} />)}</div><Spot className="fixed right-6 bottom-6 size-16" onPress={() => go(home, {}, { lead: 'anchor' })} /></main>;
const Row = () => <main className="min-h-full bg-background pt-32"><div data-testid="row" className="flex gap-4 overflow-x-auto px-6 pb-4">{ids.map(id => <Door key={id} to={item} params={{ id }} data-testid={'c' + id} className={door + ' w-80 shrink-0'} />)}</div><div className="h-[1500px]" /></main>;
function Item({ id }) { const [tip, set] = useState(false); useEffect(() => { window.shove = () => set(true); }, []); return <main className="min-h-full bg-background px-6 pt-20 pb-12"><div className="mx-auto max-w-2xl"><button onClick={back} className="mb-4 text-sm">返回</button>{tip && <p className="mb-4 rounded-xl border bg-card p-6">开到一半才来的一条通知</p>}<Landing className={opened} /><h3 className="mt-8 mb-3 font-semibold">场次</h3>{[...Array(20).keys()].map(i => <p key={i} className="mb-3 rounded-xl border bg-card p-4">第 {i + 1} 场</p>)}</div></main>; }
const Home = () => <main className="grid min-h-full place-items-center bg-background"><Spot className="size-64" onPress={() => go(tall, {}, { lead: 'anchor' })} /></main>;
// 空位在可滚动的页面里，上方会插入新内容
function Tall() { const [ad, set] = useState(false); useEffect(() => { window.push = () => set(true); }, []); return <main className="min-h-full bg-background px-12 pt-20"><h1 className="text-2xl">正在放</h1>{ad && <div data-testid="ad" className="mt-4 h-48 rounded-2xl border bg-card p-6"><button data-testid="adbtn" onClick={() => { window.hit = '横幅'; }}>去看看</button></div>}<div className="mt-6 flex items-center gap-6"><Spot data-testid="spot" className="size-40" onPress={() => { window.hit = '圆盘'; }} /><p>空位在左边</p></div>{[...Array(40).keys()].map(i => <p key={i} className="mt-4"><button onClick={() => { window.hit = '第' + i; }} data-testid={'r' + i}>第 {i + 1} 行</button></p>)}<a data-testid="tolist" href={list.url()}>列表</a></main>; }
const home = page('/', { view: Home }), list = page('/list', { view: List, up: home }), row = page('/row', { view: Row }), tall = page('/tall', { view: Tall, up: home }), item = page('/item/:id', { view: Item, card: Card, up: list, ...(first && { between: { pic: [0, .6] } }) });
createRoot(document.getElementById('root')).render(<Stage pages={[home, list, row, tall, item]} anchor={<div className="size-40 rounded-full bg-primary" />} fixed={<nav className="absolute inset-x-0 top-0 flex h-14 items-center gap-6 border-b bg-card px-6"><a href={list.url()}>列表</a><a href={tall.url()}>长页</a></nav>} />);
