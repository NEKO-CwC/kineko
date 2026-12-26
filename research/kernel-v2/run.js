// 内核里碰页面的那一半：每一组放在哪里跑，中途怎么交接。
//   loop：全页只有一个循环，一帧读一次、写一次；没有东西在变就睡。
//   comp：提前编成关键帧，交给浏览器的合成线程放，页面卡住也照走。
// 两条路算的是同一个时间函数、同一个钟，所以交接的时刻早一点晚一点，画面都对得上。
// 一组里有一样只能进循环，整组都进循环，停一起停。没有写组的，每个元素的每个属性自成一组。
import { spring } from './motion.js'
import { compile, LEASE } from './compile.js'

const n3 = x => +x.toFixed(3), n5 = x => +x.toFixed(5)
const FMT = { translate: v => `${n3(v.x ?? 0)}px ${n3(v.y ?? 0)}px`, scale: v => `${n5((v.scale ?? 1) * (v.scaleX ?? 1))} ${n5((v.scale ?? 1) * (v.scaleY ?? 1))}`, rotate: v => `${n3(v.rotate)}deg`, opacity: v => `${n5(v.opacity)}`, filter: v => `brightness(${n5(v.brightness)})` }
const MAXLAG = 400 // 停得比这还久，就不慢慢追了：剩下的按残差退

export class Runner {
  groups = new Map(); slots = new Map(); queue = new Set(); raf = 0; last = 0; tau = 0; shown = true; floor = 0; low = -Infinity; lagT = null; stalls = []; frames = 0; ticks = []
  constructor(engine, { mode = 'auto', lease = LEASE, budget = 2, instant = 48, step = 1000 / 60, stall = 50 } = {}) { Object.assign(this, { engine, mode, lease, budget, instant, step, stall }); engine.runner = this }

