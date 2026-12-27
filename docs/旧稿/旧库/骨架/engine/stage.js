// 页面栈、入口和生命周期。不导入 React，只操作 DOM 节点；注释里提到的 React 行为，是适配层渲染时机带来的约束。
// 规则见 docs/技术架构.md，历史记录的模型测试见 docs/实测/架构模型/台.mjs
import { after, brink, dot, pace, Spring, turn } from './motion.js';
import { copy, look, rest } from './measure.js';
import { calm, Win } from './window.js';
import { hang, rails, rolled } from './space.js';
import { arm, note } from './press.js';

const QUIET = { kineko: 'quiet' }, newId = () => Math.random().toString(36).slice(2, 10), pathOf = href => new URL(href, location.href).pathname;
const HIDDEN = new Set(['ready', 'sleep']), hidden = s => HIDDEN.has(s.phase.v), seen = s => !hidden(s) && s.phase.v !== 'under', hush = r => { r.committed.catch(() => {}); r.finished.catch(() => {}); return r; };

// 移动节点。两端都在文档中时用 moveBefore，保留焦点、播放进度和 iframe；否则直接插入
const shift = (to, el) => { if (el.isConnected && to.isConnected) { getComputedStyle(to).color; to.moveBefore(el, null); } else to.append(el); };
// 可订阅的值
export class Cell { subs = new Set(); constructor(v) { this.v = v; } get = () => this.v; sub = f => { this.subs.add(f); return () => this.subs.delete(f); }; set(v) { if (this.v !== v) { this.v = v; for (const f of [...this.subs]) f(); } } }

export const page = (path, rest) => {
  let pattern; const names = [...path.matchAll(/:(\w+)/g)].map(m => m[1]);
  return { path, ...rest, get pattern() { return pattern ??= new URLPattern({ pathname: path === '*' ? '*' : base.v + path }); }, url: (p = {}) => base.v + path.replace(/:(\w+)/g, (_, k) => encodeURIComponent(p[k])), pick: p => Object.fromEntries(names.map(k => [k, String(p[k])])) };
};
export const base = { v: '' };
// 取上一级，统一成 { page, params }
const upOf = (p, params) => { const u = typeof p.up === 'function' ? p.up(params ?? {}) : p.up; return u ? (Array.isArray(u) ? { page: u[0], params: u[1] } : { page: u, params }) : null; };

export class Stage {
  constructor() { Object.assign(this, { scenes: new Map(), doors: new Set(), pages: [], plan: { list: [], i: 0 }, open: [], top: null, keep: 3, order: 0, alias: new Map(), pending: 0, chain: Promise.resolve(), root: null, anchor: null, parent: null, flush: f => f(), render: () => {}, X: new Spring(), Y: new Spring(), Z: new Spring(), flying: [], here: new Cell(null), mood: new Cell('show') }); }

