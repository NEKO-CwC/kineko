// 检查用的小应用。写法就是使用者的写法；window.lab 是给检查用的把手
import { Component, StrictMode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Door, Panel, Spot, Stage, Thing, useOpen, useStage, useUrl } from 'kineko'

const q = new URLSearchParams(location.search), lab = window.lab = { set: {}, n: {}, count: k => { lab.n[k] = (lab.n[k] ?? 0) + 1 } }
// 一处状态，检查从外面改：lab.set.名字(值)
function useLab(name, first) { const [v, set] = useState(first); useLayoutEffect(() => { lab.set[name] = set }, [name]); return v }
const Notice = ({ id = 'notice' }) => <p className="notice" id={id}>刚刚有 12 个人也在听</p>

function Face({ id }) { return <article className="face" data-face={id}><img src={`/img/${{ a: 'teal', b: 'purple', c: 'orange' }[id]}-400x400.svg`} alt="" /><div><h2>歌 {id}</h2><p>一句话</p></div></article> }
const Card = ({ id }) => <Door id={id} href={'/songs/' + id} className="card"><Face id={id} /></Door>
function Home() { const top = useLab('top', false); return <main id="home">{top && <Notice />}<h1>首页</h1><div className="grid">{['a', 'b', 'c'].map(id => <Card key={id} id={id} />)}</div><nav className="row"><a href="/flow" id="toflow">流动</a><a href="/scroll" id="toscroll">滚动</a></nav><Spot of="disc" className="corner" /></main> }
function Song({ id }) {
  const late = useLab('late', q.get('late') ? null : false); useEffect(() => { if (!q.get('late')) return; const t = setTimeout(() => lab.set.late(true), +q.get('late')); return () => clearTimeout(t) }, [])
  return <main id="song">{late && <Notice />}<Spot of={id}><Face id={id} /></Spot><section className="box" id="s1"><h3>段落</h3><p>主歌、副歌</p></section><section className="box" id="s2"><h3>听后感</h3><textarea placeholder="写一句" /></section><section className="grid" id="s3">{['a', 'b', 'c'].filter(x => x !== id).map(x => <Card key={x} id={x} />)}</section><Spot of="disc" className="corner" /></main>
}
// 平常的一页：几块内容，中间一个位子
function Plain() {
  const top = useLab('top', []), mid = useLab('mid', false), order = useLab('order', ['一', '二', '三', '四']), open = useLab('fold', false), tall = useLab('tall', 40), text = useLab('text', '短')
  return <main id="flow">{top.map(x => <Notice key={x} id={'notice-' + x} />)}<h1 id="title">流动</h1><section className="box" id="outer"><h3>外面一块</h3>{mid && <p id="mid">中间插进来的一段</p>}<p id="inner">里面一段</p><div className="row"><span id="word">{text}</span><button id="after">后面的按钮</button></div></section>
    <div className="row" id="seatrow"><Spot of="disc" className={q.has('fixed') ? 'corner' : 'seat'} /><p>位子旁边</p></div><ul className="grid" id="order">{order.map(x => <li key={x} className="box" id={'li-' + x}>{x}</li>)}</ul>
    <div className={'fold box' + (open ? ' open' : '')} id="fold">用 CSS 过渡自己长高</div><div id="tall" className="box" style={{ height: tall }}>一格一格长高</div><section className="box" id="last"><p>最后一块</p></section></main>
}
function Scroll() { const top = useLab('top', []), rows = useLab('rows', +(q.get('rows') ?? 200)); return <main id="scroll">{q.has('pinned') && <Spot of="disc" className="pinned" />}{top.map(x => <Notice key={x} id={'notice-' + x} />)}<h1>很长</h1><div>{Array.from({ length: rows }, (_, i) => <div key={i} className={'line' + (q.has('lazy') ? ' lazy' : '')} data-row={i} style={q.has('lazy') ? { height: 'auto', minHeight: 30 + (i % 3) * 30 } : null}>第 {i} 行</div>)}</div></main> }

