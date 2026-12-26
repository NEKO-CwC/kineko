// 专门试"半路上内容变了"的小应用。照平常写 React 的样子写，变化都从应用自己的状态来：globalThis.ctl 里那几个开关
import { createContext, useContext, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { back, Door, go, Landing, page, Spot, Stage, useOpen } from 'kineko';
document.documentElement.classList.add('dark');
const App = createContext(null), all = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], tint = { a: 'bg-emerald-300', b: 'bg-violet-300', c: 'bg-sky-300', d: 'bg-orange-300', e: 'bg-lime-300', f: 'bg-amber-300', g: 'bg-cyan-300', h: 'bg-rose-300' };
const Cover = ({ id, open }) => <div data-part="cover" className={`${tint[id]} shrink-0 ${open ? 'size-40 rounded-3xl' : 'size-14 rounded-xl'}`} />;
function Card({ id }) {
  const open = useOpen(), { likes, like, mode } = useContext(App), framed = mode === '卡片外框';
  if (mode === '大图') return <><div data-part="cover" className={`${tint[id]} w-full ${open ? 'h-72' : 'h-20'}`} /><h3 data-part="name" className={open ? 'p-10 text-6xl font-semibold' : 'p-3 text-base font-semibold'}>第 {id} 首</h3></>;
  return <>{!framed ? <Cover id={id} open={open} /> : <div className={`rounded-3xl border bg-muted ${open ? 'p-6' : 'p-2'}`}><Cover id={id} open={open} /></div>}<div className="min-w-0 flex-1"><h3 data-part="name" className={`truncate font-semibold ${open ? 'text-6xl' : 'text-base'}`}>第 {id} 首</h3><p data-part="note" className={`truncate text-muted-foreground ${open ? 'mt-3 text-lg' : 'text-sm'}`}>一句说明</p></div><span className="text-sm text-muted-foreground" data-loose="">没起名的</span><div data-part="like"><button aria-label="喜欢" className="rounded-full p-2" onClick={() => like(id)}>{likes.has(id) ? '♥' : '♡'}</button></div></>;
}
const look = 'flex items-center gap-4 rounded-2xl border bg-card p-3';
function List() {
  const { ids, ver, banner, tall, cols, mode } = useContext(App);
  return <main className="min-h-full bg-background p-12 pt-24"><div className="mx-auto max-w-5xl"><h1 className="text-3xl font-bold">清单</h1>{banner && <p className="mt-4 rounded-xl bg-muted p-6" data-banner="">上面多出来一条通知</p>}
    <section key={ver} className={cols === 1 ? 'mt-8 grid grid-cols-1 gap-4' : 'mt-8 grid grid-cols-2 gap-4'}>{ids.map(id => <Door key={id} to={one} params={{ id }} className={mode === '大图' ? 'flex flex-col overflow-hidden rounded-3xl border bg-card' : look} data-testid={id} />)}</section><div style={{ height: tall ? 1600 : 0 }} /></div><Spot className="fixed right-10 bottom-10 size-24" /></main>;
}
const Body = () => <><div className="mt-8 flex gap-4" data-testid="row"><button className="rounded-full bg-primary px-6 py-3 text-background">放</button><button className="ml-auto rounded-full border px-5 py-2.5" onClick={back}>返回</button></div><ol className="mt-8 divide-y" data-testid="real">{['前奏', '主歌', '副歌', '间奏', '尾声'].map((t, k) => <li key={t} className="flex justify-between py-3"><span>{t}</span><span>{k}:{k}2</span></li>)}</ol></>;
const Bone = () => <div className="mt-8 h-60 rounded-xl bg-muted" data-testid="bone" />;
function One({ id }) {
  const { mode, ready } = useContext(App), land = <Landing className="flex items-center gap-10" />, box = 'min-h-full bg-background p-12 pt-24', spot = <Spot className="fixed right-10 bottom-10 size-24" />;
  // 平常应用的几种写法：正文晚到；落点晚到；到了以后换了一套排版，落点也跟着换了一个；圆盘的空位晚到
  if (mode === '正文晚到') return <main className={box}><div className="mx-auto max-w-4xl">{land}{ready ? <Body /> : <Bone />}</div>{spot}</main>;
  if (mode === '落点晚到') return ready ? <main className={box}><div className="mx-auto max-w-4xl">{land}<Body /></div>{spot}</main> : <section className={box}><Bone />{spot}</section>;
  if (mode === '落点换了') return ready ? <main className={box}><div className="mx-auto max-w-4xl"><header>{land}</header><Body /></div>{spot}</main> : <section className={box}><div className="mx-auto max-w-4xl">{land}<Bone /></div>{spot}</section>;
  if (mode === '空位晚到') return <main className={box}><div className="mx-auto max-w-4xl">{land}<Body /></div>{ready && spot}</main>;
  if (mode === '大图') return <main className="min-h-full bg-background"><Landing className="flex flex-col" /><div className="mx-auto max-w-4xl"><Body /></div>{spot}</main>;
  if (mode === '长页') return <main className="min-h-full p-12 pt-24" style={{ background: 'rgb(180, 40, 40)' }}><div className="mx-auto max-w-4xl">{land}<Body /><div style={{ height: 1500 }} /></div>{spot}</main>;
  if (mode === '外框会裁') return <main className={box}><div className="mx-auto max-w-4xl"><section className="overflow-hidden rounded-3xl border bg-muted p-8" data-testid="panel">{land}</section><Body /></div>{spot}</main>;
  if (mode === '外框') return <main className={box}><div className="mx-auto max-w-4xl"><section key={ready ? 1 : 0} className="rounded-3xl border bg-muted p-8 transition-colors duration-500" data-testid="panel">{land}</section><Body /></div>{spot}</main>;
  if (mode === '多一块') return <main className={box}><div className="mx-auto max-w-4xl">{land}<Body />{ready && <p className="mt-8 rounded-xl bg-muted p-6" data-testid="more">后来才有的一块</p>}</div>{spot}</main>;
  return <main className={box}><div className="mx-auto max-w-4xl">{land}<Body /></div>{spot}</main>;
}
const Home = () => <main className="grid min-h-full place-items-center bg-background"><Spot className="size-64" onPress={() => go(list, {}, { lead: 'anchor' })} /></main>;
const home = page('/', { view: Home }), list = page('/list', { view: List, up: home }), one = page('/list/:id', { view: One, card: Card, up: list });
function Root() {
  const [ids, setIds] = useState(all), [ver, setVer] = useState(0), [banner, setBanner] = useState(false), [ready, setReady] = useState(false), [likes, setLikes] = useState(() => new Set()), [mode, setMode] = useState(new URLSearchParams(location.search).get('mode')), [tall, setTall] = useState(false), [cols, setCols] = useState(2);
  globalThis.ctl = { setIds, setVer, setBanner, setReady, setMode, setTall, setCols };
  return <App value={{ ids, ver, banner, ready, mode, tall, cols, likes, like: id => setLikes(l => { const n = new Set(l); n.has(id) ? n.delete(id) : n.add(id); return n; }) }}><Stage pages={[home, list, one]} anchor={<div className="size-64 rounded-full border-[10px] border-white bg-primary" id="disc" />} /></App>;
}
createRoot(document.getElementById('root')).render(<Root />);