  // ---------- 一、历史。浏览器记录历史，每条记录的 state 里存步骤编号、lead 和来源入口 ----------
  idOf(e) { return this.alias.get(e.key) ?? e.getState()?.k?.id ?? null; }
  read() { return { list: navigation.entries().map(e => ({ ...e.getState()?.k, id: this.idOf(e), href: e.url })), i: navigation.currentEntry.index }; }
  find(href) { for (const p of this.pages) { const m = p.pattern.exec(href); if (m) return { page: p, params: Object.fromEntries(Object.entries(m.pathname.groups).filter(([k]) => !/^\d+$/.test(k)).map(([k, v]) => [k, decodeURIComponent(v)])) }; } }
  // 当前页，供 useCurrentPage 和页面之外的 usePhase 读取
  tell() { const { page, params } = this.top; this.here.set({ page, params }); this.mood.set(this.top.phase.v); }
  boot(pages) {
    this.pages = pages; if (this.top) return this.snap();
    const e = navigation.currentEntry, had = e.getState() ?? {}; if (!had.k) navigation.updateCurrentEntry({ state: { ...had, k: { id: newId(), lead: 'anchor' } } });
    this.plan = this.read(); this.top = this.make(this.plan.list[this.plan.i]); this.tell(); this.open = this.plan.list.slice(0, this.plan.i + 1).map(x => x.id); return this.snap();
  }
  hear = e => {
    if (!e.canIntercept || e.hashChange || e.downloadRequest !== null || e.formData || e.navigationType === 'reload') return;
    const ours = { focusReset: 'manual', scroll: 'manual' }; if (e.info === QUIET) return e.intercept(ours);
    if (!this.find(e.destination.url)) return; const url = e.destination.url, traverse = e.navigationType === 'traverse';
    if (traverse) return e.intercept({ ...ours, handler: async () => { if (!this.pending) this.sync(); if (e.hasUAVisualTransition) this.finish(); } });      // 浏览器的前进后退：落定后按历史重算
    const src = e.sourceElement, el = src?.closest?.('[data-k-door]'), door = el && src.classList.contains('k-hit') ? [...this.doors].find(d => d.el === el) : null, top = this.top;
    // 只改了查询参数，仍是同一页
    if (pathOf(url) === pathOf(top.href) && (!door?.scene || door.scene === top)) return e.intercept({ ...ours, handler: async () => { navigation.updateCurrentEntry({ state: { k: { id: top.id, lead: top.lead, door: top.key, from: top.from } } }); top.href = url; this.plan = this.read(); this.emit(); } });
    e.preventDefault(); this.enter({ href: url, lead: door ? door.lead : e.info?.lead ?? 'none', door, replace: e.navigationType === 'replace' });
  };
  // 前进一步。新步骤接在被点入口所在的页之后，那一页后面的步骤全部移除，所以误点后立刻改点，误点的页不会留在历史里
  enter({ href, lead, door = null, replace = false }) {
    const here = door?.scene ?? this.top, { list, i } = this.plan; let j = list.slice(0, i + 1).findLastIndex(x => x.id === here.id); if (j < 0) j = i;
    const ready = door?.ready?.href === href ? door.ready : null, step = { id: ready?.id ?? newId(), href, lead, door: door ? this.keyOf(door) : null, from: replace ? list[j - 1]?.id ?? null : here.id }; if (ready) door.ready = null;
    this.byKey = !!door && document.activeElement === door.el.querySelector(':scope>.k-hit') && document.activeElement.matches(':focus-visible'); note(this, door); this.write(step, j < i ? here.id : null, replace); this.plan = { list: [...list.slice(0, replace ? j : j + 1), step], i: replace ? j : j + 1 }; this.apply({ door });
  }
  // 画面立即更新，历史排队写入。后退一步要十几毫秒才落定，期间直接 push 会被随后完成的后退覆盖
  write({ id, href, ...k }, after, replace) {
    const go = () => hush(navigation.navigate(href, { history: replace ? 'replace' : 'push', info: QUIET, state: { k: { id, ...k } } })); if (!after && !this.pending) return void go();
    this.pending++; this.chain = this.chain.then(async () => { const e = after && navigation.entries().findLast(e => this.idOf(e) === after); if (e && e.key !== navigation.currentEntry.key) await hush(navigation.traverseTo(e.key, { info: QUIET })).finished; await go().finished; }).catch(() => {}).finally(() => { if (!--this.pending) this.sync(); });
  }
  sync() { const p = this.read(), sig = q => q.list.map(x => x.id).join() + q.i, same = sig(p) === sig(this.plan); this.plan = p; if (!same) { note(this); this.apply(); } }
  // 应用内的返回。直接打开的页没有来路，改去它的上一级，并替换当前记录；没有写 up 的去首页
  back() {
    const { list, i } = this.plan, me = this.top; if (i > 0 && me.from && list[i - 1].id) return void hush(navigation.back()); const root = this.pages.find(p => p.path === '/'), up = upOf(me.page, me.params) ?? (root && root !== me.page ? { page: root, params: {} } : null); if (!up) return; note(this);
    const ready = this.parent; this.parent = null; const step = { id: ready?.id ?? newId(), href: new URL(up.page.url(up.params), location.href).href, lead: 'none', door: null, from: null };
    me.from = step.id; me.adopt = true; me.key = pathOf(me.href) + '#0'; this.write(step, null, true); this.plan = { list: [...list.slice(0, i), step, ...list.slice(i + 1)], i }; this.apply({ under: true });
  }

