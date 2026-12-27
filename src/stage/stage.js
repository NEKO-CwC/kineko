// 舞台：管东西的那一层。谁归谁、几时出现、坐在哪、几时拆，都在这里；怎么动交给内核。不认识 React，接头在 react.jsx。
//
// 规矩只有一条：先动，别的晚到再接。点了就走；页没搭好、数据没来、位子挪了，都当途中的一次改动，重新瞄一次（aim），从眼下接着走。
//
//   东西：会在页之间飞的。写在舞台上的归舞台，一直在；写在页里的（卡片）归那一页，点中才借出来，回去就还。
//   位子：页里留的空。东西停稳了坐进去，跟着页滚；没停稳的在最上面一层飞。
//   页：一个网址一页。离开了只藏不拆，留几页；要去的提前在背后搭好、排好。
//   面板：页里开开关关的一块。
// 只写自己套的盒子（data-k-…），使用者的节点一概不碰。
import { Engine } from '../kernel/model.js'
import { K } from '../kernel/motion.js'
import { Runner } from '../kernel/run.js'
import { coordinate } from '../kernel/coordinate.js'
import { div, put, take, carry, shift, origin, offset, rolled, rested } from './dom.js'
import { Doors, ON, SKY } from './door.js'
import { FADE, Flow } from './flow.js'
import { inspect, tell } from './tell.js'
import { MANNERS as ORDER } from '../kernel/coordinate.js'

// 页里写成 position: fixed 的，照舞台的边摆，不照浏览器窗口（nest 上的 contain: layout）。不能指望路上的平移顺带管这件事：停下来就没有了，外面有侧栏的会偏一截；路上有一层正好不用挪，又会照着一个没有大小的盒子摆
// 页和面板只写 will-change: opacity：一样单独成一层，点下去不用重画。写了 translate 的，浏览器会一直留着路上头一次画的那零点几像素的偏移，停稳了字还是虚的
const SHEET = `@layer kineko{
[data-k-root]{position:relative;height:100dvh;overflow:clip;isolation:isolate}
[data-k-page],[data-k-float],[data-k-sheet],[data-k-air]{position:absolute;inset:0}
[data-k-page]{pointer-events:none}
[data-k-nest]{contain:layout}
[data-k-body]{position:relative;height:100%;overflow:auto;outline:none}
[data-k-body][data-k-tight]{overflow-x:hidden}
${ON} [data-k-body],${ON} [data-k-tray]>[data-k-box]{pointer-events:auto}
[data-k-past] [data-k-body]{pointer-events:none}
[data-k-shell],[data-k-box],[data-k-wrap],[data-k-home],[data-k-stand]{display:contents}
[data-k-air]{z-index:1000000000;pointer-events:none}
[data-k-tray]{position:absolute;left:0;top:0;width:0;height:0;pointer-events:none}
[data-k-tray]>[data-k-box]{display:grid;position:absolute;left:0;top:0;width:max-content}
[data-k-spot]{position:relative;width:var(--k-w);height:var(--k-h)}
[data-k-leaf]>[data-k-wrap]{display:block}
[data-k-held]>:not([data-k-tray]),[data-k-tray][data-k-off]{visibility:hidden}
[data-k-tray]{will-change:translate,transform}
[data-k-tray]>[data-k-box],[data-k-leaf]{will-change:translate,scale,opacity}
[data-k-sheet],[data-k-panel]{will-change:opacity}
[data-k-sheet][data-k-off]{content-visibility:hidden}
[data-k-panel][data-k-off]{display:none}
[data-k-page],[data-k-float],[data-k-sheet],[data-k-tray],[data-k-box],[data-k-panel],[data-k-leaf]{transition:none!important}${SKY}}`
// 出现和消失时的样子、晚到时的样子。都可以换
export const MANNERS = {
  press: 0.02,   // 按着卡片时缩进去几成
  page: 12,      // 页进来时从下面多少像素浮上来；往回走时反过来
  after: 50,     // 点下去多久以后页才进来（毫秒）。来得比这晚的，到了就进来
  answer: 0.06,  // 还不知道去哪：被点的和主视觉当场弹一下，最深缩进去几成，算是应了一声
  dim: 0.4,      // 新页还没下载好：旧页先淡到几成，应一声；新页来了再换，不留一段空白
  gone: 0.96,    // 没有位子：一边淡掉一边缩到几成
  panel: 12,     // 面板从上下进来时，从多少像素外过来
  side: 48,      // 从左右进来的：多半是页签，要看得出是从一面换到另一面
  head: ORDER.head, speed: ORDER.speed, cap: ORDER.cap, // 别的隔多久跟上，见 coordinate.js
}
const PATIENCE = 800   // 这一页上次有位子、这次还没见着：按记得的地方飞，等这么久
const PAUSE = 48       // 有东西在动时隔多久看一眼；落点一直在挪，最密也隔这么久改一次
const REST = 400       // 全停下以后多久，开始备眼前看得见的链接
const FEW = 6          // 眼前的链接多过这个数，就不猜了，等指到哪个备哪个；备好还没去过的，最多也留这么多
const CLEAR = .99      // 页显到这么实，东西才坐进去。往后几帧也要够：刚点走就退回来，眼下还实着，约好的那一下变淡还没走完

const PLACE = ['margin-top', 'margin-right', 'margin-bottom', 'margin-left', 'grid-row-start', 'grid-row-end', 'grid-column-start', 'grid-column-end', 'order', 'align-self', 'justify-self', 'float', 'position', 'top', 'right', 'bottom', 'left'] // 壳替它占位时要照抄的
const MOVED = ['translate', 'rotate', 'scale', 'transform']
const near = (a, b) => ['x', 'y', 'w', 'h'].every(k => Math.abs(a[k] - b[k]) < .5)
const named = n => { const b = n.closest?.('a,button,[role=button]'); return b && !b.hasAttribute('data-k-link') ? (b.ariaLabel ?? b.textContent).trim() : '' } // 点的那个按钮叫什么
const alike = s => s.replace(/\d[^/]*/g, ':') // /songs/12 和 /songs/7 是同一种

