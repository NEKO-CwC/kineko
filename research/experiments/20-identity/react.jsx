// 实验 20 的 React 接头，不属于内核。
// React 换了 portal 的目标会拆掉重建，所以组件在 React 树里的位置永远不动：都挂在 Host 底下，各进各的盒子（一个不变的 div）。换页只搬盒子。
//   Host：把每个打了标记的组件渲染进它的盒子
//   Place：页面里的位子。位子出现，盒子搬进去；位子没了，盒子回停放处
// 在哪、多大、多透明、能不能点，全是内核的格子。React 状态里没有随时间变的数。
import { Component, createContext, useLayoutEffect } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { coordinate } from '../../kernel/coordinate.js'

const StageContext = createContext(null)

export class Stage {
  all = new Map(); dirty = new Set(); page = null; busy = false; queued = false; moves = 0
  constructor(engine, root, { move = 'auto' } = {}) {
    this.engine = engine; this.root = root; this.atomic = move !== 'insert' && 'moveBefore' in document.body // 保住状态的搬法：焦点、CSS 动画都不断
    engine.prop('usable', { initial: 1, eps: .5, write: (node, x) => { node.inert = x < .5 } }) // 能不能点、Tab 进不进得去
    this.yard = document.body.appendChild(Object.assign(document.createElement('div'), { className: 'yard' })) // 停放处：盖在整页上，自己不接点击
  }
  put(box, to) { if (box.parentNode === to) return; this.moves++; this.atomic ? to.moveBefore(box, null) : to.insertBefore(box, null) }
  // 一样东西的账：盒子、内核里的元素、它自己的一个一直活着的动作。重复叫只建一次，严格模式跑两遍也没事
  mark(id, role) {
    let m = this.all.get(id); if (m) return m
    const box = Object.assign(document.createElement('div'), { className: 'box ' + role, inert: true }); box.dataset.box = id; this.yard.append(box)
    const el = this.engine.element(id, { role }), own = this.root.begin({ name: id }), o = el.cell('opacity')
    this.all.set(id, m = { id, role, box, el, own, place: null, seat: null, left: 0, top: 0, w: 0, h: 0, rules: [] })
    this.engine.batch(() => { own.to(o, 0, { from: 0 }); own.rule({ on: el.cell('usable'), op: 'mul', inputs: [o], fn: x => +(x >= .5), change: 'now' }) }) // 没人要就看不见；看得见一半以上才能点
    return m
  }
  // 从名单里拿掉的，才是真的删掉
  keep(ids) { for (const m of [...this.all.values()]) if (!ids.has(m.id)) { clearTimeout(m.timer); m.own.end('删掉'); m.seat?.end('删掉'); m.el.release(); m.box.remove(); this.all.delete(m.id); this.dirty.delete(m) } }

  // ---- 位子 ----
  sit(id, node) { const m = this.all.get(id); if (m) { m.place = node; this.touch(m) } } // 真的搬进去在 flush：刚插进来、还没算过样式的位子，搬进去 CSS 动画会从头来
  leave(id, node) { const m = this.all.get(id); if (!m || m.place !== node) return; m.place = null; this.put(m.box, this.yard); this.touch(m) } // 要赶在 React 拆掉位子以前
  lift(id) { const m = this.all.get(id); if (m) this.put(m.box, this.yard) } // React 要挪位子了，先把盒子端走：它用的是普通的插入，里面的东西会断
  touch(m) { this.dirty.add(m); if (this.busy || this.queued) return; this.queued = true; queueMicrotask(() => { this.queued = false; this.change() }) }