  // ---------- 二、页面与卡片 ----------
  make(step, phase = 'show') {
    const hit = this.find(step.href) ?? { page: this.lost, params: {} };      // 没有匹配的页，也没有写 page("*") 时，用内置的 404
    const s = { id: step.id, href: step.href, ...hit, lead: step.lead ?? 'none', key: step.door ?? null, from: step.from ?? null, door: null, want: phase !== 'ready', phase: new Cell(phase), order: ++this.order, landing: null, expect: false, spot: null, at: null, z: 0 };
    s.win = new Win(s, this); this.scenes.set(s.id, s); return s;
  }
  snap() { return [...this.scenes.values()].map(s => ({ id: s.id, s, href: s.href, mode: hidden(s) ? 'hidden' : 'visible' })); }
  emit(now = true) { const l = this.snap(), sig = l.map(x => x.id + x.mode + x.href).join(); if (sig !== this.sig) { this.sig = sig; this.render(l, now); } }
  to(s, phase) { if (s.phase.v !== phase) { s.phase.set(phase); if (s.win.el) s.win.el.dataset.phase = phase; if (s === this.top) this.mood.set(phase); } this.fence(s); }
  fence(s) { const v = !s.want || s.phase.v === 'under'; if (s.win.el && s.win.el.inert !== v) s.win.el.inert = v; }      // 正在收回和被盖住的页设为 inert，鼠标、键盘、读屏都不可达
  // 滚动位置按步骤编号存入 sessionStorage，刷新后仍在
  keepScroll(s) { if (s.win.page && s.phase.v !== 'ready') try { sessionStorage['kineko:' + s.id] = Math.round(s.win.page.scrollTop); } catch {} }
  toScroll(s) { try { const v = +(sessionStorage['kineko:' + s.id] ?? 0); if (v) s.win.page.scrollTop = v; } catch {} }
  drop(s) { for (const a of s.mine ?? []) a.cancel(); s.mine = null; this.keepScroll(s); s.win.clear(); s.win.el && s.win.parked(); if (s.door?.lent === s) this.give(s); this.scenes.delete(s.id); for (const d of [...this.doors]) if (d.scene === s) this.dropDoor(d); }      // 已由 Activity 隐藏的页被移除时，React 不再执行其中的清理函数，入口在这里注销

  // 登记入口。组件始终挂在自己那一页，引擎只移动它里面的容器
  addDoor(d, o) {
    if (d.url && d.url !== o.url && d.ready) { this.scenes.delete(d.ready.id); d.ready = null; } Object.assign(d, o); this.doors.add(d); this.eye?.observe(d.el);
    return () => queueMicrotask(() => { if (!d.shell.isConnected) this.dropDoor(d); });      // Activity 隐藏页面时也会执行清理函数，入口仍在文档中就不注销
  }
  dropDoor(d) {
    this.doors.delete(d); this.eye?.unobserve(d.el); if (d.ready) { this.scenes.delete(d.ready.id); d.ready = null; }
    const s = d.lent; if (s) { d.lent = s.door = null; this.flush(() => s.landing?.guest.set(false)); d.box.remove(); }      // 整页打开期间卡片被删除：落点改为显示自己的一份。先同步渲染再移除旧的，避免出现空帧
  }
  doorsOf(s) { return [...this.doors].filter(d => d.scene === s && d.shell.isConnected).sort((a, b) => (a.el.compareDocumentPosition(b.el) & 4 ? -1 : 1)); }
  keyOf(d) { return pathOf(d.url) + '#' + this.doorsOf(d.scene).filter(x => x.url === d.url).indexOf(d); }
  doorFor(s) { if (s.door?.shell.isConnected) return s.door; const host = this.scenes.get(s.from), k = s.key?.lastIndexOf('#'); return host && k > 0 ? this.doorsOf(host).filter(d => pathOf(d.url) === s.key.slice(0, k))[+s.key.slice(k + 1)] ?? null : null; }
  // 把卡片的容器移入落点，原处留一份不可交互的副本占位
  lend(d, s) {
    s.door = d; const slot = s.landing?.slot; if (!slot || d.lent === s) return; if (d.lent) this.give(d.lent); d.lent = s; s.landing.double?.remove(); s.landing.double = null;
    d.double = copy(d.box); d.shell.append(d.double); shift(slot, d.box); d.box.dataset.card = 'open'; this.flush(() => { d.open.set(true); s.landing.guest.set(true); });
  }
  // 落点的内容：卡片还在就放卡片，否则由这一页自己渲染一份。落点晚到、被替换、隔几步返回，都由这里处理
  fill(s) {
    const l = s.landing, d = s.want ? this.doorFor(s) : null; if (!l?.guest.v || !l.slot.isConnected || (!s.want && l.double)) return; if (d?.lent === s) { if (d.box.parentNode !== l.slot) shift(l.slot, d.box); return; }
    if (!d) { l.double?.remove(); l.double = null; return l.guest.set(false); } if (hidden(d.scene)) { this.to(d.scene, 'under'); this.emit(); } this.lend(d, s); return true;
  }
  land(s, l) { s.landing = l; queueMicrotask(() => { if (s.landing === l && this.fill(s) && !s.win.moving) this.tidy(); }); }
  // Activity 隐藏期间，React 移除节点不会执行清理函数。重新显示时核对一遍，注销已经不在文档里的
  sweep(s) { for (const d of [...this.doors]) if (!d.shell.isConnected) this.dropDoor(d); if (s.spot && !s.spot.el.isConnected) s.spot = s.at = null; if (s.landing && !s.landing.slot.isConnected) s.landing = null; }
  // 空位晚到或换了节点：重新测量，主视觉移过去。看不见的页等到显示时再测量
  spotted(s) { s.at = null; if (!s.win.whole || !seen(s)) return; this.place(s); queueMicrotask(() => { if (s === this.top) this.seat(); }); }
  // 收回途中跟踪目标卡片：移动了就跟随，被重新渲染就换成新节点，被删除就在原处淡出
  aim(s) {
    const w = s.win; if (s.want || w.kind !== 'card' || w.fading || !w.chase || !w.moving) return; const d = this.doorFor(s); if (!d) return w.drown(); if (d.el !== w.door) { delete w.door.dataset.still; s.door = d; w.door = d.el; d.el.dataset.still = ''; }
    const r = rest(d.el), o = w.from.r; if (Math.abs(r.width - o.width) < 1 && Math.abs(r.height - o.height) < 1) return w.chase(r); w.clear(); w.door = d.el; w.start(0, look(d.el, true));
  }
  give(s) {
    const d = s.door; if (d?.lent !== s) return; const l = s.landing; if (l?.slot.isConnected) l.slot.append(l.double = copy(d.box)); shift(d.shell, d.box); d.double?.remove(); d.double = null; d.lent = null; d.box.dataset.card = 'closed'; this.flush(() => d.open.set(false));
  }

