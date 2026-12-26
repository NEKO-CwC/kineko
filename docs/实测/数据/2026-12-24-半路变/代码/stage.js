// 台：走过哪几步、谁带路、每样东西在哪个阶段。不认识 React，只认节点、盒子、空位。
// 规矩见 ../../../技术架构.md，历史那部分照 ../../架构模型/台.mjs 写。
import { dot, pace, Spring, turn } from './motion.js';
import { copy, look, rest } from './measure.js';
import { calm, Win } from './window.js';
import { arm, note } from './press.js';

const QUIET = { kineko: 'quiet' }, newId = () => Math.random().toString(36).slice(2, 10), pathOf = href => new URL(href, location.href).pathname;
const HIDDEN = new Set(['ready', 'sleep']), hidden = s => HIDDEN.has(s.phase.v), seen = s => !hidden(s) && s.phase.v !== 'under', hush = r => { r.committed.catch(() => {}); r.finished.catch(() => {}); return r; };

// 挪盒子。两头都在台上就活着挪；有一头已经下台了，没有什么可保的，直接放过去
const shift = (to, el) => { if (el.isConnected && to.isConnected) { getComputedStyle(to).color; to.moveBefore(el, null); } else to.append(el); };
// 一个值，变了告诉订它的人
export class Cell { subs = new Set(); constructor(v) { this.v = v; } get = () => this.v; sub = f => { this.subs.add(f); return () => this.subs.delete(f); }; set(v) { if (this.v !== v) { this.v = v; for (const f of [...this.subs]) f(); } } }

export const page = (path, rest) => {
  let pattern; const names = [...path.matchAll(/:(\w+)/g)].map(m => m[1]);
  return { path, ...rest, get pattern() { return pattern ??= new URLPattern({ pathname: path === '*' ? '*' : base.v + path }); }, url: (p = {}) => base.v + path.replace(/:(\w+)/g, (_, k) => encodeURIComponent(p[k])), pick: p => Object.fromEntries(names.map(k => [k, String(p[k])])) };
};
export const base = { v: '' };
// 上一级。写页就行；要带参数的写成函数，交回 [页, 参数]
const upOf = (p, params) => { const u = typeof p.up === 'function' ? p.up(params ?? {}) : p.up; return u ? (Array.isArray(u) ? { page: u[0], params: u[1] } : { page: u, params }) : null; };

export class Stage {
  constructor() { Object.assign(this, { scenes: new Map(), doors: new Set(), pages: [], plan: { list: [], i: 0 }, open: [], top: null, keep: 3, order: 0, alias: new Map(), pending: 0, chain: Promise.resolve(), root: null, anchor: null, parent: null, flush: f => f(), render: () => {}, X: new Spring(), Y: new Spring(), Z: new Spring(), flying: [] }); }

