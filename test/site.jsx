// 检查用的小网站：几道菜，加上平常网站都会有的事——搜索、弹窗、目录、排序、找不到。一页一种，照手册的写法写
// window.lab 是给检查用的把手。?effect 在 useEffect 里改标题；?late 计时器晚些才有；?empty 位子里不写替身；?flat 封面是纯色的一块；?video 封面是一段视频。lab.turn：计时器和侧栏里的“下一道”被按到时做的事
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Dialog, DropdownMenu } from 'radix-ui'
import { along, Back, cycle, Door, grow, pages, rise, Spot, Stage, useStage, useUrl } from 'kineko'

const q = new URLSearchParams(location.search), lab = window.lab = { set: {}, n: {}, fx: [], count: k => { lab.n[k] = (lab.n[k] ?? 0) + 1 } }
// 一处状态，检查从外面改：lab.set.名字(值)
function useLab(name, first) { const [v, set] = useState(first); useLayoutEffect(() => { lab.set[name] = set }, [name]); return v }
const Title = q.has('effect') ? ({ children }) => { useEffect(() => { document.title = children }, [children]); return null } : ({ children }) => <title>{children}</title>
const Corner = p => <Spot of="timer" className="corner" {...p} />

// ---- 菜 ----
const dishes = { a: '葱油拌面', b: '家常豆腐', c: '番茄炒蛋', d: '清蒸鱼', e: '凉拌黄瓜', f: '红烧茄子', g: '蛋炒饭', h: '冬瓜汤' }, tint = { a: 'teal', b: 'purple', c: 'orange', d: 'navy', e: 'green', f: 'maroon', g: 'olive', h: 'gray' }
const Face = ({ id }) => <article className="dish"><img src={`/img/${tint[id]}-600x450.svg`} alt="" /><div><h2>{dishes[id]}</h2><p>一句说明</p></div></article>
const Card = ({ id }) => <Door id={id} href={'/dishes/' + id} className="card"><Face id={id} /></Door>
function Home() {
  const sort = useUrl().searchParams.get('sort'), [n, add] = useState(0), ids = useLab('ids', Object.keys(dishes)), tick = useLab('tick', 0), list = sort === 'name' ? ids.toSorted((a, b) => dishes[a].localeCompare(dishes[b], 'zh')) : ids
  return <main id="home"><Title>菜谱</Title><div className="grid">{list.map(id => <Card key={id} id={id} />)}</div><div className="row"><a href="?sort=name" id="byname">按名字</a><button id="bytime" onClick={() => navigation.navigate('?sort=time')}>按时间</button><button id="add" onClick={() => add(n + 1)}>点过 {n} 下</button><b id="sort">{sort ?? '没排'}</b><small>{tick}</small></div><Corner /></main>
}
const Missing = () => <main id="missing"><h1>找不到这一页</h1></main>
function Dish({ id }) {
  useEffect(() => { lab.fx.push(`进 ${id} ${location.pathname}`); return () => { lab.fx.push('出 ' + id) } }, [id])
  return <main id="dish"><Title>{'做' + dishes[id]}</Title><div className="row"><a href="/" id="back">返回</a><a href="#s20" id="toc">直接看第 20 步</a></div><Spot of={id}><Face id={id} /></Spot>{Array.from({ length: 40 }, (_, i) => <p key={i} id={'s' + i}>第 {i} 步。小火慢慢来，别着急。</p>)}<Corner /></main>
}

