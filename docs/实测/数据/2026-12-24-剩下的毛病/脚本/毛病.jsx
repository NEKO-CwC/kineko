// 平常应用里会写的东西，一页一样。照使用文档写，不迁就库
import { createContext, use, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { Dialog } from 'radix-ui';
import { back, Door, go, Landing, page, Spot, Stage, usePhase } from 'kineko';

const q = new URLSearchParams(location.search), has = k => q.has(k);
const T = has('effect') ? ({ children }) => { useEffect(() => { document.title = children; }, []); return null; } : ({ children }) => <title>{children}</title>;
const items = { a: '甲', b: '乙', c: '丙', d: '丁', e: '戊', f: '己' }, tint = { a: 'bg-amber-300', b: 'bg-sky-400', c: 'bg-orange-400', d: 'bg-emerald-400', e: 'bg-violet-400', f: 'bg-rose-400' };
const Ctx = createContext(null);

function Card({ id }) {
  return <><div data-part="pic" className={`size-12 shrink-0 rounded-lg in-data-[state=open]:size-40 ${tint[id]}`} /><div className="flex-1"><h2 data-part="name" className="text-base in-data-[state=open]:text-4xl">{items[id]}</h2><p data-part="note" className="text-sm text-muted-foreground">一句说明</p></div></>;
}
const door = 'flex items-center gap-4 rounded-2xl border bg-card p-3';
function Home() { return <main className="grid min-h-full place-items-center bg-background"><T>开场</T><Spot className="size-64" onPress={() => go(list, {}, { lead: 'anchor' })} /></main>; }
function List() {
  const { ids, drop } = use(Ctx);
  return <main className="min-h-full bg-background px-6 pt-20 pb-10"><T>列表</T><div className="mx-auto grid max-w-2xl gap-4" id="rows">{ids.map(id => <div key={id} className="flex gap-2"><Door to={item} params={{ id }} className={door + ' flex-1'} /><button data-del={id} onClick={() => drop(id)} className="rounded-xl border px-3">删</button></div>)}</div></main>;
}
function Item({ id }) {
  return <main className="min-h-full bg-background px-6 pt-20 pb-12"><T>{'详情 ' + items[id]}</T><div className="mx-auto max-w-2xl"><button onClick={back} className="mb-4 border px-2">返回</button><Landing className="flex items-center gap-6" /><a id="toc" href="#p20">跳到第 20 段</a>{Array.from({ length: 30 }, (_, i) => <p key={i} className="mt-4">第 {i + 1} 段，正文正文正文正文正文正文正文正文正文正文{i === 19 && <i id="p20" />}</p>)}<div className="mt-6"><Door to={item} params={{ id: id === 'a' ? 'b' : 'a' }} className={door} /></div></div></main>;
}
// 内容晚到，把空位挤下去
function Late() {
  const [ad, setAd] = useState(false); useEffect(() => { const t = setTimeout(() => setAd(true), 1500); return () => clearTimeout(t); }, []);
  return <main className="min-h-full bg-background px-12 pt-20"><T>空位被挤</T><h1 className="text-2xl font-bold">正在放</h1>{ad && <div id="ad" className="mt-4 flex h-48 items-center gap-4 rounded-2xl border bg-card p-6"><button id="adbtn" className="rounded-full border bg-primary px-4 py-2 text-background" onClick={() => { window.hit = '横幅按钮'; }}>去看看</button><p>晚到的横幅</p></div>}
    <div className="mt-6 flex items-center gap-6"><Spot className="size-40 rounded-full outline-2 outline-dashed" onPress={() => { window.hit = '圆盘'; }} /><div><h2 className="text-xl">夜车</h2><p>空位在左边的虚线圈里</p></div></div></main>;
}
// 空位在会滚的页面里
function Long() { return <main className="min-h-full bg-background px-12 pt-20"><T>空位在长页面</T><Spot className="size-40 rounded-full outline-2 outline-dashed" onPress={() => { window.hit = '圆盘'; }} />{Array.from({ length: 40 }, (_, i) => <p key={i} className="mt-4"><button data-row={i} onClick={() => { window.hit = '第' + i + '行'; }}>第 {i + 1} 行，点我也有反应</button></p>)}</main>; }
// 落点旁边直接写字，不包标签；外层用伪元素画了个记号
function BareList() { return <main className="min-h-full bg-background px-6 pt-20"><div className="mx-auto max-w-2xl"><Door to={bare} params={{ id: 'c' }} className={door} /></div></main>; }
function Bare({ id }) { return <main className="min-h-full bg-background px-6 pt-20"><div className="mx-auto max-w-2xl"><div id="wrap" className="relative before:absolute before:-left-10 before:top-0 before:text-3xl before:content-['★']">没有包标签的一句话<Landing className="flex items-center gap-6" /></div><p className="mt-4">包了标签的一句话</p></div></main>; }
// 列表自己有动画，正收着的时候它还在动
function Drift() { return <main className="min-h-full bg-background px-6 pt-20"><style>{'@keyframes sway{to{translate:0 160px}}'}</style><div id="sway" className="mx-auto max-w-2xl" style={{ animation: 'sway 3s linear infinite alternate' }}><Door to={item} params={{ id: 'd' }} className={door} /></div></main>; }
function Search() { return <main className="min-h-full bg-background px-6 pt-24"><T>搜索</T><div className="mx-auto max-w-2xl"><input id="kw" autoFocus placeholder="搜点什么" className="w-full rounded-xl border px-4 py-3" /></div></main>; }
function SearchCard() { return <span data-part="kw">搜索</span>; }
function Hub() { return <main className="min-h-full bg-background px-6 pt-24"><T>入口</T><div className="mx-auto grid max-w-2xl gap-4"><Door to={search} className={door} /><a id="plain" href={search.url()}>普通链接去搜索</a><a id="nope" href="/nope">一个不存在的地址</a></div></main>; }
function Modal() {
  const [open, setOpen] = useState(false);
  return <main className="min-h-full bg-background px-6 pt-24"><T>弹窗</T><button id="openit" className="border px-3 py-1" onClick={() => setOpen(true)}>打开弹窗</button><Spot className="fixed right-6 bottom-6 size-24" />{open && createPortal(<div id="mask" className="fixed inset-0 z-50 grid place-items-center bg-black/60" onClick={() => setOpen(false)}><div className="rounded-2xl bg-card p-10">照 shadcn 写的弹窗，挂在 body 上，z-50</div></div>, document.body)}</main>;
}
function Rx() {
  return <main className="min-h-full bg-background px-6 pt-24"><Dialog.Root><Dialog.Trigger id="openrx" className="border px-3 py-1">打开</Dialog.Trigger><Dialog.Portal><Dialog.Overlay id="rxmask" className="fixed inset-0 z-50 bg-black/50" /><Dialog.Content className="fixed top-1/2 left-1/2 z-50 -translate-1/2 rounded-2xl bg-card p-10"><Dialog.Title>确认删除？</Dialog.Title><Dialog.Description>删了就没有了</Dialog.Description><Dialog.Close>取消</Dialog.Close></Dialog.Content></Dialog.Portal></Dialog.Root><Spot className="fixed right-6 bottom-6 size-24" onPress={() => { window.hit = '圆盘'; }} /></main>;
}
const home = page('/', { view: Home }), list = page('/list', { view: List, up: home }), item = page('/list/:id', { view: Item, card: Card, up: list }), late = page('/late', { view: Late }), long = page('/long', { view: Long }), barelist = page('/bare', { view: BareList }), bare = page('/bare/:id', { view: Bare, card: Card, up: barelist }), drift = page('/drift', { view: Drift }), search = page('/search', { view: Search, card: SearchCard }), hub = page('/hub', { view: Hub }), modal = page('/modal', { view: Modal }), rx = page('/rx', { view: Rx });
function Bar() { if (has('phase')) usePhase(); return <nav className="absolute inset-x-0 top-0 flex h-14 items-center gap-8 border-b bg-card px-6"><a href={list.url()}>列表</a><a href={hub.url()}>入口</a></nav>; }
function Root() { const [ids, set] = useState(Object.keys(items)); return <Ctx value={{ ids, drop: id => set(l => l.filter(x => x !== id)) }}><Stage pages={[home, list, item, late, long, barelist, bare, drift, search, hub, modal, rx]} anchor={<div className="size-40 rounded-full bg-primary" />} fixed={<Bar />} /></Ctx>; }
createRoot(document.getElementById('root')).render(<Root />);
