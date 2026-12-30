// 圆盘加四个按钮，接真的路由。四页各晚在一处：搭卡片、读本地、等网络、排文字。只要内容，不要样子
import { createContext, memo, StrictMode, Suspense, use, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { along, Back, grow, pages, Panel, rise, Spot, Stage, Thing, useStage, useUrl } from '../../stage/react.jsx'

const q = new URLSearchParams(location.search), lab = window.lab = { mounts: {}, live: {}, bubbled: 0, seen: {}, renders: {} }, count = (o, k, n = 1) => { o[k] = (o[k] ?? 0) + n }
const wait = ms => new Promise(r => setTimeout(r, ms)), Lang = createContext('?'), PageName = createContext('没有页')

// ---- 会飞的 ----
// 圆盘：里面有输入框、一直在转的 CSS 动画、一个自己走的计时。换几次页它们都不该断
function Disc() {
  const lang = useContext(Lang), page = useContext(PageName), [n, tick] = useState(0); lab.seen.disc = { lang, page }; count(lab.renders, 'disc')
  useEffect(() => { count(lab.mounts, 'disc'); count(lab.live, 'disc'); const t = setInterval(() => tick(n => n + 1), 100); return () => { clearInterval(t); count(lab.live, 'disc', -1) } }, [])
  return <div className="disc" id="disc"><i className="spin" /><input id="name" placeholder="名字" /><small>{n}</small></div>
}
// 卡片：写在自己那页里。读那一页的 context，收那一页给的 props，点击冒泡到那一页
function Card({ song, loud, tall }) {
  const page = useContext(PageName), [liked, like] = useState(false); lab.seen[song.id] = { page, loud }
  useEffect(() => { count(lab.live, 'card'); return () => count(lab.live, 'card', -1) }, [])
  return <a className={'card -translate-x-0.5 transition-all' + (loud ? ' loud' : '')} href={'/songs/' + song.id} data-song={song.id}><i className="cover" />{tall && <i style={{ height: 120 }} />}<b>{song.title}</b><span>{song.by}</span><button onClick={e => { e.preventDefault(); like(!liked) }}>{liked ? '♥' : '♡'}</button></a>
}

// ---- 页 ----
const N = +(q.get('n') ?? 500), songs = Array.from({ length: N }, (_, i) => ({ id: i + 1, title: `第 ${i + 1} 首`, by: '某某 ' + (i * 7 % 97) })), PAGES = [['/songs', '选歌'], ['/settings', '设置'], ['/online', '联机'], ['/about', '关于']]
// 首页的查询参数选择实验条件。回到开着菜单的那一份，才能再走同一条路。
const home = location.pathname === '/' ? '/' + location.search : '/'
const Bar = ({ title }) => <header className="bar"><a href={home} id="home">返回</a><Spot of="disc" className="small" /><h1>{title}</h1><a href="/about" id="about">关于</a></header>
function Home() {
  const [open, set] = useState(q.has('open')); lab.menu = set
  return <main className="home"><title>主页</title><div className="middle"><Spot of="disc" className="big" onClick={e => { if (!e.target.closest('input')) set(o => !o) }} /><Panel open={open} why="点圆盘，四个去处才出来" className="menu">{PAGES.map(([to, name]) => <a key={to} href={to} id={'to' + to.slice(1)}>{name}</a>)}</Panel></div></main>
}
function Songs() {
  const [loud, set] = useState(false), [cut, drop] = useState(0), [tall, grow] = useState([]); lab.loud = set; lab.drop = drop; lab.tall = id => grow(l => l.includes(id) ? l.filter(x => x !== id) : [...l, id])
  return <PageName value="选歌页"><main className="songs"><title>选歌</title><Bar title="选歌" /><ul onClick={() => { lab.bubbled++ }}>{songs.filter(s => s.id !== cut).map(s => <li key={s.id}><Thing id={'song-' + s.id} why="看清楚点的是哪一首"><Card song={s} loud={loud} tall={tall.includes(s.id)} /></Thing></li>)}</ul></main></PageName>
}
const Song = ({ id }) => <main className="song"><a href="/songs" id="back">返回</a><Spot of={'song-' + id} className="cover-big" onClick={() => { lab.hit = (lab.hit ?? 0) + 1 }}><div className="card"><i className="cover" /><b>第 {id} 首</b></div></Spot><Spot of="disc" className="corner" /><p>{'这首歌的说明。'.repeat(80)}</p></main>
// 本地的内容：真的写进 IndexedDB 再读出来。来了以后上面多一条提示，把圆盘的位子往下顶
const local = () => new Promise((ok, no) => { const r = indexedDB.open('stage', 1); r.onupgradeneeded = () => { const s = r.result.createObjectStore('set'); for (let i = 0; i < 400; i++) s.put({ name: '选项 ' + i, on: i % 3 === 0 }, i) }; r.onerror = no; r.onsuccess = () => { const g = r.result.transaction('set').objectStore('set').getAll(); g.onsuccess = () => { r.result.close(); ok(g.result) } } })
function Settings() {
  const [list, set] = useState(null); useEffect(() => { let on = true; (async () => { const l = await local(); await wait(+(q.get('disk') ?? 60)); if (on) set(l) })(); return () => { on = false } }, [])
  return <main className="settings">{list && <p className="tip">上次改过 {list.filter(x => x.on).length} 项</p>}<Bar title="设置" />{list ? list.map(o => <label key={o.name}><input type="checkbox" defaultChecked={o.on} />{o.name}</label>) : '在读…'}</main>
}
// 网上的内容：整页先挂起，来了才有
let rooms = null; const fetchRooms = () => rooms ??= fetch('/api/rooms').then(r => r.json())
function Online() { const l = use(fetchRooms()); return <main className="online"><Bar title="联机" />{l.map(r => <section key={r.id}><b>{r.name}</b> {r.n} 人</section>)}</main> }
const TEXT = Array.from({ length: +(q.get('p') ?? 400) }, (_, i) => `第 ${i + 1} 段。` + '这里是一段很长的说明，讲这个东西是怎么来的、谁做的、用了什么、接下来想做什么，字很多，排起来要花时间。'.repeat(2))
const About = () => <main className="about"><Bar title="关于" />{TEXT.map((t, i) => <p key={i} id={'p-' + i}>{t}</p>)}</main>

// 位子在一块会重新挂起的内容里
let later = Promise.resolve(1); lab.hold = ms => { later = new Promise(r => setTimeout(r, ms)) }; const Late = () => { use(later); return <Spot of="disc" className="small" /> }
function Again() { const [n, set] = useState(0); lab.again = ms => { later = new Promise(r => setTimeout(r, ms)); set(n => n + 1) }; return <main className="again"><title>又挂起</title><h1>{n}</h1><Suspense fallback={q.has('deep') ? <p aria-busy="true">等着</p> : '等着'}><Late key="a" n={n} /></Suspense></main> }
const Far = () => <main><Spot of="disc" className="at" style={{ left: 1068 }} /><a href="/wrong" id="towrong">去</a></main> // 记错位子的那一组：圆盘从横着的 1100 走到 500；上次来的时候，位子在 500 再往前 lab.far
lab.far = 0; function Wrong() { use(fetchRooms()); return <main><Spot of="disc" className="at" style={{ left: 468 - lab.far }} />{Array.from({ length: 60 }, (_, i) => <section key={i}><b>{'房间 ' + i}</b></section>)}</main> }
const Find = () => { const url = useUrl(); return <main className="find"><title>{'找 ' + url.searchParams.get('q')}</title><a href="/find?q=b" id="b">b</a><input id="q" /><form action="/find"><input name="q" id="ask" /></form><b id="what">{url.searchParams.get('q')}</b><Spot of="disc" /></main> }
// 宽写成百分比、带外边距的卡片；一进来就要拿到焦点的输入框，第 3 张是在 effect 里拿
const Asked = () => { const r = useRef(null); useEffect(() => r.current.focus(), []); return <input id="asked" ref={r} /> }
const Thirds = ({ id }) => id ? <main className="thirds"><a href="/thirds" id="back">返回</a>{id === '3' ? <Asked /> : <input id="focus" autoFocus />}<Spot of={'third-' + id} className="cover-big" /></main> : <main className="thirds"><div className="row">{[1, 2, 3].map(i => <Thing key={i} id={'third-' + i} why="看清楚是哪一张"><a className="third" href={'/thirds/' + i} data-third={i}>第 {i} 张</a></Thing>)}</div></main>
// 没写大小的图，叫它来才来
const PIC = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240"><rect width="320" height="240" fill="#28c"/></svg>'), Pic = () => { const [on, set] = useState(false); lab.pic = set; return <img id="pic" src={on ? PIC : undefined} /> }
// 两个位子要同一样东西，第一个带 ref；一块没写排法的面板；一个不归舞台管的网址。用 GET 提交的表单在“找”那一页里
function Two() { const [both, set] = useState(true); lab.both = set; return <main className="two"><Spot of="disc" className="small" ref={n => { lab.ref = n }} />{both && <Spot of="disc" className="corner" />}<Panel open why="看没写排法的一块" className="bare"><p>面板</p></Panel><a href="/file.txt" id="file">文件</a></main> }
const Bad = () => { if (!lab.fixed) throw new Error('这一页写坏了'); return <p id="fixed">好了</p> }
// 先画“在读”，里面没有位子；叫它来才来。/slow/7 来了以后还要第 7 首的卡片
function Slow({ song }) { const [on, set] = useState(false); lab.come = () => set(true); return on ? <main className="song"><Spot of="disc" className="corner" />{song && <Spot of={'song-' + song} className="cover-big"><div className="card" id="standin">替身</div></Spot>}</main> : <main aria-busy={q.has('busy') || undefined}>在读…</main> }
// 整页挂起，叫它来才来。里面第 9 首的位子没写大小，也没有替身
const gate = Promise.withResolvers(), Hang = () => { use(gate.promise); return <main><Spot of="disc" className="small" /><input id="hang" /><Spot of="song-9" /></main> }; lab.arrive = gate.resolve
const Six = () => <main><a href="http://">写坏的链接</a>{[1, 2, 3, 4, 5, 6].map(i => <a key={i} href={'/six/' + i}>{i}</a>)}<Spot of="disc" className="small" /></main>
const Nowhere = () => <main>没有这一页 <a href="/" id="out">回去</a></main>, PicFar = () => <main className="song"><Spot of="pic" className="corner" /></main>, PicNear = () => <main><Spot of="pic" className="small" /></main>
// 每一页都有的顶栏：东西写在舞台上，每一页最前面留一个粘住的位子。外面留一条、舞台不占满一屏的版面
const bar = q.has('bar'), inner = q.has('frame') ? { style: { height: '100%' } } : {}, top = C => bar ? p => <><Spot of="bar" style={{ position: 'sticky', top: 0, zIndex: 1 }} /><C {...p} /></> : C
const row = (path, why, page, back = 'home') => ({ path, why, page: top(page), ways: { '*': grow, direct: { in: rise, back } } }) // 哪一页去哪一页都行：这里看的是怎么动，不是谁能去谁那儿
// 有一条路由它带头的，别的路上也是它第一个动、在最上面。这一页只为这个，没有检查去
const led = { path: '/led', why: '看它带头', page: () => <main><Spot of="disc" className="small" /></main>, ways: { home: along('disc'), direct: { in: rise, back: 'home' } } }
const table = { led,
  home: row('/', '选去哪', Home, null), songs: row('/songs', '挑一首', Songs), song: row('/songs/:id', '听这一首', Song, 'songs'), settings: row('/settings', '改设置', Settings), online: row('/online', '进一间房', Online), about: row('/about', '看说明', About), again: row('/again', '看又挂起的一页', Again),
  far: row('/far', '从远处出发', Far), wrong: row('/wrong', '看位子记错了怎么改', Wrong, 'far'), find: row('/find', '找一样东西', Find), bad: row('/bad', '看写坏了的一页', Bad), slow: row('/slow', '看晚来的一页', Slow), slowsong: row('/slow/:song', '看晚来的一首', Slow, 'songs'), six: row('/six', '看六个链接', Six), sixth: row('/six/:i', '看六个里的一个', Nowhere, 'six'), none: row('/none', '看没给圆盘留位子的一页', Nowhere),
  hang: row('/hang', '看整页挂起', Hang), two: row('/two', '看两个位子要同一样', Two), pic: row('/pic', '看没写大小的图', PicNear), picfar: row('/pic/far', '看图挪到角上', PicFar, 'pic'), thirds: row('/thirds', '挑一张', Thirds), third: row('/thirds/:id', '看这一张', Thirds, 'thirds'),
}
const all = Object.keys(table), but = (...l) => all.filter(n => !l.includes(n))
const site = pages(table, { missing: { why: '网址不对，领回主页', page: top(Nowhere), back: 'home' }, things: {
  disc: { why: '哪一页都能打字、能按', thing: Disc, on: but('bad', 'none', 'sixth', 'pic', 'picfar', 'thirds', 'third') }, ...(q.has('pic') && { pic: { why: '还是那张图', thing: Pic, on: ['pic', 'picfar'] } }), ...(bar && { bar: { why: '哪一页都去得了设置', thing: () => <nav className="top"><a href="/settings" id="topsettings">设置</a></nav>, on: all } }) } })
const Early = () => { const s = useStage(); useLayoutEffect(() => { const a = s.E.begin(); a.rule({ on: s.cell('disc', 'scale'), op: 'mul', inputs: [s.E.value('大一点', { initial: 1.1 })], fn: x => x }); return () => a.end() }, [s]); return null } // 写在圆盘前面：挂规则的时候圆盘还没来报到
const Peek = () => { const s = useStage(); useLayoutEffect(() => { lab.stage = s }, [s]); return <Back /> } // 返回放在页外面，各页的排法照旧
function App() { const [lang, set] = useState('中文'); lab.lang = set; const all = <Lang value={lang}><Stage {...inner} pages={site} keep={+(q.get('keep') ?? 5)} ahead={!q.has('late')}><Peek />{q.has('early') && <Early />}</Stage></Lang>; return q.has('frame') ? <div className="frame"><b id="side">旁边</b>{all}</div> : all }
if (q.has('guard')) navigation.addEventListener('navigate', e => { if (lab.no) e.preventDefault() }) // 使用者自己拦离开的，登记得比舞台早
if (q.has('plain')) document.body.classList.add('plain')
if (q.has('ease')) document.head.insertAdjacentHTML('beforeend', '<style>*{transition:all .5s}</style>')
createRoot(document.querySelector('#root')).render(q.has('strict') ? <StrictMode><App /></StrictMode> : <App />); lab.forget = () => { rooms = null }