// ---- 七种排法：卡片里怎么排、整页里怎么排，都在 site.css ----
// 当场拿画布录的一段视频，颜色一直在变，看得出停没停
function Film(p) {
  const r = useRef(null); useEffect(() => {
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 640; c.height = 360; let on = true, n = 0; const go = () => { g.fillStyle = `rgb(${n += 5, n % 250} 90 200)`; g.fillRect(0, 0, 640, 360); if (on) requestAnimationFrame(go) }; go(); r.current.srcObject = c.captureStream(); r.current.play().catch(() => {}); return () => { on = false }
  }, []); return <video ref={r} src="/clip.webm" muted playsInline {...p} />
}
const Shape = ({ k }) => <article className="shape">{q.has('video') ? <Film className="pic" /> : q.has('flat') ? <i className="pic" /> : <img className="pic" src={`/img/teal-${600 + k}x900.svg`} alt="" />}<div className="text"><h2 className="name">第 {k + 1} 种</h2><p className="note">一句短短的说明。</p></div><button className="like">收藏</button></article>
const Shapes = () => { const all = useLab('shapes', [0, 1, 2, 3, 4, 5, 6]); return <main id="shapes"><div className="column">{all.map(k => <Door key={k} id={'k' + k} href={'/shapes/' + k} className={'card k' + k}><Shape k={k} /></Door>)}</div></main> }
const ShapePage = ({ k: at, k = +at }) => <main id="shape"><div className="column"><a href="/shapes" id="back">返回</a><Spot of={'k' + k} className={'k' + k}><Shape k={k} /></Spot>{Array.from({ length: 30 }, (_, i) => <p key={i} className="box" id={'s' + i}>第 {i} 场</p>)}</div></main>
// 横着滚的一排
const Row = () => <main id="row"><h1>横着滚</h1><div className="scroller" id="scroller">{[0, 1, 2, 3, 4, 5, 6].map(k => <Door key={k} id={'k' + k} href={'/shapes/' + k} className={'card k' + k}><Shape k={k} /></Door>)}</div><div style={{ height: 1500 }} /></main>

// ---- 没有标签包着的字 ----
const Said = () => <><i className="pic" />卡片里直接写的字</>
const Talk = () => <main id="talk"><Door id="t1" href="/talk/1" className="card line"><Said /></Door><Door id="t2" href="/plain" className="card line">整张卡片只有这一行字</Door><Door id="t3" href="/plain" className="card">这张没写排法，字也没包</Door></main>
const TalkPage = () => <main id="talkpage"><div id="beside">位子旁边直接写的字<Spot of="t1" className="line">{!q.has('empty') && <Said />}</Spot></div><p id="wrapped">包了标签的一句话</p></main>

// ---- 搜索、弹窗、自己在动的列表 ----
function Search() { const r = useRef(null); useEffect(() => { r.current.focus() }, []); return <main id="search"><Title>搜索</Title><input id="kw" ref={r} placeholder="搜点什么" /></main> }
const Hub = () => <main id="hub"><Title>入口</Title><Door id="find" href="/search" className="card"><b>搜一道菜</b></Door><a href="/search" id="plainlink">普通链接去搜索</a></main>
function Pop() {
  const [n, set] = useState(0)
  return <main id="pop"><Title>弹窗</Title><div className="row">
    <Dialog.Root><Dialog.Trigger id="ask">删掉</Dialog.Trigger><Dialog.Portal><Dialog.Overlay id="mask" className="mask" /><Dialog.Content className="dialog"><Dialog.Title>确认删掉？</Dialog.Title><Dialog.Description>删了就没有了</Dialog.Description><Dialog.Close>取消</Dialog.Close></Dialog.Content></Dialog.Portal></Dialog.Root>
    <DropdownMenu.Root><DropdownMenu.Trigger id="more">更多</DropdownMenu.Trigger><DropdownMenu.Portal><DropdownMenu.Content className="menu"><DropdownMenu.Item>一项</DropdownMenu.Item></DropdownMenu.Content></DropdownMenu.Portal></DropdownMenu.Root>
    <button id="count" onClick={() => set(n + 1)}>{n}</button></div><Corner onClick={() => lab.count('timer')} /></main>
}
const Sway = () => <main id="sway"><div className="sway"><Card id="d" /></div></main>

