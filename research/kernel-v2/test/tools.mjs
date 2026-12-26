// 测试共用的小工具：带种子的随机数、一个自己拨的钟、独立写的标准答案
import { Engine } from '../model.js'

export const K = 14 / 1000
export function rng(seed) { let a = seed >>> 0; const r = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }; r.in = (a, b) => a + (b - a) * r(); r.int = (a, b) => Math.floor(r.in(a, b + 1)); r.pick = l => l[Math.floor(r() * l.length)]; r.flip = (p = .5) => r() < p; return r }
export function world(opts) { const clock = { t: 0 }, E = new Engine({ now: () => clock.t, ...opts }); return { E, clock, at: t => { clock.t = t } } }
// 往后看、往前看的速度，三点，不用内核里的
const h = 1 / 64
export const after = (f, t) => (4 * f(t + h) - 3 * f(t) - f(t + 2 * h)) / (2 * h)
export const before = (f, t) => (3 * f(t) - 4 * f(t - h) + f(t - 2 * h)) / (2 * h)
// 临界阻尼弹簧，按状态往前推：标准答案用
export const push = ({ x, v }, to, s, k = K) => { const d = x - to, c = v + k * d, e = Math.exp(-k * s); return { x: to + (d + c * s) * e, v: (c - k * (d + c * s)) * e } }