  // ---------- 三、切换。点击、返回、历史变化都汇总到 apply ----------
  apply({ door = null, under = false } = {}) {
    const { list, i } = this.plan, step = list[i], open = list.slice(0, i + 1).map(x => x.id), back = under || this.open.slice(0, -1).includes(step.id), was = this.top; this.open = open;
    let s = this.scenes.get(step.id); const fresh = !s; if (!s) s = this.make(step); else if (s.phase.v === 'ready') Object.assign(s, { lead: step.lead, key: step.door, from: step.from, order: ++this.order }); s.href = step.href; if (s === was && s.want) return this.emit(); this.spy?.(); this.spy = this.glance = null;
    const leaving = [...this.scenes.values()].filter(x => x !== s && x.want && x.phase.v !== 'ready' && !open.includes(x.id)); for (const x of leaving) x.want = false; const going = leaving.filter(seen); this.name(was); if (s.phase.v === 'ready') s.eager = true; s.want = true; this.top = s; this.tell();
    // 移动节点之前，先记录卡片当前的样子
    if (door) s.door = door; const d = s.lead === 'card' ? this.doorFor(s) : null, card = !back && d && seen(d.scene) ? d : null, S = card && look(card.el); if (back && d && fresh) s.expect = true; if (card) s.expect = true;
    // 同一张卡片收回途中再次被点：新窗口从当前位置继续展开
    const heir = card && [...this.scenes.values()].find(x => x !== s && x.door === card && !x.want && x.win.moving && x.win.ins); if (heir) { s.took = heir.win.p.at(performance.now()); heir.win.clear(); Object.assign(s.win, { p: heir.win.p, ins: heir.win.ins, mind: heir.win.mind }); this.drop(heir); } else if (!back && !s.win.moving) { s.win.p = new Spring(0); s.win.ins = null; }
    if (back && !s.win.moving) s.win.p = new Spring(1);
    // 先切换阶段，让 React 渲染要显示的页，再移动节点
    this.to(s, 'show'); for (const x of going) this.to(x, 'show'); this.emit(); this.sweep(s); this.stack(); for (const x of this.scenes.values()) this.fence(x); if (fresh) this.toScroll(s);
    // 隐藏的页仍占用着别处的卡片，而那张卡片所在的页即将显示：先归还，否则页面上只有不可交互的副本
    for (const x of this.scenes.values()) if (x !== s && !x.want && !going.includes(x) && x.door?.lent === x && x.door.scene.want) this.give(x); if (!card) this.fill(s); s.win.whole && this.place(s);
    const go = going.map(x => this.leave(x)), cut = back ? going.filter(x => x.lead !== 'card' && x.page.enter === 'none') : []; if (!back) go.push(this.come(s, card, S)); else if (s.win.q.to || s.win.shifting) go.push(() => s.win.push(0)); for (const f of go) f?.(); if (cut.length) { for (const x of cut) this.halt(x); if (s.win.shifting) s.win.parked(); } this.seat(); if (!go.length || cut.length) this.tidy(); after(() => { if (this.top !== s) return; if (!this.returned) this.focus(); if (document.title === was.title) this.retitle(); this.name(s); s.named = true; });      // 恢复标签页标题。提供卡片的那一页没有进入 Activity 隐藏，返回时它的 effect 不会重新执行
  }
  // 记下一页的标签页标题，写成 <title> 的连同它在 head 里的节点
  name(s) { s.title = document.title; s.mark = document.querySelector('head>title'); }
  // 改回当前页的标题。后挂载的 <title> 排在最前，提供卡片的页被唤醒时会重新挂载自己的，或在 useEffect 里重写一次
  retitle() { const { title, mark } = this.top, first = document.querySelector('head>title'); if (title == null || document.title === title) return; if (mark?.isConnected && first !== mark) first.before(mark); else document.title = title; }
  // 本次动画的倍速，Door 优先于 page。往返使用同一个值
  tune(s, host, d) { const v = s.rate ??= d?.motion?.speed ?? s.page.motion?.speed ?? pace.speed; for (const sp of [s.win.p, host?.win.q, this.X, this.Y, this.Z]) if (sp) sp.rate = v; }
  // 进入。card：从卡片展开；anchor：旧页先退出，新页随主视觉展开；none：整页切换
  come(s, d, S) {
    const w = s.win, from = this.scenes.get(s.from), host = from && seen(from) && from !== s ? from : null; this.tune(s, host, d ?? s.door); s.led = 'card'; if (d && S) { w.clear(); w.door = d.el; this.lend(d, s); return () => (calm() ? w.arrive('none', 1) : w.start(1, S)); }
    const lead = s.lead === 'anchor' && this.anchor && s.page.enter !== 'none' ? 'anchor' : 'none', dir = host ? this.way(host, s) : 0, old = this.anchorAt(); s.led = lead; w.clear();
    const own = typeof s.page.enter === 'function' && !calm(), arrive = () => { w.el.classList.remove('k-wait'); this.place(s); w.arrive(own ? 'none' : lead, 1, { dir: own ? 0 : dir, origin: this.spotAt(s) ?? this.middle() }); if (s.page.enter === 'none') { this.halt(s); if (host?.win.shifting) host.win.parked(); this.tidy(); } if (own) try { s.mine = [s.page.enter(w.page, { lead, from: host?.page.path ?? null })].flat().filter(a => a instanceof Animation); } catch (e) { reportError(e); s.mine = null; } }; if (lead === 'anchor') host?.win.push(1, lead, { origin: old });
    if (w.whole) return () => { if (lead === 'none') host?.win.push(1, lead, { dir }); arrive(); }; w.el.classList.add('k-wait'); s.wait = () => { if (lead === 'none') host?.win.push(1, lead, { dir }); arrive(); }; return null;      // 内容还没加载：anchor 时主视觉在原处等待，none 时保留旧页
  }
  // 离开，按进入时的方式反向播放。原来的卡片已经不在，按 none 处理
  leave(x) {
    // 返回上一级且没有来路：按上一级里指向本页的入口决定 lead，没有入口则为 none
    if (x.adopt) { x.adopt = false; const d = this.doorFor(x), host = this.scenes.get(x.from); x.lead = d?.lead ?? 'none'; x.led = x.lead === 'anchor' && this.anchor ? 'anchor' : 'none'; if (x.lead !== 'card' && host) { host.win.q = new Spring(1); host.win.pushed = { kind: x.led, dir: 1, origin: this.anchorAt() }; } }
    const w = x.win, d = x.lead === 'card' ? this.doorFor(x) : null; x.wait = null; this.tune(x, this.scenes.get(x.from), d); for (const a of x.mine ?? []) try { a.reverse(); } catch {} if (d && d.scene.want && seen(d.scene)) { const v = this.root.getBoundingClientRect(), r = d.el.getBoundingClientRect(); if (r.bottom < v.top + 8 || r.top > v.bottom - 8) d.el.scrollIntoView({ block: 'center', behavior: 'instant' }); x.door = d; if (x.keyed) this.returned = d; this.give(x); w.clear(); w.door = d.el; const T = look(d.el, true); return () => (calm() ? w.arrive('none', 0) : w.start(0, T)); }
    if ((d && !d.scene.want && d.scene.win.moving) || (w.moving && w.kind === 'card')) return () => w.drown(); w.clear(); return () => w.arrive(x.led === 'anchor' ? 'anchor' : 'none', 0, { dir: x.led === 'none' ? w.dir : 1, origin: w.origin ?? this.spotAt(x) ?? this.middle() });
  }
  // 切换方向：向内 1，向外 −1，同级 0，由 up 推出
  way(a, b) { const ups = s => { const l = []; for (let q = upOf(s.page, s.params); q && !l.includes(q.page); q = upOf(q.page, q.params)) l.push(q.page); return l; }; return ups(b).includes(a.page) ? 1 : ups(a).includes(b.page) ? -1 : 0; }
  // 层叠顺序。打开的页在来源页之上，正在收回的页也在它的来源页之上
  stack() {
    const l = [...this.scenes.values()], prev = s => { const k = this.open.lastIndexOf(s.id); return k > 0 ? this.open[k - 1] : null; }, up = new Map(l.map(s => [s, s.want ? prev(s) : s.from])); let z = 0;
    const lay = s => { s.z = ++z; if (s.win.el) s.win.el.style.zIndex = z; for (const k of l.filter(k => up.get(k) === s.id && k !== s).sort((a, b) => a.order - b.order)) if (!k.laid) { k.laid = true; lay(k); } }; for (const s of l) s.laid = false; for (const s of l.filter(s => !up.get(s) || !this.scenes.has(up.get(s))).sort((a, b) => a.order - b.order)) if (!s.laid) { s.laid = true; lay(s); }
  }
  // 外层窗口收回时，里面若还有窗口正收向它的卡片，那张卡片会随外层移动，内层窗口直接淡出
  sink(w) { for (const x of this.scenes.values()) if (x.win !== w && !x.want && x.win.moving && x.win.kind === 'card' && w.page.contains(x.win.door)) x.win.drown(); }

