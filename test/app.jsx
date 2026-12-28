// 检查用的小应用。写法就是使用者的写法；window.lab 是给检查用的把手
import { Component, lazy, StrictMode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { along, Back, Door, grow, pages, Panel, rise, Spot, Stage, Thing, useOpen, useStage, useUrl } from 'kineko'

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
// 点开以后才去取的一段说明，照平常的写法排在名字下面。?stay：来了就不走，收回去以后也还在
function More() { const open = useOpen(), [text, set] = useState(null); useEffect(() => { if (!open) return q.has('stay') ? undefined : set(null); const t = setTimeout(() => set('灯罩是亚麻的，光落在桌上是一圈暖黄。底座能转，不用起身就能把光挪开。'), +(q.get('more') ?? 150)); return () => clearTimeout(t) }, [open]); return (open || q.has('stay')) && text && <p className="tell">{text}</p> }
const faces = {
  dash: () => <><span className="star">★</span><b>什么都没标</b></>,
  rtl: () => <div dir="rtl" className="rtl"><i className="mark" /><h2 className="line">موسيقى هادئة</h2></div>,
  post: () => <article className="post"><small>NOTES</small><h2>When a page is a place, you never really leave the one you were on</h2></article>,
  inner: () => <article className="inner"><i className="mark" /><h2>底色写在里面</h2><p>一句话</p></article>,
  goods: () => <article className="goods"><Photo id="goods" /><h2>台灯</h2><span>¥ 328</span></article>,
  person: () => <article className="person"><i className="avatar">林</i><h2>林</h2><Switch /></article>,
  more: () => <article className="goods"><h2>台灯</h2><More /><span>¥ 328</span></article>,
  side: () => <article className="side"><b>左边的名字</b><button className="like">赞</button></article>,
  flush: () => <article className="flush"><img src="/img/teal-400x300.svg" alt="" /><h2>贴边的图</h2></article>,
  film: () => <article className="flush"><video className="clip" style={{ display: 'block', width: '100%', height: 120, background: '#333' }} /><h2>视频当封面</h2></article>,
}
const Kind = ({ id }) => { const F = faces[id]; return <Door id={id} href={'/k/' + id} className={'kind k-' + id}><F /></Door> }
function Kinds() { return <main id="kinds"><h1>各种样子</h1><div className="grid">{Object.keys(faces).map(id => <Kind key={id} id={id} />)}</div><a href="/" id="home">首页</a></main> }
const Nowhere = () => <main><p id="missing">没有这一页</p><a href="/">回去</a></main>
function KindPage({ id }) { const F = faces[id]; if (!F) return <Nowhere />; return <main id="kind">{id === 'dash' ? <h1>没标名字的页面</h1> : <Spot of={id} onClick={() => lab.count('spot')}><F /></Spot>}<p id="tail">这里只有一句话。</p></main> }
// 出错的页；借出去的东西；页签；写字；重活
function Boom() { if (!lab.fixed) throw new Error('这一页写坏了'); return <main id="boom"><Spot of="boom"><b>好了</b></Spot></main> }
function Tools() {
  const [tab, set] = useState('a'); lab.set.tab = set; const { after } = useStage()
  return <main id="tools"><h1>零碎</h1><Door id="boom" href="/boom" className="card"><b id="boomface">点了会出错</b></Door><Thing id="chip" why="看清楚借的是哪一个"><a href="/chip" className="chip">借出去的</a></Thing><a href="/lid" id="wrap" style={{ display: 'block', width: 300 }}><Thing id="rim" why="盖子的边跟着盖子走"><i id="rimface" className="lid">边</i></Thing> <Thing id="lid" why="盖子还是那个盖子"><b id="lidface" className="lid">盖子</b></Thing></a>
    <div className="row"><button onClick={() => set('a')}>甲</button><button onClick={() => set('b')}>乙</button></div>
    <div id="tabs"><Panel open={tab === 'a'} why="两份内容换着看" from="left" className="box" id="pa"><p style={{ height: 160 }}>甲的内容</p></Panel><Panel open={tab === 'b'} why="两份内容换着看" from="right" className="box" id="pb"><p style={{ height: 60 }}>乙的内容</p></Panel></div>
    <p id="below">页签下面的</p><i className="spin" /><button id="fade" className="fade">变色</button><button id="busy" onClick={() => { navigation.navigate('/chip'); after(() => { lab.after = performance.now(); for (const end = performance.now() + 120; performance.now() < end;); }) }}>先走，再干重活</button></main>
}
function Chip() { return <main id="chippage"><h1>借来的放大</h1><Spot of="chip" className="chipspot" /><input id="field" /><a href="/tools" id="totools">零碎</a></main> }

// 代码晚 400 毫秒才到的一页
const Lid = lazy(() => new Promise(r => { setTimeout(r, 400, { default: () => <main id="lidpage"><h1>盖子</h1><Spot of="lid" className="chipspot" /></main> }) }))
// 路由那一节写的几种特例
function Links() {
  const deep = useRef(null); useEffect(() => { const l = [['deep', {}], ['near', { root: deep.current.closest('[data-page]'), rootMargin: '300px' }]].map(([name, how]) => { const o = new IntersectionObserver(l => { for (const e of l) if (e.isIntersecting) lab.count(name) }, how); o.observe(deep.current); return o }); return () => { for (const o of l) o.disconnect() } }, [])
  return <main id="links"><h1>链接</h1><form action="/find"><input name="q" id="q" defaultValue="豆腐" /><button id="search">搜</button></form><p><a href="/img/teal-10x10.svg" download="a.svg" id="down">下载</a> <a href="/flow" target="_blank" id="blank">另开一页</a> <a href="/flow" id="leave">走</a> <a href="/find?q=x" id="tofind">找</a></p><div style={{ height: 1600 }} /><p ref={deep}>很靠下</p></main>
}
const Find = () => <main id="find"><h1>找“{useUrl().searchParams.get('q')}”</h1><input id="eager" autoFocus /></main>
// 同一首歌在一页里出现两次
const Twice = () => <main id="twice"><h1>最近听过</h1><section className="grid" id="recent"><Card id="a" /></section><h1>全部</h1><section className="grid" id="every"><Card id="b" /><Card id="a" /></section></main>

// 故意违反规矩的
const wrong = {
  all: () => <Door id="x" href="/chip" className="card" style={{ transition: 'all .3s' }}><b>写了 transition: all</b></Door>,
  far: () => <div className="far"><Door id="x" href="/chip" className="card"><h2>样子靠外层</h2></Door></div>,
  same: () => <><Thing id="x" why="头一个"><b>一</b></Thing><Thing id="x" why="又一个"><b>二</b></Thing></>,
  late: () => <button id="late" onClick={() => { for (const end = performance.now() + 90; performance.now() < end;); navigation.navigate('/chip') }}>先算再走</button>,
  nest: () => <Door id="x" href="/chip" className="card"><Thing id="y" why="套在里面"><b>套着</b></Thing></Door>,
  good: () => <Door id="x" href="/chip" className="card" style={{ transition: 'background-color .3s, box-shadow .3s' }}><h2 style={{ color: 'red' }}>没有毛病</h2></Door>,
}
const Wrong = ({ id }) => { const W = wrong[id]; return <main id="wrong"><W /></main> }

// 使用者自己的小部件：换了样子就换了地方，全靠 CSS 摆，不写过渡、不写位移。样子写在 aria-*、data-state、:checked 上的都有
function Parts() {
  const [tab, set] = useState('a'), [on, flip] = useState(false), [n, add] = useState(1)
  return <main id="parts"><h1>小部件</h1>
    <div className="tabs2"><button id="ta" onClick={() => set('a')}>做法</button><button id="tb" onClick={() => set('b')}>窍门</button><i id="line" data-state={tab} /></div>
    <button id="flip" role="switch" aria-checked={on} onClick={() => flip(!on)}><span className="track"><span id="knob" /></span>打开</button>
    <label className="check"><input type="checkbox" id="box" /><span className="track"><span id="bead" /></span></label>
    <button id="count" onClick={() => add(n => n * 1000)}><i id="heart" />{'喜欢 ' + n}</button><Card id="a" /></main>
}
// 二十个链接竖着排成一列
const Many = () => <main id="many" style={{ display: 'grid', paddingLeft: 40 }}>{Array.from({ length: 20 }, (_, i) => <a key={i} href={'/many/' + (i + 1)}>第 {i + 1} 个</a>)}</main>
const row = (path, why, page, back = 'home') => ({ path, why, page, ways: { '*': grow, direct: { in: rise, back } } }) // 哪一页去哪一页都行：这里看的是怎么动，不是谁能去谁那儿
// 有一条路由它带头的，别的路上也是它第一个动、在最上面。这一页只为这个，没有检查去
const led = { path: '/led', why: '看它带头', page: () => <main><Spot of="disc" className="corner" /></main>, ways: { home: along('disc'), direct: { in: rise, back: 'home' } } }
const table = () => pages({ led,
  home: row('/', '挑一首歌', Home, null), song: row('/songs/:id', '听这一首', Song), flow: row('/flow', '看内容怎么让位', Plain), scroll: row('/scroll', '看很长的一页怎么滚', Scroll), parts: row('/parts', '看使用者自己的小部件', Parts), kinds: row('/kinds', '看各种样子的卡片', Kinds), kind: row('/k/:id', '看这一种卡片点开以后', KindPage, 'kinds'),
  tools: row('/tools', '看借出去的东西和页签', Tools), chip: row('/chip', '看借来的那一个', Chip, 'tools'), lid: row('/lid', '看代码晚到的一页', Lid, 'tools'), boom: row('/boom', '看写坏了的一页', Boom, 'tools'), links: row('/links', '看几种特别的链接', Links), find: row('/find', '找一样东西', Find, 'links'), twice: row('/twice', '看同一首歌出现两次', Twice), many: row('/many', '看二十个链接备哪几个', Many), one: row('/many/:n', '看二十个里的一个', Nowhere, 'many'), wrong: row('/wrong/:id', '看写错了说不说', Wrong),
}, { missing: { why: '网址不对，领回首页', page: Nowhere, back: 'home' }, things: { disc: { why: '换到哪一页都能按', thing: Disc, on: ['home', 'led', 'song', 'flow', ...(q.has('pinned') ? ['scroll'] : [])] } } }), site = table()
const Peek = () => { const s = useStage(); useLayoutEffect(() => { lab.stage = s }, [s]); return <Back /> } // 返回放在页外面，各页的排法照旧
function Disc() { const [n, set] = useState(0); return <button className="disc" onClick={() => set(n + 1)}>{n}</button> }
function Where() { const { pathname } = useUrl(); lab.count('where'); return <nav id="where">{pathname}</nav> }
function App() { const slow = useLab('slow', +(q.get('slow') ?? 1)), keep = +(q.get('keep') ?? 5), press = useLab('press', q.has('nopress') ? 0 : undefined); const [n, again] = useState(0); lab.again = () => again(n + 1); return <><Stage pages={q.has('inline') ? table() : site} slow={slow} keep={keep} ahead={q.get('ahead') !== 'no'} manners={press === undefined ? undefined : { press }}><Peek /></Stage>{q.has('where') && <Where />}{q.has('aside') && <nav id="aside" style={{ position: 'fixed', top: 0, right: 0 }}><a href="/links">旁边的链接</a></nav>}{q.has('two') && <Stage pages={site} style={{ height: 100 }} />}</> }
createRoot(document.querySelector('#root')).render(q.has('strict') ? <StrictMode><App /></StrictMode> : <App />)
