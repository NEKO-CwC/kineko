// 骨架引擎：把六层接起来。只有一条路：点下去读一次、算一次、写一次，屏幕上已有的卡片和窗口先动；整页什么时候好，什么时候接上
import { plan, turn, CURVE, DURATION } from './planner.js'
import { Ledger } from './ledger.js'
import { Budget, Idle } from './scheduler.js'

const hold = 'position:absolute;inset:0;overflow:auto;will-change:opacity;opacity:0.001'
export class Engine {
  gen = 0; log = []
  constructor({ list, stage, pages }) {
    Object.assign(this, { list, stage, pages }); this.ledger = new Ledger(list); this.idle = new Idle(this.budget = new Budget())
    // 舞台常驻：三层只平移的容器造一次，一直留着
    const box = (id, up) => { const e = document.createElement('div'); e.dataset[id] = ''; e.style.cssText = 'position:absolute;inset:0;overflow:clip;will-change:transform'; up.append(e); return e }
    stage.dataset.window = ''; stage.inert = true; stage.style.cssText = 'position:fixed;inset:0;opacity:.001;pointer-events:none;will-change:opacity'
    this.a = box('a', stage); this.b = box('b', this.a); this.c = box('c', this.b); this.plate = document.createElement('div'); this.plate.style.cssText = 'position:absolute;inset:0;background:#fff'; this.c.append(this.plate)
  }
  card(id) { return this.list.querySelector(`[data-card="${id}"]`) }
  el(id, p) { return { a: this.a, b: this.b, c: this.c, card: p.ghost, page: p.page }[id] }
  slot(id) { if (this.next?.id !== id) { this.drop(); this.next = { id, page: this.pages.get(id), k: 0 } } return this.next }
  drop() { const p = this.next; if (!p) return; p.anims?.forEach(a => a.cancel()); p.ghost?.remove(); p.page.remove(); this.next = null }

  // ---- 预备：三件事，都走同一个闲时队列，随时能停。只决定内容第几帧接上，不决定第几帧开始动 ----
  *warm() { const e = document.createElement('div'); e.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0'; yield { kind: '热身', max: 1, run: () => { document.body.append(e) } }
    for (let i = 0; i < 8; i++) yield { kind: '热身', max: 1, run: () => { const facts = { view: { w: 1280, h: 800 }, card: { x: 40 * i, y: 90, w: 280, h: 150 }, land: { x: 48, y: 24, w: 900, h: 260 } }; for (const t of [...plan({ facts, to: 1 }).tracks, ...turn({ facts, to: 0 }).tracks]) e.animate(t.frames, { duration: 1, easing: CURVE }).cancel() } }; yield { kind: '热身', max: 1, run: () => { e.remove() } } }
  mount(p) { for (const s of p.page.children) s.hidden = true; p.page.style.cssText = hold; this.c.insertBefore(p.page, p.ghost ?? null) }
  some(p, n) { let i = 0; for (; i < n && p.k < p.page.children.length; i++) p.page.children[p.k++].hidden = false; void p.page.scrollHeight; return i }
  copy(p) { const c = this.card(p.id), g = p.ghost = c.cloneNode(true); g.removeAttribute('data-card'); g.style.cssText = `position:absolute;left:0;top:0;margin:0;transform-origin:0 0;will-change:transform,opacity;pointer-events:none;width:${p.w}px;height:${p.h}px`; this.c.append(g) }
  *climb(id) { const p = this.slot(id); if (!p.page.isConnected) yield { kind: '挂上', max: 1, run: () => this.mount(p) }
    while (p.k < p.page.children.length) yield { kind: '放一段', run: n => this.some(p, n) }
    if (!p.ghost) yield { kind: '替身', max: 1, run: () => { const r = this.ledger.rect(this.card(id)); p.w = r.w; p.h = r.h; this.copy(p) } }
    if (!p.land) yield { kind: '量落点', max: 1, run: () => { p.land = this.ledger.inside(p.page.querySelector('[data-land]'), this.stage); p.version = this.ledger.version } } }
  prepare(id) { return this.idle.drain(this.climb(id)) }