  // ---------- 一、哪几步。历史由浏览器记，我们只在每一条上写编号、谁带的路、从哪扇门来 ----------
  idOf(e) { return this.alias.get(e.key) ?? e.getState()?.k?.id ?? null; }
  read() { return { list: navigation.entries().map(e => ({ ...e.getState()?.k, id: this.idOf(e), href: e.url })), i: navigation.currentEntry.index }; }
  find(href) { for (const p of this.pages) { const m = p.pattern.exec(href); if (m) return { page: p, params: Object.fromEntries(Object.entries(m.pathname.groups).filter(([k]) => !/^\d+$/.test(k)).map(([k, v]) => [k, decodeURIComponent(v)])) }; } }
  boot(pages) {
    this.pages = pages; if (this.top) return this.snap();
    const e = navigation.currentEntry, had = e.getState() ?? {}; if (!had.k) navigation.updateCurrentEntry({ state: { ...had, k: { id: newId(), lead: 'anchor' } } });
    this.plan = this.read(); this.top = this.make(this.plan.list[this.plan.i]); this.open = this.plan.list.slice(0, this.plan.i + 1).map(x => x.id); return this.snap();
  }
  hear = e => {
    if (!e.canIntercept || e.hashChange || e.downloadRequest !== null || e.formData || e.navigationType === 'reload') return;
    const ours = { focusReset: 'manual', scroll: 'manual' }; if (e.info === QUIET) return e.intercept(ours);
    if (!this.find(e.destination.url)) return; const url = e.destination.url, traverse = e.navigationType === 'traverse';
    if (traverse) return e.intercept({ ...ours, handler: async () => { if (!this.pending) this.sync(); if (e.hasUAVisualTransition) this.finish(); } });      // 浏览器自己的前进后退：落定了照着重算
    const src = e.sourceElement, el = src?.closest?.('[data-k-door]'), door = el && src.classList.contains('k-hit') ? [...this.doors].find(d => d.el === el) : null, top = this.top;
    // 只换问号后面的，还是这一页，台上不动
    if (pathOf(url) === pathOf(top.href) && (!door || door.scene === top)) return e.intercept({ ...ours, handler: async () => { navigation.updateCurrentEntry({ state: { k: { id: top.id, lead: top.lead, door: top.key, from: top.from } } }); top.href = url; this.plan = this.read(); this.emit(); } });
    e.preventDefault(); this.enter({ href: url, lead: door ? door.lead : e.info?.lead ?? 'none', door, replace: e.navigationType === 'replace' });
  };
  // 往里走一步。新的一步接在点的那一页后面，那一页后面原来有的都剪掉：误点了马上改点别的，误点的不会留下
  enter({ href, lead, door = null, replace = false }) {
    const here = door?.scene ?? this.top, { list, i } = this.plan; let j = list.slice(0, i + 1).findLastIndex(x => x.id === here.id); if (j < 0) j = i;
    const ready = door?.ready?.href === href ? door.ready : null, step = { id: ready?.id ?? newId(), href, lead, door: door ? this.keyOf(door) : null, from: replace ? list[j - 1]?.id ?? null : here.id }; if (ready) door.ready = null;
    this.byKey = !!door && document.activeElement === door.el.querySelector(':scope>.k-hit') && document.activeElement.matches(':focus-visible'); note(this, door); this.write(step, j < i ? here.id : null, replace); this.plan = { list: [...list.slice(0, replace ? j : j + 1), step], i: replace ? j : j + 1 }; this.apply({ door });
  }
  // 台上马上动，历史排着队记：往回退一步浏览器要一二十毫秒才落定，这期间直接往前走，晚到的那次后退会赢
  write({ id, href, ...k }, after, replace) {
    const go = () => hush(navigation.navigate(href, { history: replace ? 'replace' : 'push', info: QUIET, state: { k: { id, ...k } } })); if (!after && !this.pending) return void go();
    this.pending++; this.chain = this.chain.then(async () => { const e = after && navigation.entries().findLast(e => this.idOf(e) === after); if (e && e.key !== navigation.currentEntry.key) await hush(navigation.traverseTo(e.key, { info: QUIET })).finished; await go().finished; }).catch(() => {}).finally(() => { if (!--this.pending) this.sync(); });
  }
  sync() { const p = this.read(), sig = q => q.list.map(x => x.id).join() + q.i, same = sig(p) === sig(this.plan); this.plan = p; if (!same) this.apply(); }
  // 应用里的返回。直接打开的一页没有来路，就去它的上一级，顶掉现在这一步
  back() {
    const { list, i } = this.plan, me = this.top; if (i > 0 && me.from && list[i - 1].id) return void hush(navigation.back()); const up = upOf(me.page, me.params); if (!up) return;
    const ready = this.parent; this.parent = null; const step = { id: ready?.id ?? newId(), href: new URL(up.page.url(up.params), location.href).href, lead: 'none', door: null, from: null };
    me.from = step.id; me.adopt = true; me.key = pathOf(me.href) + '#0'; this.write(step, null, true); this.plan = { list: [...list.slice(0, i), step, ...list.slice(i + 1)], i }; this.apply({ under: true });
  }

