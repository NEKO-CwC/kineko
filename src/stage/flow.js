// 流动：一页里使用者自己写的那些内容。每页一个：眼前这一页的，加上刚离开、还露着的那几页的，藏起来才放手（舞台的 #follow）。
//
//   推开：换了地方的（被晚到的挤走、换了次序、选中的线换到另一格），原来在哪，就从哪滑到新的地方。相对外面那一块挪了的才自己滑，跟着外面一起挪的搭它的车。
//   新来：淡进来。
//   进场：整页跟着窗进来时，位子以外的内容分成几块，离带头的越远越晚。
// 不猜是谁挤的：页里一有动静，就在画出来以前把看得见的块量一遍，和上次的比。
// 使用者的节点不写样式，用动画压着 translate 和 opacity，停稳就拿走。
import { K } from '../kernel/motion.js'
import { ATOM, nudged, rested, skin, words } from './dom.js'

const MOST = 400       // 最多量几块。从外往里一层层量，超过的不再往里
const MANY = 24        // 一次最多淡进来几块、整页最多分成几块进场
const NEAR = 2         // 挪了不到这么多像素的，当场挪
const CALM = 150       // 刚滚过这么多毫秒以内的，不滑：手正在推着它走
const STREAK = 4       // 接连这么多帧都在挪：是别人在一格一格地动它，不掺和
export const FADE = 1.6 // 装在窗里的整页内容，淡进淡出比走路快几倍：收回时不和卡片里的字叠着，点开时早点看得见
const OURS = ['data-k-ghost', 'data-k-tray', 'data-k-end', 'data-k-link', 'data-k-host', 'data-k-twin'] // 引擎自己放进页里的
const MINE = [...OURS, 'data-k-box', 'data-k-leaf', 'data-k-wrap', 'data-k-shell'] // 引擎自己会改的
const SHAPE = /^(width|height|min|max|margin|padding|top|right|bottom|left|inset|gap|row-?gap|column-?gap|grid|flex|font|line|letter|border.*width|aspect)/i // 会改排版的属性
const has = (n, l) => l.some(k => n.hasAttribute?.(k))
// 浏览器把行内样式写回属性时会补空格和分号。只认简单的绘制属性，含变量声明、引号或注释的保留原检查。
const paintOnly = text => {
  if (!text) return ''
  if (/['"\\/]|--/.test(text)) return text
  return text.replace(/(^|;)\s*(?:transform|translate|scale|rotate|opacity|visibility)\s*:[^;]*(?=;|$)/gi, '$1').replace(/;+/g,';').replace(/^;|;$/g,'').trim()
}
let count = 0

export class Flow {
  P = null; map = null; news = new Set(); lost = new Set(); dirty = false; top = 0; last = -Infinity; streak = 0; rolled = -Infinity; own = null; held = false; mute = false; pins = [] // held：手正按着拖；mute：页刚掀开，屏幕外先估的高矮正换成真的
  // like：接哪一个的班。正在滑的块几页记在一处（moving），量位子、问忙不忙的，问哪一个都一样
  constructor(stage, like) {
    Object.assign(this, { s: stage, E: stage.E, act: stage.act, moving: like?.moving ?? new Map() })
    this.mo = new MutationObserver(l => { this.#read(l); if (this.check()) this.s.look() })
    try { this.po = new PerformanceObserver(() => { if (!this.dirty) this.take() }); this.po.observe({ type: 'layout-shift' }) } catch {} // 没经过我们眼的挪动（字体到了、鼠标移上去变了）：画面已经那样了，照实记下，下次才不会从旧的地方滑起
  }

  // ---- 看着哪一页 ----
  watch(P) { this.mo.disconnect(); this.P = P; this.news.clear(); this.lost.clear(); this.dirty = false; this.map = null; if (!P?.body) return; this.mo.observe(P.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeOldValue: true }); this.take() } // 属性全都听：样子常常写在 aria-checked、data-state 上。写在 :checked 上的也听得到，输入框每变一次，React 都会动一下它的属性
  stop() { this.mo.disconnect(); this.po?.disconnect(); this.P?.body?.removeAttribute('data-k-tight'); this.P = this.map = null }
  take() { if (this.P?.body && this.P === this.s.at) this.map = this.#scan() }
  // 滚了。是浏览器替晚到的内容补的那一下，就还 true
  scrolled() { const x = this.P?.body?.scrollTop ?? 0, ours = x === this.own; this.top = x; this.own = null; if (!ours) this.rolled = performance.now(); return ours }
  // 文字和 data-still 内部的改动只量到所在的块。块长高以后，外面的内容仍要跟着移动。
  #local(l) {
    if (!this.map || this.dirty || !l.length) return false
    const blocks = new Set()
    for (const r of l) {
      let n
      if (r.type === 'characterData') {
        n = r.target.parentElement
        while (n && !this.map.has(n)) n = n.parentElement
      } else {
        if (r.attributeName === 'style' && paintOnly(r.oldValue) === paintOnly(r.target.getAttribute('style'))) continue
        if (!r.target.parentElement || r.attributeName === 'data-still') return false
        n = (r.type === 'childList' ? r.target : r.target.parentElement).closest('[data-still]')
        if (!this.map.has(n)) return false
      }
      if (!n || this.map.get(n).kids.length) return false
      blocks.add(n)
    }
    for (const n of blocks) {
      const box = this.map.get(n)
      if (n.offsetWidth !== box.w || n.offsetHeight !== box.h) return false
    }
    return true
  }
  #read(l) {
    if (this.#local(l)) return
    for (const r of l) {
      if (r.type !== 'childList') { if (r.type === 'characterData' || !(has(r.target, MINE) || r.target.ownerSVGElement || (r.attributeName.startsWith('data-k-') && r.attributeName !== 'data-k-off'))) this.dirty = true; continue }
      for (const n of r.removedNodes) if (n.nodeType === 1 && !has(n, MINE)) { this.dirty = true; this.news.delete(n); this.lost.add(n.nodeName + n.textContent) } else if (n.nodeType === 3) this.dirty = true
      for (const n of r.addedNodes) if (n.nodeType === 1 && (!has(n, MINE) || n.hasAttribute('data-k-shell'))) { this.dirty = true; this.news.add(n) } else if (n.nodeType === 3) this.dirty = true
    }
  }

  // ---- 量 ----
  // 一层里占地方的块。本身不占地方的（display: contents），看它里面。很长的列表，跳过上面看不见的，走出眼前就停
  *#kids(n, at, top, low) {
    const l = n.children; let i = 0, past = 0; if (l.length > 64) { let a = 0, b = l.length; while (a < b) { const m = (a + b) >> 1, r = at(l[m]); if (r && r.y + r.h < top) a = m + 1; else b = m } i = Math.max(0, a - 1) }
    for (; i < l.length; i++) { const c = l[i]; if (has(c, OURS)) continue; const r = at(c); if (!r) { if (c.children.length && getComputedStyle(c).display === 'contents') yield* this.#kids(c, at, top, low); continue } if (r.y > low) { if (++past > 8) return; continue } past = 0; if (r.y + r.h >= top) yield [c, r] }
  }
  // 眼前和上下各一屏里的块，从外往里。位置是排版给的，滚动、变形、动画都不算在里面
  #scan(most = MOST) {
    const { body } = this.P, H = body.clientHeight, S = this.top = body.scrollTop, out = new Map([[body, { x: -body.clientLeft, y: -body.clientTop, w: body.clientWidth, h: body.scrollHeight, up: null, kids: [] }]]), line = [body], pins = this.pins = []
    const box = n => { const w = n.offsetWidth, h = n.offsetHeight; if (!w && !h) return null; const o = n.offsetParent, b = o && out.get(o); if (b) return { x: b.x + o.clientLeft + n.offsetLeft, y: b.y + o.clientTop + n.offsetTop, w, h }; pins.push(n); return null } // 有大小、找不到参照的，是钉在窗口上的（position: fixed）
    const drawn = (n, p) => { const a = n.getBoundingClientRect(); if (!a.width && !a.height) return null; const b = p.getBoundingClientRect(), q = out.get(p), [x, y] = this.moving.has(n) ? nudged(n) : [0, 0]; return { x: q.x + a.x - b.x - x, y: q.y + a.y - b.y - y, w: a.width, h: a.height } } // svg 没有 offsetTop
    // 里面还量不量。图、输入框、写了 data-still 的（别人家的小部件，自己会动）不进去：里面的不滑、新来的不淡，整块照样跟着排版滑。直接写着字的，排成 flex、grid 的才进去：挨着字的那几样不自己滑（字滑不了，会盖上），再往里的照样滑，例如开关里的圆点
    const inside = c => c.children.length && (c.tagName === 'BUTTON' || !ATOM.has(c.tagName)) && !c.hasAttribute('data-still') && !c.scrollTop && !c.scrollLeft && !c.hasAttribute('data-k-held') && (!words(c) || /flex|grid/.test(getComputedStyle(c).display))
    for (const p of line) { const here = out.get(p), stuck = p !== body && words(p); for (const [c, r] of this.#kids(p, n => n.offsetWidth === undefined ? drawn(n, p) : box(n), S - H, S + 2 * H)) { if (out.size > most) return out; out.set(c, { ...r, up: p, kids: [], stuck }); here.kids.push(c); if (inside(c)) line.push(c) } }
    return out
  }
  // 上面长高了，浏览器自己会把滚动补上同样多，正在看的地方不动（量的时候已经补好了）。还补了多少。拿眼前最靠上、整个露着的那一块对一下，对不上的是有人在滚，不算
  #anchor(was, now, last) {
    const S = this.top, H = this.P.body.clientHeight; if (S === last) return 0
    const find = p => { for (const n of was.get(p).kids) { const r = was.get(n); if (!now.has(n) || r.y + r.h <= last || r.y >= last + H || /fixed|sticky/.test(getComputedStyle(n).position)) continue; return r.y >= last ? n : find(n) ?? n } return null }
    const n = find(this.P.body); if (!n || Math.abs(now.get(n).y - was.get(n).y - S + last) > 1.5) return 0; this.own = S; return S - last
  }

  // 松手时列表常在同一帧撤掉手势位移并重排。记实际画面，旋转和缩放也已算在内。
  release(node) {
    const drop = this.drop = new Map()
    for (let n = node; n && n !== this.P?.body; n = n.parentElement) {
      if (this.map?.has(n)) drop.set(n,n.getBoundingClientRect())
    }
    requestAnimationFrame(() => { if (this.drop === drop) this.drop = null })
  }

  // ---- 比 ----
  // 画出来以前看一眼。有东西挪了就还 true
  check() {
    this.#read(this.mo.takeRecords()); const { s, P, map: was } = this; if (!this.dirty) return false; this.dirty = false; if (!was || !P.body || (P !== s.at && P.phase !== 'leaving')) return false
    const last = this.top, now = this.#scan(), dS = this.#anchor(was, now, last), S = this.top, H = P.body.clientHeight, W = P.body.clientWidth, went = [], comp = new Map([[P.body, [0, -dS]]]), seen = (r, S) => r.y + r.h > S && r.y < S + H && r.x + r.w > 0 && r.x < W; this.map = now
    // comp：外面几层一共挪了多少，里面的已经跟着挪了
    for (const [n, b] of now) {
      if (n === P.body) { comp.set(n, [0, 0]); continue } const up = comp.get(b.up), a = was.get(n); comp.set(n, up); if (!a || a.up !== b.up) continue; const d = [b.x - a.x, b.y - a.y - dS], x = d[0] - up[0], y = d[1] - up[1]; if (Math.hypot(x, y) < NEAR) continue
      const css = getComputedStyle(n); if (b.stuck || /fixed|sticky/.test(css.position) || !(seen(a, S - dS) || seen(b, S))) { comp.set(n, d); continue }
      if (css.display === 'inline' || (css.translate !== 'none' && !this.moving.has(n)) || this.#pins(n)) continue // 自己滑不了的：里面的各滑各的
      const held = this.drop?.get(n)
      if (held) {
        const r = n.getBoundingClientRect(), dx = r.x - held.x - up[0], dy = r.y - held.y - up[1]
        comp.set(n,d)
        if (Math.hypot(dx,dy) >= NEAR) went.push([n,dx,dy])
        continue
      }
      comp.set(n, d); went.push([n, x, y])
    }
    const news = this.#fresh(now, S, H); this.news.clear(); this.lost.clear(); if (!went.length && !news.length) return !!dS
    const t = performance.now(); this.streak = went.length ? t - this.last < 40 ? this.streak + 1 : 0 : this.streak; if (went.length) this.last = t
    const still = this.mute || s.jolt === true || t - this.rolled < CALM || this.streak >= STREAK || this.held || (went.length && this.#driven(was, now))
    this.#go(still || s.calm ? [] : went, news.map(n => [n, 0, null]), Math.min(H, W)); return true
  }
  // 里面有钉在窗口上的（position: fixed）：外面这层一滑，它就不钉着了
  #pins(n) { return this.pins.some(c => n.contains(c)) || [...n.querySelectorAll('[data-k-spot]')].some(c => getComputedStyle(c).position === 'fixed') }
  // 有 CSS 过渡、动画正在改排版：它自己一帧一帧地走，不用我们再追
  #driven(was, now) { const { body } = this.P; return document.getAnimations().some(a => { const n = a.effect?.target; if (!n || a.playState !== 'running' || !(a.transitionProperty ? SHAPE.test(a.transitionProperty) : a.animationName && a.effect.getKeyframes().some(f => Object.keys(f).some(k => SHAPE.test(k))))) return false; const p = was.get(n), q = now.get(n); return n.contains(body) || (p && q && (Math.abs(p.w - q.w) > .3 || Math.abs(p.h - q.h) > .3)) }) }
  // 新来的里面，最外层、看得见的那些。原样重建的不算
  #fresh(now, S, H) {
    const out = []; for (const n of this.news) { if (!n.isConnected) continue; const flat = c => now.has(c) ? [c] : getComputedStyle(c).display === 'contents' ? [...c.children].flatMap(flat) : []
      const l = flat(n); if (!l.length) continue; let up = n.parentNode; while (up && !this.news.has(up)) up = up.parentNode; if (up || this.lost.has(n.nodeName + n.textContent)) continue
      for (const c of l) { const r = now.get(c); if (r.y + r.h > S && r.y < S + H && !c.getAnimations().some(a => a.animationName) && out.push(c) >= MANY) return out } }
    return out
  }

  // ---- 动 ----
  #hold(n) { let m = this.moving.get(n); if (!m) { const k = skin(n); this.moving.set(n, m = { skin: k, el: this.E.element('flow ' + ++count, { flat: true }).attach(k) }) } return m.el }
  // slides：[节点, 横着挪了多少, 竖着挪了多少]。fades：[节点, 等多久, 从下面多少像素浮上来, 淡得多快]
  #go(slides, fades, far) {
    if (slides.some(([, x]) => x) && this.P.body.scrollWidth <= this.P.body.clientWidth) this.P.body.setAttribute('data-k-tight', '') // 横着滑的，一头伸在页外面，别冒出横向滚动条
    const { E, act, s } = this, set = [], go = [], clip = x => Math.max(-far, Math.min(far, x)) // 从很远来的，最多从一屏以外滑起
    for (const [n, x, y] of slides) { const Q = [...s.panels].find(Q => Q.box === n), el = Q ? Q.el : this.#hold(n); for (const [k, d] of [['x', x], ['y', y]]) { if (!d) continue; const c = el.cell(k), { b, w } = E.state(c), to = c.top.to, from = b - clip(d); if (Math.abs(w) < 1e-6) { set.push([c, from]); go.push([c, to]) } else go.push([c, to, { from, v: w }]) } }
    for (const [n, delay, rise, k] of fades) { const own = +getComputedStyle(n).opacity; if (!own || this.moving.get(n)?.el.cells.has('opacity')) continue; const el = this.#hold(n); set.push([el.cell('opacity'), 0]); go.push([el.cell('opacity'), own, { delay, k }]); if (rise && !el.cells.has('y')) { set.push([el.cell('y'), rise]); go.push([el.cell('y'), 0, { delay }]) } }
    E.batch(() => { for (const [c, v] of set) act.to(c, v, { from: v }) }); E.batch(() => { for (const [c, v, o] of go) act.to(c, v, { ...o, k: (o?.k ?? K) * s.pace, law: s.law }) }); s.wake()
  }
  // 整页跟着窗进来：位子以外的分成几块，从带头的那里一圈圈传出去。包着位子的、比大半屏还高的，拆开看里面。from：没有位子时，那张卡片原来在哪
  enter(P, place, from) {
    if (P !== this.P || !this.map || this.s.still?.matches) return; const { manners: M } = this.s, { map } = this, H = P.body.clientHeight, S = P.body.scrollTop, list = [], big = n => map.get(n).h > H * .7 && map.get(n).kids.length > 1
    const cut = p => { for (const n of map.get(p).kids) { const r = map.get(n); if (n === place || r.y + r.h <= S || r.y >= S + H) continue; if ((place && n.contains(place)) || big(n)) cut(n); else list.push(n) } }; cut(P.body)
    const o = place && map.has(place) ? map.get(place) : { ...from, y: from.y + S }, c = [o.x + o.w / 2, o.y + o.h / 2], far = n => { const r = map.get(n); return Math.hypot(Math.max(r.x - c[0], 0, c[0] - r.x - r.w), Math.max(r.y - c[1], 0, c[1] - r.y - r.h)) }, l = list.filter(n => { const css = getComputedStyle(n); return css.display !== 'inline' && !n.getAnimations().some(a => a.animationName) }).slice(0, MANY).map(n => [n, far(n)]), v = Math.max(M.speed, Math.max(0, ...l.map(x => x[1])) / Math.max(1e-9, M.cap - M.head)), gone = this.E.now() - P.since
    this.#go([], l.map(([n, d]) => [n, Math.max(0, M.head + d / v - gone), getComputedStyle(n).translate !== 'none' || this.#pins(n) ? 0 : M.page, K * FADE]), H)
  }

  // ---- 给别的问的 ----
  // 位子跟着外面这几层滑了多少。量位置的时候减掉，得到的才是停稳以后在哪
  over(node) { const l = []; for (const [n, { el }] of this.moving) if (n.contains(node)) l.push([n, el]); for (const Q of this.s.panels) if (Q.box?.contains(node)) l.push([Q.box, Q.el, Q.box.firstElementChild]); return l }
  shift(node) { const o = { x: 0, y: 0 }; if (this.moving.size || this.s.panels.size) for (const [n, , inner] of this.over(node)) for (const m of inner ? [n, inner] : [n]) { const [x, y] = nudged(m); o.x += x; o.y += y } return o }
  busy(node) { const t = this.E.now(); return !!node && this.over(node).some(([, el]) => !rested(el, t)) }
  covers(node) { return !!this.map?.has(node) && !/fixed|sticky/.test(getComputedStyle(node).position) } // 这一处挪了归这里滑，坐在里面的不用另外滑
  tick(t) { let busy = false; for (const [n, m] of this.moving) if (!rested(m.el, t)) busy = true; else { m.el.release(); m.skin.off(); this.moving.delete(n) } if (!this.moving.size) for (const f of this.s.flows) f.P?.body?.removeAttribute('data-k-tight'); return busy }
}
