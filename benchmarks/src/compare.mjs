// 两份记录谁快：判法照《调研-社区脚手架》第 4 节。分不出来就说分不出来，不说“没变”
export const median = l => { const s = [...l].sort((a, b) => a - b), n = s.length; return n % 2 ? s[n >> 1] : (s[n / 2 - 1] + s[n / 2]) / 2 }
const dice = seed => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } // 固定种子：同一对记录每次算出同一个区间

// Mann-Whitney U，双侧。没有并列、两边都不大时数出全部排法，得精确值；否则用正态近似，带并列修正
export function rankTest(a, b) {
  const n = a.length, m = b.length, all = [...a.map(v => [v, 0]), ...b.map(v => [v, 1])].sort((x, y) => x[0] - y[0]); let sum = 0, ties = 0
  for (let i = 0; i < all.length;) { let j = i; while (j < all.length && all[j][0] === all[i][0]) j++; const r = (i + j + 1) / 2, t = j - i; ties += t ** 3 - t; for (let k = i; k < j; k++) if (!all[k][1]) sum += r; i = j }
  const U = sum - n * (n + 1) / 2, small = Math.min(U, n * m - U)
  if (!ties && n * m <= 1600) { let f = Array.from({ length: m + 1 }, () => [1]); for (let i = 1; i <= n; i++) { const g = [[1]]; for (let j = 1; j <= m; j++) { const c = new Array(i * j + 1).fill(0); f[j].forEach((v, u) => { c[u + j] += v }); g[j - 1].forEach((v, u) => { c[u] += v }); g[j] = c } f = g } const w = f[m], total = w.reduce((x, y) => x + y, 0); return Math.min(1, 2 * w.slice(0, small + 1).reduce((x, y) => x + y, 0) / total) }
  const N = n + m, sd = Math.sqrt(n * m / 12 * (N + 1 - ties / (N * (N - 1)))); if (!sd) return 1
  const z = Math.max(0, Math.abs(U - n * m / 2) - .5) / sd, t = 1 / (1 + .2316419 * z); return Math.min(1, 2 * Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI) * t * (.31938153 + t * (-.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))))
}

// 自助法：两边各自有放回地重抽，看中位数之差落在哪。给 95% 区间
export function interval(a, b, { rounds = 4000, seed = 1 } = {}) { const r = dice(seed), pick = l => median(l.map(() => l[Math.floor(r() * l.length)])), d = Array.from({ length: rounds }, () => pick(b) - pick(a)).sort((x, y) => x - y); return [d[Math.floor(rounds * .025)], d[Math.ceil(rounds * .975) - 1]] }

// line：事先定的界线，占 a 中位数的几成；floor：再小也没意义的绝对差（毫秒）
export function judge(a, b, { line = .05, floor = .2, p: max = .01 } = {}) {
  const x = median(a), y = median(b), out = { 前: x, 后: y, 差: y - x, 遍数: [a.length, b.length] }; if (a.length < 5 || b.length < 5) return { ...out, 判: '遍数不够' } // 4 对 4 时 p 最小 0.029，永远过不了 0.01
  const [lo, hi] = interval(a, b), edge = Math.max(Math.abs(x) * line, floor), p = rankTest(a, b)
  return { ...out, 区间: [lo, hi], p, 界线: edge, 判: p <= max && hi < -edge ? '变小' : p <= max && lo > edge ? '变大' : lo >= -edge && hi <= edge ? '没变' : '分不出来' }
}
