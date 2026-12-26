// 临界阻尼弹簧的解析解。时间一律毫秒，K 每毫秒
export const K = 14 / 1000
export const spring = (from, to, v = 0, at = 0) => ({ from, to, v, at })
export const pos = (s, t) => { const q = Math.max(0, t - s.at), d = s.from - s.to; return s.to + (d + (s.v + K * d) * q) * Math.exp(-K * q) }
export const vel = (s, t) => { const q = Math.max(0, t - s.at), d = s.from - s.to, c = s.v + K * d; return (c - K * (d + c * q)) * Math.exp(-K * q) }
// 还差多少算停稳：离终点不到 eps
export const rest = (s, eps = .3) => { let t = 0; while (t < 4000 && (Math.abs(pos(s, s.at + t) - s.to) > eps || Math.abs(vel(s, s.at + t)) * 16 > eps)) t += 8; return t }

const bend = (s, t) => { const q = Math.max(0, t - s.at), d = s.from - s.to, c = s.v + K * d; return Math.abs((K * K * (d + c * q) - 2 * K * c) * Math.exp(-K * q)) }
// 一组弹簧共用一串采样时刻：弯得厉害就密，后面稀。相邻两点之间按直线走，误差不超过 eps（弦和弧最多差 弯曲 × 间隔² ÷ 8）
export function times(springs, span, eps = .25) {
  const out = [0], worst = (t, h) => Math.max(...springs.map(s => Math.max(bend(s, s.at + t), bend(s, s.at + t + h / 2), bend(s, s.at + t + h)))) * h * h / 8
  for (let t = 0; t < span;) { let h = 120; while (h > 1 && worst(t, h) > eps) h *= .8; t = Math.min(span, t + h); out.push(t) }
  return out
}