  // ---------- 二、台上有谁 ----------
  make(step, phase = 'show') {
    const hit = this.find(step.href); if (!hit) throw new Error(`没有哪一页认得 ${step.href}`);
    const s = { id: step.id, href: step.href, ...hit, lead: step.lead ?? 'none', key: step.door ?? null, from: step.from ?? null, door: null, want: phase !== 'ready', phase: new Cell(phase), order: ++this.order, landing: null, expect: false, spot: null, at: null, z: 0 };
    s.win = new Win(s, this); this.scenes.set(s.id, s); return s;
  }
  snap() { return [...this.scenes.values()].map(s => ({ id: s.id, s, href: s.href, mode: hidden(s) ? 'hidden' : 'visible' })); }
  emit(now = true) { const l = this.snap(), sig = l.map(x => x.id + x.mode + x.href).join(); if (sig !== this.sig) { this.sig = sig; this.render(l, now); } }
  to(s, phase) { if (s.phase.v !== phase) { s.phase.set(phase); if (s.win.el) { s.win.el.dataset.phase = phase; } } this.fence(s); }
  fence(s) { const v = !s.want || s.phase.v === 'under'; if (s.win.el && s.win.el.inert !== v) s.win.el.inert = v; }      // 正在收的、垫着的整个隔开：鼠标、键盘、读屏都碰不到
  // 滚到哪，跟着那一步的编号记在这个标签页里，刷新也还在
  keepScroll(s) { if (s.win.page && s.phase.v !== 'ready') try { sessionStorage['kineko:' + s.id] = Math.round(s.win.page.scrollTop); } catch {} }
  toScroll(s) { try { const v = +(sessionStorage['kineko:' + s.id] ?? 0); if (v) s.win.page.scrollTop = v; } catch {} }
  drop(s) { for (const a of s.mine ?? []) a.cancel(); s.mine = null; this.keepScroll(s); s.win.clear(); s.win.el && s.win.parked(); if (s.door?.lent === s) this.give(s); this.scenes.delete(s.id); for (const d of [...this.doors]) if (d.scene === s) this.dropDoor(d); }      // 睡着的页面被拆时 React 不会再来收场，门由这里一起清掉