// 各种样子的卡片，点开到 /k/<名字>
function Switch() { const [on, set] = useState(false); return <button role="switch" aria-checked={on} onClick={() => set(!on)} className="switch">{on ? '已关注' : '关注'}</button> }
function Photo({ id }) { const open = useOpen(); lab.count('photo'); return <div className="photo"><img src="/img/teal-400x300.svg" alt="" className="small" />{open && <img src={`/img/teal-1600x1200.svg?ms=${q.get('img') ?? 0}`} alt="" className="large" />}</div> }
const faces = {
  dash: () => <><span className="star">★</span><b>什么都没标</b></>,
  rtl: () => <div dir="rtl" className="rtl"><i className="mark" /><h2 className="line">موسيقى هادئة</h2></div>,
  post: () => <article className="post"><small>NOTES</small><h2>When a page is a place, you never really leave the one you were on</h2></article>,
  inner: () => <article className="inner"><i className="mark" /><h2>底色写在里面</h2><p>一句话</p></article>,
  goods: () => <article className="goods"><Photo id="goods" /><h2>台灯</h2><span>¥ 328</span></article>,
  person: () => <article className="person"><i className="avatar">林</i><h2>林</h2><Switch /></article>,
}
const Kind = ({ id }) => { const F = faces[id]; return <Door id={id} href={'/k/' + id} className={'kind k-' + id}><F /></Door> }
function Kinds() { return <main id="kinds"><h1>各种样子</h1><div className="grid">{Object.keys(faces).map(id => <Kind key={id} id={id} />)}</div><a href="/" id="home">首页</a></main> }
function KindPage({ id }) { const F = faces[id]; return <main id="kind">{id === 'dash' ? <h1>没标名字的页面</h1> : <Spot of={id} onClick={() => lab.count('spot')}><F /></Spot>}<p id="tail">这里只有一句话。</p></main> }
// 出错的页；借出去的东西；页签；写字；重活
function Boom() { if (!lab.fixed) throw new Error('这一页写坏了'); return <main id="boom"><Spot of="boom"><b>好了</b></Spot></main> }
function Tools() {
  const [tab, set] = useState('a'); lab.set.tab = set; const { after } = useStage()
  return <main id="tools"><h1>零碎</h1><Door id="boom" href="/boom" className="card"><b id="boomface">点了会出错</b></Door><Thing id="chip"><a href="/chip" className="chip">借出去的</a></Thing>
    <div className="row"><button onClick={() => set('a')}>甲</button><button onClick={() => set('b')}>乙</button></div>
    <div id="tabs"><Panel open={tab === 'a'} from="left" className="box" id="pa"><p style={{ height: 160 }}>甲的内容</p></Panel><Panel open={tab === 'b'} from="right" className="box" id="pb"><p style={{ height: 60 }}>乙的内容</p></Panel></div>
    <p id="below">页签下面的</p><i className="spin" /><button id="fade" className="fade">变色</button><button id="busy" onClick={() => { navigation.navigate('/chip'); after(() => { lab.after = performance.now(); for (const end = performance.now() + 120; performance.now() < end;); }) }}>先走，再干重活</button></main>
}
function Chip() { return <main id="chippage"><h1>借来的放大</h1><Spot of="chip" className="chipspot" /><input id="field" /><a href="/tools" id="totools">零碎</a></main> }

// 故意违反规矩的
const wrong = {
  all: () => <Door id="x" href="/chip" className="card" style={{ transition: 'all .3s' }}><b>写了 transition: all</b></Door>,
  far: () => <div className="far"><Door id="x" href="/chip" className="card"><h2>样子靠外层</h2></Door></div>,
  same: () => <><Door id="x" href="/chip" className="card"><b>一</b></Door><Door id="x" href="/tools" className="card"><b>二</b></Door></>,
  late: () => <button id="late" onClick={() => { for (const end = performance.now() + 90; performance.now() < end;); navigation.navigate('/chip') }}>先算再走</button>,
  nest: () => <Door id="x" href="/chip" className="card"><Thing id="y"><b>套着</b></Thing></Door>,
  good: () => <Door id="x" href="/chip" className="card" style={{ transition: 'background-color .3s, box-shadow .3s' }}><h2 style={{ color: 'red' }}>没有毛病</h2></Door>,
}
const Wrong = ({ id }) => { const W = wrong[id]; return <main id="wrong"><W /></main> }

const views = { '/': Home, '/flow': Plain, '/scroll': Scroll, '/kinds': Kinds, '/tools': Tools, '/chip': Chip, '/boom': Boom }
const view = url => { const V = views[url.pathname], m = url.pathname.match(/^\/songs\/(\w)$/), k = url.pathname.match(/^\/k\/(\w+)$/), w = url.pathname.match(/^\/wrong\/(\w+)$/); if (w) return <Wrong id={w[1]} />; return V ? <V /> : m ? <Song id={m[1]} /> : k && faces[k[1]] ? <KindPage id={k[1]} /> : <main><p id="missing">没有这一页</p><a href="/">回去</a></main> }
const Peek = () => { const s = useStage(); useLayoutEffect(() => { lab.stage = s }, [s]); return null }
function Disc() { const [n, set] = useState(0); return <button className="disc" onClick={() => set(n + 1)}>{n}</button> }
function Where() { const { pathname } = useUrl(); lab.count('where'); return <nav id="where">{pathname}</nav> }
function App() { const slow = useLab('slow', +(q.get('slow') ?? 1)), keep = +(q.get('keep') ?? 5); const [n, again] = useState(0); lab.again = () => again(n + 1); return <><Stage view={q.has('inline') ? url => view(url) : view} slow={slow} keep={keep} manners={q.has('nopress') ? { press: 0 } : undefined}><Thing id="disc" role="anchor"><Disc /></Thing><Peek /></Stage>{q.has('where') && <Where />}{q.has('two') && <Stage view={() => <p>第二个</p>} style={{ height: 100 }} />}</> }
createRoot(document.querySelector('#root')).render(q.has('strict') ? <StrictMode><App /></StrictMode> : <App />)
