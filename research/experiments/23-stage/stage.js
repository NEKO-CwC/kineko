// 只标角色就能用的那一层。不属于内核，只用内核给的东西。
// 使用的人在 HTML 上写 data-role，可选 data-group、data-over；要改页面时把改法交给 change(fn, { by })。
// 它先量一遍，跑 fn，再量一遍；前后两份方块交给 coordinate，算出谁先谁后、谁让位、全场怎么反应；再交给内核动起来。
// 时间、延迟、坐标、曲线都不在使用的人那边，在这里和内核里。
import { Engine } from '../../kernel/model.js'
import { Runner } from '../../kernel/run.js'
import { coordinate, moving, perform } from '../../kernel/coordinate.js'

const TOWARD = 24, SHADE = .35, SAME = .5 // 出现和消失时朝带头的挪一小段；全场变暗到底有多暗；差不到半个像素算没动
const CSS = `:where([data-role]){will-change:translate,scale,opacity}:where([data-over]){position:relative;z-index:1000}[hidden]{display:none!important}
[data-stage-shade]{position:fixed;inset:0;background:#000;pointer-events:none;opacity:0;will-change:opacity}
[data-stage-measuring] [data-role]{translate:none!important;scale:none!important;rotate:none!important}`
const mid = r => [r.x + r.w / 2, r.y + r.h / 2], less = (r, p) => p ? { ...r, x: r.x - p.x, y: r.y - p.y } : r, page = r => ({ x: r.x + scrollX, y: r.y + scrollY, w: r.width, h: r.height })
const close = (a, b) => ['x', 'y', 'w', 'h'].every(k => Math.abs(a[k] - b[k]) < SAME), alike = (a, b) => Math.abs(Math.log((a.w / a.h) / (b.w / b.h))) < .03
// 临时改几条行内样式，还一个改回去的函数
const force = (node, props) => { const s = node.style, old = Object.keys(props).map(p => [p, s.getPropertyValue(p), s.getPropertyPriority(p)]); for (const p in props) s.setProperty(p, props[p], 'important'); return () => { for (const [p, v, i] of old) v ? s.setProperty(p, v, i) : s.removeProperty(p) } }

export class Stage {
  all = new Map(); nodes = new WeakMap(); held = new Map(); handles = new Map(); log = []; ids = 0; clock = null; shade = null
  constructor() {
    this.E = new Engine({ now: () => this.clock ?? performance.now() }); this.R = new Runner(this.E); this.act = this.E.begin({ name: '整页' }) // 一次改动从头到尾用同一个时刻，量页面花的时间不算进去
    this.dim = this.E.value('dim'); this.push = this.E.value('push', { eps: .02 })
    const s = document.createElement('style'); s.textContent = CSS; document.head.prepend(s)
    this.still = matchMedia('(prefers-reduced-motion: reduce)'); const calm = () => this.E.quiet(this.still.matches); this.still.addEventListener('change', calm); calm()
    addEventListener('resize', () => this.change(() => {})); this.change(() => {})
  }
  of(node) { return node ? this.nodes.get(node) ?? null : null }