  // 一次改动：React 只换结构（react），内核一批定完终点（act）。page 是换到的那一页的动作
  change({ page = this.page, react, act, trigger } = {}) {
    this.page = page; this.busy = true
    try { this.engine.batch(() => { if (react) flushSync(react); this.#flush(act, trigger) }) } finally { this.busy = false }
    for (const m of this.all.values()) this.#show(m)
  }
  // 眼下在画面上的哪里。x、y 两格记的是整页的坐标，位子的偏移是一条加的规则
  now(m) { const t = this.engine.time(m.el.cell('x'), this.engine.now()); return { x: m.el.cell('x').y(t) + m.left, y: m.el.cell('y').y(t) + m.top, w: m.w, h: m.h } }
  moving(m) { const t = this.engine.now(); return this.seen(m) && ['x', 'y', 'opacity'].some(k => m.el.cell(k).rest > t) }
  seen(m) { return !!m.el.node && m.el.cell('opacity').y(this.engine.now()) > .02 }
  #flush(act, trigger) {
    const dirty = [...this.dirty], rect = new Map(dirty.map(m => [m, m.place?.getBoundingClientRect()])); this.dirty.clear() // 一次量完，再一起搬
    for (const m of dirty) if (m.place) this.put(m.box, m.place)
    const asks = this.page.asks?.() ?? {}
    const items = [...this.all.values()].map(m => { const r = rect.get(m) ?? m.place?.getBoundingClientRect(), a = asks[m.id]; return { id: m.id, role: m.role, from: this.seen(m) ? this.now(m) : null, moving: this.moving(m), to: a ? (a.opacity ? { x: a.x + m.w * (1 - a.scale) / 2, y: a.y + m.h * (1 - a.scale) / 2, w: m.w * a.scale, h: m.h * a.scale } : null) : r ? { x: r.left, y: r.top, w: r.width, h: r.height } : null } })
    const plan = coordinate({ items, trigger, view: { x: 0, y: 0, w: innerWidth, h: innerHeight } })
    for (const m of dirty) {
      const r = rect.get(m), delay = plan.delay[m.id] ?? 0, x = m.el.cell('x'), y = m.el.cell('y'), fresh = !this.seen(m)
      this.#origin(m, r ? r.left : 0, r ? r.top : 0); m.seat?.end('位子没了', { delay }); m.seat = null
      if (!r) continue
      m.w = r.width; m.h = r.height; m.own.to(x, r.left, { delay, from: fresh ? r.left : undefined }); m.own.to(y, r.top, { delay, from: fresh ? r.top : undefined })
      m.seat = this.page.begin({ name: '位子 ' + m.id }); m.seat.to(m.el.cell('opacity'), 1, { delay })
    }
    act?.(plan)
  }
  // 盒子换了父级，原点跟着变：换规则，立刻生效。父级和规则同一刻变，画面不动
  #origin(m, left, top) {
    if (m.rules.length && left === m.left && top === m.top) return
    for (const r of m.rules) r.drop('now'); m.left = left; m.top = top
    m.rules = [m.own.rule({ on: m.el.cell('x'), op: 'add', fn: () => -left, change: 'now' }), m.own.rule({ on: m.el.cell('y'), op: 'add', fn: () => -top, change: 'now' })]
  }
  // 有人要就挂上；没人要，等它淡完再拿走。拿走以后账还在走，组件和节点都不动
  #show(m) {
    clearTimeout(m.timer); const o = m.el.cell('opacity')
    if (o.top.to > 0) { if (!m.el.node) m.el.attach(m.box); return }
    if (m.el.node) m.timer = setTimeout(() => { m.el.detach(); m.box.inert = true }, Math.max(0, o.rest - this.engine.now()) + 50) // 帧很慢时循环的钟落后，“不能点”可能还没写上去；拿走的一律不能点
  }
}

export function Host({ stage, items, children }) {
  useLayoutEffect(() => stage.keep(new Set(items.map(i => i.id))), [stage, items])
  return <StageContext value={stage}>{children}{items.map(i => createPortal(i.node, stage.mark(i.id, i.role).box, i.id))}</StageContext>
}

// 用类组件，因为只有它有“React 动手之前”这个时机。at 是在列表里的第几个：换了次序才要重新坐一次
export class Place extends Component {
  static contextType = StageContext
  ref = n => { if (n) this.node = n }
  shouldComponentUpdate(p) { return p.id !== this.props.id || p.at !== this.props.at }
  componentDidMount() { this.context.sit(this.props.id, this.node) }
  getSnapshotBeforeUpdate(p) { this.context.lift(p.id); return null }
  componentDidUpdate(p) { if (p.id !== this.props.id) this.context.leave(p.id, this.node); this.context.sit(this.props.id, this.node) }
  componentWillUnmount() { this.context.leave(this.props.id, this.node) }
  render() { return <div ref={this.ref} className={'place ' + (this.props.className ?? '')} data-place={this.props.id} /> }
}
