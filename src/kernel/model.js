// 内核里算的那一半：不碰页面，Node 里就能跑。
//
// 只有一种东西在存数：格子（Cell）。值是没有画出来的格子，元素的属性是画出来的格子。
//   一格等于多少：y = 值域( 夹( (基准 + Σ加) × Π乘 ) + 残差 )
//   基准：谁占着这一格，就朝谁给的终点走；占的人走了，露出下面那个。打断只换基准，从眼下的位置和速度接着走。
//   规则：把别的格子接进来，只有加、乘、夹三种。登记时查有没有绕圈。
//   残差：规则或来源换了，新旧之间差的那一截，按弹簧退到零。一格只有一笔，不会越积越多。
// 动作（Action）是有头有尾的一件事：它占的格子、挂的规则、喂的来源，跟着它一起生效、一起撤走。
import { K, H, accel, common, go, hold, spring, later } from './motion.js'

export const PROPS = {
  x: { css: 'translate', eps: 0.02 }, y: { css: 'translate', eps: 0.02 },
  scale: { css: 'scale', initial: 1, eps: 1e-4 }, scaleX: { css: 'scale', initial: 1, eps: 1e-4 }, scaleY: { css: 'scale', initial: 1, eps: 1e-4 },
  rotate: { css: 'rotate', eps: 0.01 }, opacity: { css: 'opacity', initial: 1, eps: 1e-3, domain: [0, 1] }, brightness: { css: 'filter', initial: 1, eps: 1e-3, domain: [0, Infinity] },
}
const by = (a, b) => a.prio - b.prio || a.seq - b.seq
const ahead = f => (4 * f(H) - 3 * f(0) - f(2 * H)) / (2 * H) // f 在 0 处往后看的速度

export class Cell {
  constructor(engine, name, { initial = 0, eps = 1e-3, domain = [-Infinity, Infinity], k = K, law = null, css = null, write = null, element = null } = {}) {
    Object.assign(this, { engine, name, eps, domain, k, law, css, write, element }); this.id = ++engine.ids
    this.claims = [{ prio: -Infinity, seq: 0, to: initial, action: null }]; this.top = this.claims[0]; this.base = hold(initial); this.residual = null
    this.rules = []; this.out = new Set(); this.source = null; this.path = null; this.wait = 0 // path 由执行的那一层填：loop 或 comp。wait：约好的那次转弯，写出去的时候还得留多少毫秒
  }
  get label() { return (this.element ? this.element.key + '.' : '') + this.name }
  get drawn() { return !!this.element }
  // 规则算出来的那个数，不带残差：C( (b + A) × M )
  A(t) { let x = 0; for (const r of this.rules) if (r.on && r.op === 'add') x += r.at(t); return x }
  M(t) { let x = 1; for (const r of this.rules) if (r.on && r.op === 'mul') x *= r.at(t); return x }
  C(x, t) { for (const r of this.rules) if (r.on && r.op === 'clamp') { const [lo, hi] = r.at(t); x = Math.min(Math.max(x, lo), hi) } return x } // 几道夹子按登记的次序，后来的说了算
  F(t) { return this.C((this.base.at(t) + this.A(t)) * this.M(t), t) }
  y(t) { let x = this.F(t); if (this.residual) x += this.residual.at(t); const [lo, hi] = this.domain; return x < lo ? lo : x > hi ? hi : x }
  // 走多快。side：1 往后看，-1 往前看，0 两边。现场的值在两次读数之间当常数，所以得到的是其余部分的速度
  vel(t, side = 0) { return side ? side * ahead(s => this.y(t + side * s)) : (this.y(t + H) - this.y(t - H)) / (2 * H) }
  // 现场的：这一格或它的上游里，有要每帧读一次才知道的
  get live() { return this.roots().size > 0 }
  get clamped() { return this.rules.some(r => r.on && (r.op === 'clamp' || r.inputs.some(c => c.clamped))) }
  roots(out = new Set()) { if (this.source) out.add(this); for (const r of this.rules) if (r.on) for (const c of r.inputs) c.roots(out); return out }
  parts() { return [this.base, ...(this.residual ? [this.residual] : []), ...this.rules.filter(r => r.on).flatMap(r => r.inputs.flatMap(c => c.parts()))] }
  // 从几时起停稳或严格重复；周期是多少
  get rest() { return this.live ? Infinity : Math.max(...this.parts().map(p => p.rest)) }
  get period() { return this.live ? Infinity : common(this.parts().map(p => p.period)) }
}

