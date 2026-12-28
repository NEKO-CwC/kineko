// keep.mjs 用的小应用：一个播放器。开场、菜单、歌单、一首歌、关于。圆盘哪一页都在，“关于”那一页不要它；顶栏在 Stage 外面。
// 写法就是使用者的写法。路上会变的都是应用自己的状态，检查从外面改：lab.put({ 名字: 值 })。window.lab 是给检查用的把手
import { createContext, lazy, startTransition, StrictMode, useLayoutEffect, useMemo, use, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { along, Back, Door, grow, pages, rise, Spot, Stage, useStage } from 'kineko'

const q = new URLSearchParams(sessionStorage.q ??= location.search), kind = q.get('kind'), lab = window.lab = { n: {}, count: k => { lab.n[k] = (lab.n[k] ?? 0) + 1 } }
const songs = { night: ['夜车', '一首慢慢开的歌', '#6ee7b7', 96], moon: ['纸月亮', '副歌很好记', '#c4b5fd', 120], tide: ['退潮', '适合收工以后听', '#7dd3fc', 84], south: ['南风', '第一句就进副歌', '#fdba74', 132], hill: ['半山', '走到一半下起了雨', '#bef264', 104], noon: ['正午', '晒得睁不开眼', '#fcd34d', 140], rain: ['忘了带伞', '跑到屋檐底下写的', '#67e8f9', 110], spark: ['静电', '吵一点，适合赶路', '#fda4af', 160] }, all = Object.keys(songs)

// ---- 几处共用的，放在 Stage 外面 ----
const Tempo = createContext(null), Shelf = createContext(null)
function TempoRoom({ children }) { const [bpm, set] = useState(120); return <Tempo value={useMemo(() => ({ bpm, faster: () => set(b => b + 10) }), [bpm])}>{children}</Tempo> }
// ids：歌单里有哪几首；ver：歌单整个重来一遍；cols：几栏；note：上面多一条通知；ready、more：一首歌的正文、后来才有的一块来了没有；disc：一首歌那一页要不要圆盘
function ShelfRoom({ children }) {
  const [s, set] = useState({ ids: all, ver: 0, cols: 2, note: false, ready: !['body', 'spot', 'bare', 'swap', 'panel'].includes(kind), more: false, disc: true, liked: [], playing: null }), put = x => set(s => ({ ...s, ...(typeof x === 'function' ? x(s) : x) })); lab.put = ({ soft, ...x }) => soft ? startTransition(() => put(x)) : put(x)
  return <Shelf value={useMemo(() => ({ ...s, like: id => put(s => ({ liked: s.liked.includes(id) ? s.liked.filter(x => x !== id) : [...s.liked, id] })), play: id => put({ playing: id }), toss: id => put(s => ({ ids: s.ids.filter(x => x !== id) })) }), [s])}>{children}</Shelf>
}

// ---- 一首歌：卡片里、整页里都是它 ----
function Face({ id }) {
  const { liked, like } = use(Shelf), [name, say, tint] = songs[id], on = liked.includes(id), cover = <i className="cover" data-part="cover" style={{ background: tint }} />; lab.count('Face')
  return <>{kind === 'inner' ? <div className="frame">{cover}</div> : cover}<div className="words"><h3 data-part="name">{name}</h3><p data-part="say">{say}</p></div><small data-part="tag">单曲</small><button className="like" data-part="like" aria-label="喜欢" aria-pressed={on} onClick={() => like(id)}>{on ? '♥' : '♡'}</button></>
}
const Card = ({ id }) => <Door id={id} href={'/songs/' + id} className="card" data-song={id}><Face id={id} /></Door>

// ---- 页 ----
const Home = () => <main className="middle"><Spot of="disc" className="huge" onClick={() => navigation.navigate('/menu')} /><p>点圆盘开始</p></main>
const Menu = () => <main className="menu"><Spot of="disc" className="big" onClick={() => navigation.navigate('/songs')} /><nav><a href="/songs" id="tosongs">听歌</a><a href="/about" id="toabout">关于</a></nav></main>
function Songs() {
  const { ids, ver, cols, note, playing, play } = use(Shelf); lab.count('Songs')
  return <><main className="page"><h1>歌单</h1>{note && <p className="note">上面多出来一条通知</p>}<section key={ver} className={'grid cols-' + cols}>{ids.map(id => <Card key={id} id={id} />)}</section>{q.has('tall') && <div style={{ height: 1600 }} />}</main><Spot of="disc" className="corner" onClick={() => play(playing ? null : 'night')} /></>
}
const Body = ({ id }) => <><div className="row" data-part="row"><button>放</button><span>{songs[id][3]} BPM</span></div><label>写点什么<input placeholder="这首让我想起……" /></label><ol>{['前奏', '主歌', '副歌'].map((t, k) => <li key={t}><span>{t}</span><span>{k}:{k}2</span></li>)}</ol></>
const Bone = () => <div className="bone" data-part="bone" />
function Song({ id }) {
  const { ready, more, disc, ids, toss } = use(Shelf), i = all.indexOf(id), next = [all[(i + 1) % 8], all[(i + 7) % 8]]; lab.count('Song')
  const top = <header className="tools"><a href="/songs" className="back">歌单</a><button className="toss" disabled={!ids.includes(id)} onClick={() => toss(id)}>从歌单里删掉</button></header>, spot = <Spot of={id} className="land" data-song={id}><Face id={id} /></Spot>
  const rest = <>{ready ? <Body id={id} /> : <Bone />}{more && <p className="note" id="more" data-part="more">后来才有的一块</p>}<h2>接着听</h2><section className="grid cols-2" id="next">{next.map(k => <Card key={k} id={k} />)}</section>{q.has('tall') && <div style={{ height: 1600 }} />}</>, corner = disc && <Spot of="disc" className="corner" />
  if (!ready && (kind === 'spot' || kind === 'bare')) return <main className="page" aria-busy={kind === 'spot'}>{top}<Bone />{corner}</main>
  if (!ready && kind === 'swap') return <section className="page">{top}{spot}<Bone />{corner}</section>
  if (kind === 'swap') return <main className="page">{top}<header className="lower">{spot}</header>{rest}{corner}</main>
  if (kind === 'panel' || kind === 'clip') return <main className="page">{top}<section key={ready ? 1 : 0} className={'panel ' + kind}>{spot}</section>{rest}{corner}</main>
  return <main className="page">{top}{spot}{rest}{corner}</main>
}
const About = () => <main className="page"><h1>关于</h1><p>这一页没给圆盘留位子，它就先不在。</p><a href="/menu">菜单</a></main>
// ?wait=600：每一页的代码都晚 600 毫秒才到
const late = C => q.has('wait') ? lazy(() => new Promise(r => setTimeout(r, +q.get('wait'), { default: C }))) : C, Nowhere = () => <main className="page"><p>没有这一页</p></main>, One = late(Song)
const row = (path, why, page, back = 'home') => ({ path, why, page, ways: { '*': grow, direct: { in: rise, back } } }) // 哪一页去哪一页都行：这里看的是怎么动，不是谁能去谁那儿
// 有一条路由它带头的，别的路上也是它第一个动、在最上面。这一页只为这个，没有检查去
const led = { path: '/led', why: '看它带头', page: () => <main><Spot of="disc" className="corner" /></main>, ways: { home: along('disc'), direct: { in: rise, back: 'home' } } }
const site = pages({ led,
  home: row('/', '点圆盘开始', Home, null), menu: row('/menu', '选听歌还是看关于', Menu), songs: row('/songs', '挑一首', late(Songs), 'menu'), song: row('/songs/:id', '听这一首，写点什么', ({ id }) => songs[id] ? <One id={id} /> : <Nowhere />, 'songs'), about: row('/about', '看是谁做的', late(About), 'menu'),
}, { missing: { why: '网址不对，领回首页', page: Nowhere, back: 'home' }, things: { disc: { why: '正在放什么，哪一页都看得到', thing: Disc, on: ['home', 'led', 'menu', 'songs', 'song'] } } })

// ---- 每一页都在的 ----
function Disc() { const { bpm, faster } = use(Tempo), { playing } = use(Shelf); lab.count('Disc'); return <div className="disc" id="disc"><b id="bpm">{bpm}</b><small>{playing ? songs[playing][0] : 'BPM'}</small><button id="faster" aria-label="快一点" onClick={e => { e.stopPropagation(); faster() }}>+</button></div> }
function TopBar() { lab.count('TopBar'); return <header className="bar"><a href="/menu">骨架</a><a href="/songs" id="barsongs">歌单</a><a href="/about" id="barabout">关于</a></header> }
const Peek = () => { const s = useStage(); useLayoutEffect(() => { lab.stage = s }, [s]); return <Back /> } // 返回放在页外面，各页的排法照旧
function Screen() { const [slow, set] = useState(1); lab.slow = set; return <Stage pages={site} className="stage" slow={slow} keep={+(q.get('keep') ?? 5)} ahead={!q.has('wait') && !q.has('cold')}><Peek /></Stage> }
const App = () => <TempoRoom><ShelfRoom><div className="app"><TopBar /><Screen /></div></ShelfRoom></TempoRoom>
createRoot(document.querySelector('#root')).render(q.has('strict') ? <StrictMode><App /></StrictMode> : <App />)
