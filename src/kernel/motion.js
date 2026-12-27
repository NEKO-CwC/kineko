// 时间的函数。每一条都答得出：某一刻是多少、走多快、从几时起停稳（或从几时起严格重复）、重复的周期。
// 时间一律毫秒。period：0 不重复；> 0 从 rest 起按它重复；Infinity 一直变、也不重复。
export const K = 14 / 1000 // 默认弹簧：临界阻尼，每毫秒

export const hold = x => ({ at: () => x, vel: () => 0, acc: () => 0, rest: -Infinity, period: 0, x })

// 临界阻尼弹簧的解析解：从 from、速度 v 出发，停在 to
export function spring({ from, v = 0, to, t0, k = K, eps = 1e-3 }) {
  const d = from - to, c = v + k * d
  let q = 0
  if (Math.abs(d) > eps || Math.abs(v) > eps * k) for (q = 1 / k; (Math.abs(d) + Math.abs(c) * q) * Math.exp(-k * q) > eps;) q += 8
  return {
    at: t => { const s = t - t0; return s <= 0 ? from : to + (d + c * s) * Math.exp(-k * s) },
    vel: t => { const s = Math.max(0, t - t0); return (c - k * (d + c * s)) * Math.exp(-k * s) },
    acc: t => { const s = Math.max(0, t - t0); return k * (k * (d + c * s) - 2 * c) * Math.exp(-k * s) },
    rest: t0 + q, period: 0, from, v, to, t0, k,
  }
}

// 加速度也连续的走法：三重极点。停到百分之一的时刻和 spring 对齐，但起步慢一点、转弯软一点，往旧方向多冲一截
export function glide({ from, v = 0, a = 0, to, t0, k = K, eps = 1e-3 }) {
  const n = k * 1.2664, d = from - to, c = v + n * d, e = (a + 2 * n * v + n * n * d) / 2, still = Math.abs(d) <= eps && Math.abs(v) <= eps * n && Math.abs(a) <= eps * n * n
  let q = 0; if (!still) for (q = 2 / n; (Math.abs(d) + (Math.abs(c) + Math.abs(e) * q) * q) * Math.exp(-n * q) > eps;) q += 8
  const on = f => t => { const s = Math.max(0, t - t0); return f(s, d + (c + e * s) * s, c + 2 * e * s) * Math.exp(-n * s) }, far = on((s, p) => p)
  return { at: t => to + far(t), vel: on((s, p, w) => w - n * p), acc: on((s, p, w) => 2 * e - 2 * n * w + n * n * p), rest: t0 + q }
}
// 按哪种规律走。spring 是默认；换成 glide 或自己写的，只要还 { at, vel, rest }（能给 acc 更好），其余的在这里补齐
export const go = (law, o) => law === spring ? spring(o) : { period: 0, ...o, acc: undefined, ...law(o), law }
export const accel = (f, t) => f.acc ? f.acc(t) : (f.vel(t + H) - f.vel(t - H)) / (2 * H)

// t0 以前走 prev，以后走 next。延迟出发也是时间的函数，不靠定时器，所以整段先后能一次交给浏览器
export const later = (prev, t0, next) => ({ at: t => t < t0 ? prev.at(t) : next.at(t), vel: t => t < t0 ? prev.vel(t) : next.vel(t), acc: t => accel(t < t0 ? prev : next, t), rest: Math.max(t0, next.rest), period: next.period, prev, t0, next })

const frac = x => x - Math.floor(x)
// 周期：fn 收 0 到 1 的相位
export const cycle = (period, fn = p => p, origin = 0) => { const at = t => fn(frac((t - origin) / period)); return { at, vel: slope(at), rest: -Infinity, period } }
// 任意的时间函数，写明从几时起停稳；不写就当一直在变
export const func = (at, { rest = Infinity, period = rest === Infinity ? Infinity : 0 } = {}) => ({ at, vel: slope(at), rest: rest === Infinity ? -Infinity : rest, period })

export const H = 0.25 // 求速度用的小间隔
export const slope = at => t => (at(t + H) - at(t - H)) / (2 * H)

// 几个周期一起重复的最短时间；凑不出来就是 Infinity
export function common(periods) {
  let out = 0
  for (const p of periods) {
    if (!p) continue
    if (p === Infinity || out === Infinity) return Infinity
    if (!out) { out = p; continue }
    let n = 1; while (n <= 16 && Math.abs((out * n) / p - Math.round((out * n) / p)) > 1e-6) n++
    out = n > 16 || out * n > 12000 ? Infinity : out * n
  }
  return out
}
