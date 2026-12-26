// 实验 22 的标准答案。只照 research/kernel/README.md 第一、二节的定义写，不 import 内核的任何文件；弹簧不用解析解，用四阶龙格-库塔一小步一小步积。
//
//   一格：y = 值域( 夹( (b + Σ加) × Π乘 ) + r )
//   b、r 都是临界阻尼弹簧：x″ = −2K x′ − K²(x − 终点)，K = 每毫秒 0.014
//   打断：b 从 b(t₀)、b′(t₀) 出发；当时夹在边上（C(u) ≠ u，M ≠ 0）就从 C(u)/M − A、速度 0 出发
//   延迟出发：到点以前照原来的走；又来一次，没出发的作废
//   换规则（默认 blend）：r(t₀) = y旧 − F新，r′(t₀) = y旧′ − F新′（都取 t₀ 往后的速度，现场的值当常数），只有一笔；now：r = 0
//   同一批里先算规则，再算占用
//   现场的值：两次读数之间是常数；停过一阵再读，新旧差的一截记在这个值自己的 r 上，速度接原来的
//   钟：循环停过 50 毫秒以上，从停下的地方走一步，落后的按同样的弹簧追上
//
// 场景是一串数据（谁挂在谁上、第几毫秒发生什么），内核那边和这边各自照着做。规则写成字符串，两边各自变成函数。
export const K = 0.014, STEP = 1000 / 60, STALL = 50, MAXLAG = 400
const DT = 0.25, TINY = 0.01
export const make = s => new Function('return ' + s)()

// 积一步。h 可以是负的（往回看一点点，求左边的速度用）
function rk4(s, to, h) {
  const a = (x, v) => -2 * K * v - K * K * (x - to), { x, v } = s
  const v1 = a(x, v), x2 = v + h / 2 * v1, v2 = a(x + h / 2 * v, x2), x3 = v + h / 2 * v2, v3 = a(x + h / 2 * x2, x3), x4 = v + h * v3, v4 = a(x + h * x3, x4)
  s.x = x + h / 6 * (v + 2 * x2 + 2 * x3 + x4); s.v = v + h / 6 * (v1 + 2 * v2 + 2 * v3 + v4)
}

