// 编排：纯计算。拿账本的数，交出一份能存成文件的切换单。不认识页面，Node 里就能跑。
// 每一段动作都是同一条标准曲线（从静止出发、停在终点的弹簧），只换起点和终点。中途改向不接旧的，而是在旧的外面再叠一段同样的动作：
// 弹簧的方程是线性的，两段相加正好等于“在那一刻换了终点”的弹簧，位置和速度天然连续，不用知道此刻在哪，也不怕晚上屏。
const K = 14, SPAN = 0.76 // 每秒；0.76 秒时离终点还差不到千分之三
const at = t => 1 - (1 + K * t) * Math.exp(-K * t)
// 标准曲线只在加载时算一次：100 段，2000 像素的路和真弹簧最多差半个像素
export const DURATION = SPAN * 1000
export const CURVE = `linear(${Array.from({ length: 101 }, (_, i) => +(i === 100 ? 1 : at((i / 100) ** 1.35 * SPAN)).toFixed(5) + ' ' + +((i / 100) ** 1.35 * 100).toFixed(3) + '%').join(',')})`
export const progress = ms => ms <= 0 ? 0 : ms >= DURATION ? 1 : at(ms / 1000)

const px = (x, y) => `translate(${+x.toFixed(3)}px,${+y.toFixed(3)}px)`
// 窗口靠三层只平移的容器裁出四条边，不用 clip-path；三层的位移互相抵消，里面的内容才不动
const pose = ({ card: c, land: l, view: v }, open) => {
  const L = open ? 0 : c.x, T = open ? 0 : c.y, R = open ? 0 : v.w - c.x - c.w, B = open ? 0 : v.h - c.y - c.h
  return { a: { x: L, y: T }, b: { x: -L - R, y: -T - B }, c: { x: R, y: B }, card: open ? { x: l.x, y: l.y, s: l.w / c.w, o: 0 } : { x: c.x, y: c.y, s: 1, o: 1 }, page: { o: open ? 1 : 0.001 } }
}
const css = p => ({ ...(p.x === undefined ? {} : { transform: px(p.x, p.y) + (p.s === undefined ? '' : ` scale(${+p.s.toFixed(5)})`) }), ...(p.o === undefined ? {} : { opacity: p.o }) })

export function plan({ facts, to, only = null }) { // to：1 点开，0 返回
  const A = pose(facts, !to), Z = pose(facts, !!to)
  return { to, version: facts.version, tracks: Object.keys(A).filter(k => !only || only.includes(k)).map(id => ({ id, frames: [css(A[id]), css(Z[id])] })) }
}
// 改向：在原来那一段外面再叠一段，从零开始，到“新终点 − 旧终点”为止。用 translate、scale 两个独立属性，和 transform 里的那一段在合成线程上相加、相乘
export function turn({ facts, to, only = null }) {
  const O = pose(facts, !to), Z = pose(facts, !!to)
  return { to, version: facts.version, tracks: ['a', 'b', 'c', 'card'].filter(k => !only || only.includes(k)).map(id => {
    const o = O[id], z = Z[id], r = o.s === undefined ? 1 : z.s / o.s
    return { id, frames: [{ translate: '0px 0px', ...(o.s === undefined ? {} : { scale: '1' }) }, { translate: `${+(z.x - r * o.x).toFixed(3)}px ${+(z.y - r * o.y).toFixed(3)}px`, ...(o.s === undefined ? {} : { scale: String(+r.toFixed(5)) }) }] }
  }) }
}
