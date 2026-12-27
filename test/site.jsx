// 检查用的小网站：几道菜，加上平常网站都会有的事——搜索、弹窗、目录、排序、找不到。一页一种，照手册的写法写
// window.lab 是给检查用的把手。?effect 在 useEffect 里改标题；?late 计时器晚些才有；?empty 位子里不写替身；?flat 封面是纯色的一块
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Dialog, DropdownMenu } from 'radix-ui'
import { cycle, Door, Spot, Stage, Thing, useStage, useUrl } from 'kineko'

const q = new URLSearchParams(location.search), lab = window.lab = { set: {}, n: {}, fx: [], count: k => { lab.n[k] = (lab.n[k] ?? 0) + 1 } }
// 一处状态，检查从外面改：lab.set.名字(值)
function useLab(name, first) { const [v, set] = useState(first); useLayoutEffect(() => { lab.set[name] = set }, [name]); return v }
const Title = q.has('effect') ? ({ children }) => { useEffect(() => { document.title = children }, [children]); return null } : ({ children }) => <title>{children}</title>
const Corner = p => <Spot of="timer" className="corner" {...p} />

// ---- 菜 ----
const dishes = { a: '葱油拌面', b: '家常豆腐', c: '番茄炒蛋', d: '清蒸鱼', e: '凉拌黄瓜', f: '红烧茄子', g: '蛋炒饭', h: '冬瓜汤' }, tint = { a: 'teal', b: 'purple', c: 'orange', d: 'navy', e: 'green', f: 'maroon', g: 'olive', h: 'gray' }
const Face = ({ id }) => <article className="dish"><img src={`/img/${tint[id]}-600x450.svg`} alt="" /><div><h2>{dishes[id]}</h2><p>一句说明</p></div></article>
const Card = ({ id }) => <Door id={id} href={'/dishes/' + id} className="card"><Face id={id} /></Door>
function Home({ sort }) {
  const [n, add] = useState(0), ids = useLab('ids', Object.keys(dishes)), tick = useLab('tick', 0), list = sort === 'name' ? ids.toSorted((a, b) => dishes[a].localeCompare(dishes[b], 'zh')) : ids
  return <main id="home"><Title>菜谱</Title><div className="grid">{list.map(id => <Card key={id} id={id} />)}</div><div className="row"><a href="?sort=name" id="byname">按名字</a><button id="bytime" onClick={() => navigation.navigate('?sort=time')}>按时间</button><button id="add" onClick={() => add(n + 1)}>点过 {n} 下</button><b id="sort">{sort ?? '没排'}</b><small>{tick}</small></div><Corner /></main>
}
function Dish({ id }) {
  useEffect(() => { lab.fx.push(`进 ${id} ${location.pathname}`); return () => { lab.fx.push('出 ' + id) } }, [id])
  return <main id="dish"><Title>{'做' + dishes[id]}</Title><div className="row"><a href="/" id="back">返回</a><a href="#s20" id="toc">直接看第 20 步</a></div><Spot of={id}><Face id={id} /></Spot>{Array.from({ length: 40 }, (_, i) => <p key={i} id={'s' + i}>第 {i} 步。小火慢慢来，别着急。</p>)}<Corner /></main>
}

// ---- 七种排法：卡片里怎么排、整页里怎么排，都在 site.css ----
const Shape = ({ k }) => <article className="shape">{q.has('flat') ? <i className="pic" /> : <img className="pic" src={`/img/teal-${600 + k}x900.svg`} alt="" />}<div className="text"><h2 className="name">第 {k + 1} 种</h2><p className="note">一句短短的说明。</p></div><button className="like">收藏</button></article>
const Shapes = () => { const all = useLab('shapes', [0, 1, 2, 3, 4, 5, 6]); return <main id="shapes"><div className="column">{all.map(k => <Door key={k} id={'k' + k} href={'/shapes/' + k} className={'card k' + k}><Shape k={k} /></Door>)}</div></main> }
const ShapePage = ({ k }) => <main id="shape"><div className="column"><a href="/shapes" id="back">返回</a><Spot of={'k' + k} className={'k' + k}><Shape k={k} /></Spot>{Array.from({ length: 30 }, (_, i) => <p key={i} className="box" id={'s' + i}>第 {i} 场</p>)}</div></main>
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
function Timer() { const [n, set] = useState(0), sour = useLab('sour', false); lab.count('render'); if (sour) throw new Error('计时器坏了'); return <button className="timer" aria-label="计时器" onClick={() => set(n + 1)}>{n}</button> }
// 手册“跟着别的值动”里的写法
function Pulse({ every }) {
  const stage = useStage(); useEffect(() => { const a = stage.engine.begin({ purpose: 'decor' }), beat = stage.engine.value('beat'); a.feed(beat, cycle(every, p => Math.cos(2 * Math.PI * p))); a.rule({ on: stage.cell('timer', 'scale'), op: 'mul', inputs: [beat], fn: b => 1 + .1 * b }); return () => a.end() }, [stage, every]); return null
}

const views = { '/shapes': Shapes, '/row': Row, '/talk': Talk, '/talk/1': TalkPage, '/plain': () => <main id="plain"><h1>另一页</h1></main>, '/search': Search, '/hub': Hub, '/pop': Pop, '/sway': Sway, '/knob': Knob, '/knob/2': Knob2, '/under': UnderList }
const view = url => { const p = url.pathname, V = views[p], m = p.match(/^\/(dishes|under|shapes)\/(\w)$/); if (V) return <V />; if (p === '/') return <Home sort={url.searchParams.get('sort')} />; if (m && m[1] === 'shapes') return <ShapePage k={+m[2]} />; if (m && dishes[m[2]]) return m[1] === 'dishes' ? <Dish id={m[2]} /> : <Under id={m[2]} />; return <main id="missing"><h1>找不到这一页</h1></main> }
function Side() { const { pathname } = useUrl(); return <nav id="side">{[['/', '菜谱'], ['/search', '搜索'], ['/dishes/f', '今天做这个'], ['/pop', '弹窗']].map(([to, name]) => <a key={to} href={to} aria-current={pathname === to ? 'page' : undefined}>{name}</a>)}</nav> }
const Peek = () => { const s = useStage(); useLayoutEffect(() => { lab.stage = s }, [s]); return null }
function App() { const slow = useLab('slow', 1), timer = useLab('timer', !q.has('late')), every = useLab('every', 0); return <div className="app"><Side /><Stage view={view} slow={slow} className="stage">{timer && <Thing id="timer" role="anchor"><Timer /></Thing>}{every > 0 && <Pulse every={every} />}<Peek /></Stage></div> }
createRoot(document.querySelector('#root')).render(<App />)