  // 门。组件一直住在自己那一页的外壳里，引擎只挪壳里的盒子
  addDoor(d, o) {
    if (d.url && d.url !== o.url && d.ready) { this.scenes.delete(d.ready.id); d.ready = null; } Object.assign(d, o); this.doors.add(d); this.eye?.observe(d.el);
    return () => queueMicrotask(() => { if (!d.shell.isConnected) this.dropDoor(d); });      // 页面睡着时 React 也会来收一次场，外壳还在就不算
  }
  dropDoor(d) {
    this.doors.delete(d); this.eye?.unobserve(d.el); if (d.ready) { this.scenes.delete(d.ready.id); d.ready = null; }
    const s = d.lent; if (s) { d.lent = s.door = null; s.landing?.guest.set(false); d.box.remove(); }      // 开着的时候这一条没了：整页里自己那份马上顶上
  }
  doorsOf(s) { return [...this.doors].filter(d => d.scene === s && d.shell.isConnected).sort((a, b) => (a.el.compareDocumentPosition(b.el) & 4 ? -1 : 1)); }
  keyOf(d) { return pathOf(d.url) + '#' + this.doorsOf(d.scene).filter(x => x.url === d.url).indexOf(d); }
  doorFor(s) { if (s.door?.shell.isConnected) return s.door; const host = this.scenes.get(s.from), k = s.key?.lastIndexOf('#'); return host && k > 0 ? this.doorsOf(host).filter(d => pathOf(d.url) === s.key.slice(0, k))[+s.key.slice(k + 1)] ?? null : null; }
  // 借出去：盒子挪进整页的落点，原地留一份样子
  lend(d, s) {
    s.door = d; const slot = s.landing?.slot; if (!slot || d.lent === s) return; if (d.lent) this.give(d.lent); d.lent = s; s.landing.double?.remove(); s.landing.double = null;
    d.double = copy(d.box); d.shell.append(d.double); shift(slot, d.box); d.box.dataset.state = 'open'; this.flush(() => { d.open.set(true); s.landing.guest.set(true); });
  }
  // 落点里该有谁：卡片还在，就是活的那张；不在了，就是这一页自己那份。落点来晚了、半路换了一个、隔着几步跳回来，都走这里
  fill(s) {
    const l = s.landing, d = s.want ? this.doorFor(s) : null; if (!l?.guest.v || !l.slot.isConnected || (!s.want && l.double)) return; if (d?.lent === s) { if (d.box.parentNode !== l.slot) shift(l.slot, d.box); return; }
    if (!d) { l.double?.remove(); l.double = null; return l.guest.set(false); } if (hidden(d.scene)) { this.to(d.scene, 'under'); this.emit(); } this.lend(d, s); return true;
  }
  land(s, l) { s.landing = l; queueMicrotask(() => { if (s.landing === l && this.fill(s) && !s.win.moving) this.tidy(); }); }
  // 页面睡着的时候，React 在里面拆东西不会来收场。露面的时候对一遍账，已经没了的划掉
  sweep(s) { for (const d of [...this.doors]) if (!d.shell.isConnected) this.dropDoor(d); if (s.spot && !s.spot.el.isConnected) s.spot = s.at = null; if (s.landing && !s.landing.slot.isConnected) s.landing = null; }
  // 空位来晚了、换了地方：重新量，圆盘过来
  spotted(s) { if (!s.win.whole) return; s.at = null; this.place(s); queueMicrotask(() => { if (s === this.top) this.seat(); }); }
  // 正在收的，盯着它要收进去的那张卡片：挪了就跟过去，换了一张新的就认新的，没了就地淡掉
  aim(s) {
    const w = s.win; if (s.want || w.kind !== 'card' || w.fading || !w.chase || !w.moving) return; const d = this.doorFor(s); if (!d) return w.drown(); if (d.el !== w.door) { delete w.door.dataset.still; s.door = d; w.door = d.el; d.el.dataset.still = ''; }
    const r = rest(d.el), o = w.from.r; if (Math.abs(r.width - o.width) < 1 && Math.abs(r.height - o.height) < 1) return w.chase(r); w.clear(); w.door = d.el; w.start(0, look(d.el, true));
  }
  give(s) {
    const d = s.door; if (d?.lent !== s) return; const l = s.landing; if (l?.slot.isConnected) l.slot.append(l.double = copy(d.box)); shift(d.shell, d.box); d.double?.remove(); d.double = null; d.lent = null; d.box.dataset.state = 'closed'; this.flush(() => d.open.set(false));
  }

