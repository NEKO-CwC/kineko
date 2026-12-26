// 编排：纯计算。拿账本的数，交出一份能存成文件的切换单。不认识页面，Node 里就能跑
import { spring, pos, vel, rest, times } from './spring.js'

// 这次切换里会动的量，各是一根弹簧：窗口四边离视口边的距离、卡片替身的位置和缩放、整页和替身的浓淡
const ends = ({ card, land, view }) => ({
  L: [card.x, 0], T: [card.y, 0], R: [view.w - card.x - card.w, 0], B: [view.h - card.y - card.h, 0],
  x: [card.x, land.x], y: [card.y, land.y], s: [1, land.w / card.w], page: [0, 1], card: [1, 0],
})
// 每条轨道由哪几个量拼出来。窗口靠三层只平移的容器裁出四条边，不用 clip-path
const TRACKS = {
  a: v => ({ transform: `translate(${v.L}px,${v.T}px)` }),
  b: v => ({ transform: `translate(${-v.L - v.R}px,${-v.T - v.B}px)` }),
  c: v => ({ transform: `translate(${v.R}px,${v.B}px)` }),
  card: v => ({ transform: `translate(${v.x}px,${v.y}px) scale(${v.s})`, opacity: Math.min(1, Math.max(0, v.card)) }),
  page: v => ({ opacity: Math.min(1, Math.max(0, v.page)) }),
}
const USES = { a: ['L', 'T'], b: ['L', 'R', 'T', 'B'], c: ['R', 'B'], card: ['x', 'y', 's', 'card'], page: ['page'] }

export function plan({ facts, to, state = null, at = 0, only = null }) { // to：1 点开，0 返回。state：中途改向时，上一份切换单的弹簧
  const E = ends(facts), springs = {}
  for (const [k, [shut, open]] of Object.entries(E)) springs[k] = state ? spring(pos(state[k], at), to ? open : shut, vel(state[k], at), at) : spring(to ? shut : open, to ? open : shut, 0, at)
  const scale = { s: 1e3, page: 200, card: 200 } // 缩放和浓淡换算成像素的量级，才好和位置用同一个误差
  const all = Object.entries(springs).map(([k, s]) => { const m = scale[k] ?? 1; return spring(s.from * m, s.to * m, s.v * m, s.at) })
  const span = Math.max(...all.map(s => rest(s)))
  // 所有轨道共用同一串时刻：三层容器的位移要互相抵消，各采各的点，中间按直线补出来的值就抵不干净，内容会抖
  const T = times(all, span)
  const tracks = Object.keys(TRACKS).filter(k => !only || only.includes(k)).map(k => ({ id: k, frames: T.map(t => ({ offset: t / span, ...TRACKS[k](Object.fromEntries(USES[k].map(n => [n, +pos(springs[n], at + t).toFixed(4)]))) })) }))
  return { to, at, span, springs, tracks, version: facts.version }
}
