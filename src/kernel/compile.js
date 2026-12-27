// 把一组格子往后的走法，提前算成关键帧。纯计算，不碰页面。
// 只要每一格的上游都是时间的函数，规则写成什么样都能编：不看式子，直接采样，弯得厉害的地方采得密。
import { K, common } from './motion.js'

export const SPAN = 1000, LEASE = 2000
export const ease = q => q <= 0 ? 0 : 1 - (1 + K * q) * Math.exp(-K * q), slope = q => q <= 0 ? 0 : K * K * q * Math.exp(-K * q) // 从静止出发走了几成、走多快
// 从静止出发的弹簧都是同一条曲线，只算一次；这种最常见，两个关键帧就够
export const CURVE = `linear(${Array.from({ length: 121 }, (_, i) => { const p = (i / 120) ** 1.4; return +(i === 120 ? 1 : ease(p * SPAN)).toFixed(5) + ' ' + +(p * 100).toFixed(3) + '%' }).join(',')})`
const TOL = 5 // 关键帧之间按直线走，差多少以内算准：这一格的 eps 乘它（位置 0.1 像素，按元素自己的坐标；外层放大几倍就跟着大几倍）

// 有夹子的先切得细一点：从边上露出来的尖可能很窄
export function samples(cells, t0, t1, coarse = cells.some(c => c.clamped) ? 16 : 64) {
  const at = t => cells.map(c => c.y(t)), tol = cells.map(c => c.eps * TOL), out = [[t0, at(t0)]]
  const go = (a, A, b, B) => {
    const m = (a + b) / 2, M = at(m), Q = at((a + m) / 2), S = at((m + b) / 2)
    let bad = false; for (let i = 0; i < tol.length && !bad; i++) bad = Math.abs(M[i] - (A[i] + B[i]) / 2) > tol[i] || Math.abs(Q[i] - (3 * A[i] + B[i]) / 4) > tol[i] || Math.abs(S[i] - (A[i] + 3 * B[i]) / 4) > tol[i]
    if (bad && b - a > .25) { go(a, A, m, M); go(m, M, b, B) } else out.push([b, B])
  }
  // 出发的那一刻是折点，一定切一刀：折点夹在一段中间，三个检查点可能都看不出来
  // 最后一刀直接写 t1，不拿除法凑：差一个舍入，浏览器就不收
  const n = Math.max(1, Math.ceil((t1 - t0) / coarse)), turns = p => p?.t0 === undefined ? [] : [p.t0, ...turns(p.prev)], cuts = cells.flatMap(c => c.parts()).flatMap(turns).filter(s => s > t0 && s < t1); let a = t0, A = out[0][1]
  for (const b of [...Array.from({ length: n - 1 }, (_, i) => t0 + (t1 - t0) * (i + 1) / n), t1, ...cuts].sort((x, y) => x - y)) if (b > a) { const B = at(b); go(a, A, b, B); a = b; A = B }
  return out
}

// 只剩“从静止出发、停在终点”这一种吗
function plain(cells, t) {
  let t0 = null; const from = [], to = []
  for (const c of cells) {
    if (c.rules.some(r => r.on) || (c.residual && c.residual.rest > t)) return null
    let b = c.base; if (b.prev) { if (t < b.t0 && (b.prev.rest > t || b.prev.period)) return null; b = b.next }
    if (b.x !== undefined || (b.rest <= t && !b.period)) { const x = c.y(t); from.push(x); to.push(x); continue }
    if (b.to === undefined || b.law || Math.abs(b.v) > c.eps * K || b.k !== K || (t0 !== null && t0 !== b.t0)) return null
    t0 = b.t0; from.push(b.from); to.push(b.to)
  }
  if (cells[0].css === 'scale' && from.filter((x, i) => x !== to[i]).length > 1) return null // 几样相乘，两头对、中间不对：照采样的走
  return t0 === null ? null : { t0, from, to }
}

// 还给执行的那一层：从几时起、放多久、放几遍、关键帧。until：到这一刻以前得续上，没有就不用
// kind：still 不动；curve 标准曲线；once 采样一段；loop 严格重复；lease 只算到 until
export function compile(cells, t, lease = LEASE) {
  const rest = Math.max(...cells.map(c => c.rest)), period = common(cells.map(c => c.period))
  if (rest <= t && !period) return { kind: 'still' }
  const p = !period && plain(cells, t); if (p) { const lo = cells.map(c => c.domain[0]), hi = cells.map(c => c.domain[1]), cut = v => v.map((x, i) => Math.min(Math.max(x, lo[i]), hi[i])); return { kind: 'curve', start: p.t0, duration: SPAN, iterations: 1, easing: CURVE, frames: [[0, cut(p.from)], [1, cut(p.to)]] } }
  const forever = rest <= t && period !== Infinity, long = !period && rest - t <= lease, end = forever ? t + period : long ? rest : t + lease, list = samples(cells, t, end)
  return { kind: forever ? 'loop' : long ? 'once' : 'lease', start: t, duration: end - t, iterations: forever ? Infinity : 1, easing: 'linear', frames: list.map(([at, v]) => [(at - t) / (end - t), v]), until: forever || long ? null : end }
}
