// 拿来比开销的应用：一页 n 张卡片，一页详情。照平常写，不为谁优化。'kineko' 指到谁，打包时换。
// ?n=200 是几张卡片。两种样子有三种写法：不写是零件自己跟（className 写成函数），?hook 是整张卡片用 Hook，?css 是只用 CSS（看 data-state）。
// 下面两个只给"关键帧"用，平常量开销都不带。?busy=300 是一页搭出来、或者收着又露出来，就在 useEffect 里空转 300 毫秒，像图表和数据一起开始算；再加 &late 是拖到画出来之前那一刻才忙。
// 途中也能改：busy.ms、busy.late。
// ?probe 是给 4 号卡片和详情页换一个特别的底色，录屏时好认出窗口的边。
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { Heart, Moon, Share2 } from 'lucide-react';
import { Door, page, PageFace, Part, Stage, useOpen } from 'kineko';

const cn = (...a) => twMerge(clsx(a)), q = new URLSearchParams(location.search), n = +(q.get('n') ?? 24), busy = window.busy = { ms: +(q.get('busy') ?? 0), late: q.has('late') };
const spin = () => { const t = performance.now(); while (performance.now() - t < busy.ms); }, useBusy = q.has('busy') ? () => useEffect(() => { busy.late ? requestAnimationFrame(spin) : spin(); }, []) : () => {};
if (q.has('probe')) document.head.append(Object.assign(document.createElement('style'), { textContent: '[data-testid=t4],article{background:#f0f!important}' }));
const Like = () => { const [on, set] = useState(false); return <button aria-label="喜欢" className={cn('rounded p-1', on && 'text-rose-500')} onClick={() => set(!on)}><Heart className="size-5" /></button>; };
function ByHook({ id }) {
  const open = useOpen();
  return <>
    <Part name="cover" className={cn('grid shrink-0 place-items-center rounded-xl bg-violet-200', open ? 'size-36' : 'size-12')}><Moon className="size-1/2" /></Part>
    <div className="min-w-0 flex-1"><Part name="title" className={cn('truncate font-medium', open ? 'text-5xl' : 'text-base')}>第 {id} 首</Part><Part name="note" className={cn('truncate text-muted-foreground', open ? 'text-lg' : 'text-sm')}>一句简介</Part></div>
    <Part name="actions" className="flex items-center gap-2"><Like /><Share2 className="size-5" /></Part>
  </>;
}
const ByCss = ({ id }) => <>
  <Part name="cover" className="grid size-12 shrink-0 place-items-center rounded-xl bg-violet-200 in-data-[state=open]:size-36"><Moon className="size-1/2" /></Part>
  <div className="min-w-0 flex-1"><Part name="title" className="truncate text-base font-medium in-data-[state=open]:text-5xl">第 {id} 首</Part><Part name="note" className="truncate text-sm text-muted-foreground in-data-[state=open]:text-lg">一句简介</Part></div>
  <Part name="actions" className="flex items-center gap-2"><Like /><Share2 className="size-5" /></Part>
</>;
const ByPart = ({ id }) => <>
  <Part name="cover" className={open => cn('grid shrink-0 place-items-center rounded-xl bg-violet-200', open ? 'size-36' : 'size-12')}><Moon className="size-1/2" /></Part>
  <div className="min-w-0 flex-1"><Part name="title" className={open => cn('truncate font-medium', open ? 'text-5xl' : 'text-base')}>第 {id} 首</Part><Part name="note" className={open => cn('truncate text-muted-foreground', open ? 'text-lg' : 'text-sm')}>一句简介</Part></div>
  <Part name="actions" className="flex items-center gap-2"><Like /><Share2 className="size-5" /></Part>
</>;
const Row = ({ i }) => <li className="flex justify-between py-3"><span>第 {i} 段</span><span className="text-muted-foreground">0:{i + 10}</span></li>;
const track = page('/tracks/:id', { Face: q.has('css') ? ByCss : q.has('hook') ? ByHook : ByPart, View: () => { useBusy(); return <article className="min-h-full bg-background p-12 pt-20"><PageFace className="flex items-center gap-10" /><a id="back" href="/" className="mt-6 inline-block underline">回列表</a><ol className="mt-10 max-w-xl divide-y">{Array.from({ length: 40 }, (_, i) => <Row key={i} i={i} />)}</ol></article>; } });
const ids = Array.from({ length: n }, (_, i) => String(i));
function Home() {
  const [tick, set] = useState(0); window.tick = () => set(t => t + 1); useBusy();
  return <main className="min-h-full bg-background p-10 pt-16"><p id="tick">更新了 {tick} 次</p><section className="grid grid-cols-3 gap-4">{ids.map(id => <Door key={id} to={track} params={{ id }} data-testid={`t${id}`} className="flex items-center gap-4 rounded-2xl border bg-card p-3 shadow-sm" />)}</section></main>;
}
const TopBar = () => <header className="absolute inset-x-0 top-0 z-[999] flex h-12 items-center border-b bg-background px-4">顶栏</header>;
const home = page('/', { View: Home }), App = () => <Stage pages={[home, track]} always={<TopBar />} className="bg-background text-foreground" />;
createRoot(document.getElementById('root')).render(<App />);