  // ---- 点下去：读一次 → 算 → 只写 ----
  go(id, to = 1, t0 = performance.now()) {
    this.idle.stop(); const p = this.slot(id), gen = p.gen = ++this.gen, r = this.ledger.rect(this.card(id)), whole = p.k > 0 && p.k === p.page.children.length, land = p.land && p.version === this.ledger.version ? p.land : { x: 0, y: 0, w: innerWidth, h: r.h } // 读完了，下面不再读
    p.facts = { view: { w: innerWidth, h: innerHeight }, card: r, land }; const old = p.anims; p.whole = whole; p.plan = plan({ facts: p.facts, to, only: whole ? null : ['a', 'b', 'c', 'card'] }); const t1 = performance.now()
    if (!p.ghost) { p.w = r.w; p.h = r.h; this.copy(p) } p.anims = this.build(p, p.plan); old?.forEach(a => a.cancel()); this.stage.style.opacity = 1
    this.on = p; p.turned = false; this.rest(p)
    this.log.push({ gen, id, to, 内容: whole ? '备好' : '后补', 算: +(t1 - t0).toFixed(2), 写: +(performance.now() - t1).toFixed(2) }); performance.measure('点下去', { start: t0 })
    if (to && !whole) requestAnimationFrame(() => setTimeout(() => this.fill(p, gen, t0))); else if (to) performance.measure('内容接上', { start: t0 })
  }
  back() { if (this.on) return this.turn(); if (this.next) this.go(this.next.id, 0) }
  build(p, q) { return q.tracks.map(t => this.el(t.id, p).animate(t.frames, { duration: DURATION, easing: CURVE, fill: 'both' })) }
  async fill(p, gen, t0) { // 飞行途中一段一段补，编号对不上就什么都不做
    if (p.gen !== gen) return; if (!p.page.isConnected) this.mount(p)
    while (p.k < p.page.children.length) { await scheduler.yield(); if (p.gen !== gen) return; const t = performance.now(), n = this.some(p, this.budget.fit('放一段')); this.budget.learn('放一段', Math.max(1, n), performance.now() - t) }
    p.whole = true; p.page.animate([{ opacity: 0.001 }, { opacity: 1 }], { duration: 140, fill: 'forwards' }); performance.measure('内容接上', { start: t0 })
  }

  // ---- 改向：不读现在在哪。旧的照走，外面再叠一段从零开始的，两段在合成线程上相加，什么时候上屏都连得上 ----
  // 每个元素只有两个位子（transform 一个，translate 和 scale 一个）。两个都占着又来一次的，等停稳再走；正式引擎要预留更多层
  turn() {
    const p = this.on; if (p.turned) { p.again = !p.again; return } p.turned = true; p.gen = ++this.gen; const t0 = performance.now()
    p.plan = turn({ facts: p.facts, to: p.plan.to ? 0 : 1, only: p.plan.tracks.map(t => t.id) }); p.anims.push(...this.build(p, p.plan)); if (p.whole) p.anims.push(p.page.animate([{ opacity: p.plan.to }], { duration: 160, fill: 'forwards' })); this.rest(p); performance.measure('改向', { start: t0 })
    this.log.push({ gen: p.gen, id: p.id, to: p.plan.to, 内容: '改向' })
  }

  // ---- 收尾：真页面从第一帧起就是真的，停稳时没有东西要换；剩下的拆拆补补走闲时队列 ----
  rest(p) { clearTimeout(p.timer); const gen = p.gen; p.timer = setTimeout(() => { if (p.gen === gen) this.settle(p) }, DURATION + 40) }
  settle(p) {
    this.on = null; const open = p.plan.to; this.stage.inert = !open; this.stage.style.pointerEvents = open ? '' : 'none'; this.stage.style.opacity = open ? 1 : .001
    if (!open && this.lazy) this.drop(); if (p.again) { p.again = false; this.go(p.id, open ? 0 : 1) } this.rested?.(open)
  }

  // 对照：旧办法的次序。同样的画面、同样的活，全部在点下去那一刻做完才动
  goOld(id) { const t = performance.now(); this.idle.stop(); this.drop(); for (const u of this.climb(id)) u.run(u.max ?? 1e9); this.go(id, 1, t) }
}
