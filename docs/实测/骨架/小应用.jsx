// 示例应用：一个播放器，包含三种切换方式，没有手写任何坐标和动画。
//   首页 → 菜单 → 歌单：anchor；歌单和歌曲页里的卡片：card；顶栏的“关于”：none
import { createContext, Fragment, lazy, StrictMode, use, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { Car, Heart, Trash2, Info, ListMusic, LogOut, Moon, Mountain, Pause, Play, Shuffle, Sun, Umbrella, Waves, Wind, Zap } from 'lucide-react';
import { back, Door, go, Landing, page, Spot, Stage, useBeat, useOpen } from 'kineko';

const cn = (...a) => twMerge(clsx(a)), App = createContext(null), Tempo = createContext(null);
document.documentElement.classList.toggle('dark', matchMedia('(prefers-color-scheme: dark)').matches);

// ?wait=600 让页面延迟指定毫秒加载，用来测试内容晚到
const wait = +(new URLSearchParams(location.search).get('wait') ?? 0), later = C => (wait ? lazy(() => new Promise(r => setTimeout(r, wait, { default: C }))) : C);
const songs = {
  night: { name: '夜车', note: '一首慢慢开的歌', Icon: Car, tint: 'bg-emerald-200 text-emerald-900', bpm: 96 },
  moon: { name: '纸月亮', note: '副歌很好记', Icon: Moon, tint: 'bg-violet-200 text-violet-900', bpm: 120 },
  tide: { name: '退潮', note: '适合收工以后听', Icon: Waves, tint: 'bg-sky-200 text-sky-900', bpm: 84 },
  south: { name: '南风', note: '第一句就进副歌', Icon: Wind, tint: 'bg-orange-200 text-orange-900', bpm: 132 },
  hill: { name: '半山', note: '走到一半下起了雨', Icon: Mountain, tint: 'bg-lime-200 text-lime-900', bpm: 104 },
  noon: { name: '正午', note: '晒得睁不开眼', Icon: Sun, tint: 'bg-amber-200 text-amber-900', bpm: 140 },
  rain: { name: '忘了带伞', note: '跑到屋檐底下写的', Icon: Umbrella, tint: 'bg-cyan-200 text-cyan-900', bpm: 110 },
  spark: { name: '静电', note: '吵一点，适合赶路', Icon: Zap, tint: 'bg-rose-200 text-rose-900', bpm: 160 },
}, ids = Object.keys(songs);

// ---------- 卡片 ----------
function Like({ id }) { const { liked, like } = use(App), on = liked.has(id); return <button aria-label="喜欢" className={cn('rounded-full p-2 transition-colors hover:bg-muted', on && 'text-rose-500')} onClick={() => like(id)}><Heart className={cn('size-5', on && 'fill-current')} /></button>; }
function SongCard({ id }) {
  const { name, note, Icon, tint } = songs[id], open = useOpen();
  return <>
    <div data-part="cover" className={cn('grid shrink-0 place-items-center', open ? 'size-28 rounded-3xl md:size-40' : 'size-14 rounded-xl', tint)}><Icon className="size-1/2" /></div>
    <div className="min-w-0 flex-1">
      <h3 data-part="name" className={cn('truncate font-semibold', open ? 'text-4xl md:text-6xl' : 'text-base')}>{name}</h3>
      <p data-part="note" className={cn('truncate text-muted-foreground', open ? 'mt-3 text-lg' : 'text-sm')}>{note}</p>
    </div>
    <div data-part="like"><Like id={id} /></div>
  </>;
}
const cardLook = 'flex items-center gap-4 rounded-2xl border bg-card p-3 shadow-sm transition-colors hover:bg-accent';

// ---------- 页面 ----------
const Intro = () => <main className="grid min-h-full place-items-center bg-background"><div className="flex flex-col items-center gap-10"><Spot className="size-64" onPress={() => go(menu, {}, { lead: 'anchor' })} /><p className="text-muted-foreground">点圆盘开始</p></div></main>;
const intro = page('/', { view: Intro });

const Item = ({ Icon, children, sub }) => <><Icon className="size-6 text-primary" /><div><p className="text-lg font-semibold">{children}</p><p className="text-sm text-muted-foreground">{sub}</p></div></>, item = 'flex w-80 max-w-full items-center gap-4 rounded-2xl border bg-card px-5 py-4 text-left shadow-sm transition-colors hover:bg-accent';
function Menu() {
  return <main className="grid min-h-full items-center gap-10 bg-background p-8 pt-20 md:grid-cols-[1fr_1.2fr] md:p-16">
    <Spot className="size-40 justify-self-center md:size-56 md:justify-self-end" onPress={() => go(list, {}, { lead: 'anchor' })} />
    <div className="flex flex-col gap-4">
      <Door to={list} lead="anchor" className={item} data-testid="to-list"><Item Icon={ListMusic} sub="圆盘带路">听歌</Item></Door>
      <button className={item} onClick={() => go(song, { id: ids[Math.floor(Math.random() * ids.length)] })}><Item Icon={Shuffle} sub="没人带">随便来一首</Item></button>
      <Door to={about} lead="none" className={item} data-testid="to-about"><Item Icon={Info} sub="没人带">关于</Item></Door>
      <button className={item} onClick={back}><Item Icon={LogOut} sub="圆盘带回去">回开场</Item></button>
    </div>
  </main>;
}
const menu = page('/menu', { view: Menu, up: intro, lock: 'none' });

function List() {
  const { playing, play, kept } = use(App);
  return <main className="min-h-full bg-background p-6 pt-20 md:p-12 md:pt-24"><div className="mx-auto max-w-5xl"><h1 className="text-3xl font-bold">歌单</h1><p className="mt-2 text-muted-foreground">点一张，它自己长成整页</p>
    <section className="mt-8 grid gap-4 sm:grid-cols-2">{kept.map(id => <Door key={id} to={song} params={{ id }} className={cardLook} data-testid={id} />)}</section></div>
    <Spot className="fixed right-10 bottom-10 size-24" onPress={() => play(playing ? null : ids[0])} /></main>;
}
const list = page('/songs', { view: later(List), up: menu });

function Song({ id }) {
  const { playing, play, kept, toss } = use(App), { bpm } = songs[id], on = playing === id, i = ids.indexOf(id), next = [ids[(i + 1) % ids.length], ids[(i + ids.length - 1) % ids.length]];
  return <main className="min-h-full bg-background p-6 pt-20 md:p-12 md:pt-24"><div className="mx-auto max-w-4xl">
    <Landing className="flex items-center gap-6 md:gap-10" />
    <div className="mt-8 flex items-center gap-4"><button className="flex items-center gap-2 rounded-full bg-primary px-6 py-3 font-medium text-background" onClick={() => play(on ? null : id)}>{on ? <Pause className="size-4" /> : <Play className="size-4" />}{on ? '停' : '放'}</button><span className="text-muted-foreground tabular-nums">{bpm} BPM</span><button aria-label="从歌单里删掉" className="ml-auto rounded-full p-3 text-muted-foreground hover:bg-muted disabled:opacity-30" disabled={!kept.includes(id)} onClick={() => toss(id)}><Trash2 className="size-5" /></button><button className="rounded-full border px-5 py-2.5 hover:bg-accent" onClick={back}>返回</button></div>
    <label className="mt-8 block"><span className="text-sm text-muted-foreground">写点什么</span><input className="mt-2 block w-full rounded-xl border bg-card px-4 py-3" placeholder="这首让我想起……" /></label>
    <ol className="mt-8 divide-y">{['前奏', '主歌', '副歌', '间奏', '尾声'].map((t, k) => <li key={t} className="flex justify-between py-3"><span>{t}</span><span className="text-muted-foreground tabular-nums">{k}:{k}2</span></li>)}</ol>
    <h2 className="mt-10 text-sm text-muted-foreground">接着听</h2><section className="mt-3 grid gap-4 pb-32 sm:grid-cols-2">{next.map(k => <Door key={k} to={song} params={{ id: k }} className={cardLook} data-testid={`next-${k}`} />)}</section></div>
    <Spot className="fixed right-10 bottom-10 size-24" onPress={() => play(on ? null : id)} /></main>;
}
const song = page('/songs/:id', { view: later(Song), card: SongCard, up: list });

const About = () => <main className="min-h-full bg-background p-6 pt-20 md:p-12 md:pt-24"><article className="mx-auto max-w-2xl"><h1 className="text-3xl font-bold">关于</h1><p className="mt-4 leading-7">这一页没有谁带你过来，所以整页一起换。这一页也没给圆盘留空位，它就先不在。</p><button className="mt-8 rounded-full border px-5 py-2.5 hover:bg-accent" onClick={back}>返回</button></article></main>;
const about = page('/about', { view: later(About), up: menu });

// ---------- 主视觉和顶栏 ----------
function Disc() {
  const { bpm, setBpm } = use(Tempo), { playing } = use(App), ring = useRef(null), face = useRef(null); useBeat(ring, [{ scale: 1, opacity: .45 }, { scale: 1.22, opacity: 0 }]); useBeat(face, [{ scale: .97 }, { scale: 1.02, offset: .12 }, { scale: .97 }]);
  return <div className="relative grid size-64 cursor-pointer place-items-center rounded-full select-none" id="disc"><i ref={ring} className="absolute inset-0 rounded-full bg-primary" />
    <div ref={face} className="absolute inset-0 grid place-items-center rounded-full border-[10px] border-white bg-primary text-white shadow-xl"><div className="text-center"><p className="text-6xl font-bold tabular-nums" id="bpm">{bpm}</p><p className="mt-1 text-lg opacity-80">{playing ? songs[playing].name : 'BPM'}</p><div className="mt-3 flex justify-center gap-3"><button aria-label="慢一点" className="grid size-10 place-items-center rounded-full bg-white/20 text-2xl hover:bg-white/35" onClick={() => setBpm(b => Math.max(40, b - 10))}>−</button><button aria-label="快一点" className="grid size-10 place-items-center rounded-full bg-white/20 text-2xl hover:bg-white/35" onClick={() => setBpm(b => Math.min(240, b + 10))}>+</button></div></div></div></div>;
}
const TopBar = () => <header className="absolute inset-x-0 top-0 flex h-14 items-center gap-6 border-b bg-background/80 px-6 backdrop-blur"><a href={menu.url()} className="font-bold">骨架</a><a href={list.url()} className="text-sm text-muted-foreground hover:text-foreground">歌单</a><a href={about.url()} className="text-sm text-muted-foreground hover:text-foreground">关于</a></header>;

// 数据由应用保存
function Root() {
  const [bpm, setBpm] = useState(120), [playing, setPlaying] = useState(null), [liked, setLiked] = useState(() => new Set()), [kept, setKept] = useState(ids), toss = id => setKept(l => l.filter(k => k !== id));
  const play = id => { setPlaying(id); if (id) setBpm(songs[id].bpm); }, like = id => setLiked(l => { const n = new Set(l); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const app = useMemo(() => ({ playing, play, liked, like, kept, toss }), [playing, liked, kept]), tempo = useMemo(() => ({ bpm, setBpm }), [bpm]);
  return <App value={app}><Tempo value={tempo}><Stage pages={[intro, menu, list, song, about]} anchor={<Disc />} fixed={<TopBar />} beat={bpm} base={globalThis.BASE ?? ''} /></Tempo></App>;
}
const Shell = process.env.NODE_ENV === 'production' ? Fragment : StrictMode;
createRoot(document.getElementById('root')).render(<Shell><Root /></Shell>);