// ---- 计时器：每一页都在，点它做什么写在各页的位子上 ----
const Knob = () => <main id="knob"><Spot of="timer" className="middle" onClick={() => navigation.navigate('/knob/2')} /></main>, Knob2 = () => <main id="knob2"><h1>第二页</h1><Spot of="timer" className="middle" onClick={() => history.back()} /></main>
// 计时器的位子排在卡片的位子下面
const Under = ({ id }) => <main id="under"><Spot of={id}>{!q.has('empty') && <Face id={id} />}</Spot><Spot of="timer" className="inline" /><div style={{ height: 1500 }} /></main>, UnderList = () => <main id="underlist"><Door id="a" href="/under/a" className="card"><Face id="a" /></Door><Corner /></main>
// 晚些才有、撤掉：组件自己还空的
function Timer() { const [n, set] = useState(0), sour = useLab('sour', false), here = useLab('timer', !q.has('late')); lab.count('render'); if (!here) return null; if (sour) throw new Error('计时器坏了'); return <button className="timer" aria-label="计时器" onClick={() => { set(n + 1); lab.turn?.() }}>{n}</button> }
// 手册“跟着别的值动”里的写法
function Pulse({ every }) {
  const stage = useStage(); useEffect(() => { const a = stage.engine.begin({ purpose: 'decor' }), beat = stage.engine.value('beat'); a.feed(beat, cycle(every, p => Math.cos(2 * Math.PI * p))); a.rule({ on: stage.cell('timer', 'scale'), op: 'mul', inputs: [beat], fn: b => 1 + .1 * b }); return () => a.end() }, [stage, every]); return null
}

const row = (path, why, page, back = 'home') => ({ path, why, page, ways: { '*': grow, direct: { in: rise, back } } }) // 哪一页去哪一页都行：这里看的是怎么动，不是谁能去谁那儿
// 有一条路由它带头的，别的路上也是它第一个动、在最上面。这一页只为这个，没有检查去
const led = { path: '/led', why: '看它带头', page: () => <main><Spot of="timer" className="corner" /></main>, ways: { home: along('timer'), direct: { in: rise, back: 'home' } } }
const site = pages({ led,
  home: row('/', '挑一道菜', Home, null), dish: row('/dishes/:id', '照着做这一道', ({ id }) => dishes[id] ? <Dish id={id} /> : <Missing />), search: row('/search', '记得名字，直接找', Search), hub: row('/hub', '从这里去搜', Hub), pop: row('/pop', '删掉不要的', Pop), sway: row('/sway', '看自己在动的一排', Sway),
  shapes: row('/shapes', '比较七种排法', Shapes), shape: row('/shapes/:k', '看这一种排法', ShapePage, 'shapes'), row: row('/row', '横着翻', Row), talk: row('/talk', '看没包标签的字', Talk), said: row('/talk/1', '看那几个字坐在哪', TalkPage, 'talk'), plain: row('/plain', '看平常的一页', () => <main id="plain"><h1>另一页</h1></main>),
  knob: row('/knob', '点计时器往里走', Knob), knob2: row('/knob/2', '点计时器往回走', Knob2, 'knob'), unders: row('/under', '挑一道计时器在下面的', UnderList), under: row('/under/:id', '看计时器排在下面', Under, 'unders'),
}, { missing: { why: '网址不对，领回首页', page: Missing, back: 'home' }, things: { timer: { why: '哪一页都看得到还剩多久', thing: Timer, on: ['home', 'led', 'dish', 'pop', 'knob', 'knob2', 'unders', 'under'] } } })
function Side() { const { pathname } = useUrl(); return <nav id="side">{[['/', '菜谱'], ['/search', '搜索'], ['/dishes/f', '今天做这个'], ['/pop', '弹窗']].map(([to, name]) => <a key={to} href={to} aria-current={pathname === to ? 'page' : undefined}>{name}</a>)}<button id="skip" onClick={() => lab.turn?.()}>下一道</button></nav> }
const Peek = () => { const s = useStage(); useLayoutEffect(() => { lab.stage = s }, [s]); return <Back /> } // 返回放在页外面，各页的排法照旧
function App() { const slow = useLab('slow', 1), every = useLab('every', 0); return <div className="app"><Side /><Stage pages={site} slow={slow} className="stage">{every > 0 && <Pulse every={every} />}<Peek /></Stage></div> }
createRoot(document.querySelector('#root')).render(<App />)