  // ---------- 三、唯一的"重新算该去哪"。点了、退了、历史变了，都只走这里 ----------
  apply({ door = null, under = false } = {}) {
    const { list, i } = this.plan, step = list[i], open = list.slice(0, i + 1).map(x => x.id), back = under || this.open.slice(0, -1).includes(step.id), was = this.top; this.open = open;
    let s = this.scenes.get(step.id); const fresh = !s; if (!s) s = this.make(step); else if (s.phase.v === 'ready') Object.assign(s, { lead: step.lead, key: step.door, from: step.from, order: ++this.order }); if (s === was && s.want) return this.emit();
    const leaving = [...this.scenes.values()].filter(x => x !== s && x.want && x.phase.v !== 'ready' && !open.includes(x.id)); for (const x of leaving) x.want = false; const going = leaving.filter(seen); s.want = true; this.top = s;
    // 量旧的：挪动之前它长什么样
    if (door) s.door = door; const d = s.lead === 'card' ? this.doorFor(s) : null, card = !back && d && seen(d.scene) ? d : null, S = card && look(card.el); if (back && d && fresh) s.expect = true; if (card) s.expect = true;
    // 同一张卡片正收到一半又被点了：新的一页从它眼下的地方接着长
    const heir = card && [...this.scenes.values()].find(x => x !== s && x.door === card && !x.want && x.win.moving && x.win.ins); if (heir) { s.took = heir.win.p.at(performance.now()); Object.assign(s.win, { p: heir.win.p, ins: heir.win.ins }); this.drop(heir); } else if (!back && !s.win.moving) { s.win.p = new Spring(0); s.win.ins = null; }
    if (back && !s.win.moving) s.win.p = new Spring(1);
    // 换阶段，让 React 把该露面的摆好；再挪盒子
    this.to(s, 'show'); for (const x of going) this.to(x, 'show'); this.emit(); this.sweep(s); this.stack(); for (const x of this.scenes.values()) this.fence(x); if (fresh) this.toScroll(s);
    // 藏着的页面还拿着别人的卡片，那张卡片所在的一页要上台了：先还回去，不然台上是个点不动的替身
    for (const x of this.scenes.values()) if (x !== s && !x.want && !going.includes(x) && x.door?.lent === x && x.door.scene.want) this.give(x); if (!card) this.fill(s); s.win.whole && this.place(s);
    const go = going.map(x => this.leave(x)); if (!back) go.push(this.come(s, card, S)); else if (s.win.q.to || s.win.shifting) go.push(() => s.win.push(0)); for (const f of go) f?.(); this.seat(); if (!go.length) this.tidy();
  }
  // 这一趟自己的快慢：入口上写的盖过页上写的。来和回同一个数
  tune(s, host, d) { const v = s.rate ??= d?.motion?.speed ?? s.page.motion?.speed ?? 1; for (const sp of [s.win.p, host?.win.q, this.X, this.Y, this.Z]) if (sp) sp.rate = v; }
  // 来。卡片带：从那张卡片长出来；圆盘带：旧的先退场，新的从圆盘那边展开；没人带：整页一起换
  come(s, d, S) {
    const w = s.win, from = this.scenes.get(s.from), host = from && seen(from) && from !== s ? from : null; this.tune(s, host, d ?? s.door); s.led = 'card'; if (d && S) { w.clear(); w.door = d.el; this.lend(d, s); return () => (calm() ? w.arrive('none', 1) : w.start(1, S)); }
    const lead = s.lead === 'anchor' && this.anchor && s.page.enter !== 'none' ? 'anchor' : 'none', dir = host ? this.way(host, s) : 0, old = this.anchorAt(); s.led = lead; w.clear();
    const own = typeof s.page.enter === 'function', arrive = () => { w.el.classList.remove('k-wait'); this.place(s); w.arrive(own ? 'none' : lead, 1, { dir: own ? 0 : dir, origin: s.at ?? this.middle() }); if (s.page.enter === 'none') { this.halt(s); if (host?.win.shifting) host.win.parked(); this.tidy(); } if (own) try { s.mine = [s.page.enter(w.page, { lead, from: host?.page.path ?? null })].flat().filter(a => a instanceof Animation); } catch (e) { reportError(e); s.mine = null; } }; if (lead === 'anchor') host?.win.push(1, lead, { origin: old });
    if (w.whole) return () => { if (lead === 'none') host?.win.push(1, lead, { dir }); arrive(); }; w.el.classList.add('k-wait'); s.wait = () => { if (lead === 'none') host?.win.push(1, lead, { dir }); arrive(); }; return null;      // 内容还没到：圆盘带路的，圆盘在原地跳着等；没人带的，旧的一页先留着
  }
  // 走。谁带来的还由谁带回去；那张卡片不在了，就算没人带
  leave(x) {
    // 去上一级：没有来路，就看上一级里通向我的那扇门是谁带路，照它的走；一扇都没有，就算没人带
    if (x.adopt) { x.adopt = false; const d = this.doorFor(x), host = this.scenes.get(x.from); x.lead = d?.lead ?? 'none'; x.led = x.lead === 'anchor' && this.anchor ? 'anchor' : 'none'; if (x.lead !== 'card' && host) { host.win.q = new Spring(1); host.win.pushed = { kind: x.led, dir: 1, origin: this.anchorAt() }; } }
    const w = x.win, d = x.lead === 'card' ? this.doorFor(x) : null; x.wait = null; this.tune(x, this.scenes.get(x.from), d); for (const a of x.mine ?? []) try { a.reverse(); } catch {} if (d && d.scene.want && seen(d.scene)) { const r = d.el.getBoundingClientRect(), v = this.root.getBoundingClientRect(); if (r.bottom < v.top + 8 || r.top > v.bottom - 8) d.el.scrollIntoView({ block: 'center', behavior: 'instant' }); x.door = d; if (x.keyed) this.returned = d; this.give(x); w.clear(); w.door = d.el; const T = look(d.el, true); return () => (calm() ? w.arrive('none', 0) : w.start(0, T)); }
    if ((d && !d.scene.want && d.scene.win.moving) || (w.moving && w.kind === 'card')) return () => w.drown(); w.clear(); return () => w.arrive(x.led === 'anchor' ? 'anchor' : 'none', 0, { dir: x.led === 'none' ? w.dir : 1, origin: w.origin ?? x.at ?? this.middle() });
  }
  // 往里 1、往外 -1、平级 0，照 up 算
  way(a, b) { const ups = s => { const l = []; for (let q = upOf(s.page, s.params); q && !l.includes(q.page); q = upOf(q.page, q.params)) l.push(q.page); return l; }; return ups(b).includes(a.page) ? 1 : ups(a).includes(b.page) ? -1 : 0; }
  // 谁压着谁：开着的压在前一步上面，正在收的压在它来的那一页上面。每次现算，不存
  stack() {
    const l = [...this.scenes.values()], prev = s => { const k = this.open.lastIndexOf(s.id); return k > 0 ? this.open[k - 1] : null; }, up = new Map(l.map(s => [s, s.want ? prev(s) : s.from])); let z = 0;
    const lay = s => { s.z = ++z; if (s.win.el) s.win.el.style.zIndex = z; for (const k of l.filter(k => up.get(k) === s.id && k !== s).sort((a, b) => a.order - b.order)) if (!k.laid) { k.laid = true; lay(k); } }; for (const s of l) s.laid = false; for (const s of l.filter(s => !up.get(s) || !this.scenes.has(up.get(s))).sort((a, b) => a.order - b.order)) if (!s.laid) { s.laid = true; lay(s); }
  }
  // 要收回去的那扇窗，里面还有别的窗正往里收：那张卡片已经跟着走了，对不上，很快淡掉
  sink(w) { for (const x of this.scenes.values()) if (x.win !== w && !x.want && x.win.moving && x.win.kind === 'card' && w.page.contains(x.win.door)) x.win.drown(); }

