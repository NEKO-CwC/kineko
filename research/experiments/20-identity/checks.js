// 三样小检查和接头的代价用的量具，挂在 probe 上
import { probe } from './probe.js'

const all = () => probe.stage ? [...probe.stage.all.values()] : [], cells = () => probe.engine ? [...probe.engine.values.values(), ...[...probe.engine.elements.values()].flatMap(e => [...e.cells.values()])] : []
Object.assign(probe, {
  clicks: [], focused: [], composed: 0,
  // 真的点下去那一刻：点到主视觉没有，它这时该不该能点
  listen() {
    addEventListener('pointerdown', e => {
      const m = this.stage?.all.get('disc'); if (!m || e.target.closest?.('nav')) return; const o = m.el.cell('opacity'), r = m.box.getBoundingClientRect(), away = Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) / (r.width / 2) // 量位置到点下去之间它又走了：点落在圆外面的不算
      this.clicks.push({ outside: away >= 1, page: document.querySelector('main').dataset.page, hit: !!e.target.closest?.('[data-box=disc]'), under: document.elementsFromPoint(e.clientX, e.clientY).some(n => n.closest('[data-box=disc]')), inert: m.box.inert, rule: o.y(performance.now()) })
    }, true)
    addEventListener('focusin', e => { const b = e.target.closest?.('[data-me]'); if (b) this.focused.push({ page: document.querySelector('main').dataset.page, id: b.dataset.me, inert: !!b.closest('[inert]') }) }, true)
    addEventListener('compositionend', () => { this.composed++ }, true)
  },
  // 每一帧：画面上的位置、大小和账上的差多少；能不能点和规则说的一不一样；拿走、搬家以后规则还是不是那几条
  watch() {
    const E = this.engine, R = this.runner, d = this.stage.all.get('disc').el, mine = ['scale', 'brightness'].map(k => d.cell(k).rules[0]), f = this.frames = { frames: 0, boxes: 0, px: 0, scale: 0, slow: 0, inert_frames: 0, inert_wrong: 0, detached: 0, rules_lost: 0, reattached: 0 }; let away = false
    R.onframe = (t, τ) => { for (const m of all()) if (m.el.node) { f.inert_frames++; if (m.box.inert !== m.el.cell('opacity').y(τ) < .5) f.inert_wrong++ } }
    let last = 0
    // 这一帧里刚改过的，动画从改的那一刻起放，停在起点；没改到的照这一帧的时刻放。两种时刻各算一次，取对得上的
    const step = now => {
      f.frames++; if (last) f.slow += now - last > 34; last = now
      const gone = !d.node; if (gone && !away) f.detached++; if (!gone && away) f.reattached++; away = gone; if (mine.some((r, i) => d.cell(['scale', 'brightness'][i]).rules[0] !== r || !r.on)) f.rules_lost++
      for (const m of all()) {
        const y = (k, t) => { const c = m.el.cell(k); return c.y(E.time(c, t)) }; if (!m.el.node || y('opacity', now) < .02) continue
        const r = m.box.getBoundingClientRect(), w = m.box.offsetWidth, h = m.box.offsetHeight, times = [now, Math.max(now, R.floor)]; f.boxes++
        f.px = Math.max(f.px, Math.min(...times.map(t => Math.max(Math.abs(r.left + r.width / 2 - y('x', t) - m.left - w / 2), Math.abs(r.top + r.height / 2 - y('y', t) - m.top - h / 2))))); f.scale = Math.max(f.scale, Math.min(...times.map(t => Math.abs(r.width / w - y('scale', t)))))
      }
      if (this.frames === f) requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  },
  // 停稳以后数一遍：有没有越积越多的
  residue() { const R = this.runner, c = cells(); return { boxes: document.querySelectorAll('[data-box]').length, animations: document.getAnimations().length, live_actions: this.actions?.() ?? null, claims: c.length ? c.reduce((n, x) => n + x.claims.length, 0) : null, rules: c.length ? c.reduce((n, x) => n + x.rules.length, 0) : null, kernel_groups: R?.groups.size ?? null, elements_in_document: document.querySelectorAll('*').length, unmounted_discs: window.dead.Disc ?? 0, unmounted_cards: window.dead.Card ?? 0 } },
})
