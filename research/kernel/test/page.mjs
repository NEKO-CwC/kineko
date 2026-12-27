// 假的页面：自己拨的钟，加上假的 requestAnimationFrame、setTimeout、node.animate。只做内核用到的那几样
import { Engine } from '../model.js'
import { Runner } from '../run.js'

const STEP = 1000 / 60
const nums = s => String(s).match(/-?\d+(\.\d+)?(e-?\d+)?/g)?.map(Number) ?? []
const curve = s => { if (s === 'linear') return p => p; const pts = s.slice(7, -1).split(',').map(x => { const [v, at] = x.trim().split(' '); return [parseFloat(at) / 100, +v] }); return p => { for (let i = 1; i < pts.length; i++) if (p <= pts[i][0]) { const [a, A] = pts[i - 1], [b, B] = pts[i]; return b === a ? B : A + (B - A) * (p - a) / (b - a) } return pts.at(-1)[1] } }
// 浏览器在 t 那一刻把一条动画画成多少
export function played(a, prop, t) {
  const { duration, iterations = 1, easing = 'linear', delay = 0 } = a.opts, start = a.startTime ?? a.start, local = (start === undefined ? 0 : (t - start) * (a.playbackRate ?? 1)) - delay, whole = duration * iterations
  let p = local <= 0 ? 0 : local >= whole ? 1 : (local % duration) / duration; p = (a.ease ??= curve(easing))(p)
  const off = a.frames.offset, val = a.frames[prop]; let i = 1; while (i < off.length - 1 && off[i] < p) i++
  const q = off[i] === off[i - 1] ? 1 : (p - off[i - 1]) / (off[i] - off[i - 1]), A = nums(val[i - 1]), B = nums(val[i]); return A.map((x, k) => x + (B[k] - x) * q)
}
export function fakeNode() {
  const node = { style: { setProperty(k, v) { this[k] = v } }, anims: [], animate(frames, opts) { if (!(opts.duration > 0)) throw new TypeError('duration ' + opts.duration); frames.offset.reduce((a, b) => { if (!(b >= a && b <= 1)) throw new TypeError('offset ' + b); return b }, 0); const a = { frames, opts, startTime: null, ready: { then(f) { a.heard = f } }, cancel() { node.anims = node.anims.filter(x => x !== a) } }; node.anims.push(a); return a } }
  const look = (from, prop, t) => { const a = from.anims.filter(a => prop in a.frames).at(-1); return a ? played(a, prop, t) : nums(from.style[prop]) }
  node.shown = (prop, t) => look(node, prop, t)
  // 合成线程那一份：一帧末尾交一次，之后它自己放。没写起点的，从交到的那一刻起算，下一帧才告诉主线程
  node.send = at => { node.sent = { style: { ...node.style }, anims: [...node.anims] }; for (const a of node.anims) if (a.startTime === null) { a.start ??= at; a.due ??= node.slow ?? 1 } }
  node.tell = () => { for (const a of node.sent?.anims ?? []) if (a.startTime === null && a.start !== undefined && --a.due < 1) { a.startTime = a.start; a.heard?.() } }
  node.screen = (prop, t) => look(node.sent, prop, t)
  return node
}
export function page(opts = {}, f) {
  const P = { now: 1000, vsync: 1000, stale: false, seen: [], STEP, nodes: [], lag: 0 }, rafs = new Map(), timers = new Map(), old = {}; let ids = 0
  const stub = { requestAnimationFrame: f => { rafs.set(++ids, f); return ids }, setTimeout: (f, ms = 0) => { timers.set(++ids, { at: P.now + Math.max(0, ms), f }); return ids }, clearTimeout: id => { timers.delete(id) }, cancelAnimationFrame: id => { rafs.delete(id) } }
  P.E = new Engine({ now: () => P.now += P.slip?.() ?? 0 }); P.R = new Runner(P.E, opts); P.R.onframe = (t, τ) => { P.seen.push({ t, τ, ...P.look?.() }) }
  const due = to => { for (;;) { const n = [...timers].filter(([, x]) => x.at <= to).sort((a, b) => a[1].at - b[1].at)[0]; if (!n) return; timers.delete(n[0]); P.now = Math.max(P.now, n[1].at); n[1].f() } }
  // 往前走一帧：先跑到点的定时器，再跑 rAF。stale：堵过以后第一帧拿到的是老时间戳
  P.frame = () => { const first = P.vsync + STEP, late = first < P.now - 1e-6; let v = first; while (v < P.now - 1e-6) v += STEP; due(v); P.now = Math.max(P.now, v); P.vsync = v; for (const n of P.nodes) n.tell(); const list = [...rafs.values()]; rafs.clear(); for (const f of list) f(P.stale && late ? first : v); P.sent?.(P.now); for (const n of P.nodes) n.send(P.now + P.lag) }
  P.run = ms => { const end = P.now + ms; while (P.vsync + STEP <= end + 1e-6) P.frame() }
  P.block = ms => { P.now += ms }
  for (const k in stub) { old[k] = globalThis[k]; globalThis[k] = stub[k] } try { return f(P) } finally { Object.assign(globalThis, old) }
}