  // ---------- 四、停稳以后：谁睡、谁拆、谁先备好 ----------
  // 停掉一扇窗，只有这一个出口。该收走的先下台、再撤动画：反过来的话，没了动画它会露出原本铺满整页的样子
  halt(s) { if (!s.want) this.to(s, 'sleep'); s.win.done(); }
  finish() { for (const s of [...this.scenes.values()]) { if (!s.win.el || s.phase.v === 'ready') continue; this.halt(s); if (s.win.shifting) s.win.parked(); } this.tidy(); this.seat(true); }
  settled(w, away) { if (away) w.parked(); else this.halt(w.scene); this.tidy(); }
  // 内容到了。卡片带路、窗已经开着的：落点这才有，先把卡片放进去，再从眼下重新排一遍路
  filled(s) {
    if (s.win.bare && !s.win.whole) { s.win.whole = true; return queueMicrotask(() => s.win.filled()); }
    const first = !s.win.whole; s.win.filled(); if (first && s.wait) { const f = s.wait; s.wait = null; f(); } if (first && s === this.top) this.seat(); }
  tidy() {
    const l = [...this.scenes.values()].filter(s => s.phase.v !== 'ready'), on = new Set(), { list, i } = this.plan, far = s => Math.min(...list.map((x, j) => (x.id === s.id ? Math.abs(j - i) : 1e6)));
    for (const s of l.toSorted((a, b) => b.z - a.z)) { if (!s.want && !s.win.moving) continue; on.add(s); if (s.want && !s.win.moving && !s.win.q.to && !s.wait) break; }
    for (const s of l) this.to(s, on.has(s) ? (s.win.moving || s.win.shifting ? 'show' : 'rest') : this.top.door?.lent === this.top && this.top.door.scene === s ? 'under' : 'sleep');
    const still = ![...on].some(s => s.phase.v === 'show'); if (still) this.focus(); if (still) { const rest = l.filter(s => !on.has(s) && s.phase.v !== 'under').sort((a, b) => far(a) - far(b)), room = Math.max(0, this.keep - (l.length - rest.length)); for (const s of rest.filter((s, k) => far(s) === 1e6 || k >= room)) this.drop(s); }
    this.emit(false); if (still) this.idle();
  }
  focus() {
    const at = document.activeElement, top = this.top, page = top.win.page, lost = !at || at === document.body || (at.closest?.('.k-win') && !top.win.el.contains(at)); if (this.byKey) { this.byKey = false; top.keyed = true; page.tabIndex = -1; page.style.outline = 'none'; page.focus({ preventScroll: true }); } else if (this.returned) { const d = this.returned; this.returned = null; if (lost) d.el.querySelector(':scope>.k-hit')?.focus({ preventScroll: true, focusVisible: true }); }
  }
  // 闲下来：露着的卡片，把它的整页搭好藏着；直接打开的一页，把上一级在背后搭好
  idle() {
    clearTimeout(this.later); this.later = setTimeout(() => {
      const top = this.top, { list, i } = this.plan; if (top.win.moving) return; for (const d of this.doors) if (d.ready && (d.scene !== top || !d.near)) { this.scenes.delete(d.ready.id); d.ready = null; } let n = [...this.doors].filter(d => d.ready).length;
      for (const d of this.doorsOf(top)) if (d.lead === 'card' && d.near && d.prepare && !d.ready && n < 6) { n++; d.ready = this.make({ id: newId(), href: d.url, lead: 'card' }, 'ready'); d.ready.expect = true; }
      if (this.parent && list[i].id !== this.parent.owner) { this.scenes.delete(this.parent.id); this.parent = null; } const up = upOf(top.page, top.params); if (!this.parent && up && !(i > 0 && top.from && list[i - 1].id)) { this.parent = this.make({ id: newId(), href: new URL(up.page.url(up.params), location.href).href }, 'ready'); this.parent.owner = top.id; }
      this.emit(false);
    }, 500);
  }