export class Oracle {
  // spec.cells：名字 → { initial } | { time: 时间函数的字符串，收 (t, 起点) } | { live: true }；spec.rules：开头就有的规则
  constructor(spec, t0, first = {}) {
    this.t0 = t0; this.seq = 0; const S = this.S = { t: t0, cells: {} }
    for (const [name, c] of Object.entries(spec.cells)) S.cells[name] = { name, fn: c.time ? make(c.time) : null, live: !!c.live, last: first[name] ?? 0, domain: c.domain ?? [-Infinity, Infinity], b: { x: c.initial ?? 0, v: 0 }, to: c.initial ?? 0, wait: null, r: { x: 0, v: 0 }, rules: [], claims: [{ action: 'host', prio: 0, seq: 0, to: c.initial ?? 0 }], top: null }
    for (const c of Object.values(S.cells)) c.top = c.claims[0]
    for (const r of spec.rules) S.cells[r.on].rules.push(this.#rule(r))
    this.versions = [this.#copy(S)] // 第 v 份：前 v 件事都发生过以后的样子
  }
  #rule(r) { return { id: r.id, op: r.op, inputs: r.inputs, fn: make(r.fn), action: r.action ?? 'host' } }
  #copy(S) { const o = { t: S.t, cells: {} }; for (const [n, c] of Object.entries(S.cells)) o.cells[n] = { ...c, b: { ...c.b }, r: { ...c.r }, wait: c.wait && { ...c.wait }, rules: [...c.rules], claims: [...c.claims] }; return o }

  // ---- 某一刻是多少。S.t 就是那一刻 ----
  base(S, c) { return c.live ? c.last : c.fn ? c.fn(S.t, this.t0) : c.b.x }
  parts(S, c) { let A = 0, M = 1; const v = r => r.fn(...r.inputs.map(i => this.y(S, S.cells[i]))); for (const r of c.rules) if (r.op === 'add') A += v(r); for (const r of c.rules) if (r.op === 'mul') M *= v(r); return { A, M } }
  clamp(S, c, u) { for (const r of c.rules) if (r.op === 'clamp') { const [lo, hi] = r.fn(...r.inputs.map(i => this.y(S, S.cells[i]))); u = Math.min(Math.max(u, lo), hi) } return u }
  F(S, c) { const { A, M } = this.parts(S, c); return this.clamp(S, c, (this.base(S, c) + A) * M) }
  y(S, c) { return Math.min(Math.max(this.F(S, c) + c.r.x, c.domain[0]), c.domain[1]) }
  // 一边的速度：往回退一点点（−1），或往前走一点点（1）。二阶的单边差分
  speed(S, name, side, what) { const at = h => { const Z = this.#copy(S); this.#nudge(Z, h); return this[what](Z, Z.cells[name]) }, e = TINY * side; return (-3 * at(0) + 4 * at(e) - at(2 * e)) / (2 * e) }
  #nudge(S, h) { if (!h) return; for (const c of Object.values(S.cells)) { if (!c.fn && !c.live) rk4(c.b, c.to, h); rk4(c.r, 0, h) } S.t += h }

  // ---- 往前走。到了出发的时刻就换终点 ----
  advance(S, t) {
    while (S.t < t - 1e-9) {
      let end = t; for (const c of Object.values(S.cells)) if (c.wait && c.wait.at < end) end = Math.max(S.t, c.wait.at)
      const n = Math.max(1, Math.ceil((end - S.t) / DT)), h = (end - S.t) / n
      if (h > 0) for (let i = 0; i < n; i++) for (const c of Object.values(S.cells)) { if (!c.fn && !c.live) rk4(c.b, c.to, h); if (c.r.x || c.r.v) rk4(c.r, 0, h) }
      S.t = end; for (const c of Object.values(S.cells)) if (c.wait && c.wait.at <= S.t) { const w = c.wait; c.wait = null; this.#depart(S, c, w.to) }
    }
    return S
  }
  // 出发：从 b(t₀)、b′(t₀)；夹在边上就从刚碰到边的地方、速度 0
  #depart(S, c, to) {
    const x = this.base(S, c), v = c.fn ? this.speed(S, c.name, -1, 'base') : c.live ? 0 : c.b.v, { A, M } = this.parts(S, c), u = (x + A) * M, k = this.clamp(S, c, u)
    c.fn = null; c.live = false; c.b = k !== u && M !== 0 ? { x: k / M - A, v: 0 } : { x, v }; c.to = to
  }

  // ---- 一件事：t 是引擎的钟 ----
  event(ops, t) {
    const S = this.advance(this.S, t), old = this.#copy(S), changed = new Map()
    const settle = (c, delay = 0) => { const top = c.claims.reduce((a, b) => (a.prio - b.prio || a.seq - b.seq) >= 0 ? a : b); if (top === c.top) return; c.top = top; c.wait = null; if (delay > 0) c.wait = { at: t + delay, to: top.to }; else this.#depart(S, c, top.to) }
    // 先规则
    for (const o of ops) {
      if (o.do === 'rule') { S.cells[o.on].rules.push(this.#rule(o)); changed.set(o.on, o.change ?? 'blend') }
      if (o.do === 'drop') { const c = S.cells[o.on]; c.rules = c.rules.filter(r => r.id !== o.id); changed.set(o.on, o.change ?? 'blend') }
      if (o.do === 'end') for (const k of Object.values(S.cells)) if (k.rules.some(r => r.action === o.action)) { k.rules = k.rules.filter(r => r.action !== o.action); changed.set(k.name, 'blend') }
    }
    for (const [name, how] of changed) {
      const c = S.cells[name]; c.r = { x: 0, v: 0 }; if (how === 'now') continue
      c.r = { x: this.y(old, old.cells[name]) - this.F(S, c), v: this.speed(old, name, 1, 'y') - this.speed(S, name, 1, 'F') }
    }
    // 再占用
    for (const o of ops) {
      const c = S.cells[o.cell ?? o.on]
      if (o.do === 'to') { const action = o.action ?? 'host'; c.claims = c.claims.filter(k => k.action !== action); c.claims.push({ action, prio: o.prio ?? 0, seq: ++this.seq, to: o.to }); settle(c, o.delay) }
      if (o.do === 'end') for (const k of Object.values(S.cells)) if (k.claims.some(q => q.action === o.action)) { k.claims = k.claims.filter(q => q.action !== o.action); settle(k) }
    }
    this.versions.push(this.#copy(S)); return this
  }
  // ---- 现场的值读了一次。stalled：停过一阵以后的第一次 ----
  read(name, x, t, stalled = false) { const S = this.advance(this.S, t), c = S.cells[name]; if (stalled) c.r = { x: this.y(S, c) - x, v: c.r.v }; c.last = x; return this }

  #all(S) { const out = {}; for (const c of Object.values(S.cells)) out[c.name] = this.y(S, c); return out }
  // 照记录走到现在这一步以后（现场的值读过几次、发生过几件事都算上），引擎的钟走到 t 时各是多少
  now(t) { const S = this.#copy(this.S); if (t > S.t) this.advance(S, t); return this.#all(S) }
  // 前 v 件事发生过、以后再没有别的事，引擎的钟走到 t 时各是多少。只用在没有现场值的时候：以后读到什么数，那时还不知道
  at(v, t) { const S = this.#copy(this.versions[v]); if (t > S.t) this.advance(S, t); return this.#all(S) }
}

// 循环的钟：给一串时刻，还每一刻引擎的钟是几点、是不是刚停过
export class Clock {
  constructor() { this.last = 0; this.tau = 0; this.l = null }
  lag(t) { if (!this.l) return 0; const s = { x: this.l.x, v: 0 }, n = Math.max(1, Math.ceil((t - this.l.t0) / DT)), h = (t - this.l.t0) / n; if (h > 0) for (let i = 0; i < n; i++) rk4(s, 0, h); return s.x }
  tick(t, frame) {
    let stalled = false
    if (this.last && t - this.last > STALL) { this.l = { x: Math.min(t - (this.tau + STEP), MAXLAG), t0: t }; this.last = t; this.tau = t - this.l.x; stalled = true }
    else if (frame) { this.tau = t - this.lag(t); this.last = t }
    return { tau: t - this.lag(t), stalled }
  }
  sleep() { this.last = 0; this.l = null }
}