  // ---------- 四、停稳之后 ----------
  // 停止窗口的唯一出口。先隐藏再撤销动画，顺序反过来会露出一帧铺满的整页
  halt(s) { if (!s.want) this.to(s, 'sleep'); s.win.done(); }
  finish() { for (const s of [...this.scenes.values()]) { if (!s.win.el || s.phase.v === 'ready') continue; this.halt(s); if (s.win.shifting) s.win.parked(); } this.tidy(); this.seat(true); }
  settled(w, away) { if (away) w.parked(); else this.halt(w.scene); this.tidy(); }
  // 内容加载完成。card 时落点此时才存在，先放入卡片，再从当前进度重新规划
  filled(s) {
    if (s.win.bare && !s.win.whole) { s.win.whole = true; return queueMicrotask(() => s.win.filled()); }
    const first = !s.win.whole; s.win.filled(); if (first && s.wait) { const f = s.wait; s.wait = null; f(); } if (first && s === this.top) this.seat(); }
  tidy() {
    const l = [...this.scenes.values()].filter(s => s.phase.v !== 'ready'), on = new Set(), { list, i } = this.plan, far = s => Math.min(...list.map((x, j) => (x.id === s.id ? Math.abs(j - i) : 1e6)));
    for (const s of l.toSorted((a, b) => b.z - a.z)) { if (!s.want && !s.win.moving) continue; on.add(s); if (s.want && !s.win.moving && !s.win.q.to && !s.wait) break; }
    for (const s of l) this.to(s, on.has(s) ? (s.win.moving || s.win.shifting ? 'show' : 'rest') : this.top.door?.lent === this.top && this.top.door.scene === s ? 'under' : 'sleep');
    const still = ![...on].some(s => s.phase.v === 'show'); if (still) { this.focus(); if (this.top.named) this.name(this.top); } if (still) { const rest = l.filter(s => !on.has(s) && s.phase.v !== 'under').sort((a, b) => far(a) - far(b)), room = Math.max(0, this.keep - (l.length - rest.length)); for (const s of rest.filter((s, k) => far(s) === 1e6 || k >= room)) this.drop(s); }
    this.emit(false); if (still) { this.idle(); this.guard(); }
  }
  // 焦点。应用已经设置的不动；用键盘打开的卡片，返回时还给它；其余给当前页，空格、方向键、PageDown 才能滚动页面
  focus() {
    const at = document.activeElement, top = this.top, page = top.win.page, lost = !at || at === document.body || (at.closest?.('.k-win') && !top.win.el.contains(at)), d = this.returned; if (this.byKey) { this.byKey = false; top.keyed = true; } this.returned = null; if (!lost || !page) return;
    if (d) return d.el.querySelector(':scope>.k-hit')?.focus({ preventScroll: true, focusVisible: true }); const first = top.eager && this.wants?.(page); top.eager = false; (first || page).focus({ preventScroll: true });
  }
  // 空闲时预先渲染：视口内卡片的整页；直接打开的页，预先渲染它的上一级
  idle() {
    clearTimeout(this.later); this.later = setTimeout(() => {
      const top = this.top, { list, i } = this.plan; if (top.win.moving) return; for (const d of this.doors) if (d.ready && (d.scene !== top || !d.near)) { this.scenes.delete(d.ready.id); d.ready = null; } let n = [...this.doors].filter(d => d.ready).length;
      for (const d of this.doorsOf(top)) if (d.lead === 'card' && d.near && d.prepare && !d.ready && n < 6) { n++; d.ready = this.make({ id: newId(), href: d.url, lead: 'card' }, 'ready'); d.ready.expect = true; }
      if (this.parent && list[i].id !== this.parent.owner) { this.scenes.delete(this.parent.id); this.parent = null; } const up = upOf(top.page, top.params); if (!this.parent && up && !(i > 0 && top.from && list[i - 1].id)) { this.parent = this.make({ id: newId(), href: new URL(up.page.url(up.params), location.href).href }, 'ready'); this.parent.owner = top.id; }
      this.emit(false);
    }, 500);
  }