  // ---------- 五、圆盘 ----------
  middle() { const r = this.root.getBoundingClientRect(); return [r.width / 2, r.height / 2]; }
  anchorAt() { const t = performance.now(); return this.anchor?.set ? [this.X.at(t), this.Y.at(t)] : this.middle(); }
  // 空位在这一页的哪。只在这一页没在动的时候量
  place(s) { if (s.at || !s.spot) return; const o = s.win.page.getBoundingClientRect(), r = s.spot.el.getBoundingClientRect(); s.at = [r.left - o.left + r.width / 2, r.top - o.top + r.height / 2, r.width]; }
  // 去当前这一页给的空位；没给就缩没；这一页内容还没到，先不动
  seat(jump) {
    const a = this.anchor, s = this.top; if (!a || !s.win.el || (!s.win.whole && a.set)) return; if (!s.win.moving && !s.win.shifting) this.place(s); if (!s.win.whole) return;
    const { X, Y, Z } = this, t = performance.now(), all = [X, Y, Z], w = a.inner.offsetWidth || 1, at = s.spot && s.at, st = this.root.getBoundingClientRect(), snap = (sp, v) => Object.assign(sp, { x0: v, to: v, v0: 0 });
    if (!a.set) { const [mx, my] = this.middle(); snap(X, mx); snap(Y, my); snap(Z, 0); a.set = true; this.write3(mx, my, 0); } const goal = at ? [dot(at[0]), dot(at[1]), at[2] / w] : [X.to, Y.to, 0]; if (at && !Z.to && Z.at(t) < .01 && s.led !== undefined && !a.fresh) { snap(X, goal[0]); snap(Y, goal[1]); } a.fresh = false;
    const rest = () => { this.waitTurn?.(); this.waitTurn = null; for (const f of this.flying) f.cancel(); this.flying = []; this.write3(...goal); }; clearTimeout(this.landing); if (jump || calm()) { all.forEach((sp, i) => snap(sp, goal[i])); return rest(); }
    if (all.every((sp, i) => Math.abs(sp.speed(t)) < 1e-3 && Math.abs(sp.at(t) - goal[i]) < 1e-3)) return rest(); this.waitTurn?.(); const size = Math.max(st.width, st.height, 1), old = this.flying;
    turn(all, goal, () => { const D = Math.max(X.land(.3), Y.land(.3), Z.land(.3 / w)); return [[[a.el, [{ translate: '0px 0px' }, { translate: `${size}px 0px` }], D, X.curve(D, size)], [a.el, [{ transform: 'translateY(0px)' }, { transform: `translateY(${size}px)` }], D, Y.curve(D, size)], [a.mid, [{ scale: 0 }, { scale: 1 }], D, Z.curve(D)]], D]; }, (anims, q) => { this.waitTurn = q; if (!q) { old.forEach(f => f.cancel()); this.flying = anims; } }, (at, D) => { this.landing = setTimeout(rest, at + D + 24 - performance.now()); });
  }
  write3(x, y, z) { const a = this.anchor; a.el.style.translate = `${x}px 0px`; a.el.style.transform = `translateY(${y}px)`; a.mid.style.scale = z; a.el.style.visibility = 'visible'; }

