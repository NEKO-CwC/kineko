// 四首歌的卡片，点开是整页；整页里有另外两首的卡片。写法就是使用者的写法，window.lab 是给检查用的把手
import { StrictMode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Back, Door, grow, pages, rise, Spot, Stage, useStage } from '../../stage/react.jsx'

const q = new URLSearchParams(location.search), lab = window.lab = { live: {}, mounts: {}, renders: {}, built: {} }, count = (o, k, n = 1) => { o[k] = (o[k] ?? 0) + n }
const songs = [['a', '夜里开车去看海的那一次', '蓝色信号'], ['b', '把窗户打开', '纸飞机乐队'], ['c', '我们在楼顶等一场很晚才来的雨', '小满'], ['d', '早班车', '四点半']].map(([id, name, by]) => ({ id, name, by }))

// 一首歌。卡片里、整页里都是它，是同一个
function SongFace({ song }) {
  const [liked, like] = useState(false), [note, write] = useState(''), [n, tick] = useState(0), old = useRef(false); if (old.current) count(lab.renders, song.id) // 只数头一次以后的
  useEffect(() => { old.current = true }, [])
  useEffect(() => { count(lab.mounts, song.id); count(lab.live, song.id); const t = q.has('quiet') ? 0 : setInterval(() => tick(n => n + 1), 100); return () => { clearInterval(t); count(lab.live, song.id, -1) } }, [song.id])
  return <article className="song" data-song={song.id}>
    <img className="cover" src={`/covers/${song.id}.svg`} alt="" /><h2>{song.name}</h2><p className="by">{song.by}</p><i className="disc" /><small>{n}</small>
    <button aria-pressed={liked} onClick={() => like(!liked)}>{liked ? '♥ 喜欢' : '♡ 喜欢'}</button><input value={note} onChange={e => write(e.target.value)} placeholder="写一句" />
  </article>
}
const Card = ({ song }) => <Door id={song.id} href={`/songs/${song.id}`} className="card"><SongFace song={song} /></Door>

function Home() {
  const [list, set] = useState(songs), [tall, grow] = useState(false); lab.list = f => set(f); lab.grow = grow
  return <main className="home">{tall && <p className="notice">上面多了一条</p>}<h1>四首歌</h1><div className="grid">{list.map(s => <Card key={s.id} song={s} />)}</div>{q.has('long') && <div style={{ height: 1600 }} />}</main>
}
// 晚到的一条通知，把下面的内容往下推 96 像素
function Notice() { const [on, set] = useState(false); useEffect(() => { const t = setTimeout(() => set(true), 150); return () => { clearTimeout(t); set(false) } }, []); return on && <p className="notice">刚刚有 12 个人也在听</p> }
// 位子自己也晚到：先画“在读”，叫它来才来
function Late({ children }) {
  const [on, set] = useState(!q.has('hold'))
  return on ? children : <p aria-busy="true" data-late="" ref={node => { if (node) node.come = () => set(true) }}>在读…</p>
}
function SongPage({ song }) {
  count(lab.built, song.id) // 搭到一半被扔掉的也算
  if (q.has('late')) for (const end = performance.now() + 300; performance.now() < end;); // 装成很重的一页，搭一次 300 毫秒
  if (q.has('bad') && !lab.fixed) throw new Error('这一页写坏了')
  return <main className="page"><a className="back" href="/">返回</a><Notice />
    <Late><Spot of={song.id}><SongFace song={song} /></Spot></Late><p className="words">{'副歌只有一句，唱了四遍，每一遍都比前一遍慢一点。'.repeat(3)}</p>
    <h3>再听两首</h3><div className="grid">{songs.filter(s => s !== song).slice(0, 2).map(s => <Card key={s.id} song={s} />)}</div></main>
}
const row = (path, why, page, back = 'home') => ({ path, why, page, ways: { '*': grow, direct: { in: rise, back } } }) // 哪一页去哪一页都行：这里看的是怎么动，不是谁能去谁那儿
const site = pages({ home: row('/', '挑一首', Home, null), song: row('/songs/:id', '听这一首', ({ id }) => { const s = songs.find(s => s.id === id); return s ? <SongPage song={s} /> : null }), plain: row('/plain', '从没有卡片的一页去', () => <main><a href="/" id="home">回去</a><a href="/songs/a" id="toa">直接去 a</a></main>) })

const Peek = () => { const s = useStage(); useLayoutEffect(() => { lab.stage = s }, [s]); return <Back /> } // 返回放在页外面，各页的排法照旧
function App() { const [slow, set] = useState(+(q.get('slow') ?? 1)); lab.slow = set; return <Stage pages={site} slow={slow} ahead={!q.has('late') && !q.has('lazy')} keep={q.has('late') ? 0 : 5}><Peek /></Stage> }
createRoot(document.querySelector('#root')).render(q.has('strict') ? <StrictMode><App /></StrictMode> : <App />)
