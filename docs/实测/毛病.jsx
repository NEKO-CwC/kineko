// 审查查出来的毛病，一条一个小应用。照平常写 React 的样子写，不为库迁就：该用 Hook 就用 Hook，该连全局状态就连。
// ?case=名字 选哪一条，?strict 是最外面包一层 StrictMode。点进去以后网址里就没有这两样了，万一整页重新加载，用上一次的。
// window.测 是留给检查用的：平常放在按钮上的那几件事，和组件自己记下的数。
import { createContext, lazy, StrictMode, Suspense, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { Moon } from 'lucide-react';
import { Anchor, Door, page, PageFace, Part, Spot, Stage, useOpen } from 'kineko';

if (new URLSearchParams(location.search).has('case')) sessionStorage.setItem('q', location.search);
const q = new URLSearchParams(sessionStorage.getItem('q')), 测 = (window.测 = {});

// 最普通的全局状态，和 zustand 一类的写法一样：谁用谁订阅
function store(value) {
  const subs = new Set(), sub = f => { subs.add(f); return () => subs.delete(f); }, get = () => value;
  return { get, set(next) { value = typeof next === 'function' ? next(value) : next; for (const f of [...subs]) f(); }, use: () => useSyncExternalStore(sub, get) };
}

const cn = (...a) => a.filter(Boolean).join(' '), range = n => Array.from({ length: n }, (_, i) => String(i + 1));
const stage = 'bg-background text-foreground', card = 'flex items-center gap-4 rounded-2xl border bg-card p-3 shadow-sm';
const List = ({ children, more }) => <main data-testid="list" className="min-h-full bg-background p-10 pt-16"><section className="grid grid-cols-3 gap-4">{children}</section>{more}</main>;
const Detail = ({ children }) => <article data-testid="detail" className="min-h-full bg-background p-12 pt-20"><PageFace className="flex items-center gap-10" />{children}</article>;
const Body = ({ id }) => <><p data-testid="body" className="mt-8">第 {id} 首的正文。</p><a data-testid="home" href="/" className="mt-4 inline-block underline">回列表</a></>;
function Song({ id, children }) {
  const open = useOpen();
  return <>
    <Part name="cover" className={cn('grid shrink-0 place-items-center rounded-xl bg-violet-200', open ? 'size-36' : 'size-12')}><Moon className="size-1/2" /></Part>
    <Part name="title" className={cn('min-w-0 flex-1 truncate font-medium', open ? 'text-5xl' : 'text-base')}>第 {id} 首</Part>
    {children}
  </>;
}
// 卡片上能写字的备注
const Note = () => { const [note, set] = useState(''); return <input aria-label="备注" value={note} onChange={e => set(e.target.value)} className="w-24 rounded border bg-background px-2" />; };
const Disc = () => <div className="size-24 rounded-full border-8 border-violet-300 bg-violet-700" />;

const 场景 = {
  // 一、40 张卡片都连着同一个全局的数，各自还有一个定时器。点开一张，收着的那些该停
  收着的卡片停没停() {
    const sec = store(0); Object.assign(测, { 渲染: [], 定时器: new Set(), 过一秒: () => sec.set(n => n + 1) });
    function Face({ id }) {
      const now = sec.use(); 测.渲染.push(id);
      useEffect(() => { const beat = { id, n: 0 }, t = setInterval(() => { beat.n++; }, 100); 测.定时器.add(beat); return () => { clearInterval(t); 测.定时器.delete(beat); }; }, [id]);
      return <Song id={id}><span data-testid="sec" className="tabular-nums">{now}</span></Song>;
    }
    const song = page('/songs/:id', { Face, View: ({ id }) => <Detail><Body id={id} /></Detail> });
    const home = page('/', { View: () => <List>{range(40).map(id => <Door key={id} to={song} params={{ id }} data-testid={`song-${id}`} className={card} />)}</List> });
    return () => <Stage pages={[home, song]} className={stage} />;
  },

  // 二、"正在播放"那张卡片，放到哪首就是哪首；或者一列歌拿序号当 key，排了一次序。
  // "正在放哪首"有两种常见的放法：不写是全局状态，?by=context 是放在最外层组件里往下传
  门的参数变了() {
    const Face = ({ id }) => <Song id={id}><Note /></Song>, song = page('/songs/:id', { Face, View: ({ id }) => <Detail><Body id={id} /></Detail> });
    if (q.get('part') === 'list') {
      const Home = () => { const [ids, set] = useState(() => range(6)); 测.倒过来 = () => set(l => [...l].reverse()); return <List>{ids.map((id, i) => <Door key={i} to={song} params={{ id }} data-testid="song" className={card} />)}</List>; };
      const home = page('/', { View: Home }); return () => <Stage pages={[home, song]} className={stage} />;
    }
    const playing = store('1'), Playing = createContext(null), byContext = q.get('by') === 'context', usePlaying = byContext ? () => useContext(Playing) : playing.use;
    const Home = () => { const id = usePlaying(); return <List><Door to={song} params={{ id }} data-testid="playing" className={card} /></List>; };
    const home = page('/', { View: Home }), pages = [home, song];
    return function App() { const [id, set] = useState('1'); 测.换成 = byContext ? set : playing.set; return <Playing value={id}><Stage pages={pages} className={stage} /></Playing>; };
  },

  // 三、一篇长文章，PageFace 后面直接就是 300 段
  正文平铺() {
    const post = page('/posts/:id', { Face: Song, View: () => <Detail>{range(300).map(i => <p key={i} className="mt-3 max-w-2xl">第 {i} 段。这里是一段普通的正文，一行多一点，好看滚下去以后是什么样子，也好看停稳前后有没有挪。</p>)}</Detail> });
    const home = page('/', { View: () => <List>{range(6).map(id => <Door key={id} to={post} params={{ id }} data-testid={`song-${id}`} className={card} />)}</List> });
    return () => <Stage pages={[home, post]} className={stage} />;
  },

  // 四、整页分包，点开才去下载，最外层兜一个"加载中"。?late 是正文晚多少毫秒到
  整页按需加载() {
    const View = lazy(() => new Promise(done => setTimeout(() => { 测.到了 = performance.now(); done({ default: ({ id }) => <Detail><Body id={id} /></Detail> }); }, +q.get('late'))));
    const song = page('/songs/:id', { Face: Song, View }), home = page('/', { View: () => <List>{range(6).map(id => <Door key={id} to={song} params={{ id }} data-testid={`song-${id}`} className={card} />)}</List> });
    return () => <Suspense fallback={<p data-testid="wait">加载中</p>}><Stage pages={[home, song]} className={stage} /></Suspense>;
  },

  // 五、右下角一个圆盘一直在台上。动到一半来了条消息，最外层重新渲染一次
  途中最外层重渲染() {
    const song = page('/songs/:id', { Face: Song, View: ({ id }) => <Detail><Body id={id} /><Spot className="fixed right-8 bottom-8 size-24" /></Detail> });
    const home = page('/', { View: () => <List more={<Spot className="mt-40 block size-48" />}>{range(6).map(id => <Door key={id} to={song} params={{ id }} data-testid={`song-${id}`} className={card} />)}</List> });
    return function App() { const [unread, set] = useState(0); 测.来消息 = () => set(n => n + 1); return <Stage pages={[home, song]} always={<><header className="absolute inset-x-0 top-0 z-[999] h-12 border-b bg-background px-4 leading-[3rem]" data-testid="unread">{unread} 条消息</header><Anchor><Disc /></Anchor></>} className={stage} />; };
  },

  // 六、打开的那一页，左边还列着别的歌，和右边的详情用同一种卡片
  左边列表右边详情() {
    const song = page('/songs/:id', { Face: Song, View: ({ id }) => <main data-testid="detail" className="flex min-h-full gap-12 bg-background p-12 pt-20"><aside data-testid="others" className="flex w-64 shrink-0 flex-col gap-3">{range(6).filter(k => k !== id).map(k => <Door key={k} to={song} params={{ id: k }} data-testid={`next-${k}`} className={card} />)}</aside><section data-testid="right" className="min-w-0 flex-1"><PageFace className="flex items-center gap-10" /><Body id={id} /></section></main> });
    const home = page('/', { View: () => <List>{range(6).map(id => <Door key={id} to={song} params={{ id }} data-testid={`song-${id}`} className={card} />)}</List> });
    return () => <Stage pages={[home, song]} className={stage} />;
  },

  // 七、顶栏上有"退出登录"，按下去整个应用换成另一个界面
  整个拆掉() {
    const song = page('/songs/:id', { Face: Song, View: ({ id }) => <Detail><Body id={id} /><Spot className="fixed right-8 bottom-8 size-24" /></Detail> });
    const home = page('/', { View: () => <List more={<Spot className="mt-40 block size-48" />}>{range(6).map(id => <Door key={id} to={song} params={{ id }} data-testid={`song-${id}`} className={card} />)}</List> });
    return function App() {
      const [user, set] = useState(true); 测.退出 = () => set(false); 测.登录 = () => set(true);
      if (!user) return <main data-testid="bye" className="p-12">已退出</main>;
      return <Stage pages={[home, song]} always={<Anchor><Disc /></Anchor>} className={stage} />;
    };
  },

  // 八、一页 ?n 张卡片
  事件监听() {
    const song = page('/songs/:id', { Face: Song, View: ({ id }) => <Detail><Body id={id} /></Detail> });
    const home = page('/', { View: () => <List>{range(+q.get('n')).map(id => <Door key={id} to={song} params={{ id }} data-testid={`song-${id}`} className={card} />)}</List> });
    return () => <Stage pages={[home, song]} className={stage} />;
  },

  // 九、编号有的是数字，有的是中文、带空格、带斜杠。卡片把收到的东西原样写出来
  脸收到的参数() {
    const Face = props => <Song id={String(props.id)}><output data-testid="props">{JSON.stringify(props)}</output></Song>, song = page('/songs/:id', { Face, View: ({ id }) => <Detail><Body id={id} /></Detail> });
    const home = page('/', { View: () => <List>{[7, '夜车', 'Blue Moon', 'AC/DC'].map((id, i) => <Door key={id} to={song} params={{ id }} data-testid={`song-${i}`} className={card} />)}</List> });
    return () => <Stage pages={[home, song]} className={stage} />;
  },

  // 十、卡片里有个要先量出自己多宽才能画的东西，比如波形。打开的页面里还有"接着听"的卡片
  一出现就量得到自己() {
    function Wave() { const ref = useRef(null), [w, set] = useState(null); useLayoutEffect(() => { set(ref.current.getBoundingClientRect().width); }, []); return <div ref={ref} data-testid="wave" data-measured={w} className="h-6 min-w-0 flex-1 overflow-hidden rounded bg-violet-300" />; }
    const Face = ({ id }) => <><Part name="cover" className="size-12 shrink-0 rounded-xl bg-violet-200 in-data-[state=open]:size-36" /><Part name="title" className="shrink-0">第 {id} 首</Part><Wave /></>;
    const song = page('/songs/:id', { Face, View: ({ id }) => <Detail><Body id={id} /><section className="mt-10 grid max-w-xl grid-cols-2 gap-3">{[1, 2].map(k => <Door key={k} to={song} params={{ id: String(+id + 10 * k) }} data-testid={`next-${k}`} className={card} />)}</section></Detail> });
    const home = page('/', { View: () => <List more={<a data-testid="link" href="/songs/9" className="mt-6 inline-block underline">随便来一首</a>}>{range(6).map(id => <Door key={id} to={song} params={{ id }} data-testid={`song-${id}`} className={card} />)}</List> });
    return () => <Stage pages={[home, song]} className={stage} />;
  },

  // 十一、开着第 2 首的时候把它从列表里删了。卡片上能写备注，页面里能写长评
  页面开着时门被删() {
    const songs = store(range(5)); 测.删掉 = id => songs.set(l => l.filter(k => k !== id));
    const song = page('/songs/:id', { Face: ({ id }) => <Song id={id}><Note /></Song>, View: ({ id }) => { const [text, set] = useState(''); return <Detail><Body id={id} /><textarea aria-label="长评" value={text} onChange={e => set(e.target.value)} className="mt-6 block w-96 rounded border p-2" /><a data-testid="next" href={`/songs/${+id + 1}`} className="mt-4 inline-block underline">下一首</a></Detail>; } });
    const home = page('/', { View: () => <List>{songs.use().map(id => <Door key={id} to={song} params={{ id }} data-testid={`song-${id}`} className={card} />)}</List> });
    return () => <Stage pages={[home, song]} className={stage} />;
  },

  // 十二、最普通的一个应用，拿来乱走：列表、详情、详情里再点别的歌、一直在台上的圆盘
  连着乱走不积() {
    const song = page('/songs/:id', { Face: Song, View: ({ id }) => <Detail><Body id={id} /><section className="mt-10 grid max-w-2xl grid-cols-3 gap-3">{[1, 4, 6].map(k => String((+id + k) % 12 + 1)).map(k => <Door key={k} to={song} params={{ id: k }} data-testid={`next-${k}`} className={card} />)}</section><Spot className="fixed right-8 bottom-8 size-24" /></Detail> });
    const home = page('/', { View: () => <List more={<Spot className="mt-10 block size-48" />}>{range(12).map(id => <Door key={id} to={song} params={{ id }} data-testid={`song-${id}`} className={card} />)}</List> });
    return () => <Stage pages={[home, song]} always={<Anchor><Disc /></Anchor>} className={stage} />;
  },
};

const App = 场景[q.get('case')]();
createRoot(document.getElementById('root')).render(q.has('strict') ? <StrictMode><App /></StrictMode> : <App />);
