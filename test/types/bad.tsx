// 写错的，类型要拦得住。哪一行没拦住，tsc 会说这个 @ts-expect-error 是多余的
import { Door, Panel, Spot, Stage, Thing, useStage } from 'kineko'
// @ts-expect-error 没写 view
export const a = <Stage />
// @ts-expect-error 没写 href
export const b = <Door id="a">x</Door>
// @ts-expect-error 没写 id
export const c = <Door href="/a">x</Door>
// @ts-expect-error 没写 of
export const d = <Spot />
// @ts-expect-error 没有这个角色
export const e = <Thing id="a" role="hero">x</Thing>
// @ts-expect-error 没有这一边
export const f = <Panel open from="center">x</Panel>
// @ts-expect-error 没有这一项
export const g = <Stage view={() => null} manners={{ bounce: 1 }} />
// @ts-expect-error Thing 不收 className，写到里面自己的元素上
export const h = <Thing id="a" className="x">x</Thing>
// @ts-expect-error Door 里没写内容，点开就没有东西可长大
export const i = <Door id="a" href="/a" />
// @ts-expect-error 去哪一页写在 href 上，没有 to
export const j = <Door id="a" to="/a">x</Door>
// @ts-expect-error 没写 id，位子找不到它
export const k = <Thing>x</Thing>
// @ts-expect-error Thing 里没写内容
export const l = <Thing id="a" />
// @ts-expect-error 没写 open，不知道开着还是关着
export const m = <Panel>x</Panel>
// @ts-expect-error 没有这个属性：节拍用 useStage 自己接
export const n = <Stage view={() => null} beat={120} />
// @ts-expect-error view 收到的是 URL，不是字符串
export const o = <Stage view={(url: string) => url} />
export function I() {
  const s = useStage(), on = s.cell('a', 'scale')
  // @ts-expect-error 没有这种属性
  s.cell('a', 'width')
  // @ts-expect-error clamp 要还上下两个数
  s.engine.begin().rule({ on, op: 'clamp', fn: () => 1 })
  // @ts-expect-error add 要还一个数
  s.engine.begin().rule({ on, op: 'add', fn: () => [1, 2] })
  // @ts-expect-error 随时间变的要用 func 包，直接给函数分不清是时间的函数还是每帧读一次
  s.engine.begin().feed(on, (t: number) => t)
  // @ts-expect-error prepare 收一个网址，不收一串
  s.prepare(['/a', '/b'])
  return null
}