export class Action {
  constructor(engine, { name = '', prio = 0, parent = null, purpose = 'transition', expires = 0 } = {}) {
    Object.assign(this, { engine, name, prio, parent, purpose }); this.gen = ++engine.gen; this.alive = parent?.alive ?? true; this.cells = new Set(); this.rules = new Set(); this.kids = new Set(); this.ends = []
    if (!this.alive) engine.note({ dropped: '开小动作', action: name, gen: this.gen }) // 大的已经结束了，再开小的也不算
    else { parent?.kids.add(this); if (expires) this.timer = setTimeout(() => this.end('过期'), expires) }
  }
  // 占一格，朝 to 走。delay 是延迟出发：到点以前照原来的走。done：到点再说，不算在动作里
  // from：直接从那里起步（刚出现的东西用），出发以前停在 from；不给就从眼下接着走
  // law：这一次按哪种规律走。不给就用这一格的，再不给用引擎的，都没设是 spring（速度平滑）；glide 是加速度也平滑；也可以自己写
  to(cell, to, { delay = 0, k, prio = this.prio, from, v, law } = {}) { return this.#claim(cell, { to, k, prio, from, v, law }, delay, from === undefined ? 'blend' : 'now') }
  // 把一格交给一个来源：时间的函数（motion.js 里的），或 { read, wake }（现场的，每帧读一次），或一个数（跟手：来一次给一次）
  feed(cell, src, { change, prio = this.prio } = {}) { return this.#claim(cell, typeof src === 'number' ? { src: hold(src), num: true, prio } : src.read ? { live: src, prio } : { src, prio }, 0, change) }
  #claim(cell, what, delay, change) {
    if (!this.ok('占格子', cell)) return this
    this.cells.add(cell)
    const o = { cell, change, delay, claim: true, run: () => {
      const i = cell.claims.findIndex(c => c.action === this), old = cell.claims[i]; if (i >= 0) cell.claims.splice(i, 1)
      o.change ??= what.num && old?.num && old === cell.top ? 'follow' : 'blend' // 同一个来源又给了一个数，不算换来源：直接跟上，不再记残差
      cell.claims.push({ ...what, action: this, seq: ++this.engine.seq })
    } }
    this.engine.op(o); return this
  }
  // 挂一条规则。inputs 是它读的格子，fn 收这些格子的数：加和乘还一个数，夹还 [下, 上]
  rule({ on, op, inputs = [], fn, change = 'blend', purpose = this.purpose }) {
    if (!this.ok('挂规则', on)) return { drop() {} }
    if (!['add', 'mul', 'clamp'].includes(op)) throw new Error('规则只有 add、mul、clamp 三种：' + op)
    const loop = this.engine.path(inputs, on); if (loop) throw new Error('绕圈了：' + [...loop, loop[0]].map(c => c.label).join(' → '))
    const e = this.engine, r = { op, inputs, fn, purpose, action: this, cell: on, on: false, gone: false, at: inputs.length === 1 ? t => fn(inputs[0].y(t)) : t => fn(...inputs.map(c => c.y(t))) }
    // 登记时就挂上、先不生效，同一批里绕的圈才查得到；这一批成了才开，没成就摘掉
    const off = () => { on.rules = on.rules.filter(x => x !== r); for (const c of inputs) if (!on.rules.some(x => x.inputs.includes(c))) c.out.delete(on) }
    on.rules.push(r); this.rules.add(r); e.op({ cell: on, change, run: () => { r.on = !(e.calm && purpose === 'decor'); for (const c of inputs) c.out.add(on) }, undo: () => { off(); this.rules.delete(r) } })
    r.drop = (how = change) => { if (r.gone || !this.rules.has(r)) return; r.gone = true; e.op({ cell: on, change: how, run: off, undo: () => { r.gone = false; for (const c of inputs) c.out.add(on) }, after: () => this.rules.delete(r) }) }
    return r
  }
  begin(opts) { return new Action(this.engine, { prio: this.prio, purpose: this.purpose, ...opts, parent: this }) }
  // 等来的东西经它生效：动作已经结束，来了也不算
  late(fn, what = '') { return (...a) => this.ok('迟到的' + what) ? this.engine.batch(() => fn(...a)) : undefined }
  ok(what, cell) { if (this.alive) return true; this.engine.note({ dropped: what, action: this.name, gen: this.gen, cell: cell?.label }); return false }
  onEnd(fn) { this.ends.push(fn); return this }
  // 撤走。它占的、挂的、喂的一起撤，露出下面的。delay 可以按格子给
  end(why = '', { delay = 0, change } = {}) {
    if (!this.alive) return
    this.engine.batch(() => {
      for (const a of [...this.kids]) a.end(why, { delay, change })
      this.alive = false; this.engine.op({ undo: () => { this.alive = true }, after: () => { clearTimeout(this.timer); this.parent?.kids.delete(this); this.engine.note({ ended: this.name, gen: this.gen, why }) } })
      for (const r of [...this.rules]) r.drop(change)
      for (const cell of this.cells) this.engine.op({ cell, change: change ?? 'blend', claim: true, delay: typeof delay === 'function' ? delay(cell) : delay, run: () => { cell.claims = cell.claims.filter(c => c.action !== this) } })
      for (const f of this.ends) f(why)
    })
  }
}

// 元素：认东西本身。节点可以暂时拿走、换一个、再挂上，账一直在；release 才是真的删掉
// flat：节点是别人的，套不了第二层盒子。从静止出发一样；半路改终点，位置也和大小一样晚三格再转
export class Element {
  constructor(engine, key, { role = null, group = null, flat = false } = {}) { Object.assign(this, { engine, key, role, group, flat }); this.cells = new Map(); this.node = this.inner = null; this.born = ++engine.ids }
  cell(name) { let c = this.cells.get(name); if (!c) { const p = this.engine.props[name]; if (!p) throw new Error('没有这种属性：' + name); this.cells.set(name, c = new Cell(this.engine, name, { ...p, element: this })) } return c }
  // inner：引擎自己套在里面的第二层盒子。给了它，改终点时旧的走法不动，差的那一截另起一条，主线程多忙都不跳
  attach(node, inner = null) { if (this.node === node && this.inner === inner) return this; this.node = node; this.inner = inner; this.engine.runner?.attached(this); return this }
  detach() { this.engine.runner?.detached(this); this.node = null; return this }
  // 占它的、挂在它上面的、喂它的，全部撤干净。画面停在放手那一刻的地方
  release() {
    const e = this.engine, t = e.now(); e.runner?.hear(new Set(this.cells.values())); const still = new Map([...this.cells.values()].map(c => [c, c.y(e.time(c, t))])); e.batch(() => {
      for (const c of this.cells.values()) { let rules, claims; e.op({ cell: c, change: 'now', claim: true, run: () => { rules = c.rules; claims = c.claims; c.rules = []; c.claims = [claims[0]] }, after: () => { for (const k of claims) k.action?.cells.delete(c); for (const r of rules) { r.gone = true; r.action.rules.delete(r); for (const i of r.inputs) i.out.delete(c) } } }) }
      e.op({ after: () => { e.runner?.detached(this, still); this.node = null; if (e.elements.get(this.key) === this) e.elements.delete(this.key) } })
    })
  }
}

export class Engine {
  ids = 0; seq = 0; gen = 0; calm = false; log = []; elements = new Map(); values = new Map(); sources = new Set(); waiting = new Set(); runner = null; ops = null; rate = 1; from = [0, 0]
  constructor({ now = () => performance.now(), props = {}, law = spring } = {}) { this.clock = now; this.at = null; this.law = law; this.props = { ...PROPS, ...props } }
  now() { return this.at ?? this.tell(this.clock()) }
  // 内核的钟和真的钟。平常一样；放慢 n 倍，内核的钟走慢，所有的走法、先后、周期跟着慢，途中换也接得上
  tell(t) { return this.from[1] + (t - this.from[0]) * this.rate }
  real(t) { return this.from[0] + (t - this.from[1]) / this.rate }
  slow(n = 1) { const t = this.clock(); this.from = [t, this.tell(t)]; this.rate = 1 / n; this.runner?.paced(); return this }
  note(x) { this.log.push({ t: this.now(), ...x }); if (this.log.length > 4000) this.log.splice(0, 1000) }
  prop(name, spec) { this.props[name] = spec; return this }
  value(name, opts) { let c = this.values.get(name); if (!c) this.values.set(name, c = new Cell(this, name, opts)); return c }
  element(key, opts) { let e = this.elements.get(key); if (!e) this.elements.set(key, e = new Element(this, key, opts)); return e }
  begin(opts) { return new Action(this, opts) }
  // 从 inputs 往上游找，能走回 target 就是绕圈。还走过的路
  path(inputs, target, seen = new Set()) { for (const c of inputs) { if (c === target) return [c]; if (seen.has(c)) continue; seen.add(c); const p = this.path(c.rules.filter(r => !r.gone).flatMap(r => r.inputs), target, seen); if (p) return [...p, c] } return null }
  // 一格变了，下游哪些画出来的格子跟着变
  below(cells) { const all = new Set(), go = c => { if (all.has(c)) return; all.add(c); for (const d of c.out) go(d) }; for (const c of cells) go(c); return all }
  time(cell, t) { return this.runner ? this.runner.time(cell, t) : t }