  // ---- 登记和量 ----
  // 标了角色的都记下来。认 id：节点换了一个但 id 没变，还是同一样东西
  #scan() {
    const nodes = [...document.querySelectorAll('[data-role]')]
    for (const node of nodes) {
      const parent = this.of(node.parentElement?.closest('[data-role]')), known = this.of(node); if (known) { known.parent = parent; continue }
      const key = node.id ? '#' + node.id : '~' + ++this.ids, had = this.all.get(key), css = getComputedStyle(node), d = node.dataset, what = { node, parent, role: d.role, group: d.group, over: d.over !== undefined && d.over !== 'false', alpha: +css.opacity }
      if (css.display === 'inline') node.style.display = 'inline-block'; this.nodes.set(node, had ?? null)
      if (had) { this.nodes.delete(had.node); Object.assign(had, what); had.el.attach(node); continue }
      const el = this.E.element(key, { role: d.role, group: what.over ? key : parent ? parent.el.group : 'stage' }).attach(node), v = n => this.E.value(key + '.' + n, { eps: 1e-9 }) // 读全场那个值的写成一组，停一起停
      const e = { key, ...what, el, x: el.cell('x'), y: el.cell('y'), a: el.cell('opacity'), sx: el.cell('scaleX'), sy: el.cell('scaleY'), ox: v('ox'), oy: v('oy'), iw: v('iw'), ih: v('ih'), L: null, ghost: null, moved: [0, 0] }
      e.cells = [e.x, e.y, e.a, e.sx, e.sy]; this.all.set(key, e); this.nodes.set(node, e); const same = n => n
      // 基准记的是“在页面上的哪里、多大”，减去排版给的位置才是要挪多少。排版一变，减的那一项立刻换，基准照走，画面不跳
      for (const [on, op, from] of [[e.x, 'add', e.ox], [e.y, 'add', e.oy], [e.sx, 'mul', e.iw], [e.sy, 'mul', e.ih]]) this.act.rule({ on, op, inputs: [from], fn: same, change: 'now' })
      if (!e.over && !parent && e.role !== 'backdrop') this.act.rule({ on: e.x, op: 'add', inputs: [this.push], fn: same, change: 'now' })
    }
    const here = new Set(nodes.map(n => this.of(n))); this.all = new Map([...here, ...[...this.all.values()].filter(e => !here.has(e))].map(e => [e.key, e])) // 始终按页面里的次序排：外面的在里面的前面，挪过栏的也一样
  }
  // 排版给的方块，页面坐标，不含我们加上去的挪动、缩放和晃动。看不见的没有
  #layout() {
    const root = document.documentElement, out = new Map(); root.setAttribute('data-stage-measuring', '')
    for (const e of this.all.values()) if (e.node.isConnected && e.node.checkVisibility({ visibilityProperty: true })) { const r = e.node.getBoundingClientRect(); if (r.width >= 1 && r.height >= 1) out.set(e, page(r)) }
    root.removeAttribute('data-stage-measuring'); return out
  }
  // 排版给的位置（相对外面那一样）换了：立刻生效
  #seat(e, L) { e.L = L; const [cx, cy] = mid(L); for (const [cell, v] of [[e.ox, -cx], [e.oy, -cy], [e.iw, 1 / L.w], [e.ih, 1 / L.h]]) this.act.feed(cell, v, { change: 'now' }) }
  // 直接停在排版给的位置上
  #rest(e, L) { this.#seat(e, L); e.moved = [0, 0]; e.give = null; const [cx, cy] = mid(L); for (const [cell, v] of [[e.x, cx], [e.y, cy], [e.sx, L.w], [e.sy, L.h], [e.a, e.alpha]]) this.act.to(cell, v, { from: v }) }
  #read(c, t) { const τ = this.E.time(c, t), r = c.residual, M = c.M(τ) || 1; return [c.base.at(τ) + (r ? r.at(τ) / M : 0), c.base.vel(τ) + (r ? r.vel(τ) / M : 0)] } // 不含规则；还没退完的残差折回基准的单位，一起接过来

  // ---- 改页面 ----
  change(fn, { by = null } = {}) {
    if (this.clock !== null) return fn() // 里面又调了一次，算同一次
    this.clock = performance.now(); this.R.tick(this.clock) // 页面停过一阵的，先认出来，读到的才是画面上停着的地方
    try { this.E.batch(() => this.#change(fn, by instanceof Event ? by.target : by)) } finally { this.clock = null }
  }
  #change(fn, by) {
    const { E, act } = this, t = this.clock, calm = this.still.matches; this.#scan()
    // 一、眼下各在哪。没经过 change 就变了的（图片装好、窗口变大小、滚动），差多少记在 slip 里，画面不动
    const L0 = this.#layout(), info = new Map(), now = new Map()
    for (const [e, r] of L0) {
      const p = e.parent && now.get(e.parent), L = less(r, e.parent && L0.get(e.parent)); if (!e.L) { this.#rest(e, L); now.set(e, { L, rel: L, parent: e.parent, abs: r, seen: true, going: false, v: [0, 0, 0, 0] }); continue }
      const [x, vx] = this.#read(e.x, t), [y, vy] = this.#read(e.y, t), [w, vw] = this.#read(e.sx, t), [h, vh] = this.#read(e.sy, t), [ax, ay] = mid(L), [bx, by_] = mid(e.L), rel = { x: x + ax - bx - w / 2, y: y + ay - by_ - h / 2, w, h }
      now.set(e, { L, rel, parent: e.parent, abs: p ? { ...rel, x: rel.x + p.abs.x, y: rel.y + p.abs.y } : rel, seen: e.a.y(E.time(e.a, t)) > .01 && (!e.parent || !!p?.seen), going: moving(e.cells, t), v: [vx, vy, vw, vh] })
    }
    for (const [e, n] of now) if (n.seen) for (let m = e.node; m && m !== document.body && !info.has(m); m = m.parentElement) { const s = getComputedStyle(m), r = L0.get(this.of(m)) ?? page(m.getBoundingClientRect()); info.set(m, this.held.get(m) ?? { display: s.display, position: s.position, w: r.w, h: r.h, parent: m.parentNode, next: m.nextSibling }) } // 正撑着的，记的是撑开以前的样子
    const spot = by?.isConnected ? page(by.getBoundingClientRect()) : null, chain = []; for (let m = by; m; m = m.parentElement) if (this.of(m)) chain.push(this.of(m))
    // 二、还在退场的先收掉，让 fn 看到真的页面；跑 fn；再量。被藏掉的先撑着，放完再真的藏
    for (const e of this.all.values()) { clearTimeout(e.timer); e.ghost?.(); e.ghost = null }
    fn(); this.#scan(); let L1 = this.#layout(); const here = new Set(L1.keys()), steady = e => !e || (steady(e.parent) && !!now.get(e)?.seen && here.has(e))
    const leave = [...now].filter(([e, n]) => n.seen && !here.has(e)).map(([e]) => e); for (const e of leave) this.#ghost(e, info); if (leave.length) L1 = this.#layout()
    // 三、交给协调。放在别的东西里面的跟着外面那样走，自己相对外面变了的才单独算一样
    const items = [], view = { x: scrollX, y: scrollY, w: innerWidth, h: innerHeight }
    for (const e of this.all.values()) {
      const n = now.get(e), r = L1.get(e), L = r && less(r, e.parent && L1.get(e.parent)), to = here.has(e) ? r : null; let from = n?.seen ? n.abs : null
      if (n && n.parent !== e.parent) n.rel = less(n.abs, e.parent && (now.get(e.parent)?.abs ?? L1.get(e.parent))) // 换了外面那一样（从一栏挪到另一栏）：眼下的位置改按新的外面算，画面不动
      if (e.parent && (!steady(e.parent) || (from ? to && !n.going && close(n.rel, L) : !to))) { if (L) this.#rest(e, L); continue }
      if (from && to && !n.going && close(from, to)) from = to
      items.push({ id: e.key, role: e.role, group: e.group, over: e.over, from, to, moving: !!from && n.going, e, n, L })
    }
    let trigger = chain.find(e => items.some(i => i.e === e))?.key ?? null; if (!trigger && spot?.w) items.push({ id: trigger = '@', role: 'backdrop', from: spot, to: spot }) // 被点的没标角色：只借它的位置
    const plan = coordinate({ items, trigger, view }), lead = items.find(i => i.id === plan.leader), eye = lead && mid(lead.from ?? lead.to), claim = items.filter(i => i.over && i.to), goal = {}
    for (const { e } of items) if (e?.parent) delete plan.give[e.key] // 外面那样会带着它一起让
    if (calm) { plan.delay = {}; plan.scene.x = 0 }
    // 四、每样往哪去。每次把全部东西的终点都写上，不只写这次要动的
    for (const { e, n, from, to, L } of items) if (e) {
      const give = e.give = plan.give[e.key] ?? null, g = goal[e.key] = []; if (!from && !to) { g.push([e.a, 0, n ? {} : { from: 0 }]); for (const c of [e.x, e.y]) { const [v] = this.#read(c, t); g.push([c, v, { from: v }]) } continue } // 前后都看不见：停在原处，旧的那次作废
      this.#seat(e, L); if (to) e.moved = [give?.x ?? 0, give?.y ?? 0]
      const show = to && !give?.hide, home = mid(to ? L : n.L), c = mid(from ?? to), d = eye ? Math.hypot(eye[0] - c[0], eye[1] - c[1]) : 0, k = calm || d < 1 ? 0 : Math.min(TOWARD, d) / d, near = eye ? [(eye[0] - c[0]) * k, (eye[1] - c[1]) * k] : [0, 0]
      const T = home.map((v, i) => v + e.moved[i] + (show ? 0 : near[i])), jump = !from || (calm && to && !close(from, to)), keep = !jump && alike(n.rel, L) // 形状没变的，大小跟着弹簧走；形状变了的（文字重排），大小立刻换，左上角接得上
      const start = !from ? T.map((v, i) => v + (show ? near[i] : 0)) : jump ? T : [n.rel.x + (keep ? n.rel.w : L.w) / 2, n.rel.y + (keep ? n.rel.h : L.h) / 2], v = jump ? [0, 0, 0, 0] : n.v, size = keep ? [n.rel.w, n.rel.h] : [L.w, L.h]
      g.push([e.x, T[0], { from: start[0], v: v[0] }], [e.y, T[1], { from: start[1], v: v[1] }], [e.sx, L.w, { from: size[0], v: keep ? v[2] : 0 }], [e.sy, L.h, { from: size[1], v: keep ? v[3] : 0 }])
      g.push([e.a, show ? e.alpha : 0, !n || (jump && from) ? { from: 0 } : {}]) // 减少动态效果：不挪，换成在新的地方淡入
    }
    if (claim.length) this.#shade(claim); act.to(this.dim, plan.scene.dim).to(this.push, plan.scene.x); perform(E, act, plan, goal)
    // 五、收起来的和正在走的不接鼠标和键盘；浮上来的压在最上面；走完的才真的藏
    const top = Math.max(0, ...claim.map(i => +getComputedStyle(i.e.node).zIndex || 0)) + 1
    for (const { e, to } of items) if (e) { const off = !to || !!e.give?.hide; if (off !== !!e.off) e.node.inert = e.off = off; if (e.give?.above) e.lift ??= force(e.node, { 'z-index': top, ...(getComputedStyle(e.node).position === 'static' ? { position: 'relative' } : {}) }) }
    const rest = l => Math.max(0, ...l.map(c => c.rest).filter(Number.isFinite)); queueMicrotask(() => { clearTimeout(this.tidy); this.tidy = setTimeout(() => this.#tidy(), rest([...this.all.values()].flatMap(e => e.cells)) - performance.now() + 30); for (const e of leave) e.timer = setTimeout(() => this.#gone(e), rest([e.a]) - performance.now() + 30) })
    this.log.push({ t, trigger, leader: plan.leader, delay: plan.delay, give: plan.give, scene: plan.scene, items: items.map(({ e, n, L, ...i }) => i) }); if (this.log.length > 200) this.log.shift()
  }
  // 藏掉或删掉的，先按原来的位置盖着。外面的壳被藏了，就把壳撑开，壳里没标角色的不露出来
  #ghost(e, info) {
    const undo = [], node = e.node, was = info.get(node); e.ghost = () => { for (const f of undo.reverse()) f() }
    const back = !node.isConnected && was.parent?.isConnected; if (back) { was.parent.insertBefore(node, was.next?.parentNode === was.parent ? was.next : null); undo.push(() => node.remove()) }
    let shell = false; for (let m = node; m && m !== document.body; m = m.parentElement) { const o = info.get(m); if (!o || (getComputedStyle(m).display !== 'none' && !(back && m === node))) continue; shell ||= m !== node; this.held.set(m, o); undo.push(() => this.held.delete(m), force(m, { display: o.display, width: o.w + 'px', height: o.h + 'px', 'box-sizing': 'border-box', margin: '0', 'pointer-events': 'none', ...(m === node ? {} : { visibility: 'hidden' }), ...(/fixed|absolute/.test(o.position) ? {} : { position: 'absolute' }) })) }
    if (shell) undo.push(force(node, { visibility: 'visible' }))
  }
  #gone(e) { e.ghost?.(); e.ghost = null; if (!e.node.isConnected) { this.all.delete(e.key); this.nodes.delete(e.node); e.el.release() } }
  #tidy() { for (const e of this.all.values()) if (e.lift && !e.give?.above) { e.lift(); e.lift = null } }
  // 全场变暗：一块盖板，盖在别的上面、压在盖上来的下面
  #shade(claim) {
    const z = n => +getComputedStyle(n).zIndex || 0, n = claim.map(i => i.e.node).reduce((a, b) => z(a) <= z(b) ? a : b)
    if (!this.shade) { this.shade = document.createElement('div'); this.shade.dataset.stageShade = ''; const c = this.E.element('shade', { group: 'stage' }).attach(this.shade).cell('opacity'); this.act.to(c, 1, { from: 1 }).rule({ on: c, op: 'mul', inputs: [this.dim], fn: d => d * SHADE, change: 'now' }) }
    this.shade.style.zIndex = z(n); if (this.shade.nextElementSibling !== n) n.parentNode.insertBefore(this.shade, n)
  }

  // ---- 想自己接值的，不写也能用 ----
  // 一个有名字的数。init 给数就停在那，给函数就每帧读一次。set 朝新的数走过去
  value(name, init = 0) {
    let h = this.handles.get(name); if (h) return h
    const { E, act } = this, cell = E.value(name); typeof init === 'function' ? act.feed(cell, { read: init }) : act.to(cell, init, { from: init })
    this.handles.set(name, h = { cell, get now() { return cell.y(E.now()) }, set: v => void act.to(cell, v) }); return h
  }
  // 让一样东西的一个属性跟着一个值：大小和不透明度是乘上去，别的是加上去；写 --名字 就是改那个 CSS 变量
  rule(node, prop, value, fn = x => x) {
    if (!this.of(node)) this.change(() => {}); if (prop.startsWith('--')) this.E.prop(prop, { eps: 1e-3, write: (n, x) => n.style.setProperty(prop, x) })
    return this.act.rule({ on: this.of(node).el.cell(prop), op: /^(scale|opacity|brightness)/.test(prop) ? 'mul' : 'add', inputs: [value.cell], fn, purpose: 'decor' })
  }
}
export const stage = new Stage()