  // ---------- 五、主视觉 ----------
  // 登记主视觉。可以晚于第一次渲染出现，也可以中途移除
  hold(a) { this.waitTurn?.(); this.waitTurn = null; clearTimeout(this.landing); for (const f of this.flying) f.cancel(); this.flying = []; this.anchor?.hung?.cancel(); this.anchor = a; if (a && this.begun) { this.seat(); this.guard(); } }
  middle() { const r = this.root.getBoundingClientRect(); return [r.width / 2, r.height / 2]; }
  anchorAt() { const t = performance.now(); const [x, y] = rolled(this.anchor?.rails ?? []); return this.anchor?.set ? [this.X.at(t) - x, this.Y.at(t) - y] : this.middle(); }
  // 测量空位，只在页面静止时执行。随页面滚动的，坐标按内容计算。先量外层：刚从 under 显示出来的页，直接量它，Chrome 会在控制台提示
  place(s) { if (s.at || !s.spot) return; this.root.getBoundingClientRect(); const o = s.win.page.getBoundingClientRect(), r = s.spot.el.getBoundingClientRect(), l = rails(s.spot.el, this.root); s.loose = l.loose || l.length > 1; s.rails = l.slice(0, 1); const [x, y] = rolled(s.rails); s.at = [r.left - o.left + r.width / 2 + x, r.top - o.top + r.height / 2 + y, r.width]; }
  spotAt(s) { if (!s.at) return null; const [x, y] = rolled(s.rails); return [s.at[0] - x, s.at[1] - y, s.at[2]]; }      // 空位在屏幕上的当前位置
  // 改绑滚动容器，屏幕上的位置不变
  hook(l) {
    const a = this.anchor, was = a.rails ?? []; if (was[0]?.e === l[0]?.e && was[0]?.y === l[0]?.y) return; const [ox, oy] = rolled(was), [nx, ny] = rolled(l);
    for (const [sp, d] of [[this.X, nx - ox], [this.Y, ny - oy]]) { sp.x0 += d; sp.to += d; } a.hung?.cancel(); a.rails = l; a.hung = l[0] ? hang(a.mid, l[0], 0, -1, 'translate') : null;
  }
  // 停稳后跟踪空位。页面内容变化后，在下一次布局完成时核对一次位置，不额外触发布局
  guard() {
    this.spy?.(); this.spy = this.glance = null; const s = this.top; if (!this.anchor || !s.spot || !s.at) return; let due = null;
    const look = () => { due = null; if (this.top !== s || s.win.moving || s.win.shifting || !s.spot) return; const was = s.at; s.at = null; this.place(s); if (s.at && !was?.every((v, i) => Math.abs(v - s.at[i]) < .5)) this.seat(); }, hint = this.glance = () => { due ??= brink(look); };
    const mo = new MutationObserver(hint), ro = new ResizeObserver(hint); mo.observe(s.win.page, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'style', 'hidden', 'open'] }); for (const e of s.win.page.children) ro.observe(e); this.spy = () => { mo.disconnect(); ro.disconnect(); due?.(); }; hint();      // 动画期间发生的变化在这里补上
  }
  // 移到当前页的空位；没有空位则缩小到消失；内容未到则原地等待
  seat(jump) {
    const a = this.anchor, s = this.top; if (!a || !s.win.el || (!s.win.whole && a.set)) return; if (!s.win.moving && !s.win.shifting) this.place(s); if (!s.win.whole) return; this.hook(s.spot && s.at ? s.rails : []);
    const { X, Y, Z } = this, t = performance.now(), all = [X, Y, Z], w = a.inner.offsetWidth || 1, at = s.spot && s.at, st = this.root.getBoundingClientRect(), snap = (sp, v) => Object.assign(sp, { x0: v, to: v, v0: 0 });
    if (!a.set) { const [mx, my] = this.middle(); snap(X, mx); snap(Y, my); snap(Z, 0); a.set = true; this.write3(mx, my, 0); } const goal = at ? [dot(at[0]), dot(at[1]), at[2] / w] : [X.to, Y.to, 0]; if (at && !Z.to && Z.at(t) < .01 && s.led !== undefined && !a.fresh) { snap(X, goal[0]); snap(Y, goal[1]); } a.fresh = false;
    const rest = () => { this.waitTurn?.(); this.waitTurn = null; for (const f of this.flying) f.cancel(); this.flying = []; this.write3(...goal); }; clearTimeout(this.landing); if (jump || calm()) { all.forEach((sp, i) => snap(sp, goal[i])); return rest(); }
    if (all.every((sp, i) => Math.abs(sp.speed(t)) < 1e-3 && Math.abs(sp.at(t) - goal[i]) < 1e-3)) return rest(); this.waitTurn?.(); const size = Math.max(st.width, st.height, 1), old = this.flying;
    turn(all, goal, () => { const D = Math.max(X.land(.3), Y.land(.3), Z.land(.3 / w)); return [[[a.el, [{ translate: '0px 0px' }, { translate: `${size}px 0px` }], D, X.curve(D, size)], [a.el, [{ transform: 'translateY(0px)' }, { transform: `translateY(${size}px)` }], D, Y.curve(D, size)], [a.mid, [{ scale: 0 }, { scale: 1 }], D, Z.curve(D)]], D]; }, (anims, q) => { this.waitTurn = q; if (!q) { old.forEach(f => f.cancel()); this.flying = anims; } }, (at, D) => { this.landing = setTimeout(rest, at + D + 24 - performance.now()); });
  }
  write3(x, y, z) { const a = this.anchor; a.el.style.translate = `${x}px 0px`; a.el.style.transform = `translateY(${y}px)`; a.mid.style.scale = z; a.el.style.visibility = 'visible'; }

  // ---------- 六、挂载与卸载 ----------
  start(root, { flush, render, wants }) {
    Object.assign(this, { root, flush, render, wants }); this.sig = this.snap().map(x => x.id + x.mode + x.href).join(); navigation.addEventListener('navigate', this.hear); const off = arm(this);
    this.eye = new IntersectionObserver(l => { for (const e of l) { const d = [...this.doors].find(d => d.el === e.target); if (d) d.near = e.isIntersecting; } if (!this.top.win.moving) this.idle(); }); for (const d of this.doors) this.eye.observe(d.el);
    const size = new ResizeObserver(() => { if (!this.sized) return void (this.sized = true); for (const s of this.scenes.values()) s.at = null; this.finish(); }); size.observe(root); const again = e => { if (e.persisted) this.finish(); }, follow = e => { for (const s of this.scenes.values()) if (e.type === 'load' || s.win.loose) this.aim(s); if (e.type !== 'scroll') this.glance?.(); const s = this.top; if (e.type === 'scroll' && s.loose && this.anchor && !s.win.moving && !s.win.shifting) { s.at = null; this.seat(true); } }; root.addEventListener('scroll', follow, { capture: true, passive: true }); for (const k of ['load', 'transitionend', 'animationend']) root.addEventListener(k, follow, true); addEventListener('pageshow', again); const bye = () => { for (const s of this.scenes.values()) this.keepScroll(s); }; addEventListener('pagehide', bye);
    // 首次进入：主视觉先出现，内容随后展开
    const s = this.top; this.stack(); if (!this.begun) { this.begun = true; this.toScroll(s); if (this.anchor) this.anchor.fresh = true; s.win.p = new Spring(0); const f = this.come(s, null, null); f?.(); this.seat(); } else this.finish();      // StrictMode 会重复挂载一次，第二次直接就位
    return () => { navigation.removeEventListener('navigate', this.hear); off(); this.eye.disconnect(); this.spy?.(); size.disconnect(); removeEventListener('pageshow', again); root.removeEventListener('scroll', follow, true); for (const k of ['load', 'transitionend', 'animationend']) root.removeEventListener(k, follow, true); removeEventListener('pagehide', bye); this.sized = false; clearTimeout(this.later); };
  }
}
export const speed = v => { pace.speed = v; };