  // ---- 钟：循环停过一阵，从停下的地方接着走，再慢慢追上；一起停的一起追，互相的关系不变 ----
  lag(t) { return this.lagT ? this.lagT.at(t) : 0 }
  time(cell, t) { const l = this.lag(t); if (!l || cell.path === 'comp') return t; if (cell.path === 'loop') return t - l; for (const c of this.engine.below([cell])) if (c.path === 'loop') return t - l; return t }
  tick(t) {
    if (!this.raf || !this.last || t - this.last <= this.stall) return false
    // 下一帧该画的那一刻：上一帧往后一步（上次认出停顿以后还没画过，就不再加一步），也不早于账上最后一次改动
    const next = Math.max(this.tau + (this.shown ? this.step : 0), this.low), lag = t - next, from = Math.min(lag, MAXLAG), was = new Map((lag > MAXLAG ? this.#loopCells() : []).map(c => [c, { y: c.y(next), v: c.vel(next, 1) }]))
    this.stalls.push({ at: t, ms: t - this.last }); this.lagT = spring({ from, to: 0, t0: t, eps: .05 }); this.last = this.floor = t; this.tau = t - from; this.shown = false
    this.engine.sample(t, true); this.engine.keep(was, () => this.tau)
    this.#relook(); return true // 可能新记了残差，几时停稳要重算，不然停在半路
  }
  #relook() { for (const g of this.groups.values()) if (g.path === 'loop') this.#look(g) }
  #loopCells() { const all = []; for (const g of this.groups.values()) if (g.path === 'loop') for (const s of g.slots) all.push(...s.cells); return all }

  // ---- 账和页面对上 ----
  slot(cell) {
    const e = cell.element, key = e.born + ':' + (cell.css ?? cell.name); let s = this.slots.get(key)
    if (!s) { const g = e.group ? 'g:' + e.group : 's:' + key; s = { key, element: e, css: cell.css, name: cell.name, cells: [], anim: null, text: null, group: this.groups.get(g) ?? { key: g, slots: new Set(), path: null } }; this.groups.set(g, s.group); this.slots.set(key, s); s.group.slots.add(s) }
    if (!s.cells.includes(cell)) s.cells.push(cell); return s
  }
  attached(e) { const t = this.engine.now(); this.tick(t); const cells = [...e.cells.values()]; for (const c of cells) this.slot(c).text = null; if (cells.length) this.changed(cells, t) }
  detached(e) {
    const left = new Set(), t = this.engine.now()
    for (const [k, s] of this.slots) if (s.element === e) { this.#drop(s); s.group.slots.delete(s); left.add(s.group); this.slots.delete(k); for (const c of s.cells) c.path = null }
    for (const g of left) if (g.slots.size) { this.tick(t); this.#look(g); this.plan(g, t) } else { this.groups.delete(g.key); this.queue.delete(g) } // 走的可能正是只能进循环的那一样：剩下的重新定一次
    if (left.size) this.wake(t)
  }

  // ---- 放在哪里跑 ----
  // 一批改动以后：碰到的每一组重新定一次
  changed(cells, t) {
    this.floor = Math.max(this.floor, t); this.low = t - this.lag(t); const groups = new Set(); for (const c of cells) if (c.drawn && c.element.node) groups.add(this.slot(c).group)
    let many = 0; for (const g of groups) { this.#look(g); if (g.can) many += g.slots.size }
    if (this.lag(t) > .5) this.#enter([...groups].filter(g => g.path !== 'loop' && this.#want(g, t, many).path === 'loop'), t)
    for (const g of groups) this.plan(g, t, many)
    this.wake(t)
  }
  // rest：除了现场的值，其余的从几时起停稳
  #look(g) {
    g.live = g.done = false; g.can = true; g.rest = -Infinity; g.why = ''; g.roots = new Set()
    for (const s of g.slots) for (const c of s.cells) {
      if (c.live) { g.live = true; g.can = false; g.why = '现场的值：' + c.label; c.roots(g.roots) } else if (!c.css) { g.can = false; g.why ||= '只能一帧帧写：' + c.label }
      for (const p of c.parts()) if (!p.live) g.rest = Math.max(g.rest, p.period ? Infinity : p.rest)
    }
  }
  // later：先在循环里走，过几帧再交出去。一下子太多，或者钟还在追，都这样
  #want(g, t, many) { const want = g.mode ?? this.mode, loop = !g.can || want === 'loop', later = !loop && (want === 'auto' && many > this.instant || g.path === 'loop' && this.lag(t) > .5); return { path: loop || later ? 'loop' : 'comp', later } }
  plan(g, t, many = 0) { const { path, later } = this.#want(g, t, many); if (later) { this.queue.add(g); g.since = this.frames } else this.queue.delete(g); this.#move(g, path, t) }
  // 钟还在追，这时进循环的：走法整个换到循环的钟上，从眼下的位置和速度马上接着走，不站住等钟追上来
  #enter(groups, t) {
    if (!groups.length) return; const E = this.engine, lag = this.lag(t), rate = 1 - this.lagT.vel(t), mine = new Set(groups.flatMap(g => [...g.slots].flatMap(s => s.cells))), up = new Set()
    const was = new Map([...mine].map(c => [c, { y: c.y(t), v: c.vel(t, 1) / rate }])), climb = c => { for (const r of c.rules) if (r.on) for (const i of r.inputs) if (!up.has(i)) { up.add(i); climb(i) } }; for (const c of mine) climb(c)
    // 只有它们在读的值跟着换钟；合成线程上还有别的在读的不换，差的由残差收
    for (const v of up) if (!v.drawn && this.time(v, t) === t && [...E.below([v])].every(c => !c.path || mine.has(c))) E.hasten(v, t, lag)
    for (const c of mine) { E.hasten(c, t, lag); c.path = 'loop' } E.keep(was, () => t - lag); for (const g of groups) this.#look(g)
  }
  #move(g, path, t) {
    const was = g.path; if (was !== path) this.engine.note({ group: g.key, from: was, to: path, why: g.why })
    g.path = path; for (const s of g.slots) { for (const c of s.cells) c.path = path; path === 'comp' ? this.#launch(s, t) : this.#land(s, t) }
  }
  #launch(s, t) {
    const p = compile(s.cells, t, this.lease), old = s.anim; clearTimeout(s.timer); s.kind = p.kind
    if (p.kind === 'still') { this.#write(s, t); old?.cancel(); s.anim = null; return }
    const names = s.cells.map(c => c.name), a = s.element.node.animate({ offset: p.frames.map(f => f[0]), [s.css]: p.frames.map(f => FMT[s.css](Object.fromEntries(names.map((n, i) => [n, f[1][i]])))) }, { duration: p.duration, iterations: p.iterations, easing: p.easing, fill: 'both' })
    a.startTime = p.start; old?.cancel(); s.anim = a
    const now = this.engine.now(); if (p.until) s.timer = setTimeout(() => { if (s.anim === a) this.#launch(s, this.engine.now()) }, Math.max(0, (p.until - now) / 2)) // 续约：过半就续，页面卡住的时间不超过剩下的一半，就不会断
    else if (p.kind !== 'loop') s.timer = setTimeout(() => { if (s.anim === a) this.#drop(s, true) }, p.start + p.duration - now + 40)
  }
  #land(s, t) { this.#write(s, t - this.lag(t)); this.#drop(s) }
  #drop(s, write) { clearTimeout(s.timer); if (write) this.#write(s, this.engine.now()); s.anim?.cancel(); s.anim = null }
  #write(s, τ) {
    const node = s.element.node; if (!node) return
    if (!s.css) { for (const c of s.cells) { const x = c.y(τ); if (s.text === null || Math.abs(x - s.text) > c.eps) { s.text = x; c.write(node, x, c) } } return }
    const v = {}; for (const c of s.cells) v[c.name] = c.y(τ); const text = FMT[s.css](v); if (text !== s.text || s.anim) { s.text = text; node.style[s.css] = text }
  }

  // ---- 总循环 ----
  wake(t = this.engine.now()) { if (this.raf || !this.#busy(t)) return; this.last = t; this.tau = t - this.lag(t); this.shown = true; this.raf = requestAnimationFrame(this.frame) }
  #busy(t) {
    if (this.queue.size) return true
    for (const g of this.groups.values()) if (g.path === 'loop' && !g.done && (g.live ? this.#moving(g) || g.rest > t - this.lag(t) : true)) return true
    return false
  }
  // 现场的值：说好了会自己来叫的，不动了就不用守着；没说的，一直守着
  #moving(g) { for (const c of g.roots) { const s = c.source; if (!s) continue; if (!s.wake || (s.still ?? 0) < 10) return true; s.off ??= s.wake(() => { s.still = 0; this.wake() }) } return false }
  frame = ts => {
    const t = Math.max(ts, this.floor); this.frames++; if (!this.tick(t)) { if (this.engine.sample(t, false)) this.#relook(); this.last = t; this.tau = t - this.lag(t) } if (this.lagT && t > this.lagT.rest) this.lagT = null
    const τ = this.tau; for (const g of this.groups.values()) if (g.path === 'loop' && !g.done) { for (const s of g.slots) this.#write(s, τ); if (!g.live && g.rest !== Infinity && τ >= g.rest) g.done = true }
    this.shown = true; this.#migrate(t); this.onframe?.(t, τ)
    this.raf = this.#busy(t) ? requestAnimationFrame(this.frame) : 0; if (!this.raf) { this.last = 0; this.lagT = null }
  }
  // 先在循环里动起来，再一片一片交给合成线程：一下子造几百条动画，会把点下去那一帧堵住
  #migrate(t) {
    if (!this.queue.size || this.lag(t) > .5) return; const stop = performance.now() + this.budget
    for (const g of this.queue) { if (g.since >= this.frames - 1) continue; this.queue.delete(g); if (g.rest !== Infinity && g.rest - t < 100) continue; this.#move(g, 'comp', t); if (performance.now() > stop) break }
  }
  report() { return [...this.groups.values()].map(g => ({ group: g.key, path: g.path, why: g.why, kinds: [...g.slots].map(s => s.anim ? s.kind : g.path === 'loop' ? 'loop' : 'still') })) }
}
