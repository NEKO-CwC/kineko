// 内核里碰页面的那一半：每一组放在哪里跑，中途怎么交接。
//   loop：全页只有一个循环，一帧读一次、写一次；没有东西在变就睡。
//   comp：提前编成关键帧，交给浏览器的合成线程放，页面卡住也照走。
// 两条路算的是同一个时间函数、同一个钟，所以交接的时刻早一点晚一点，画面都对得上。
// 一组里有一样只能进循环，整组都进循环，停一起停。没有写组的，每个元素的每个属性自成一组。
// 有两层盒子的元素，改终点不换动画：旧的照放，差的那一截另起一条（#bend）。
// 时刻一律是内核的钟。只有四处和真的钟打交道，都经 engine.tell、engine.real 换算：rAF 给的、setTimeout 要的、动画的起点、动画的快慢。放慢只动这四处。
import { K, spring } from './motion.js'
import { compile, samples, ease, slope, CURVE, LEASE, SPAN } from './compile.js'

const n3 = x => +x.toFixed(3), n5 = x => +x.toFixed(5)
const FMT = { translate: v => `${n3(v.x ?? 0)}px ${n3(v.y ?? 0)}px`, scale: v => `${n5((v.scale ?? 1) * (v.scaleX ?? 1))} ${n5((v.scale ?? 1) * (v.scaleY ?? 1))}`, rotate: v => `${n3(v.rotate)}deg`, opacity: v => `${n5(v.opacity)}`, filter: v => `brightness(${n5(v.brightness)})` }
const MAXLAG = 400 // 停得比这还久，就不慢慢追了：剩下的按残差退
const GRACE = 48 // 大小、透明度没有第二层可叠：半路改终点，挪到三格以后再转，前面抄旧的，三格以内上屏都不跳。三格从写的那一刻算，写在这一帧交出去以前（#flush）
const BACK = 34 // 换上去的一条从两格以前写起：点的时候已经在路上的那一帧，画的是比此刻早的时刻，从此刻写起它会画快一截
const LAYERS = [['node', 'transform', v => `translate(${n3(v.x ?? 0)}px, ${n3(v.y ?? 0)}px)`], ['inner', 'translate', FMT.translate]] // 外层的 translate 放原来的走法，这两处放后来加的
const box = s => s.css === 'translate' ? s.element.node : s.element.inner ?? s.element.node // 位置写在外层，其余写在里层：后来加的那一截不能跟着大小一起缩
const twofold = e => !!e.inner && !e.flat, knows = e => !!e.inner || e.flat // 有第二层可叠；从静止出发能等浏览器说几时开始（flat：只有一层，位置和大小一样，半路改终点晚三格再转）
const PROBE = [0, 25, 60, 120, 240, 480], FAR = SPAN + 200, SAME = 15 // 比哪几个时刻；多久以后算到头；差几个 eps 以内算一样（位置 0.3 像素）

// 放着的这一条，某一刻画在哪。只给走完就停的
const film = (p, names) => (n, q) => {
  const i = names.indexOf(n); if (i < 0) return 0; const f = p.frames, at = v => v[1][i]; if (p.kind === 'curve') return at(f[0]) + (at(f[1]) - at(f[0])) * ease(q - p.start)
  const o = (q - p.start) / p.duration; if (o <= 0) return at(f[0]); if (o >= 1) return at(f.at(-1)); let lo = 0, hi = f.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; f[m][0] <= o ? lo = m : hi = m } return at(f[lo]) + (at(f[hi]) - at(f[lo])) * (o - f[lo][0]) / (f[hi][0] - f[lo][0])
}