export class Stage {
  things = new Map(); early = new Map(); pages = new Map(); homes = new WeakMap(); boxes = new WeakMap(); hands = new WeakMap(); memory = new Map(); panels = new Set(); paces = new WeakMap(); owns = () => true; at = null; trigger = null; root = null; air = null; begun = false; ids = 0; z = 0; beat = 0; hushed = 0; turned = -Infinity; back = false; log = []
  constructor({ url = location.href, ...o } = {}) {
    this.tune(o); Object.assign(this, { titles: new WeakMap([...document.head.querySelectorAll('title')].map(n => [n, null])) }); this.E = new Engine(); this.R = new Runner(this.E); this.act = this.E.begin({ name: '舞台' }); for (const k of ['after', 'prepare', 'cell']) this[k] = this[k].bind(this); // 使用者会单独拿出来用：const { after } = useStage()
    this.doors = new Doors(this); this.flow = new Flow(this); this.trail = new Set() // flow：看着眼前这一页的；trail：看着刚离开、还露着的那几页的
    this.at = this.page(url); this.at.live = true; this.at.since = this.now(); this.at.mark = this.at.url.hash
    this.lost = new MutationObserver(() => { for (const T of this.things.values()) if (T.page && !T.shell.isConnected && T.goal.kind !== 'gone') return this.#later() }) // 借出来的，原来那页把它删了
    this.ro = new ResizeObserver(l => { let all = false; for (const { target } of l) { const T = this.boxes.get(target); if (T) this.#size(T); else all = true } if (all) { for (const f of this.flows) f.dirty = true; this.look() } })
  }

  now() { return this.E.now() }
  // 使用者后来改了的设置，从下一次用到时起照新的
  tune({ kind = alike, keep = 5, ahead = true, manners = {} }) { Object.assign(this, { kind, keep, ahead, manners: { ...MANNERS, ...manners } }) }
  // 放慢几倍，看得清楚一点。走法、先后、打断都照样。零、负数、不是数的，当平常
  slow(n) { n = n > 0 && n < Infinity ? +n : 1; if (n * this.E.rate !== 1) { this.E.slow(n); for (const a of document.getAnimations()) this.#pace(a) } return this }
  // 使用者自己写的 CSS 过渡、动画也跟着慢。新起的，听到了再调
  #pace(a) { if (!a.transitionProperty && !a.animationName) return; const own = this.paces.get(a) ?? a.playbackRate; this.paces.set(a, own); a.updatePlaybackRate(own * this.E.rate) }

  // ---- 开张和收摊 ----
  open(root, paint) {
    if (process.env.NODE_ENV !== 'production' && document.querySelectorAll('[data-k-root]').length > 1) console.error('kineko：一个网页里有两个 Stage。两个都会接管链接，只留一个。')
    this.root = root; this.paint = paint; this.shut = false; const off = new AbortController(), on = (to, type, f, o) => to.addEventListener(type, f, { signal: off.signal, ...o })
    this.#sky(); this.still = matchMedia('(prefers-reduced-motion: reduce)'); const calm = () => this.E.quiet(this.still.matches); on(this.still, 'change', calm); calm()
    for (const k of ['transitionrun', 'animationstart']) on(document, k, e => { if (this.E.rate !== 1) for (const a of e.target.getAnimations?.({ subtree: true }) ?? []) if (!this.paces.has(a)) this.#pace(a) }, { capture: true })
    const dye = () => this.#dye(), coat = new MutationObserver(dye); for (let n = root; n; n = n.parentElement) coat.observe(n, { attributes: true, attributeFilter: n === root ? ['class', 'style'] : undefined }); off.signal.addEventListener('abort', () => coat.disconnect()); const head = new MutationObserver(() => this.#title()); head.observe(document.head, { childList: true, subtree: true, characterData: true }); off.signal.addEventListener('abort', () => head.disconnect()); on(matchMedia('(prefers-color-scheme: dark)'), 'change', dye)
    on(root, 'input', e => { const P = this.owner(e.target); if (P) P.typed = true }, { capture: true, passive: true })
    on(window, 'click', e => { if (this.#again(e)) { e.preventDefault(); e.stopImmediatePropagation(); return } if (this.doors.through(e)) return; const hit = this.pressed = { node: e.target, t: e.timeStamp, x: e.clientX, y: e.clientY, name: named(e.target), now: true }; setTimeout(() => { hit.now = false }) }, { capture: true }); on(window, 'click', e => this.doors.poke(e)); if (window.navigation) on(navigation, 'navigate', e => this.#hear(e))
    on(window, 'resize', () => { this.memory.clear(); this.jolt = true; for (const P of this.pages.values()) P.stale = true; for (const f of this.flows) f.dirty = true; this.look(); this.jolt = null; this.#soon() })
    on(root, 'scroll', e => { const P = this.at; if (!P.body?.contains(e.target)) return; if (e.target !== P.body || !this.flow.scrolled()) { P.mark = ''; P.scrolled = true } if (P.top && P.body.scrollTop !== P.sunk) P.top = 0; this.#sync(P); for (const T of this.things.values()) if (T.tray.parentNode === this.air && T.goal.node?.isConnected && this.#clear(T.goal.node)) this.#board(T) }, { capture: true, passive: true })
    on(root, 'wheel', e => { if (!e.ctrlKey && !e.defaultPrevented && e.target.closest?.('[data-k-loft],[data-k-air]')) this.at.body?.scrollBy(e.deltaX, e.deltaY) }, { passive: true }) // 飞着的东西在页的上面，滚轮到不了页，转给它
    on(root, 'load', () => { for (const f of this.flows) f.dirty = true; if (this.#flowed()) this.look() }, { capture: true }) // 图片来了，会把别的挤开
    let down = null; on(root, 'pointerdown', e => { down = [e.clientX, e.clientY]; this.doors.press(e) }, { capture: true, passive: true }); on(window, 'pointermove', e => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) this.flow.held = true }, { passive: true }); for (const k of ['pointerup', 'pointercancel']) on(window, k, () => { down = null; this.flow.held = false; this.doors.lift() }, { capture: true, passive: true })
    const hint = wait => e => { const a = e.target.closest?.('a[href]'); clearTimeout(this.hover); if (a) this.hover = setTimeout(() => { const u = this.ahead && this.#inside(a); if (u) this.prepare(u) }, wait) }
    on(window, 'pointerover', hint(60), { passive: true }); on(window, 'focusin', hint(60)); on(window, 'pointerdown', hint(0), { capture: true, passive: true }) // 写在 Stage 外面的侧栏也算
    on(window, 'pagehide', () => this.#tell(navigation.currentEntry.key, this.at)); if (/reload|traverse/.test(navigation.activation?.navigationType)) { const { at: P } = this; if (P.top = this.#top(navigation.currentEntry.key)) P.mark = '' }
    this.#paint(); this.#soon(); return () => { this.shut = true; off.abort(); clearTimeout(this.beat); this.beat = 0; clearTimeout(this.rest); clearTimeout(this.hover) }
  }
  // React 先跑里面的 effect：东西来报到的时候舞台自己还没开张，样式要先放上，不然量到的大小是错的
  #sky() { if (this.air || !this.root) return this.air; if (!document.querySelector('style[data-k]')) { const s = document.createElement('style'); s.dataset.k = ''; s.textContent = SHEET; document.head.prepend(s) } this.air = div('data-k-air'); this.root.append(this.air); return this.air }
  #paint() { for (const P of this.pages.values()) P.bare = false; this.paint?.(this.list()) }
  list() { return [...this.pages.values()].map(page => ({ page, live: page.live, bare: !!page.bare, url: page.url })) } // bare：只要盒子，内容先不放

  // ---- 页 ----
  // phase：new 还没搭；ready 搭好了藏着；shown；leaving；asleep 藏着
  page(url) {
    const u = new URL(url, location.href), key = u.pathname; let P = this.pages.get(key)
    if (!P) {
      P = { key, url: u, kind: this.kind(key), n: ++this.ids, phase: 'new', live: false, laid: false, sought: new Set(), box: null, sheet: null, nest: null, body: null, used: 0, el: this.E.element('page ' + this.ids) }
      const seen = new MutationObserver(() => this.#came(P))
      P.hold = box => { if (box) { const q = k => box.querySelector(`[data-k-${k}]`); Object.assign(P, { box, sheet: q('sheet'), slide: q('slide'), nest: q('slide').firstElementChild, back: q('back'), loft: q('loft'), panes: ['tl', 'br', 'all'].map(k => q(`pane=${k}`)) }); this.homes.set(box, P); P.el.attach(q('float'), P.sheet); seen.observe(P.nest, { childList: true }); this.#came(P) } else { seen.disconnect(); P.el.detach(); P.box = P.sheet = P.nest = P.body = null; P.laid = false } }
      P.watch = seen; this.pages.set(key, P)
    }
    return P
  }
  // React 往这一页里放了东西，或者把它藏了。React 藏东西用 display:none，那样没有排版；换成我们自己的藏法，排好的版还在
  #came(P) {
    const body = P.nest?.firstElementChild ?? null; if (body !== P.body) { P.body = body; if (body) P.watch.observe(body, { childList: true, attributes: true, attributeFilter: ['style'] }) }
    if (!body) return; const hid = P !== this.at && P.phase !== 'leaving'; if (hid) P.sheet.setAttribute('data-k-off', ''); if (body.style.display === 'none') body.style.removeProperty('display')
    if (hid && P.phase === 'new' && body.querySelector(':scope>[data-k-end]')) { P.phase = 'ready'; P.stale = true; this.#soon(0) }
  }
  // 这一页的内容齐了（React 刚放进去，还没画出来）。齐了再改也会来。当场登记，不等 MutationObserver：点得急的，同一刻就要瞄它
  filled(P) { this.#came(P); if (!P.laid) P.came = this.now(); P.laid = true; if (P === this.at) { this.full = true; this.#later(); return } this.hushed = performance.now() + 60; if (P.phase === 'new') P.phase = 'ready' }
  // 换了页，空格、PageDown 要翻得动新的这一页：焦点跟过来，回来的还给它原来那一处。焦点另有主人的（侧栏里的输入框、弹窗）不动；在飞着的卡片、舞台上的东西里的，会跟着它一起到
  #attend() {
    const { at: P, by } = this, on = document.activeElement, has = n => !!n?.contains?.(on); if (!P.body || has(P.box) || this.doors.brings(P, on) || [...this.things.values()].some(T => has(T.tray))) return
    const Q = [...this.pages.values()].find(Q => has(Q.box)); if (Q) Q.focus = on; else if (on && on !== document.body && !has(by) && !on.contains(by)) return
    (P.body.contains(P.focus) ? P.focus : P.body).focus({ preventScroll: true })
  }
  // 标签页上的标题，每一页各记各的。借出去东西的那一页一直不停，回来时它写标题的 effect 不会再跑；在背后醒过来的页，又会把标题抢过去
  // 写成 <title> 的，那个节点是哪一页放进来的就归哪一页；用 document.title 写的，大家共用网页原来的那一个，记下各自写的字
  #title() {
    const { at: P, titles } = this, all = [...document.head.querySelectorAll('title')]; for (const n of all) if (!titles.has(n)) titles.set(n, P)
    const own = all.find(n => titles.get(n) === P), n = own ?? all.find(n => !titles.get(n)) ?? all[0]; if (n && (own || performance.now() >= this.hushed)) Object.assign(P, { title: n, name: n.textContent }); this.#titled()
  }
  #titled() { const { title: n, name } = this.at, first = document.head.querySelector('title'); if (!n?.isConnected) return; if (n !== first) first.before(n); if (n.textContent !== name) n.textContent = name }
  owner(node) { return this.homes.get(node.closest?.('[data-k-page]')) ?? null }
  later() { this.#later() }
  #later() { if (this.due) return; this.due = true; queueMicrotask(() => { this.due = false; if (!this.root) return; this.begun && this.at.phase === 'shown' ? this.look() : this.aim(); if (this.full && this.at.body) { this.full = false; this.#attend() } }) } // full：眼前这一页的内容刚到
  // 提前备好：交给 React 在空闲时搭（藏着的那种），搭完我们再逼一次排版
  prepare(url) { const P = this.page(url); if (P !== this.at && P.url.href !== new URL(url, location.href).href) { P.url = new URL(url, location.href); P.stale = true; this.#paint() } P.used = this.now(); if (P.phase === 'new' && !P.asked) { P.asked = true; this.#paint() } return P }
  #inside(a) { const u = URL.parse(a.href, location.href); return u?.origin === location.origin && !a.target && !a.hasAttribute('download') && u.pathname !== this.at.key && this.owns(u) ? u : null }
  // 停下来以后的闲活，一次一件：排藏着的页；拆多余的页；备眼前看得见的链接
  #soon(ms = REST) {
    clearTimeout(this.rest); this.rest = setTimeout(async () => {
      await globalThis.scheduler?.postTask(() => {}, { priority: 'background' }); if (this.beat || navigator.scheduling?.isInputPending?.()) return this.#soon(); if (this.at.body) this.at.vars ??= this.vars(this.at)
      if (process.env.NODE_ENV !== 'production' && !this.at.told) this.at.told = !inspect(this)
      for (const P of this.pages.values()) if (P.stale && P !== this.at && P.body && P.phase !== 'new') { P.stale = false; void P.body.scrollHeight; this.#places(P); P.laid = true; return this.#soon(0) } // 读里面一样东西的高，藏着的也会排好
      if (this.doors.warm(this.at)) return this.#soon(0)
      // 去过的留 keep 页；备好还没去过的另算，不和它们抢。眼前指得到的算刚用过，不会拆了又备
      const want = this.#sight(), t = this.now(); for (const key of want.keys()) { const P = this.pages.get(key); if (P) P.used = t }
      const [busy, idle] = [true, false].map(on => [...this.pages.values()].filter(P => P !== this.at && !!(P.dim || this.#lent(P, this.at)) === on).sort((a, b) => b.used - a.used)), room = Math.max(0, this.keep - busy.length), spare = [...idle.filter(P => P.since && !P.typed).slice(room), ...idle.filter(P => !P.since).slice(FEW)]; // busy：眼前这一页正借着它的东西，拆不得，但也占一个名额
      if (spare.length) { for (const P of spare) { this.pages.delete(P.key); P.el.release() } this.#paint(); return this.#soon(0) }
      for (const [key, u] of want) if (!this.pages.has(key)) { this.prepare(u); return } // 搭好了会再来，那时备下一个
    }, ms)
  }
  // 眼前看得见的链接都去哪几页。太多就不猜
  #sight() {
    const links = new Map(), r = this.root.getBoundingClientRect(); if (this.ahead) for (const a of this.root.querySelectorAll('a[href]')) { const u = this.#inside(a); if (!u || links.has(u.pathname) || !a.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true })) continue; const b = a.getBoundingClientRect(); if (b.bottom > r.top && b.top < r.bottom && b.width) links.set(u.pathname, u); if (links.size > FEW) return new Map() }
    return links
  }
  after(f) { this.#after(() => { try { f() } catch (e) { this.E.fail(e, 'after') } }) }
  get engine() { return this.E }
  #after(f) { document.hidden ? setTimeout(f) : requestAnimationFrame(() => setTimeout(f)) } // 这一帧交出去以后再干。标签页在后台时没有帧，直接干
  // 外面几层改了属性。弹窗、菜单开着的时候，会把整页的点击关掉（body 上写 pointer-events: none）：我们自己放开点击的那几处也跟着关，不然点外面会连带点到卡片
  // 换了深浅色的：借出去的那些，身上抄着的颜色、变量重抄一遍
  #dye() { this.root?.toggleAttribute('data-k-mute', getComputedStyle(this.root).pointerEvents === 'none'); for (const T of this.things.values()) if (T.page && T.shell.isConnected) put(T.box, carry(T.shell, T.page.vars ??= this.vars(T.page))); this.doors.dye() }
  // 有东西借出去的页不能停，里面的计时、effect 都还要跑
  awake(Q) { if (!Q.live) { Q.live = true; this.#after(() => this.#paint()) } }
  #lent(P, to) { for (const T of this.things.values()) if (T.page === P) return true; return this.doors.lent(P, to) } // to：只问借没借给这一页

  // ---- 路由 ----
  #hear(e) {
    if (!e.canIntercept || e.defaultPrevented || e.hashChange || e.downloadRequest != null || e.formData || e.navigationType === 'reload' || !this.owns(new URL(e.destination.url))) return
    const src = e.sourceElement, hit = this.pressed && e.timeStamp - this.pressed.t < 50 ? this.pressed.node : null, by = src && !src.contains(hit) ? src : hit, back = e.navigationType === 'traverse' && e.destination.index < navigation.currentEntry.index
    if (process.env.NODE_ENV !== 'production' && this.pressed?.now && !e.userInitiated && e.timeStamp - this.pressed.t > 50) tell('先走', `点击以后过了 ${Math.round(e.timeStamp - this.pressed.t)} 毫秒才跳转，这段时间画面不动。先调用 navigation.navigate()，要算的、要存的交给 useStage() 的 after。`, this.pressed.node)
    const url = e.destination.url, was = navigation.currentEntry, Q = by?.closest && this.owner(by)
    // 头一张刚点开，又点了底下那一页里的另一张：新的一步接在那一页后面，误点的不留在返回记录里。不拦下来另跳一次：使用者写的 navigation.navigate() 会当成失败，报一条没人接的错
    const slip = Q && Q !== this.at && e.navigationType === 'push' && e.cancelable && new URL(navigation.entries()[was.index - 1]?.url ?? 'about:blank').pathname === Q.key
    const way = this.fled ? null : { key: was.key, url: was.url, swap: slip || e.navigationType === 'replace' }; this.fled = false
    const top = this.#top(e.destination.key); e.intercept({ focusReset: 'manual', scroll: 'manual', ...(slip && { precommitHandler: c => { c.redirect(url, { history: 'replace' }) } }), handler: async () => { try { this.go(url, { by, back, way, travel: e.navigationType === 'traverse', top }) } catch (x) { this.E.fail(x, '换页') } } }) // 等别的监听都说完再走：有人把这次离开拦下来（表单没保存），这里就不会被叫到
  }
  // 习惯双击的人：头一下已经换了页，第二下落在刚换上来的东西上，不是他要点的。半秒以内、同一处的算；换上来的正好是同一个按钮（一直按“下一首”），照样算数
  #again(e) { const w = this.went; return !!w && e.isTrusted && e.detail > 0 && e.timeStamp - w.t < 500 / Math.max(1, this.E.rate) && Math.hypot(e.clientX - w.x, e.clientY - w.y) < 24 && (w.node === e.target || !w.name || w.name !== named(e.target)) }
  // 去一页。这一刻只做三件：换掉“眼前是哪页”，被点的借出来，瞄一次。搭页、收拾都在后面。东西包在链接里的（<a><Thing/></a>），点链接里别处、按回车，也算点它
  go(url, { by = null, back = false, way = null, travel = false, top = 0 } = {}) {
    const P = this.page(url), from = this.at, u = new URL(url, location.href), same = P.url.href === u.href; if (!same) P.url = u; if (P === from) { if (!same) this.#paint(); return P }
    const t = this.now(), t0 = performance.now(), box = by?.closest?.('[data-k-box]') ?? by?.closest?.('a')?.querySelector('[data-k-shell]>[data-k-box]'); clearTimeout(this.rest); this.back = back; this.trigger = box ? this.boxes.get(box) ?? this.#borrow(box, from) : [...this.things.values()].findLast(T => T.page === P) ?? null // 回到它自己那一页：这次说的就是它，不排在别人后面
    if (!from.title) this.#title(); this.doors.turn(from, P, by); this.at = P; P.since = P.used = t; from.used = t; P.live = true; from.phase = 'leaving'; P.scrolled = false; P.sought.clear(); P.mark = travel && (P.body || top) ? '' : u.hash; P.top = travel && !P.body ? top : 0; P.way = way; this.went = by && this.pressed && t0 - this.pressed.t < 200 ? this.pressed : null // 前进、后退回来的，还在他自己滚到的地方
    this.aim(); this.#after(() => { if (this.doors.raw) this.aim(); if (way) this.#tell(way.key, from); this.by = by; this.#attend(); this.#titled(); this.#paint() }) // 先让动起来的这一帧出去，再把脸分块；React 搭页、接 effect 都在这以后
    return P
  }

  // 每一步滚到了哪，记在标签页自己的存储里：刷新以后、退回一张已经拆掉的页，还从那里接着看。内容晚到的，够得着了再滚；使用者自己先滚了就算了
  #top(key) { try { return +sessionStorage.getItem('kineko ' + key) || 0 } catch { return 0 } }
  #tell(key, P) { try { const y = P.body?.scrollTop; if (y) sessionStorage.setItem('kineko ' + key, y); else sessionStorage.removeItem('kineko ' + key) } catch {} }
  #sink(P) { const { body: b } = P; b.scrollTop = P.top; P.sunk = b.scrollTop; if (P.sunk >= P.top - 1) P.top = 0 }
  // 眼前这一页渲染时出错了：按来路退回去，卡片收回，网址也退回，不留一张空页。没有来路的（直接打开的、退回去又出错的）留在原地
  broke(P) { const { way } = P; if (P !== this.at || !way) return; P.way = null; setTimeout(() => { if (P !== this.at) return; this.fled = true; const r = way.swap ? navigation.navigate(way.url, { history: 'replace' }) : navigation.traverseTo(way.key); for (const p of [r.committed, r.finished]) p.catch(() => {}) }) } // 半路又被别的跳转顶掉，是平常事，不报错

  // ---- 东西 ----
  #thing(T) { const t = { W: 0, H: 0, px: [0, 0], goal: { kind: 'none' }, on: false, off: [0, 0], ...T, tray: div('data-k-tray'), el: this.early.get(T.id) ?? this.E.element('thing ' + ++this.ids) }; this.early.delete(T.id); if (T.role === 'anchor') t.tray.style.zIndex = 1; // 主视觉压在别的上面
    this.things.set(t.id, t); this.boxes.set(t.box, t); return t }
  // 归舞台的：一直在。wake(false)：没有一页要它了，里面的计时和 effect 可以停
  adopt({ id, role, shell, wake }) {
    this.root ??= shell.closest('[data-k-root]'); this.#sky(); const T = this.#thing({ id, role, shell, wake, box: shell.firstElementChild, page: null }); T.tray.setAttribute('data-k-off', ''); T.tray.inert = true
    this.air.append(T.tray); shift(T.tray, T.box); T.px = [T.W, T.H] = [T.box.offsetWidth, T.box.offsetHeight]; T.el.attach(T.tray, T.box); this.ro.observe(T.box); this.#later()
    return () => this.#home(T)
  }
  // 东西自己变大变小（图片来了，字多了）。停在位子里的当场摆好。飞着的，露在外面的左上角先留在原处，再重新瞄；原来没有大小、看不见的，重新出场
  // 借出来的那张，原来那页里替它占的空也跟着变，和没借出来一样
  #size(T) {
    const px = [T.box.offsetWidth, T.box.offsetHeight], [w, h] = [px[0] - T.px[0], px[1] - T.px[1]]; if (!px[0] || !px[1] || (!w && !h)) return; const born = !T.W || !T.H; T.px = px; T.W += w; T.H += h
    if (T.page) { put(T.shell, { width: T.W + 'px', height: T.H + 'px' }); const [x, y] = T.box.style.transformOrigin.split(' ').map(parseFloat); T.box.style.transformOrigin = `${x + w / 2}px ${y + h / 2}px` }
    if (T.on && T.tray.parentNode === this.air) { T.grown = born ? 'new' : 'more'; if (!born) { const { y: k, v } = this.E.state(T.el.cell('scale')); this.#slide(T, (k - 1) * w / 2, (k - 1) * h / 2, v * w / 2, v * h / 2) } }
    this.jolt = T; this.look(); this.jolt = null
  }
  // 归页的：从那一页里借出来。壳留在原处占着一样大的空，里面的盒子搬到托盘上；像在原处一样继承字体和颜色。宽高写成百分比的，给它一块算下来正好是原来大小的地方
  #borrow(box, P) {
    const shell = box.parentNode, node = box.firstElementChild, id = shell.dataset.kShell; if (!node || !id) return null; const old = this.things.get(id); if (old) this.#home(old)
    const css = getComputedStyle(node), r = node.getBoundingClientRect(), o = origin(this.air), kept = carry(shell, P.vars ??= this.vars(P)), slot = take(css, PLACE), m = ['top', 'right', 'bottom', 'left'].map(k => parseFloat(css.getPropertyValue('margin-' + k)) || 0)
    if (slot.position === 'static') Object.assign(slot, { position: 'relative', top: 'auto', right: 'auto', bottom: 'auto', left: 'auto' }) // 还没停稳、页就滚起来的，托盘会先坐进壳里（#board），壳得定得住它
    const map = node.computedStyleMap(), room = (k, x) => { const v = map.get(k); return v?.unit === 'percent' && v.value > 0 ? { [k === 'width' ? 'grid-template-columns' : 'grid-template-rows']: x * 100 / v.value + 'px' } : {} }
    const moved = MOVED.some(k => css.getPropertyValue(k) !== 'none'), size = (a, b) => moved && Math.abs(a - b) > .5 ? b : a, W = size(r.width, node.offsetWidth), H = size(r.height, node.offsetHeight), T = this.#thing({ id, role: shell.dataset.kRole, shell, box, page: P, W, H, on: true }), at = { x: r.x - o.x, y: r.y - o.y }
    this.air.append(T.tray); this.lost.observe(P.body, { childList: true, subtree: true })
    put(shell, { display: 'block', 'box-sizing': 'border-box', flex: 'none', ...slot, width: W + 'px', height: H + 'px' }); shift(T.tray, box)
    put(box, { ...kept, left: -m[3] + 'px', top: -m[0] + 'px', width: W + m[1] + m[3] + 'px', 'min-height': H + m[0] + m[2] + 'px', ...room('width', W), ...room('height', H), 'transform-origin': `${m[3] + W / 2}px ${m[0] + H / 2}px` })
    if (moved) { const n = node.getBoundingClientRect(); at.x = r.x + r.width / 2 - n.x - n.width / 2; at.y = r.y + r.height / 2 - n.y - n.height / 2 } // 使用者自己给它写了位移、缩放：搬过去量一次，补上差的
    T.px = [box.offsetWidth, box.offsetHeight]; this.ro.observe(box); T.el.attach(T.tray, box); this.#set(T.el, { ...at, scale: 1, opacity: 1 }); return T
  }
  // 页里哪一层给卡片设了 CSS 变量，搬走以后也要带着。全数一遍要一两毫秒，停稳以后先找好是哪几个，点的时候只读这几个
  vars(P) { const out = new Set(), sky = this.air.computedStyleMap(); for (const k of ['shell', 'door', 'spot']) { const n = P.body?.querySelector(`[data-k-${k}]`); if (n) for (const [k, v] of n.computedStyleMap()) if (k.startsWith('--') && String(v) !== String(sky.get(k))) out.add(k) } return [...out] } // 东西、门、位子可能在不同的几层里，各看一个
  // 还回去：盒子回壳里，两层都变回不占地方的样子
  #home(T) { this.#aimAt(T, null); this.ro.unobserve(T.box); T.el.release(); if (T.box.parentNode === T.tray) T.shell.isConnected ? shift(T.shell, T.box) : T.box.remove(); T.shell.removeAttribute('style'); T.box.removeAttribute('style'); T.tray.remove(); if (this.things.get(T.id) === T) this.things.delete(T.id); if (this.boxes.get(T.box) === T) this.boxes.delete(T.box); if (this.trigger === T) this.trigger = null; if (T.page && !this.#lent(T.page)) this.lost.disconnect() }

  // 直接停在那里；朝那里去。to 分两批用：先摆好，再出发，出发的那一批才能等浏览器说几时开始
  #set(el, p) { this.E.batch(() => { for (const k in p) this.act.to(el.cell(k), p[k], { from: p[k] }) }) }
  #to(el, p, delay = 0, speed = {}, fade = 1) { if (this.still?.matches) { const { opacity, ...rest } = p; this.#set(el, rest); if (opacity !== undefined) this.act.to(el.cell('opacity'), opacity); return } for (const k in p) this.act.to(el.cell(k), p[k], { delay, v: speed[k], k: k === 'opacity' ? K * fade : undefined }) }
  // 换了父级，或者脚下的位子挪了：数跟着挪一样多，位置和速度都不断，画面不动。用没算规则的数（state 的 b、w）：使用者挂的规则照样加在外面，不会算两遍
  // vx、vy：速度也要跟着变的，再加多少
  #slide(T, dx, dy, vx = 0, vy = 0) { this.slide(T.el, dx, dy, vx, vy) }
  slide(el, dx, dy, vx = 0, vy = 0) { const { E, act } = this; E.batch(() => ['x', 'y'].forEach((k, i) => { const c = el.cell(k), { b, w } = E.state(c), d = i ? dy : dx, v = w + (i ? vy : vx); act.to(c, c.top.to + d, { from: b + d, v: Math.abs(v) < 1e-6 ? 0 : v }) })) }
  #move(T, to) { const at = T.tray.parentNode, a = at === this.air || at.getClientRects().length ? origin(at) : T.seat, b = origin(to); shift(to, T.tray); T.seat = b; this.#slide(T, a.x - b.x, a.y - b.y) } // seat：坐着的位子上次在哪，位子被整个藏掉时用
  // 在一块地方里该怎么摆：保持形状，放到最大，居中
  #fit(T, r) { const k = Math.min(r.w / T.W, r.h / T.H); return { x: r.x + (r.w - T.W) / 2, y: r.y + (r.h - T.H) / 2, scale: k > 0 && k < Infinity ? k : 1 } } // 图片还没来的没有大小，先照原样放在正中
  #rect(T) { const { E } = this, [x, y, k] = ['x', 'y', 'scale'].map(n => E.state(T.el.cell(n)).b), o = T.tray.parentNode === this.air ? { x: 0, y: 0 } : (a => { const b = origin(this.air); return { x: a.x - b.x, y: a.y - b.y } })(T.tray.parentNode.getClientRects().length ? origin(T.tray.parentNode) : T.seat), w = T.W * k, h = T.H * k; return { x: o.x + x + (T.W - w) / 2, y: o.y + y + (T.H - h) / 2, w, h } }

  // ---- 位子 ----
  // 这一页里每样东西的位子在哪：按页停稳以后算（页自己还在动的、窗里的内容正跟着脸滑的，都减掉，所以拿最里面那层 nest 当原点）。同一样写了两处，用后面那处；后面的没了，前面的自然顶上
  #places(P, exact) {
    if (P.mark) this.#jump(P); if (P.top) this.#sink(P); const spots = P.body.querySelectorAll('[data-k-spot]'); if (P === this.at) this.#seek(P, spots); for (const n of spots) { const T = this.things.get(n.dataset.kSpot), w = T?.W + 'px'; if (T?.W && (n.style.getPropertyValue('--k-w') !== w || n.style.getPropertyValue('--k-h') !== T.H + 'px')) put(n, { '--k-w': w, '--k-h': T.H + 'px' }) } // 位子没写大小的，照东西本来的大小
    const out = new Map(), o = origin(P.nest), add = (id, node) => { const r = node.getBoundingClientRect(); if (!r.width || !r.height) return; const f = this.flow.shift(node); out.set(id, { node, x: r.x - o.x - f.x, y: r.y - o.y - f.y, w: r.width, h: r.height }) }
    for (const n of spots) if (!n.closest('[inert]')) add(n.dataset.kSpot, n); for (const T of this.things.values()) if (T.page === P && T.shell.isConnected) add(T.id, T.shell)
    const top = P.body.scrollTop, left = P.body.scrollLeft, old = this.memory.get(P.key), past = new Map(exact ? [] : old); past.full = exact || old?.full; for (const [id, r] of out) past.set(id, { ...r, node: null, x: r.x + left, y: r.y + top }); const main = past.get(this.doors.faces.get(P)?.id) ?? old?.main; if (main) past.main = main; this.memory.set(P.key, past); this.memory.set(P.kind, past); return out // 记下来：下次页还没搭好，先朝这里走。这一刻没见着的先不忘（可能还在“加载中”），全停稳了再照实记（full：里面没有的，就是没有位子）
  }
  // 页里有一处写着 aria-busy="true"：内容还没来，位子没见着不等于没有。坐在页里的东西自己写的不算
  waits(P) { return this.#waits(P) }
  #waits(P) { return !!P.body.querySelector('[aria-busy="true"]:not([data-k-tray] *)') }
  // 网址带着 #：滚到那一处。内容晚到的，到了再滚；使用者自己先滚了就算了
  #jump(P) {
    let id = P.mark.slice(1); try { id = decodeURIComponent(id) } catch {} const n = id && P.body.querySelector('#' + CSS.escape(id)); if (n) { P.mark = ''; P.body.scrollTop = offset(n, P.body)[1] - (parseFloat(getComputedStyle(n).scrollMarginTop) || 0) }
  }
  // 这一页的位子要的，写在去过的别的页里（按“前进”、“下一首”进来的）：从那一页借，和点它一样。那页还看得见的，从那里飞；看不见的，在位子上出场。位子晚到的，到了再借；进来一次，同一样只找一回
  #seek(P, spots) {
    const ids = new Set(); for (const n of spots) { const id = n.dataset.kSpot; if (!this.things.has(id) && !P.sought.has(id) && !n.closest('[inert]')) { ids.add(id); P.sought.add(id) } } if (!ids.size) return; const from = [...this.pages.values()].filter(Q => Q !== P && Q.since && Q.body).sort((a, b) => b.used - a.used)
    for (const id of ids) for (const Q of from) {
      const box = Q.body.querySelector(`[data-k-shell="${CSS.escape(id)}"]>[data-k-box]`), T = box && this.#borrow(box, Q); if (!T) continue
      this.#set(T.el, { opacity: Q.phase === 'leaving' ? this.E.state(Q.el.cell('opacity')).y : 0 }); this.trigger ??= T; this.awake(Q); break
    }
  }
  #recall(P, T) { const m = this.memory.get(P.key) ?? this.memory.get(P.kind); if (!m) return undefined; const r = m.get(T.id), none = m.full ? null : undefined; if (r || T !== this.trigger) return r ?? none; const k = alike(T.id); for (const [id, r] of m) if (alike(id) === k) return r; return none } // 使用者写的 kind 只管网址
  // 一张卡片去的那一页，它的位子大概在哪：来过的照上次；没来过、同一种页来过的，照那一页里卡片坐的地方
  recall(P, id) { const m = this.memory.get(P.key) ?? this.memory.get(P.kind); return m?.get(id) ?? (m?.has(id) ? null : m?.main) ?? null }
  // 位子上写的点击之类。东西是引擎搬过去的，React 不知道它坐在这里，替它转一下；正朝这里飞的也算
  relay(node, type, e) { const T = this.things.get(node.dataset.kShell); this.hands.get(node.hasAttribute('data-k-shell') ? T?.shell === node && T.goal.node : this.doors.seat(node))?.[type]?.(e) }
  #aimAt(T, node) { const was = T.goal.node; if (was && was !== node && was !== T.shell) was.removeAttribute('data-k-held'); if (node && node !== T.shell) node.setAttribute('data-k-held', '') }
  // 位子要被拆了、藏了（React 正要动手）：坐着的先端走，原地等一会儿，位子没再回来才淡掉
  vacate(node) { this.doors.vacate(node); for (const T of this.things.values()) { if (T.goal.node !== node) continue; if (T.tray.parentNode === node) this.#move(T, this.air); this.#aimAt(T, null); T.goal = { kind: 'none', since: this.now() }; if (this.at.laid) { this.#later(); this.#wake() } } }

  // ---- 瞄：全部晚到的事都走这一个口 ----
  // 按眼下知道的，给每样东西定去处：量得到位子的去位子；页还没好的，去上次的地方；连上次也没有，原地应一声；这一页不要它的，淡掉
  aim() {
    this.#flowed(); const { E, at: P, manners: M } = this, t = this.now(), first = !this.begun, places = P.laid && P.body ? this.#places(P) : null, whole = places && !this.#waits(P); if (first && !places) return
    const all = [...this.things.values()], o = origin(this.air)
    this.turned = t; const view = { x: 0, y: 0, w: this.root.clientWidth, h: this.root.clientHeight }, items = []
    for (const T of all) {
      const spot = places?.get(T.id), past = spot || (whole && t - P.since > PATIENCE) ? null : this.#recall(P, T); const seen = T.on && T.grown !== 'new' && E.state(T.el.cell('opacity')).y > .02; T.grown = null
      T.next = !T.shell.isConnected ? { kind: 'gone' } : spot ? { kind: 'spot', node: spot.node, r: spot, off: offset(spot.node, P.body), roll: rolled(spot.node, P.body) } : past ? { kind: 'guess', r: past } : whole || past === null ? { kind: 'gone' } : { kind: seen ? 'wait' : 'gone' }
      T.from = seen ? this.#rect(T) : null; items.push({ id: T.id, role: T.role, from: T.from, to: T.next.r ?? (T.next.kind === 'wait' ? T.from : null), moving: seen && !rested(T.el, t) })
    }
    const doors = this.doors.items(); items.push(...doors); const plan = coordinate({ items, trigger: this.trigger?.id ?? doors.find(d => d.page === P)?.id ?? doors[0]?.id ?? null, view, manners: M }), key = id => this.things.get(id)?.el.key
    // 先摆：坐着、又不留在原位的站起来；看不见、现在要出现的，直接摆到地方
    for (const T of all) {
      const n = T.next, sits = T.tray.parentNode !== this.air; this.#aimAt(T, n.node ?? null); if (sits && T.tray.parentNode !== n.node) this.#move(T, this.air)
      if (!T.from && n.r) { this.#wakeUp(T, true); if (T.tray.parentNode !== this.air) this.#move(T, this.air); const p = this.#fit(T, n.r); this.#set(T.el, first ? { ...p, opacity: 1 } : { ...p, scale: p.scale * M.gone, opacity: 0 }) }
      T.goal = n; T.aim = null; T.kick = 0
    }
    if (first) { this.begun = true; for (const T of all) if (T.goal.node) this.#sit(T); else T.wake?.(false); this.#enter(P, 0, true); this.#wake(); return }
    if (places && P.phase !== 'shown') this.#enter(P, Math.max(0, M.after - t + P.since)); this.doors.aim(); this.R.leads = new Set([key(plan.leader), key(plan.trigger), ...this.doors.keys()])
    this.doors.go(); E.batch(() => {
      for (const T of all) {
        const n = T.goal, delay = plan.delay[T.id] ?? 0; if (T.tray.parentNode === n.node || (!T.from && !n.r)) continue
        if (n.r) { T.aim = this.#fit(T, n.r); this.#to(T.el, { ...T.aim, opacity: 1 }, delay); continue }
        // 没有去处：顺着现在的势头停下。应声是给一下子速度，不是换个大小：头一帧就看得见，弹完自己回来
        const now = Object.fromEntries(['x', 'y', 'scale'].map(k => [k, E.state(T.el.cell(k))])), stop = Object.fromEntries(Object.entries(now).map(([k, { b, w }]) => [k, b + w / K])), hit = n.kind === 'wait' && !T.answered && (T === this.trigger || T.role === 'anchor')
        T.answered = n.kind === 'wait'; T.kick = hit ? M.answer * now.scale.b * K * Math.E : 0; if (n.kind === 'gone') stop.scale *= M.gone; T.aim = stop; this.#to(T.el, { ...stop, opacity: n.kind === 'gone' ? 0 : 1 }, delay, hit ? { scale: now.scale.w - T.kick } : {})
      }
      for (const Q of this.pages.values()) if (Q.phase === 'leaving' && Q.box) {
        const how = this.doors.fades(Q); Q.dim = how === 'plain' && !places && !Q.leave; Q.leave = !Q.dim
        if (Q.dim) this.#to(Q.el, { opacity: M.dim }); else if (how === 'still') this.#to(Q.el, { opacity: 0 }, 0, {}, FADE); else if (how) this.#to(Q.el, { opacity: 0, ...(this.still?.matches ? {} : { y: (this.back ? 1 : -1) * M.page }) })
      }
    })
    this.log.push({ t, page: P.key, laid: !!places, leader: plan.leader, delay: plan.delay, at: this.R.floor, goals: all.map(T => [T.id, T.goal.kind, T.el.born, T.aim, T.kick]), took: (this.now() - t) / E.rate }); if (this.log.length > 200) this.log.shift(); this.#wake()
  }
  // 页进来。正在走的那页又要回来，从眼下的样子接着。备好的页晚一帧再掀开：掀开要画一大片，这一帧先让东西动起来
  // 装在窗里进来的，只淡进来，不浮；有窗正往它身上收的，它就在下面，一直是实的
  #enter(P, delay, first) {
    const { E, manners: M } = this, seen = P.phase === 'leaving' && (P.leave || P.dim), way = first ? null : this.doors.way(P); P.phase = 'shown'; P.leave = P.dim = false; P.box.removeAttribute('data-k-past') // 和窗有关的，点下去那一刻已经排好了（door.js 的 #stack）
    const flies = Q => this.doors.faces.get(Q)?.flying, over = seen && !way ? [...this.pages.values()].filter(Q => Q !== P && Q.phase === 'leaving' && Q.z > P.z) : [] // 本来就露着、上面还有一扇窗盖着的：不提到上面，一提画面就整个换掉。让上面的自己淡掉；里面不是窗的那几页，等头两帧出去就不接点击了
    if (over.some(flies)) this.#after(() => this.#after(() => { for (const Q of over) if (P === this.at && Q.phase === 'leaving' && !flies(Q)) Q.box?.setAttribute('data-k-past', '') })); else if (!way) this.raise(P)
    const lift = () => { if (!P.sheet) return; if (P === this.at) P.sheet.removeAttribute('data-k-off'); this.doors.lifted(P) }; first || !P.sheet.hasAttribute('data-k-off') ? lift() : this.#after(lift); this.#pour(P, delay, way); this.#observe(P); if (first) return this.#set(P.el, { opacity: 1, y: 0 })
    if (!seen) this.#set(P.el, way === 'under' ? { opacity: 1, y: 0 } : { opacity: 0, y: way ? 0 : (this.back ? -1 : 1) * M.page }); E.batch(() => this.#to(P.el, { opacity: 1, y: 0 }, seen ? 0 : delay, {}, way === 'in' ? FADE : 1))
  }
  // 从这时起看着这一页里的内容。时间还早的，等头一帧出去再量。刚掀开的那两帧，屏幕外估的高矮正换成真的，不当成有东西挤进来
  #pour(P, delay, way) {
    const go = () => { if (P !== this.at || !P.body) return; const flow = this.#follow(P); flow.mute = true; const F = way === 'in' && this.doors.faces.get(P); if (F) flow.enter(P, this.doors.place(F), F.S); this.#after(() => this.#after(() => { flow.take(); flow.mute = false })) }; delay > 20 ? this.#after(go) : go()
  }
  // 换成看着这一页。刚离开的那一页还露着，里面也会有内容晚到，接着看，藏起来才放手（#hide）
  #follow(P) {
    const old = this.flow; if (old.P && old.P !== P) { if (old.P.phase === 'leaving') { old.held = old.mute = false; this.trail.add(old) } else old.stop(); this.flow = [...this.trail].find(f => f.P === P) ?? new Flow(this, old); this.trail.delete(this.flow) }
    this.flow.watch(P); return this.flow
  }
  get flows() { return [this.flow, ...this.trail] }
  #flowed() { let any = false; for (const f of this.flows) if (f.check()) any = true; return any }
  raise(P) { if (P.box) P.box.style.zIndex = P.z = ++this.z }
  // 一扇窗开完了，把下面盖住的页藏起来。几扇窗同时在路上时，落定的不一定是最上面那扇，压在它上面的页还看得见，不藏。一扇窗收完了，藏它自己那一页
  cover(P) { for (const Q of this.pages.values()) if (Q.leave && (Q.z ?? 0) < P.z && !this.doors.faces.get(Q)?.flying) this.#hide(Q) }
  gone(P) { if (P !== this.at && P.box) { this.#set(P.el, { opacity: 0 }); this.#hide(P) } }
  #observe(P) { this.ro.disconnect(); for (const T of this.things.values()) this.ro.observe(T.box); for (const n of P.body.children) this.ro.observe(n) }
  #wakeUp(T, on) { if (T.on === on) return; T.on = on; T.tray.toggleAttribute('data-k-off', !on); T.tray.inert = !on; if (on) { const w = T.box.querySelector(':scope>[data-k-wrap]'); if (w?.style.display === 'none') w.style.removeProperty('display') } T.wake?.(on) }

  // 看一眼：位子和瞄的时候比，挪了没有。飞着的改终点；坐着的从原来的地方滑过去
  look() {
    const P = this.at, t = this.now(); this.owed = false; if (!this.begun) return; this.#flowed(); this.#sync(P); let turn = [...this.things.values()].some(T => T.grown); if (this.doors.look()) turn = true; if (!P.laid || !P.body || P.phase !== 'shown') { if (turn) this.#turn(t); return } const places = this.#places(P), whole = !this.#waits(P)
    for (const T of this.things.values()) {
      const s = places.get(T.id), g = T.goal; if (T.page && !T.shell.isConnected) { turn ||= g.kind !== 'gone'; continue } if (s && T.tray.parentNode === s.node) { this.#refit(T, s, P); continue }
      if (s ? g.node !== s.node || !near(g.r, s) : g.kind === 'spot' || (whole && (g.kind === 'wait' || (g.kind === 'guess' && t - P.since > PATIENCE))) || (g.kind === 'none' && T.on && t - g.since > PATIENCE)) turn = true
    }
    if (turn) this.#turn(t); if (!this.beat) P.scrolled = false
  }
  #turn(t) { if (t - this.turned < PAUSE * this.E.rate) { this.owed = true; this.#wake() } else this.aim() } // 刚瞄过，欠着，下一次看的时候再瞄
  #refit(T, s, P) {
    T.seat = origin(s.node); const p = this.#fit(T, { x: 0, y: 0, w: s.w, h: s.h }), [x, y] = offset(s.node, P.body), rode = this.flow.covers(s.node), dx = rode ? 0 : T.off[0] - x, dy = rode ? 0 : T.off[1] - y; T.off = [x, y]; const g = T.pose, same = g && Math.abs(g.x - p.x) < .5 && Math.abs(g.y - p.y) < .5 && Math.abs(g.scale - p.scale) < 1e-3; T.pose = p
    if (this.jolt === true || this.jolt === T || P.scrolled) { if (!same) this.#set(T.el, p); return } if (same && Math.hypot(dx, dy) < 1) return // 窗口变了、自己变了、滚过：直接跟上，不滑
    if (Math.hypot(dx, dy) >= 1) this.#slide(T, dx, dy); this.E.batch(() => this.#to(T.el, p)); this.#wake()
  }
  // 坐进位子：停稳了坐；页滚起来了，没停稳也坐，剩下的路在位子里走完。页、面板还在淡进来的、页里的内容还在滑的时候不坐，坐了会跟着它一起淡、一起滑；有窗挡着那里的也不坐；这时候滚，就在上面跟着滚
  #clear(n) { const { E } = this, on = X => { const c = X.el.cell('opacity'); E.state(c); const t = E.time(c, E.now()); return [0, 40, 80, 120, 160].every(d => c.y(t + d) > CLEAR) }; return on(this.at) && !this.doors.sways(this.at) && [...this.panels].every(Q => !Q.box?.contains(n) || on(Q)) && !this.doors.shades(this.at, n) }
  // 页滚了：飞着的跟着挪一样多，不当成换了地方。滚动事件要等下一帧才来，每看一眼都先补上。
  // 里面的总高同时变了的不算滚：多半是上面长高了，浏览器把滚动补上同样多，眼前的内容没动，飞着的也不该跟着跳。一处长、一处同时缩，总高没变的，分不出来
  #sync(P) {
    this.doors.sync(P)
    for (const T of this.things.values()) {
      const g = T.goal, was = g.roll; if (!was || T.tray.parentNode !== this.air || !P.body?.contains(g.node)) continue
      const now = g.roll = rolled(g.node, P.body), dx = was.x - now.x, dy = was.y - now.y, [x, y] = offset(g.node, P.body); if ((!dx && !dy) || now.h !== was.h || Math.abs(x - g.off[0]) >= 1 || Math.abs(y - g.off[1]) >= 1) continue
      g.r = { ...g.r, x: g.r.x + dx, y: g.r.y + dy }; this.#slide(T, dx, dy)
    }
  }
  #sit(T) { const n = T.goal.node; if (n === T.shell) return this.#home(T); this.#board(T); this.#set(T.el, { ...T.pose, opacity: 1 }) }
  #board(T) { const n = T.goal.node; this.#move(T, n); T.off = offset(n, this.at.body); T.pose = this.#fit(T, { x: 0, y: 0, w: n.clientWidth, h: n.clientHeight }); this.E.batch(() => this.#to(T.el, T.pose)) }

  // ---- 有东西在动的时候，隔一会儿看一眼 ----
  // 不每帧看：每帧都跟主线程要一次，搭页把主线程占住时，合成线程会白等它一格，正飞着的就顿一下
  wake() { this.#wake() }
  #wake() { if (!this.beat && !this.shut) this.beat = setTimeout(this.#watch, PAUSE) }
  // 位子挪了、还欠着一次没瞄的，这一次谁也不坐：它们停在旧位子上，这时坐进去，一下就跳到新位子
  #watch = () => {
    this.beat = setTimeout(this.#watch, PAUSE); this.look(); if (this.owed) return; const t = this.now(); let busy = this.flow.tick(t); if (this.doors.tick(t)) busy = true
    for (const T of [...this.things.values()]) {
      if (!rested(T.el, t)) { busy = true; continue } T.answered = false; if (T.tray.parentNode !== this.air) { if (T.goal.node === T.shell) this.#home(T); continue }
      if (T.goal.kind === 'spot' && T.goal.node.isConnected) this.#clear(T.goal.node) && !this.flow.busy(T.goal.node) ? this.#sit(T) : busy = true; else if (T.goal.kind === 'gone' && T.on) T.page ? this.#home(T) : this.#wakeUp(T, false); else if (T.goal.kind === 'guess' || (T.goal.kind === 'wait' && this.at.laid) || (T.goal.kind === 'none' && T.on)) busy = true
    }
    for (const P of this.pages.values()) if (P.leave || P === this.at) { if (P.box && !rested(P.el, t)) busy = true; else if (P.leave) this.doors.busy ? busy = true : this.#hide(P) }
    for (const Q of this.panels) if (Q.box) { if (!rested(Q.el, t)) busy = true; else if (!Q.open && !Q.off) this.#shut(Q) }
    if (busy) return; this.#attend(); this.by = null; clearTimeout(this.beat); this.beat = 0; this.at.scrolled = false; this.at.vars = null; if (this.at.phase === 'shown' && this.at.body && !this.#waits(this.at)) this.#places(this.at, true); this.flow.take()
    // 都停了：看不见的页交给 React 停掉；还借着东西的那页不能停，东西还活着
    let dirty = false; for (const P of this.pages.values()) if (P !== this.at && P.live && !P.dim && !this.#lent(P)) { P.live = false; dirty = true } if (dirty) setTimeout(() => this.#paint()); this.#soon()
  }
  #hide(P) { P.leave = false; P.phase = 'asleep'; for (const f of this.trail) if (f.P === P) { f.stop(); this.trail.delete(f) } P.box.removeAttribute('data-k-past'); const on = document.activeElement; if (P.box.contains(on)) { P.focus = on; const old = this.at.focus; (old && this.at.body?.contains(old) ? old : this.at.body)?.focus({ preventScroll: true }) } P.sheet.setAttribute('data-k-off', ''); this.doors.hid(P) }

  // ---- 面板 ----
  // 开：进到排版里，从旁边浮进来。关：当场退出排版（别的马上合拢），自己钉在原处淡掉
  panel(open) { return { open, off: !open, from: 'bottom', el: this.E.element('panel ' + ++this.ids), box: null, wake: null } }
  #aside(Q) { const { panel: d, side: s } = this.manners; return { x: { left: -s, right: s }[Q.from] ?? 0, y: { top: -d, bottom: d }[Q.from] ?? 0 } } // 关着的时候偏在哪
  hold(Q, box) { if (box) { Q.box = box; box.toggleAttribute('data-k-off', Q.off); Q.el.attach(box, box.firstElementChild); this.#set(Q.el, { opacity: Q.open ? 1 : 0, ...(Q.open ? { x: 0, y: 0 } : this.#aside(Q)) }); this.panels.add(Q) } else { this.panels.delete(Q); Q.el.detach(); Q.box = null } }
  toggle(Q, open) {
    if (Q.open === open || !Q.box) return; Q.open = open; const b = Q.box, all = this.stood ??= (queueMicrotask(() => { this.stood = null }), new Map([...this.panels].filter(Q => !Q.off).map(({ box: b }) => [b, [b.offsetLeft, b.offsetTop, b.offsetWidth, b.offsetHeight]]))) // 同时关一块、开一块（页签）：先开的已经把后关的挤走了，所以头一块动手以前就把大家的位置都记下
    if (open) { if (Q.off) this.#set(Q.el, this.#aside(Q)); Q.off = false; b.removeAttribute('data-k-off'); for (const k of ['position', 'left', 'top', 'width', 'height', 'margin']) b.style.removeProperty(k); const w = b.querySelector(':scope>[data-k-leaf]>[data-k-wrap]'); if (w?.style.display === 'none') w.style.removeProperty('display') } // 关到一半又开的：换了地方的那一截，归流动管
    else { const [x, y, w, h] = all.get(b); put(b, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px', margin: '0', position: 'absolute' }) }
    b.inert = !open; this.E.batch(() => this.#to(Q.el, { opacity: open ? 1 : 0, ...(open ? { x: 0, y: 0 } : this.#aside(Q)) })); this.#wake(); this.#later()
  }
  #shut(Q) { Q.off = true; Q.box.setAttribute('data-k-off', ''); for (const k of ['position', 'left', 'top', 'width', 'height', 'margin']) Q.box.style.removeProperty(k); Q.wake?.(false) }
  // 想自己接规则的：拿到一样东西的一格，例如 stage.cell('disc', 'scale')。东西还没来报到也给，来了接上
  cell(id, name) { let e = this.things.get(id)?.el ?? this.early.get(id); if (!e) this.early.set(id, e = this.E.element('thing ' + ++this.ids)); return e.cell(name) }
}
