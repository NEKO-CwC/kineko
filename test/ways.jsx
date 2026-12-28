// 照来去表写的小应用：几道菜。每一种来去都有一页，还有几处故意不写的
import { StrictMode, useEffect, useLayoutEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { along, Back, beat, beside, cycle, Door, Follow, follow, grow, navigate, pages, Panel, rise, Spot, Stage, Thing, useOpen, useSettled, useStage, useUrl, way } from 'kineko'

const q = new URLSearchParams(location.search), lab = window.lab = {}
const dishes = [['noodles', '葱油拌面', 'tomato'], ['tofu', '家常豆腐', 'teal'], ['soup', '番茄蛋汤', 'goldenrod']].map(([id, name, color]) => ({ id, name, color })), find = id => dishes.find(d => d.id === id)
function DishFace({ id }) { const d = find(id), [n, set] = useState(0); return <article className="face"><i style={{ background: d?.color }} /><h2>{d?.name}</h2><button className="like" onClick={() => set(n + 1)}>赞 {n}</button></article> }
if (q.has('tall')) sessionStorage.tall = 1 // 首页上面空出一大截，刷新以后还是
const Home = () => <main id="home">{sessionStorage.tall && <div className="far" />}<header><h1>今天做什么</h1><Spot of="timer" className="clock" /></header><section className="grid">{dishes.map(d => <Door key={d.id} href={'/dishes/' + d.id} className="card" />)}</section><nav><a id="to-search" href="/search">找一道</a>{q.has('stray') && <a id="to-share" href="/share">没写的路</a>}<a id="to-note" href="/notes/salt">盐</a><a id="to-bad" href="/bad">坏的</a><a id="to-file" href="/menu.pdf">菜单</a><a id="to-tools" href="/tools">试几样</a></nav><Arrived />{sessionStorage.tall && <div className="far" />}</main>
const Search = () => <main id="search"><Back id="back">返回</Back><input placeholder="菜名" />{dishes.slice(1).map(d => <Door key={d.id} href={'/dishes/' + d.id} className="card wide" />)}</main>
function Dish({ id }) { const i = dishes.findIndex(d => d.id === id); return <main id="dish" data-id={id}><Back id="back">{to => '回' + to.name}</Back><Spot of="timer" className="clock" /><Spot className="big" /><p>照着做这一道。</p><nav>{dishes[i - 1] && <a id="prev" rel="prev" href={'/dishes/' + dishes[i - 1].id}>上一道</a>}{dishes[i + 1] && <a id="next" rel="next" href={'/dishes/' + dishes[i + 1].id}>下一道</a>}<a id="to-cook" href={`/dishes/${id}/cook`}>开始做</a><a id="to-pay" href="/pay">买菜</a><a id="to-home" href="/">首页</a></nav></main> }
const Cook = ({ id }) => <main id="cook"><Back id="back">返回</Back><Spot of="timer" className="clock large" /><h1>{find(id)?.name}</h1><p className="step">第一步：烧油。</p><p className="step">第二步：下葱。</p></main>
const Day = ({ n }) => <main id="day" data-n={n}><Back id="back">返回</Back><nav><a id="next" className="flip" href={'/days/' + (+n + 1)}>{q.has('named') ? `第${+n + 1}天` : '下一天'}</a><a id="buy" className="flip" href="/pay">买菜</a></nav>{q.has('also') && <nav>{[2, 3, 4].map(k => <a key={k} className="also" href={'/days/' + (+n + k)}>也看第{+n + k}天</a>)}</nav>}</main> // 每一页的“下一天”都在同一处，窄窄的
const Guide = () => <main id="guide"><Back id="back">返回</Back><h2 id="fire" className="far">火候</h2><h2 id="knife" className="far">刀工</h2><p className="far">完</p></main>
const Bar = () => <header id="bar">{[['home', '/'], ['guide', '/guide'], ['knife', '/guide#knife'], ['fish', '/guide?only=fish']].map(([id, href]) => <a key={id} id={'bar-' + id} href={href}>{id}</a>)}</header> // 写在 Stage 外面的顶栏
const Pay = () => <main id="pay"><Back id="back">返回</Back><a id="to-done" href="/done">付了</a><button id="paid" onClick={() => navigate('/done', { replace: true })}>付了，不留这一步</button></main>
const Done = () => <main id="done"><Back id="back">回首页</Back><p>付好了</p></main>
const Note = ({ slug }) => <main id="note"><Back id="back">返回</Back><p>{slug}</p></main>
const Share = () => <main id="share">{q.has('noback') ? null : <Back id="back">返回</Back>}<p>别人发来的</p></main>
const Bad = () => { throw new Error('这一页坏了') }
const Missing = () => <main id="missing"><Back id="back">回首页</Back>{q.has('lostclock') && <Spot of="timer" className="clock" />}<p>没有这一页</p></main>, Broken = () => <main id="broken"><Back id="back">返回</Back><p>这一页出错了</p></main>
const Timer = () => <button className="timer">12:00</button>
// 到了没有：眼前这一页停稳以后才是 1
const Arrived = () => { const on = useSettled(); return <b className="arrived" data-on={+on} /> }
// 跟着动的几样；开合的一块；会飞到下一页的一样
let drawn = 0; lab.level = 0
function Tools() {
  const [n, set] = useState(0), [open, turn] = useState(false), [on, show] = useState(true); lab.set = { n: set, open: turn, on: show }; lab.drawn = ++drawn
  return <main id="tools"><Back id="back">返回</Back><Arrived /><div className="row">
    <Follow id="beat" className="block" value={beat(400)} as={b => ({ scale: 1 + .2 * b, y: -20 * b })} />
    <Follow id="live" className="block" value={() => lab.level} as={v => ({ scale: 1 + v, brightness: 1 + v, opacity: 1 - v / 2 })} />
    <Follow id="num" className="block" value={n} as={v => ({ x: v })} />
    <Follow id="more" className="block" value={() => lab.level} as={v => v > .4 ? { x: 0, y: 40 * v } : { x: 0 }} />
    {on && <Follow id="wave" className="block" value={cycle(600, p => Math.sin(2 * Math.PI * p))} as={v => ({ rotate: 10 * v })} />}
  </div><Panel why="改一处写错的" open={open} className="sheet"><p>一块</p></Panel><p id="below">下面的</p><a id="to-jar" href="/jars/plum"><Thing why="看清楚这一罐" id="plum"><i className="jar" /></Thing></a>{q.has('nowhy') && <Panel open><p>没写</p></Panel>}{q.has('nowhy2') && <Thing id="x"><i /></Thing>}</main>
}
const Jar = ({ id }) => <main id="jarpage"><Back id="back">返回</Back><Spot of={id} className="bigjar" /></main>

const all = q.has('allslow') ? { slow: 3 } : q.has('allglide') ? { law: 'glide' } : undefined // 整个站的
const feel = q.has('slowly') ? { slow: 3 } : q.has('glide') ? { law: 'glide' } : q.has('shrink') ? { shrink: .5 } : q.has('full') ? { beside: '100%' } : q.has('early') ? { law: ({ from, to, t0, k }) => { const d = from - to, e = t => Math.exp(-.7 * k * Math.max(0, t - t0)); return { at: t => to + d * e(t), vel: t => -.7 * k * d * e(t), rest: t0 + 150 } } } : {} // early：停下的时刻写早了的规律
const table = {
  home: { path: '/', why: '挑今天做什么', page: Home, ways: { direct: { in: rise, back: null } } },
  search: { path: '/search', why: '记得名字，直接找到那一道', page: Search, ways: { home: beside(feel), direct: { in: rise, back: 'home' } } },
  dish: { path: '/dishes/:id', why: '照着做这一道菜', page: Dish, card: DishFace, ways: { home: grow(feel), search: grow, dish: beside, direct: { in: rise, back: 'home' } } },
  cook: { path: '/dishes/:id/cook', why: '手上有油，只看这一步和还剩几分钟', page: Cook, ways: { dish: along('timer', feel), direct: { in: rise, back: 'dish' } } },
  tools: { path: '/tools', why: '试跟着动的几样', page: Tools, ways: { home: q.has('repeat') ? rise({ repeat: true }) : rise, direct: { in: rise, back: 'home' } } },
  jar: { path: '/jars/:id', why: '看清楚一罐', page: Jar, ways: { tools: rise, direct: { in: rise, back: 'tools' } } },
  day: { path: '/days/:n', why: '翻到那一天，看吃了什么', page: Day, ways: { day: beside, direct: { in: rise, back: 'home' } } },
  guide: { path: '/guide', why: '学一样手法', page: Guide, ways: { home: beside, direct: { in: rise, back: 'home' } } },
  pay: { path: '/pay', why: '把要买的菜付掉', page: Pay, ways: { dish: rise, day: rise, direct: { in: rise, back: 'home' } } },
  done: { path: '/done', why: '知道钱付成了', page: Done, ways: { pay: { in: rise, back: 'home' }, direct: { in: rise, back: 'home' } } },
  note: { path: '/notes/:slug', why: '查一样调料怎么用', page: Note, ways: { home: way({ enter: { x: '100%' }, leave: { x: '-30%', opacity: .5 } }), direct: { in: beside, back: 'home' } } },
  share: { path: '/share', why: '别人发来的一道，看一眼要不要留', page: Share, ways: { direct: { in: rise, back: 'home' } } },
  bad: { path: '/bad', why: '试一页出错的', page: Bad, ways: { '*': rise, direct: { in: rise, back: 'home' } } },
}
const Alone = () => <main id="alone"><Arrived /><p>只有这一页，没有一直在的东西</p></main> // 没有别的东西会把舞台叫起来
export const site = lab.site = q.has('alone') ? pages({ alone: { path: '/', why: '看一眼就走', page: Alone, ways: { direct: { in: rise, back: null } } } }) : pages(table, { base: q.get('base') ?? '/', missing: { why: '网址不对，领回首页', page: Missing, back: 'home' }, broken: q.has('nobroken') ? undefined : { why: '出错了也有路回去', page: Broken }, things: { timer: { why: '离开灶台也看得到还剩几分钟', thing: Timer, on: ['home', 'dish', 'cook', ...(q.has('shy') ? ['search'] : []), ...(q.has('lostclock') ? ['missing'] : [])], moves: q.has('moves') ? follow(beat(400), b => ({ scale: 1 + .2 * b })) : undefined } } })
// 写错的表：开发时要报得出是哪几处
lab.wrong = () => { const bad = { home: { path: '/', page: Home, ways: { direct: { in: rise, back: 'home' } } }, a: { path: 'a', why: '一样', page: Home, ways: { nowhere: grow } }, b: { path: '/b/:id', why: '一样', page: Home, ways: { a: way({ enter: { x: '20px' } }), direct: { in: rise, back: 'c' } } }, c: { path: '/c/:x', why: '三', ways: { a: 'grow', direct: { in: along('clock'), back: 'b' } } } }; try { pages(bad); return '' } catch (e) { return e.message } }
const Peek = () => { const s = useStage(); useLayoutEffect(() => { lab.stage = s }, [s]); return null }
function App() { const [slow, set] = useState(+(q.get('slow') ?? 1)); lab.slow = set; useEffect(() => { lab.ran = (lab.ran ?? 0) + 1 }, []); /* 有 useEffect 的，严格模式要等画过一帧才收一次再开一次 */ return <>{q.has('bar') && <Bar />}<Stage pages={site} slow={slow} manners={all}><Peek /></Stage></> }
createRoot(document.querySelector('#root')).render(q.has('strict') ? <StrictMode><App /></StrictMode> : <App />)