export class Runner {
  groups = new Map(); slots = new Map(); queue = new Set(); raf = 0; last = 0; tau = 0; shown = true; floor = 0; low = -Infinity; lagT = null; stalls = []; frames = 0; ticks = []; leads = new Set(); pending = new Set(); late = new Set(); fresh = false; framed = false // leads：带头的和刚点的，东西再多也先交给浏览器。pending：有哪一条还不知道几时开始的；fresh：里面有还没画过的。late：约好了晚一点才转的，等这一帧要交出去了再写；framed：正在写
  constructor(engine, { mode = 'auto', lease = LEASE, budget = 2, instant = 48, step = 1000 / 60, stall = 50, lead = step } = {}) { Object.assign(this, { engine, mode, lease, budget, instant, step, stall, lead }); engine.runner = this }

  // ---- 钟：循环停过一阵，从停下的地方接着走，再慢慢追上；一起停的一起追，互相的关系不变 ----
  lag(t) { return this.lagT ? this.lagT.at(t) : 0 }
  time(cell, t) { const l = this.lag(t); if (!l || cell.path === 'comp') return t; if (cell.path === 'loop') return t - l; for (const c of this.engine.below([cell])) if (c.path === 'loop') return t - l; return t }
  tick(t) {
    const { rate } = this.engine; if (!this.raf || !this.last || t - this.last <= this.stall * rate) return false
    // 下一帧该画的那一刻：上一帧往后一步（上次认出停顿以后还没画过，就不再加一步），也不早于账上最后一次改动
    const next = Math.max(this.tau + (this.shown ? this.step * rate : 0), this.low), lag = t - next, most = MAXLAG * rate, from = Math.min(lag, most), was = new Map((lag > most ? this.#loopCells() : []).map(c => [c, { y: c.y(next), v: c.vel(next, 1) }]))
    this.stalls.push({ at: t, ms: (t - this.last) / rate }); this.lagT = spring({ from, to: 0, t0: t, eps: .05 }); this.last = this.floor = t; this.tau = t - from; this.shown = false
    this.engine.sample(t, true); this.engine.keep(was, () => this.tau)
    this.#relook(); return true // 可能新记了残差，几时停稳要重算，不然停在半路
  }
  #relook() { for (const g of this.groups.values()) if (g.path === 'loop') this.#look(g) }
  #loopCells() { const all = []; for (const g of this.groups.values()) if (g.path === 'loop') for (const s of g.slots) all.push(...s.cells); return all }

  // ---- 账和页面对上 ----
  slot(cell) {
    const e = cell.element, key = e.born + ':' + (cell.css ?? cell.name); let s = this.slots.get(key)
    if (!s) { const g = e.group ? 'g:' + e.group : 's:' + key; s = { key, element: e, css: cell.css, name: cell.name, cells: [], anim: null, steps: [], text: null, was: null, film: null, group: this.groups.get(g) ?? { key: g, slots: new Set(), path: null } }; this.groups.set(g, s.group); this.slots.set(key, s); s.group.slots.add(s) }
    if (!s.cells.includes(cell)) { s.cells.push(cell); if (knows(e) && (s.was || s.cells.length === 1)) s.was = { ...s.was, [cell.name]: cell.claims[0].to } } return s // 引擎自己的盒子，没写过就是原样
  }
  attached(e) { const t = this.engine.now(); this.tick(t); const cells = [...e.cells.values()]; for (const c of cells) { const s = this.slot(c); this.#shed(s, s.steps); s.text = s.was = s.film = null } if (cells.length) this.changed(cells, t) }
  // 拿走：把眼下的值写下来再停，不然藏起来的会自己亮回来。still：删掉的，停在放手那一刻
  detached(e, still) {
    const left = new Set(), t = this.engine.now()
    for (const [k, s] of this.slots) if (s.element === e) { this.#drop(s, true, still); s.group.slots.delete(s); left.add(s.group); this.slots.delete(k); for (const c of s.cells) c.path = null }
    for (const g of left) if (g.slots.size) { this.tick(t); this.#look(g); this.plan(g, t) } else { this.groups.delete(g.key); this.queue.delete(g) } // 走的可能正是只能进循环的那一样：剩下的重新定一次
    if (left.size) this.wake(t)
  }

  // ---- 放在哪里跑 ----
  // 一批改动以后：碰到的每一组重新定一次
  changed(cells, t) {
    this.floor = Math.max(this.floor, t); this.low = t - this.lag(t); const groups = new Set(); for (const c of cells) if (c.drawn && c.element.node) groups.add(this.slot(c).group)
    let many = 0; for (const g of groups) { this.#look(g); if (g.can) many += g.slots.size }
    if (this.lag(t) > .5) this.#enter([...groups].filter(g => g.path !== 'loop' && this.#want(g, t, many).path === 'loop'), t)
    for (const g of groups) { g.broken = false; this.#guard(g, () => this.plan(g, t, many)) }
    this.wake(t)
  }
  // 一组出错只停这一组：报出来，等它下一次改动再试，别的照走
  #guard(g, f) { if (g.broken) return; try { f() } catch (e) { g.broken = true; this.engine.fail(e, g.key) } }
  // rest：除了现场的值，其余的从几时起停稳。整组的，和每一层自己的
  #look(g) {
    g.live = g.done = false; g.can = true; g.rest = -Infinity; g.why = ''; g.roots = new Set()
    for (const s of g.slots) {
      s.rest = -Infinity; for (const c of s.cells) {
        if (c.live) { g.live = true; g.can = false; g.why = '现场的值：' + c.label; c.roots(g.roots) } else if (!c.css) { g.can = false; g.why ||= '只能一帧帧写：' + c.label }
        for (const p of c.parts()) if (!p.live) s.rest = Math.max(s.rest, p.period ? Infinity : p.rest)
      } g.rest = Math.max(g.rest, s.rest)
    }
  }
  // 一下子太多：只把带头的和刚点的交给浏览器，其余在循环里走完；造动画比画还贵，半路再改就全白造了。一直转不停的过几帧还是交出去
  // later：先在循环里走，过几帧再交。钟还在追的，和上面说的一直转的
  #want(g, t, many) {
    const want = g.mode ?? this.mode, loop = !g.can || want === 'loop', crowd = !loop && want === 'auto' && many > this.instant && ![...g.slots].some(s => this.leads.has(s.element.key)), late = !loop && g.path === 'loop' && this.lag(t) > .5
    return { path: loop || crowd || late ? 'loop' : 'comp', later: crowd ? g.rest === Infinity : late }
  }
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
    s.owe = false; if (this.#bend(s, t)) return
    if (knows(s.element) && s.was && !s.anim && !s.steps.length && s.cells.every(c => c.base.t0 === t && !c.base.prev && c.parts().length === 1)) for (const c of s.cells) this.engine.hasten(c, t, this.lead * this.engine.rate) // 从静止被甩出去的（带着速度起步），另起不了，同样从走了一格画起
    // 位置整条重编时，还没听到几时开始的那几截不动（欠着的照旧欠着），从账上减掉它们，只编剩下的：不用猜它们走到哪了
    let p = compile(s.cells, t, this.lease); const names = s.cells.map(c => c.name), keep = s.css === 'translate' && twofold(s.element) ? s.steps.filter(p => !p.sure) : []
    if (keep.length) {
      const on = p.until || p.iterations === Infinity
      // 起点尚未确认的平移可能已经过了预计终点。只在剩余时长为零时补一段完整的平移，避免采样时除以零。
      const last = Math.max(p.kind === 'still' ? t : p.start + p.duration, ...keep.map(p => p.t0 + SPAN))
      const end = on ? t + this.lease : last > t ? last : t + SPAN
      p = { ...this.#less(s, t, end, keep), until: on ? end : null }
    }
    s.kind = p.kind
    if (p.kind === 'still') { this.#write(s, t); s.anim?.cancel(); s.anim = s.film = null }
    else { if (s.anim || s.steps.length) for (const c of s.cells) this.engine.note({ group: s.group.key, turn: { [c.name]: (c.base.next ?? c.base).to }, at: c.base.prev ? c.base.t0 : t }); this.#play(s, p, names, this.#past(s, t, keep)) }
    this.#shed(s, s.steps.filter(p => !keep.includes(p))); this.#arm(s)
  }
  // 账上从 t 到 end 的走法，减掉 l 那几截，采成一条
  #less(s, t, end, l) { const old = s.cells.map(c => ({ eps: c.eps, clamped: c.clamped, parts: () => c.parts(), y: q => l.reduce((x, p) => x - p.at(c.name, q), c.y(q)) })); return { kind: 'once', start: t, duration: end - t, iterations: 1, easing: 'linear', frames: samples(old, t, end).map(([at, v]) => [(at - t) / (end - t), v]) } }
  // 画面上某一刻在哪：放着的那条，加上另起的几截
  #shown(s, steps) { const main = s.anim ? s.film : s.was && (n => s.was[n]); return main && ((n, q) => steps.reduce((x, p) => x + p.at(n, q), main(n, q) ?? 0)) }
  // 此刻以前画面在哪：放着的那条知道。一直转的没留底，照账；账上近两格刚改过的就不知道了
  #past(s, t, keep) {
    const on = s.steps.filter(p => p.anim && (p.sure || p.seen) && !keep.includes(p)); if (s.film || on.length) return this.#shown(s, on)
    return s.anim && s.cells.every(c => c.parts().every(p => p.prev && t < p.t0 || !(p.t0 > t - BACK * this.engine.rate))) ? (n, q) => keep.reduce((x, p) => x - p.at(n, q), s.cells.find(c => c.name === n).y(q)) : null
  }
  // 编好的一条放上去，写明起点，换掉原来那条。past：此刻以前画面在哪
  #play(s, p, names, past) {
    // 写明了起点的（整个平移），以前那一段也跟着移：路上的那一帧和新的接得上
    if (past && p.easing === 'linear' && p.iterations === 1) { const back = BACK * this.engine.rate, all = p.duration + back, off = names.map((n, i) => p.frames[0][1][i] - past(n, p.start)), list = [0, .25, .5, .75].map(x => [x * back / all, names.map((n, i) => past(n, p.start - back * (1 - x)) + off[i])]); p = { ...p, start: p.start - back, duration: all, frames: [...list, ...p.frames.map(([o, v], i) => [i === p.frames.length - 1 ? 1 : (o * p.duration + back) / all, v])] } }
    const old = s.anim; s.anim = box(s).animate({ offset: p.frames.map(f => f[0]), [s.css]: p.frames.map(f => FMT[s.css](Object.fromEntries(names.map((n, i) => [n, f[1][i]])))) }, { duration: p.duration, iterations: p.iterations, easing: p.easing, fill: 'both' })
    this.#pace(s.anim, s.began = p.start); old?.cancel(); s.film = p.until || p.iterations !== 1 ? null : film(p, names); s.ends = p.start + p.duration * p.iterations; s.until = p.until
  }
  // 一条动画的快慢和起点：放慢时，浏览器那边也照着慢
  #pace(a, start) { const { rate } = this.engine; if ((a.playbackRate ?? 1) !== rate) a.playbackRate = rate; if (start !== undefined) a.startTime = this.engine.real(start) }
  // 快慢换了：正在放的都换过去，走到哪不变
  paced() { for (const s of this.slots.values()) { if (s.anim) this.#pace(s.anim, s.began); for (const p of s.steps) if (p.anim) this.#pace(p.anim, p.sure ? p.t0 + p.lead : undefined); if (s.anim || s.steps.length) this.#arm(s) } }
  #shed(s, steps) { for (const p of steps) { if (p.anim && !p.sure && p.seen) this.engine.note({ group: s.group.key, step: p.d, t0: p.t0, seen: p.seen, guess: true }); p.anim?.cancel() } s.steps = s.steps.filter(p => !steps.includes(p)); if (s.steps.every(p => p.sure)) this.pending.delete(s) }
  // 放完了把数写下来、动画拿掉。要续的过半就续，页面卡住的时间不超过剩下的一半，就不会断
  #arm(s) {
    clearTimeout(s.timer); s.timer = null; const until = s.anim && s.until, now = this.engine.now(), set = (f, at) => { s.timer = setTimeout(f, Math.max(0, (at - now) / this.engine.rate)) }
    if (until) return set(() => this.#launch(s, this.engine.now()), (now + until) / 2); if (this.pending.has(s)) return // 还不知道几时开始的，听到了再定
    const end = Math.max(s.anim ? s.ends : -Infinity, ...s.steps.map(p => p.t0 + SPAN)); if (Number.isFinite(end)) set(() => this.#drop(s, true), end + 40)
  }

  // ---- 只是换了终点：原来的不动，差的那一截从静止另起一条，放在空着的那层盒子上，几时开始由浏览器定 ----
  // 默认的弹簧，“从眼下的位置和速度转去新终点”和“原来的走法 + 差值 × 标准曲线”是同一条线（实验 27）。所以晚多久上屏，都只是晚一点转弯，不会跳。
  // 大小和透明度没有空着的一层，只有从静止出发时这样；半路改的靠 GRACE，换一条写明起点的。头一段几时开始浏览器还没说，就先欠着不换：
  // 猜一个起点换上去，猜差一格画面就跳一格；反正前三格和原来一样，听到了再换（#heard）。
  // 头一帧就画出走了一格（lead）的样子：从 0 画起，等于白交一帧，点下去要多等 16 毫秒才看得见动。
  // 是不是“只换了终点”不看式子，直接比几个时刻：新的减画面上的，剩下的正好是差值 × 标准曲线才算
  #bend(s, t) {
    const pos = s.css === 'translate' && twofold(s.element), grace = GRACE * this.engine.rate, on = s.steps.filter(p => p.sure || p.seen), shown = s.css && knows(s.element) && this.#shown(s, on), off = () => this.#shed(s, s.steps.filter(p => !on.includes(p))) // 没画出来过的作废，并进这一次
    if (!shown || s.cells.some(c => c.live || c.out.size || c.parts().some(p => p.period || p.rest > t + FAR))) return false
    // 已经走完、只是动画还没拿掉的：先把数写下来，就是从静止出发，等得了浏览器说几时开始。不然只能从此刻写起，头一帧就少画了一格的路
    if (!pos && (s.anim || s.steps.length) && s.steps.every(p => p.sure) && s.cells.every(c => Math.abs(shown(c.name, t + FAR) - shown(c.name, t)) <= c.eps)) {
      const v = Object.fromEntries(s.cells.map(c => [c.name, shown(c.name, t + FAR)])); s.was = v; box(s).style[s.css] = s.text = FMT[s.css](v); s.anim?.cancel(); s.anim = s.film = null; this.#shed(s, s.steps); return this.#bend(s, t)
    }
    const fits = (c, qs) => qs.every(q => Math.abs(c.y(t + q) - shown(c.name, t + q)) <= SAME * c.eps), same = qs => s.cells.every(c => fits(c, qs)), later = s.cells.some(c => c.base.make && t < c.base.t0)
    if ((s.anim || on.length) && same([...PROBE, FAR])) { off(); this.#arm(s); return true } // 画面本来就是这样走的
    // 约好了晚一点才转的，现在不写，先欠着，等这一帧要交出去了再写（#flush）。早写没有用，浏览器要等那一帧才拿得到；这中间主线程堵多久，三格里就白白少掉多久，堵过三格画面就跳
    // 头一段几时开始还没听到的，也先欠着
    const early = later && !this.framed && !globalThis.document?.hidden
    if (later && (early || on.some(p => !p.sure)) && same([0, 1 / 3, 2 / 3, .98].map(x => x * Math.min(grace, ...s.cells.map(c => c.base.make && t < c.base.t0 ? c.base.t0 - t : Infinity))))) {
      off(); s.owe = true; s.due = s.cells.filter(c => c.base.make && t < c.base.t0 && !fits(c, [...PROBE, FAR])); s.room = Math.max(0, ...s.due.map(c => c.wait)); this.pending.add(s); if (early) { this.late.add(s); s.tries = 0 } this.#arm(s); return true // 原来停着的不用留三格，到点就走
    }
    if (later || !pos && (s.anim || on.length)) return false
    const names = s.cells.map(c => c.name), d = Object.fromEntries(s.cells.map(c => [c.name, c.y(t + FAR) - shown(c.name, t + FAR)])), far = s.cells.filter(c => Math.abs(d[c.name]) > c.eps)
    // 只有一层、从静止出发、一开始就带着速度的（追一样已经在走的东西）：和标准曲线切掉头上 cut 毫秒是同一条线。照样两个关键帧、等浏览器说几时开始；写明起点的话，那一帧交晚一格，画面就跳一格
    const top = s.element.flat && !s.anim && !on.length ? far.reduce((a, c) => Math.abs(d[c.name]) / c.eps > Math.abs(d[a.name]) / a.eps ? c : a, far[0]) : null, r = top ? top.vel(t, 1) / d[top.name] : 0, cut = r > 1e-6 && r < K * .51 ? r / (K * (K - r)) : 0, gone = ease(cut), D = cut ? Object.fromEntries(names.map(n => [n, d[n] / (1 - gone)])) : d
    if (s.css === 'scale' && far.length > 1 && far.some(c => c.name === 'scale') || s.cells.some(c => PROBE.some(q => Math.abs(c.y(t + q) - shown(c.name, t + q) - D[c.name] * (ease(q + cut) - gone)) > SAME * c.eps))) return false // 横竖各缩各的不相乘，照样算
    off(); if (far.length) {
      const lead = this.lead * this.engine.rate + cut, p = { t0: t - cut, cut, sure: false, seen: 0, d: D, lead, at: (n, q) => (D[n] ?? 0) * (Math.max(ease(q - p.t0), gone) - gone), anim: null }, fold = s.steps.length > 1 ? s.steps.filter(p => p.sure) : []
      if (s.steps.length > 1 && !fold.length) { s.steps.push(p); this.pending.add(s); s.kind = 'step'; this.#arm(s); return true } // 两层都占着，又都没听到几时开始：不猜，先欠着，听到了再走（#heard）
      if (fold.length) { // 两层都占着：听到起点的并进原来那条。同一个时间函数，写明起点，早晚换上去画面都一样
        const rest = s.steps.filter(p => !fold.includes(p)), end = Math.max(t + SPAN, s.anim ? s.ends : 0)
        this.#play(s, this.#less(s, t, end, [...rest, p]), names, this.#shown(s, fold)); this.#shed(s, fold)
      }
      const layer = +s.steps.some(p => p.layer === 0), [where, css, f] = pos ? LAYERS[layer] : [null, s.css, FMT[s.css]], a = pos ? {} : cut ? Object.fromEntries(names.map(n => [n, s.was[n] - D[n] * gone])) : s.was, b = pos ? d : Object.fromEntries(names.map(n => [n, s.was[n] + d[n]]))
      p.layer = layer; p.anim = (where ? s.element[where] : box(s)).animate({ offset: [0, 1], [css]: [f(a), f(b)] }, { duration: SPAN, easing: CURVE, fill: 'both', delay: -lead }); this.#pace(p.anim)
      s.steps.push(p); this.pending.add(s); this.fresh = true; p.anim.ready?.then(() => { if (s.steps.includes(p)) this.#heard(s) }, () => {})
    }
    s.kind = 'step'; this.#arm(s); return true
  }
  // 几时开始的，浏览器说了就照它的，账上补齐差的那一点；还没说的先估：画过一帧的从那一帧算，没画过的从眼下算
  // 还欠着的：账上约好的那次转弯，画面上没有，不能让账自己先转过去，每次都从眼下再留三格（owe）。一层里装着几格（横和竖），只挪画面还不知道的（due）：早就转完的、已经交给浏览器还没到点的，再约一次会退回上次转弯以前的地方重走一遍
  // 差一截没地方放的，听到一条就能放了
  #heard(s, hold) {
    const t = this.engine.now(), fix = new Map(s.cells.map(c => [c, [0, 0]])); let moved = s.owe
    for (const p of s.steps) if (!p.sure) {
      const was = p.t0; p.sure = !!p.anim && p.anim.startTime !== null; p.t0 = p.sure ? this.engine.tell(p.anim.startTime) - p.lead : p.seen ? p.seen - p.lead : t - p.cut; if (p.sure) this.engine.note({ group: s.group.key, step: p.d, t0: p.t0, seen: p.seen }); if (p.t0 === was) continue
      moved = true; const at = q => Math.max(ease(q), ease(p.cut)), v = q => q > p.cut ? slope(q) : 0; for (const [c, f] of fix) { const d = p.d[c.name] ?? 0; f[0] += d * (at(t - p.t0) - at(t - was)); f[1] += d * (v(t - p.t0) - v(t - was)) }
    }
    if (moved) { for (const [c, [x, v]] of fix) { const due = s.owe && s.due.includes(c); if (due || x || v) this.engine.nudge(c, t, x, v, due ? s.room : undefined) } this.#look(s.group) }
    const all = s.steps.every(p => p.sure); if (s.owe || s.steps.some(p => !p.anim)) { if (!hold && (s.owe ? all : s.steps.some(p => p.sure))) { this.#launch(s, t); this.wake(t) } return }
    if (this.pending.has(s) && all) { this.pending.delete(s); this.#arm(s) }
  }
  // 这一帧要交出去了，欠着的现在写：从眼下起再留三格就转。同一组的一起写，有一样还没听到就都等下一帧
  #flush() {
    const E = this.engine, was = E.at, groups = new Set([...this.late].filter(s => s.owe).map(s => s.group)); this.late.clear(); E.at = null; E.at = E.now(); this.framed = true
    try { for (const g of groups) this.#guard(g, () => { const l = [...g.slots].filter(s => s.owe), heard = l.every(s => s.steps.every(p => p.sure || (p.anim && p.anim.startTime !== null))); for (const s of l) { this.#heard(s, !heard); if (!heard && ++s.tries < 12) this.late.add(s) } }) }
    finally { this.framed = false; E.at = was }
  }
  // 要改这些格子了：先把账和画面对齐，再从眼下接着走
  hear(cells) { for (const s of this.pending) if (s.cells.some(c => cells.has(c))) this.#heard(s, true) }
  owes(c) { if (c.path !== 'comp' || !c.css) return false; const s = this.slot(c); return s.owe && s.due.includes(c) } // 约好的转弯还欠着，画面上没有它
  // 这一格半路改终点，要不要晚一点再转。一层里的几格写在同一条动画里，有一格还在路上就都晚：各走各的，这一层就只能当场写，堵住会跳。只有一层的，同一组里有一样还在路上，就都晚：图和裁它的边要一起转
  grace(c) {
    const e = c.element; if (!e || !knows(e) || !c.css || c.css === 'translate' && !e.flat || c.path !== 'comp') return 0
    const s = this.slot(c), now = this.engine.now(), on = s => s.anim || s.steps.some(p => p.sure || p.seen); return (e.flat ? s.group.rest > now && [...s.group.slots].some(on) : on(s) && s.rest > now) ? GRACE * this.engine.rate : 0
  }

  #land(s, t) { this.#heard(s, true); this.#write(s, t - this.lag(t)); this.#drop(s) }
  #drop(s, write, still) {
    if (write) { this.#heard(s, true); this.#write(s, this.time(s.cells[0], this.engine.now()), still) }
    clearTimeout(s.timer); s.timer = null; s.owe = false; s.anim?.cancel(); s.anim = s.film = null; this.#shed(s, s.steps)
  }
  #write(s, τ, still) {
    const node = box(s); if (!node) return; const v = {}; for (const c of s.cells) v[c.name] = still?.get(c) ?? c.y(τ); s.was = v
    if (!s.css) { for (const c of s.cells) { const x = v[c.name]; if (s.text === null || Math.abs(x - s.text) > c.eps) { s.text = x; c.write(node, x, c) } } return }
    const text = FMT[s.css](v); if (text !== s.text || s.anim) { s.text = text; node.style[s.css] = text }
  }

  // ---- 总循环 ----
  wake(t = this.engine.now()) { if (this.raf || !this.#busy(t)) return; this.last = t; this.tau = t - this.lag(t); this.shown = true; this.raf = requestAnimationFrame(this.frame) }
  #busy(t) {
    if (this.queue.size || this.fresh || this.late.size) return true
    for (const g of this.groups.values()) if (g.path === 'loop' && !g.done && !g.broken && (g.live ? this.#moving(g) || g.rest > t - this.lag(t) : true)) return true
    return false
  }
  // 现场的值：说好了会自己来叫的，不动了就不用守着；没说的，一直守着
  #moving(g) {
    for (const c of g.roots) if (c.source && !this.asleep(c.source)) return true
    return false
  }
  // 休息的是每个来源。即使别的动画还要下一帧，也不用再读已经订阅的值。
  asleep(s) {
    if (!s.wake || (s.still ?? 0) < 10) return false
    s.off ??= s.wake(() => { s.still = 0; this.wake() })
    return s.still >= 10
  }
  // 先要下一帧，再干活：中途哪一样抛错，也只停那一样，不会整页停住
  frame = ts => {
    this.raf = requestAnimationFrame(this.frame); const t = Math.max(this.engine.tell(ts), this.floor); this.frames++; if (!this.tick(t)) { if (this.engine.sample(t, false)) this.#relook(); this.last = t; this.tau = t - this.lag(t) } if (this.lagT && t > this.lagT.rest) this.lagT = null
    if (this.late.size) this.#flush(); if (this.fresh) { this.fresh = false; for (const s of this.pending) for (const p of s.steps) if (p.anim) p.seen ||= t } // 这一帧要画出来了
    const τ = this.tau; for (const g of this.groups.values()) if (g.path === 'loop' && !g.done) this.#guard(g, () => { for (const s of g.slots) this.#write(s, τ); if (!g.live && g.rest !== Infinity && τ >= g.rest) g.done = true })
    this.shown = true; this.#migrate(t); this.onframe?.(t, τ)
    if (!this.#busy(t)) { cancelAnimationFrame(this.raf); this.raf = 0; this.last = 0; this.lagT = null }
  }
  // 先在循环里动起来，再一片一片交给合成线程：一下子造几百条动画，会把点下去那一帧堵住
  #migrate(t) {
    if (!this.queue.size || this.lag(t) > .5) return; const stop = performance.now() + this.budget
    for (const g of this.queue) { if (g.since >= this.frames - 1) continue; this.queue.delete(g); if (g.rest !== Infinity && g.rest - t < 100) continue; this.#guard(g, () => this.#move(g, 'comp', t)); if (performance.now() > stop) break }
  }
  report() { return [...this.groups.values()].map(g => ({ group: g.key, path: g.path, why: g.why, kinds: [...g.slots].map(s => s.anim || s.steps.length ? s.kind : g.path === 'loop' ? 'loop' : 'still') })) }
}