  // 一件改动：run 生效，undo 没成时退回去，after 成了以后收尾；claim 说的是占用，不是规则
  op(o) { if (this.ops) this.ops.push(o); else this.batch(() => { this.ops.push(o) }) }
  // 一组改动：同一刻生效；中途抛错，一条都不生效
  // 从头到尾只认一个“此刻”。中间线程会被挂起几毫秒，钟读两次，账和画面就错开那么一截
  batch(fn) { if (this.ops) return fn(); const was = this.at; this.at ??= this.tell(this.clock()); try { return this.#batch(fn) } finally { this.at = was } }
  #batch(fn) {
    const ops = this.ops = [], was = new Map(); let out, t, touched
    try {
      out = fn(); this.ops = null; if (!ops.length) return out
      t = this.now(); if (!this.runner?.tick(t) && !this.runner?.raf) this.sample(t, false) // 循环睡着时没有人读现场的值，先读一遍，不拿旧数算
      touched = this.below(ops.flatMap(o => o.cell ?? [])); this.runner?.hear(touched)
      for (const c of touched) { const τ = this.time(c, t); was.set(c, { y: c.y(τ), v: c.vel(τ, 1), back: { claims: [...c.claims], top: c.top, base: c.base, residual: c.residual, rules: [...c.rules], source: c.source } }) }
      this.#commit(ops, t, touched, was)
    } catch (e) {
      this.ops = null; for (const [c, { back }] of was) { Object.assign(c, back); this.sources[back.source ? 'add' : 'delete'](c) }
      for (const o of ops.reverse()) o.undo?.(); throw e
    }
    for (const o of ops) o.after?.()
    // 真变了的，和读它的，才重新安排；说了一遍同样的话，不重编动画
    const ruled = new Set(ops.filter(o => !o.claim).map(o => o.cell)), moved = this.below([...touched].filter(c => { const b = was.get(c).back; return ruled.has(c) || c.base !== b.base || c.residual !== b.residual || c.source !== b.source || c.rules.length !== b.rules.length }))
    if (moved.size) this.runner?.changed(moved, t); return out
  }
  #commit(ops, t, touched, was) {
    const hard = new Set(), follow = new Set(), soft = new Set(), mark = o => (o.change === 'now' ? hard : o.change === 'follow' ? follow : soft).add(o.cell)
    for (const o of ops) if (o.cell && !o.claim) { o.run(); mark(o) } // 先规则后占用：同一批里谁写在前面没有分别
    for (const o of ops) if (o.claim) { o.run(); if (this.#settle(o.cell, t, o)) mark(o) }
    // 收口：画面和值都从眼下接着走。只有说了 now 的，和它的下游，立刻照新规则
    const free = this.below([...hard, ...follow])
    for (const c of this.#order(touched)) {
      const τ = this.time(c, t); if (c.base.make && τ < c.base.t0) this.#again(c, τ) // 还没出发，规则先变了：从哪出发重算
      if (hard.has(c)) c.residual = null; else if (soft.has(c) || !free.has(c)) this.#join(c, τ, was.get(c))
    }
  }
  // 上游在前
  #order(cells) { const depth = new Map(), go = c => { let d = depth.get(c); if (d === undefined) { depth.set(c, 0); d = 0; for (const r of c.rules) for (const i of r.inputs) d = Math.max(d, 1 + go(i)); depth.set(c, d) } return d }; return [...cells].sort((a, b) => go(a) - go(b)) }
  // 一批格子的钟跳了一截（停得太久）：上游先接上，下游再接
  keep(was, time) { for (const c of this.#order(was.keys())) this.#join(c, time(c), was.get(c)) }
  // 新算的和眼下的差一截：记成残差，退到零。残差只有一笔，旧的并进新的
  #join(c, t, was) {
    if (Math.abs(was.y - c.y(t)) <= c.eps * 0.5) return
    c.residual = spring({ from: was.y - c.F(t), v: was.v - ahead(s => c.F(t + s)), to: 0, t0: t, k: c.k, eps: c.eps })
  }
  // 占这一格的人变了：朝新的终点走，或换成新的来源。没变就还 false
  #settle(c, t0, { delay = 0 }) {
    const top = c.claims.reduce((a, b) => by(a, b) >= 0 ? a : b); if (top === c.top) return false
    const t = this.time(c, t0), wait = top.to !== undefined && top.from === undefined && this.runner?.grace(c) || 0, at = t + Math.max(delay, wait), old = c.base, unsent = old.prev && this.runner?.owes(c), held = old.prev && (unsent || t < old.t0); c.top = top; c.wait = wait
    // 还没出发的那一次作废，每样只听最新的。例外：要等几格才转的（wait），等的时候画面已经照上一次约好的转了，就让它转，这一次排在后面
    let prev = !old.prev ? old : !held ? old.next : wait && !unsent && old.t0 <= at ? this.#trim(old, t) : old.prev
    // 还是朝同一处、同样的走法：什么都不动。本来就在路上的照走；说好了要转去那里、又不比这次晚的，也照旧
    const same = b => !c.source && top.to !== undefined && top.from === undefined && top.v === undefined && b.to === top.to && (b.law ?? spring) === (top.law ?? c.law ?? this.law) && b.k === (top.k ?? c.k)
    if (held ? !delay && old.t0 <= at && same(old.next) : same(prev)) return false; if (held && same(prev)) { c.base = prev; return true }
    if (c.source) { prev = hold(c.source.last); c.source.off?.(); c.source = null; this.sources.delete(c) }
    if (top.live) { const s = c.source = { ...top.live, last: top.live.read(t0) }; this.sources.add(c); c.base = { at: () => s.last, vel: () => 0, rest: Infinity, period: Infinity, live: true } }
    else if (top.src) { const s = top.src; if (at > t) this.#wait(c, prev, at, (prev, at) => { const r = spring({ from: prev.at(at) - s.at(at), v: prev.vel(at) - s.vel(at), to: 0, t0: at, k: c.k, eps: c.eps }); return { at: t => s.at(t) + r.at(t), vel: t => s.vel(t) + r.vel(t), rest: Math.max(s.rest, r.rest), period: s.period } }); else c.base = s }
    else this.#go(c, prev, top, t, at)
    return true
  }
  #go(c, prev, top, t, at) {
    const { to, from, v, k = c.k, law = c.law ?? this.law } = top; if (from !== undefined) prev = hold(from)
    const make = (prev, at) => {
      let x = prev.at(at), w = v ?? prev.vel(at), a = law === spring || v !== undefined ? 0 : accel(prev, at)
      if (from === undefined) { const A = c.A(at), M = c.M(at), u = (x + A) * M, e = c.C(u, at); if (e !== u && M) { x = e / M - A; w = v ?? 0; a = 0 } } // 夹子边上被打断：从刚好碰到边的地方、速度 0 出发，不从早就冲出去的地方往回走
      return go(law, { from: x, v: w, a, to, t0: at, k, eps: c.eps })
    }
    top.from = top.v = undefined // 起步的地方只用一次，以后再露出来就从眼下走
    if (at > t) this.#wait(c, prev, at, make); else c.base = make(prev, at)
  }
  #turn(prev, at, make) { return Object.assign(later(prev, at, make(prev, at)), { make }) }
  #wait(c, prev, at, make) { c.base = this.#turn(prev, at, make); this.waiting.add(c) }
  // 约好的几次转弯一层套一层。早就转过的去掉；还没转的，从哪转重算
  #trim(b, t) { return !b.make ? b : t - b.t0 > 100 ? b.next : Object.assign(later(this.#trim(b.prev, t), b.t0, b.next), { make: b.make }) }
  #again(c, t) { const go = b => b.make && t < b.t0 ? this.#turn(go(b.prev), b.t0, b.make) : b; c.base = go(c.base) }
  // 换到落后 d 毫秒的钟上：走法整个提前 d，眼下在哪、走多快都不变。节拍之类照真时间走的来源不挪，差的那一截由残差收
  hasten(c, t, d) { const move = b => b.make && t < b.t0 ? this.#turn(move(b.prev), b.t0 - d, b.make) : (b = b.make ? b.next : b).to === undefined ? b : go(b.law ?? spring, { ...b, t0: b.t0 - d, eps: c.eps }); c.base = move(c.base) }
  // 画面真的开始的时刻和账上估的不一样：基准补上差的位置和速度，往后和画面一致，终点不变
  // 约好了转弯的，补在转弯以前的那段上；约了几次、一层套一层的，补在眼下走着的那段上。转弯还欠着没交出去的（wait 有数），挪到至少 wait 毫秒以后
  nudge(c, t, x, v, wait) {
    const b = c.base, m = c.M(t) || 1, fix = b => b.make ? t < b.t0 ? this.#turn(fix(b.prev), b.t0, b.make) : fix(b.next) : b.to === undefined ? b : go(b.law ?? spring, { from: b.at(t) + x / m, v: b.vel(t) + v / m, a: accel(b, t), to: b.to, t0: t, k: b.k ?? c.k, eps: c.eps })
    if (b.make && (wait !== undefined || t < b.t0)) this.#wait(c, fix(b.prev), Math.max(b.t0, t + (wait ?? 0)), b.make); else c.base = fix(b.make ? b.next : b)
  }
  // 这一格眼下在哪、走多快。先听浏览器说动画几时真的开始，再读。y、v 是画面上的；b、w 是没算规则的基准，
  // 要从眼下接着走就用基准：拿画面上的数当新的起点或终点，规则会被算两遍（README 第二节第 2 条）
  state(c) { this.runner?.hear(new Set([c])); const t = this.time(c, this.now()), b = c.base; return { y: c.y(t), v: c.vel(t, 1), b: b.at(t), w: b.vel(t) } }
  // 现场的值每帧读一次。停过一阵再读，新旧差一截，也按残差退。读的时候抛错：报出来，停在上一次读到的数，别的照走
  sample(t, stalled) {
    for (const c of this.sources) {
      const s = c.source
      if (s.wake && this.runner?.asleep(s)) continue
      const τ = this.time(c, t), was = stalled && { y: c.y(τ), v: c.vel(τ, 1) }, x = this.#read(s, t); s.still = x === s.last ? (s.still ?? 0) + 1 : 0; s.last = x; if (stalled) this.#join(c, τ, was) }
    // 还没出发、又挂着现场规则的：从哪出发按新读到的数重算。还有没有重算过的
    let again = false; for (const c of this.waiting) { const b = c.base; if (!b.make || this.time(c, t) >= b.t0) this.waiting.delete(c); else if (c.live) { this.#again(c, this.time(c, t)); again = true } } return again
  }
  #read(s, t) { if (s.broken) return s.last; try { return s.read(t) } catch (e) { s.broken = true; this.fail(e, '现场的值'); return s.last } }
  fail(e, what) { this.note({ broken: what, error: String(e) }); globalThis.reportError ? reportError(e) : console.error(e) }
  // 安静：装饰的规则停掉，过渡和跟手照旧
  quiet(on) { this.calm = on; this.batch(() => { for (const c of [...this.values.values(), ...[...this.elements.values()].flatMap(e => [...e.cells.values()])]) for (const r of c.rules) if (r.purpose === 'decor' && r.on === on) this.op({ cell: c, run: () => { r.on = !on } }) }) }
}
