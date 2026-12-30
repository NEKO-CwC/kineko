// 手册里教的写法，类型都要过
import { useSpotData, usePageScroll, along, Back, beat, beside, cycle, Door, Follow, follow, func, grow, navigate, pages, Panel, rise, Spot, Stage, Thing, useOpen, useSettled, useStage, useUrl, way, type Law, type Manners } from 'kineko'
import { lazy, Suspense, useRef, useState } from 'react'

const Clock = () => <b>1</b>, soft: Law = ({ from, to, t0, k }) => ({ at: t => (t < t0 ? from : to), vel: () => 0, rest: t0 + 1 / k })
export const site = pages({
  home: { path: '/', why: '挑一道', page: Home, ways: { direct: { in: rise, back: null } } },
  find: { path: '/find', why: '找一道', page: () => null, ways: { home: beside, direct: { in: beside, back: 'home' } } },
  dish: { path: '/dishes/:id', why: '照着做', page: Dish, card: Photo, ways: { home: grow({ slow: 1.4, page: 20 }), find: grow, dish: beside({ repeat: true, beside: 40 }), direct: { in: rise, back: 'home' } } },
  cook: { path: '/dishes/:id/cook/:step', why: '只看这一步', page: ({ id, step }: { id: string; step: string }) => <p>{id}{step}</p>, ways: { dish: along('timer', { law: 'glide' }), direct: { in: along('timer'), back: 'dish' } } },
  pay: { path: '/pay', why: '付掉', page: () => null, ways: { dish: way({ enter: { x: '100%' }, leave: { x: '-30%', opacity: 0.5 } })({ slow: 2 }), direct: { in: rise, back: 'home' } } },
  done: { path: '/done', why: '知道付成了', page: () => null, ways: { pay: { in: rise({ law: soft }), back: 'home' }, '*': rise, direct: { in: rise, back: 'home' } } },
}, {
  base: '/app/',
  things: { timer: { arc: { height: 60, bounce: 8 }, why: '还剩几分钟', thing: Clock, on: ['home', 'dish'], moves: follow(beat(1000), b => ({ scale: 1 + 0.02 * b })) }, disc: { arc: -20, why: '在放什么', thing: Clock, on: ['home'], moves: follow(() => Math.random(), v => ({ brightness: v, rotate: 3 })) } },
  missing: { why: '网址不对', page: () => <Back>回首页</Back>, back: 'home' },
  broken: { why: '出错了也有路回去', page: () => <Back>{to => to.name + to.why + to.href}</Back> },
})
export const links: string[] = [site.href('home'), site.href('dish', { id: 'a' }), site.href('cook', { id: 'a', step: '1' })]
const manners: Partial<Manners> = { page: 24, press: 0, beside: 40, shrink: 0.9 }
export const App = () => <Stage pages={site} slow={3} keep={2} ahead={false} manners={manners} className="h-full"><Quiet /></Stage>
export const Soft = () => <Stage pages={site} manners={{ law: soft, slow: 0.8, repeat: true, page: 20 }} />
function Home() {
  const [open, set] = useState(false), spot = useRef<HTMLDivElement>(null), { pathname } = useUrl()
  return <main><Door href="/dishes/a" /><Door id="a" href="/dishes/a" className="card" aria-label="名字" data-testid="a"><Photo id="a" /></Door><Spot of="a" ref={spot} onClick={e => e.currentTarget.id} data-testid="b"><Photo id="a" /></Spot><Spot of="timer" className="fixed" /><button onClick={() => set(!open)}>{pathname}</button><Panel why="改一改" open={open} from="left" className="box"><p>内容</p></Panel><Thing why="看清楚它" id="jar" role="secondary"><img alt="" /></Thing></main>
}
function Dish({ id }: { id: string }) { return <main><Back className="x" onClick={e => e.preventDefault()}>返回</Back><Spot /><Spot className="big">{id}</Spot><Follow value={beat(500)} as={b => ({ y: -4 * b })} className="inline"><i /></Follow><Follow value={0.4} as={v => ({ opacity: v })} /><Follow value={() => 1} as={v => ({ scale: v })} /><Follow value={cycle(900, p => p, 3)} as={x => ({ x })} /><Follow value={func(t => t, { rest: 900 })} as={x => ({ x })} /></main> }
function Photo({ id }: { id: string }) { const open: boolean = useOpen(), settled: boolean = useSettled(); return open && settled ? <img alt={id} /> : null }
function Quiet() { const { after, prepare } = useStage(); after(() => prepare('/find')); prepare(new URL('/find', location.href)); return <button onClick={() => { navigate('/find'); navigate(new URL('/find', location.href), { replace: true }) }}>去</button> }
const Later = lazy(async () => ({ default: Home }))
export const Wait = () => <Suspense fallback={<main aria-busy="true" />}><Later /></Suspense>

const products = pages({
  item: { path: '/shop/:shop?id=:id&color=:color', why: '看货品', page: ({shop, id, color}: {shop:string,id:string,color:string}) => <div>{shop}{id}{color}</div>, ways: { direct: {in:rise,back:null} } }
})
products.href('item',{shop:'a',id:'b',color:'c'})
// @ts-expect-error 声明了 color，不能漏掉
products.href('item',{shop:'a',id:'b'})

function Scroll() {
  const y = usePageScroll()
  const data = useSpotData<{ title: string }>()
  const source = { read: () => 1, wake: (f: () => void) => () => {} }
  follow(source, x => ({ scaleX: x, scaleY: 2 }))
  return <Spot data={{ title: 'a' }}><Follow value={y} as={v => ({ scaleY: v })}>{data?.title}</Follow></Spot>
}
