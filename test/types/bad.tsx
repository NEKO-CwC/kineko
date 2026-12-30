// 写错的，类型要拦得住。哪一行没拦住，tsc 会说这个 @ts-expect-error 是多余的
import { usePageScroll, along, Back, beat, beside, Door, Follow, follow, grow, pages, Panel, rise, Spot, Stage, Thing, useStage, way } from 'kineko'
const P = () => null, Q = ({ id }: { id: string }) => <p>{id}</p>, home = { path: '/', why: '挑一道', page: P, ways: { direct: { in: rise, back: null } } } as const

// ---- 来去表 ----
// @ts-expect-error 没写为什么
pages({ home: { path: '/', page: P, ways: { direct: { in: rise, back: null } } } })
// @ts-expect-error 没写直接打开时怎样
pages({ home: { path: '/', why: '一', page: P, ways: {} } })
// @ts-expect-error 直接打开的，没写返回去哪
pages({ home: { path: '/', why: '一', page: P, ways: { direct: { in: rise } } } })
pages({
  home,
  // @ts-expect-error 从没有的那一页来
  a: { path: '/a', why: '二', page: P, ways: { hom: grow, direct: { in: rise, back: 'home' } } },
})
pages({
  home,
  // @ts-expect-error 返回去没有的那一页
  a: { path: '/a', why: '二', page: P, ways: { direct: { in: rise, back: 'hom' } } },
})
pages({
  home,
  // @ts-expect-error 返回去自己
  a: { path: '/a', why: '二', page: P, ways: { direct: { in: rise, back: 'a' } } },
})
pages({
  home,
  // @ts-expect-error 这一页要 id，网址里没有
  a: { path: '/a', why: '二', page: Q, ways: { direct: { in: rise, back: 'home' } } },
})
pages({
  home,
  // @ts-expect-error 卡片要 id，网址里叫 name
  a: { path: '/a/:name', why: '二', page: P, card: Q, ways: { direct: { in: rise, back: 'home' } } },
})
pages({
  home,
  // @ts-expect-error 关系写成了字
  a: { path: '/a', why: '二', page: P, ways: { home: 'grow', direct: { in: rise, back: 'home' } } },
})
pages({
  home,
  // @ts-expect-error 只写了返回，没写怎么进
  a: { path: '/a', why: '二', page: P, ways: { home: { back: 'home' }, direct: { in: rise, back: 'home' } } },
})
// @ts-expect-error 一直在的东西没写为什么
pages({ home }, { things: { t: { thing: P, on: ['home'] } } })
// @ts-expect-error 它在没有的那一页有位子
pages({ home }, { things: { t: { why: '一直看得到', thing: P, on: ['hom'] } } })
// @ts-expect-error 网址不对的那一页没写返回去哪
pages({ home }, { missing: { why: '领回首页', page: P } })
const site = pages({ home, a: { path: '/a/:id', why: '二', page: Q, ways: { home: grow, direct: { in: rise, back: 'home' } } } })
// @ts-expect-error 没有这一页
site.href('b')
// @ts-expect-error 要写 id
site.href('a')
// @ts-expect-error 参数叫 id
site.href('a', { name: 'x' })
// @ts-expect-error 没有这一项
export const f1 = grow({ speeed: 2 })
// @ts-expect-error 按下去的样子不是哪一条路的事，写在 Stage 上
export const f2 = grow({ press: 0 })
// @ts-expect-error 没有这种规律
export const f3 = beside({ law: 'bounce' })
// @ts-expect-error 要写是哪一样东西
export const f4 = along()
// @ts-expect-error 没有这一样
export const f5 = way({ enter: { left: 3 } })
// @ts-expect-error 写字只认百分数
export const f52 = way({ enter: { x: '20px' } })
// @ts-expect-error 样子里没有 width
export const f6 = follow(beat(500), v => ({ width: v }))
// @ts-expect-error 写在表里的，不收一个不变的数
export const f7 = follow(3, v => ({ scale: v }))

// ---- 组件 ----
// @ts-expect-error 没写 pages
export const a = <Stage />
// @ts-expect-error 没写 href
export const b = <Door id="a">x</Door>
// @ts-expect-error 没有这个角色
export const e = <Thing why="看清楚" id="a" role="hero">x</Thing>
// @ts-expect-error 没有这一边
export const f = <Panel why="改一改" open from="center">x</Panel>
// @ts-expect-error 没有这一项
export const g = <Stage pages={site} manners={{ bounce: 1 }} />
// @ts-expect-error Thing 不收 className，写到里面自己的元素上
export const h = <Thing why="看清楚" id="a" className="x">x</Thing>
// @ts-expect-error 去哪一页写在 href 上，没有 to
export const j = <Door to="/a">x</Door>
// @ts-expect-error 没写 id，位子找不到它
export const k = <Thing why="看清楚">x</Thing>
// @ts-expect-error Thing 里没写内容
export const l = <Thing why="看清楚" id="a" />
// @ts-expect-error 没写为什么有它
export const l2 = <Thing id="a">x</Thing>
// @ts-expect-error 没写 open，不知道开着还是关着
export const m = <Panel why="改一改">x</Panel>
// @ts-expect-error 没写为什么要打开它
export const m2 = <Panel open>x</Panel>
// @ts-expect-error 返回去哪由表定，不收 href
export const n = <Back href="/">返回</Back>
// @ts-expect-error 没写跟着什么
export const o = <Follow as={v => ({ scale: v })} />
// @ts-expect-error of 是名字
export const p = <Spot of={3} />
export function I() {
  const s = useStage()
  // @ts-expect-error prepare 收一个网址，不收一串
  s.prepare(['/a', '/b'])
  return null
}

// @ts-expect-error 只读两个方向
usePageScroll('z')
// @ts-expect-error 要能退订
follow({ read: () => 1, wake: () => {} }, b => ({ scaleY: b }))
// @ts-expect-error 预备开关只收布尔值
pages({ home: { ...home, ahead: 'no' } })
// @ts-expect-error 弧高用像素数
pages({ home }, { things: { token: { why: '指路', thing: P, on: ['home'], arc: 'high' } } })