  // ---------- 六、上台、下台 ----------
  start(root, { flush, render }) {
    Object.assign(this, { root, flush, render }); this.sig = this.snap().map(x => x.id + x.mode + x.href).join(); navigation.addEventListener('navigate', this.hear); const off = arm(this);
    this.eye = new IntersectionObserver(l => { for (const e of l) { const d = [...this.doors].find(d => d.el === e.target); if (d) d.near = e.isIntersecting; } if (!this.top.win.moving) this.idle(); }); for (const d of this.doors) this.eye.observe(d.el);
    const size = new ResizeObserver(() => { if (!this.sized) return void (this.sized = true); for (const s of this.scenes.values()) s.at = null; this.finish(); }); size.observe(root); const again = e => { if (e.persisted) this.finish(); }, follow = () => { for (const s of this.scenes.values()) this.aim(s); }; root.addEventListener('scroll', follow, { capture: true, passive: true }); root.addEventListener('load', follow, true); addEventListener('pageshow', again); const bye = () => { for (const s of this.scenes.values()) this.keepScroll(s); }; addEventListener('pagehide', bye);
    // 头一回：从外面进来，圆盘先出来，内容跟着它展开
    const s = this.top; this.stack(); if (!this.begun) { this.begun = true; this.toScroll(s); if (this.anchor) this.anchor.fresh = true; s.win.p = new Spring(0); const f = this.come(s, null, null); f?.(); this.seat(); } else this.finish();      // 严格模式会把上台下台多演一遍，第二遍直接站好
    return () => { navigation.removeEventListener('navigate', this.hear); off(); this.eye.disconnect(); size.disconnect(); removeEventListener('pageshow', again); root.removeEventListener('scroll', follow, true); root.removeEventListener('load', follow, true); removeEventListener('pagehide', bye); this.sized = false; clearTimeout(this.later); };
  }
}
export const speed = v => { pace.slow = 1 / v; };
