// 拿舞台的 React 原型搭一个应用，照平常写 React 的样子写：Tailwind 类名、cn、cva、Radix、Hook、flex、grid。
// 一个位置都不写。六种卡片故意长得完全不一样，看库是不是只认得一种排版。
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Switch, Tabs } from 'radix-ui';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { cva } from 'class-variance-authority';
import { Car, Heart, Moon, Share2, Star, Waves, Wind } from 'lucide-react';
import { Anchor, Door, page, PageFace, Part, Spot, Stage, useOpen } from 'kineko';

const cn = (...a) => twMerge(clsx(a));
const q = new URLSearchParams(location.search);

// ---------- 一、一行：图标、两行字、右边两个按钮 ----------
const tracks = { a: ['夜车', '一首慢慢开的歌', Car, 'bg-emerald-200 text-emerald-900'], b: ['纸月亮', '副歌很好记', Moon, 'bg-violet-200 text-violet-900'], c: ['退潮', '适合收工以后听', Waves, 'bg-sky-200 text-sky-900'], d: ['南风', '第一句就进副歌', Wind, 'bg-orange-200 text-orange-900'] };
const cover = cva('grid shrink-0 place-items-center', { variants: { open: { true: 'size-24 rounded-3xl md:size-36', false: 'size-12 rounded-xl' } } });
function Like() { const [on, set] = useState(false); return <button aria-label="喜欢" className={cn('rounded p-1 transition-colors hover:bg-muted', on && 'text-rose-500')} onClick={() => set(!on)}><Heart className="size-5" /></button>; }
function TrackFace({ id }) {
  const open = useOpen(), [title, note, Icon, tint] = tracks[id];
  return <>
    <Part name="cover" className={cn(cover({ open }), tint)}><Icon className={open ? 'size-1/2' : 'size-6'} /></Part>
    <div className="min-w-0 flex-1">
      <Part name="title" className={cn('truncate font-medium transition-all duration-300 group-hover:text-primary', open ? 'text-3xl md:text-5xl' : 'text-base')}>{title}</Part>
      <Part name="note" className={cn('truncate text-muted-foreground', open ? 'mt-2 text-lg' : 'text-sm')}>{note}</Part>
    </div>
    <Part name="actions" className="flex items-center gap-2"><Like /><Share2 className="size-5" /></Part>
  </>;
}
const track = page('/tracks/:id', {
  Face: TrackFace,
  View: ({ id }) => <article className="min-h-full bg-background p-6 pt-20 md:p-12 md:pt-24"><PageFace className="flex items-center gap-6 md:gap-10" /><ol className="mt-10 max-w-xl divide-y">{['前奏', '主歌', '副歌', '尾声'].map((t, i) => <li key={t} className="flex justify-between py-3"><span>{t}</span><span className="tabular-nums text-muted-foreground">{i}:{i}2</span></li>)}</ol>
    <section className="mt-10 grid max-w-xl gap-3 sm:grid-cols-2"><h2 className="col-span-full text-sm text-muted-foreground">接着听</h2>{Object.keys(tracks).filter(k => k !== id).slice(0, 2).map(k => <Door key={k} to={track} params={{ id: k }} data-testid={`next-${k}`} className={cn(card, 'flex items-center gap-3 p-2')} />)}</section><Spot className="fixed right-8 bottom-8 size-24" /></article>,
});

// ---------- 二、图在上面，字在下面；打开以后左右两栏 ----------
const picture = c => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="${c[0]}"/><stop offset="1" stop-color="${c[1]}"/></linearGradient></defs><rect width="800" height="600" fill="url(#g)"/><circle cx="400" cy="300" r="140" fill="#fff" opacity=".85"/><circle cx="400" cy="300" r="60" fill="${c[1]}"/></svg>`)}`;
const goods = { lamp: ['台灯', '¥ 328', ['#fbbf24', '#b45309']], chair: ['一把坐了很久也不累的椅子', '¥ 1,280', ['#34d399', '#065f46']] };
const item = page('/goods/:id', {
  Face: ({ id }) => { const [name, price, tint] = goods[id]; return <>
    <Part name="photo" asChild><img alt="" src={picture(tint)} className="aspect-[4/3] w-full object-cover in-data-[state=open]:rounded-2xl" /></Part>
    <div className="p-4 in-data-[state=open]:p-0">
      <Part name="name" as="h3" className="line-clamp-2 text-sm font-semibold in-data-[state=open]:text-4xl in-data-[state=open]:leading-tight">{name}</Part>
      <Part name="price" as="span" className="mt-1 text-sm text-muted-foreground in-data-[state=open]:mt-4 in-data-[state=open]:text-2xl">{price}</Part>
      <p className="mt-6 hidden max-w-prose leading-7 in-data-[state=open]:block">只在打开以后才有的一段说明。放两行字在这里，看它是不是等窗口装得下了才出来，有没有被边切掉。</p>
    </div>
  </>; },
  View: () => <main className="min-h-full bg-background p-6 pt-20 md:p-16 md:pt-24"><PageFace className="grid gap-8 md:grid-cols-2 md:gap-14" /><Spot className="fixed right-8 bottom-8 size-24" /></main>,
});

// ---------- 三、只有字，小的样子折三行，大的样子居中 ----------
const post = page('/posts/:id', {
  Face: () => <div className="in-data-[state=open]:mx-auto in-data-[state=open]:max-w-3xl in-data-[state=open]:text-center">
    <Part name="kicker" className="text-xs tracking-widest text-primary uppercase in-data-[state=open]:text-sm">Notes</Part>
    <Part name="headline" as="h2" className="mt-1 font-serif text-lg leading-snug in-data-[state=open]:mt-4 in-data-[state=open]:text-5xl in-data-[state=open]:leading-tight">When a page is a place, you never really leave the one you were on</Part>
  </div>,
  View: () => <main className="min-h-full bg-card p-8 pt-24"><PageFace /><div className="mx-auto mt-10 max-w-2xl space-y-4 leading-7">{[1, 2, 3, 4, 5, 6, 7, 8].map(i => <p key={i}>第 {i} 段。这里是一段普通的正文，长度足够让页面能往下滚，好看滚下去以后再返回是什么样子。这里是一段普通的正文，长度足够让页面能往下滚。</p>)}</div></main>,
});

// ---------- 四、圆头像居中，打开以后靠左；里面有 Radix 的开关和页签 ----------
const person = page('/people/:id', {
  between: { avatar: [0, .75] },
  Face: () => { const open = useOpen(); return <div className={cn('flex flex-col items-center gap-3', open && 'items-start gap-6')}>
    <Part name="avatar" className={cn('grid place-items-center rounded-full bg-gradient-to-br from-pink-300 to-indigo-400 font-semibold text-white', open ? 'size-40 text-6xl' : 'size-16 text-2xl')}>林</Part>
    <Part name="who" className={cn('text-center font-medium', open && 'text-left text-3xl')}>林</Part>
    <div className="flex items-center gap-2 text-sm"><Switch.Root aria-label="关注" className="h-5 w-9 rounded-full bg-muted-foreground/40 p-0.5 transition-colors data-[state=checked]:bg-primary"><Switch.Thumb className="block size-4 rounded-full bg-white transition-transform data-[state=checked]:translate-x-4" /></Switch.Root>关注</div>
  </div>; },
  View: () => <main className="min-h-full bg-background p-6 pt-20 md:p-12 md:pt-24"><PageFace /><Tabs.Root defaultValue="one" className="mt-10"><Tabs.List className="flex gap-4 border-b">{['one', 'two'].map(v => <Tabs.Trigger key={v} value={v} className="border-b-2 border-transparent pb-2 data-[state=active]:border-primary">{v === 'one' ? '动态' : '收藏'}</Tabs.Trigger>)}</Tabs.List><Tabs.Content value="one" className="py-6">还没有动态。</Tabs.Content><Tabs.Content value="two" className="py-6">还没有收藏。</Tabs.Content></Tabs.Root><Spot className="absolute right-8 bottom-8 size-24" /></main>,
});

// ---------- 五、什么名字都没起；从右往左写的语言 ----------
const plain = page('/plain/:id', { Face: () => <div className="flex h-full items-center justify-between"><span>什么都没标的卡片</span><Star className="size-4" /></div>, View: () => <main className="min-h-full bg-background p-12 pt-24"><h1 className="text-4xl">没标名字的页面</h1><p className="mt-4">整块淡过来就行。</p></main> });
const arabic = page('/rtl/:id', {
  Face: () => <div dir="rtl" className="flex items-center gap-3 in-data-[state=open]:gap-8"><Part name="mark" className="size-10 rounded-lg bg-amber-300 in-data-[state=open]:size-28" /><Part name="line" className="text-base in-data-[state=open]:text-5xl">موسيقى هادئة</Part></div>,
  View: () => <main className="min-h-full bg-background p-12 pt-24"><PageFace /></main>,
});

// ---------- 列表页 ----------
const card = 'group rounded-2xl border bg-card text-card-foreground shadow-sm transition hover:bg-accent';
const Home = () => <main className="min-h-full space-y-8 bg-background p-6 pt-20 md:p-10 md:pt-20">
  <section className="grid gap-4 sm:grid-cols-2">{Object.keys(tracks).map(id => <Door key={id} to={track} params={{ id }} data-testid={`track-${id}`} className={cn(card, 'flex items-center gap-4 p-3')} />)}</section>
  <section className="grid grid-cols-2 gap-4 md:grid-cols-4">
    {Object.keys(goods).map(id => <Door key={id} to={item} params={{ id }} data-testid={`goods-${id}`} className={cn(card, 'overflow-hidden rounded-xl')} />)}
    <Door to={post} params={{ id: '1' }} data-testid="post" className={cn(card, 'rounded-none border-0 bg-transparent p-2 shadow-none')} />
    <Door to={person} params={{ id: 'lin' }} data-testid="person" className={cn(card, 'p-5 hover:scale-[1.03]')} />
    <Door to={plain} params={{ id: '1' }} data-testid="plain" className={cn(card, 'h-14 rounded-full border-2 border-dashed px-6')} />
    <Door to={arabic} params={{ id: '1' }} data-testid="rtl" className={cn(card, 'rounded-tl-3xl rounded-br-3xl rounded-tr-none rounded-bl-none p-4')} />
  </section>
  <div className="h-96" />
  <Spot className="absolute right-10 bottom-10 size-32" />
</main>;

const home = page('/', { View: Home });
const Disc = () => { const [n, set] = useState(0); return <button id="disc" className="size-32 rounded-full border-8 border-violet-300 bg-violet-700 text-2xl text-white" onClick={() => set(n + 1)}>{n}</button>; };
const TopBar = () => <header className="absolute inset-x-0 top-0 z-[999] flex h-12 items-center gap-2 border-b bg-background/80 px-4 backdrop-blur"><Star className="size-4" />顶栏</header>;
const App = () => <Stage base={import.meta.env.BASE_URL.replace(/\/$/, '')} pages={[home, track, item, post, person, plain, arabic]} always={<><TopBar /><Anchor><Disc /></Anchor></>} className="bg-background text-foreground" />;
createRoot(document.getElementById('root')).render(q.has('strict') ? <StrictMode><App /></StrictMode> : <App />);
