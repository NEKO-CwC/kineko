// 窗：一页怎么来、怎么走、怎么让开。不认识 React
import { after, cl, dot, mix, pace, play, r3, seg, Spring, turn } from './motion.js';
import { CLEAR, freeze, ground, measure, partsOf, range, units } from './measure.js';

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// 每一页都住在一扇窗里：四层盒子只管裁直边，全部只做平移；圆角和边框归底下垫的一块板。停稳以后身上什么都不留，就是一页普通的网页。
// 圆角不能靠裁：裁成圆的，浏览器要给每一层开一张整屏大的画布，窗口每长大一截还全部重做。4K、160 帧的屏上点一张卡片就掉帧（2026-12-24）
const even = Array.from({ length: 21 }, (_, i) => i / 20), WATCH = { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] };
// 一块底由什么画出来的；借走以后原来那层剩什么样
const SIDES = ['top', 'right', 'bottom', 'left'], PAINT = ['background-color', 'background-image', 'background-size', 'background-position', 'background-repeat', 'background-origin', 'background-clip', 'box-shadow', ...SIDES.flatMap(k => ['width', 'style', 'color'].map(p => `border-${k}-${p}`)), ...['top-left', 'top-right', 'bottom-right', 'bottom-left'].map(k => `border-${k}-radius`)];
const BARE = { transition: 'none', 'background-color': 'transparent', 'background-image': 'none', 'box-shadow': 'none', ...Object.fromEntries(SIDES.map(k => [`border-${k}-color`, 'transparent'])) }, painted = cs => cs.backgroundColor !== CLEAR || cs.backgroundImage !== 'none' || cs.boxShadow !== 'none' || SIDES.some(k => parseFloat(cs.getPropertyValue(`border-${k}-width`)) > 0);
// 一页有两根弹簧：p 是它自己来了几成，q 是它被后来的一页请走了几成。两根各写各的盒子，互不相干
export class Win {
  constructor(scene, stage) { Object.assign(this, { scene, stage, p: new Spring(1), q: new Spring(0), door: null, anims: [], extra: [], on: new Set(), mind: new Map(), timer: 0, away: [], awayTimer: 0 }); }
  attach(el) { this.el = el; this.boxes = []; for (let e = el.firstElementChild; this.boxes.length < 4; e = e.firstElementChild) this.boxes.push(e); this.frame = this.boxes[3].firstElementChild; this.page = this.frame.firstElementChild; }
  get moving() { return this.anims.length > 0 || !!this.queued || !!this.fading; }
  get shifting() { return this.away.length > 0 || !!this.awayQueued; }
  done() { this.p.x0 = this.p.to; this.p.v0 = 0; if (this.moving || this.extra.length) this.clear(); this.aside(false); this.from = this.ins = null; this.mind.clear(); }
  clear() {
    if (this.door) delete this.door.dataset.still; clearTimeout(this.timer); this.queued?.(); this.queued = null; this.eye?.disconnect(); this.eye = this.mend = this.chase = null; this.fading?.cancel(); this.fading = null;
    for (const a of this.anims) a.cancel(); for (const e of this.extra) e.remove(); this.anims = []; this.extra = []; this.on.clear(); this.back(); for (const b of [...this.boxes, this.frame]) b.style.borderRadius = b.style.overflow = b.style.inset = '';
  }
  // 路上要借用几个应用元素的样式，收场时原样还回去。它自己带过渡的，先让样子落定，再把过渡还给它，不然还的那一下会从透明慢慢变回来
  take(list, css) {
    const slow = list.map(e => 'transition' in css && getComputedStyle(e).transitionDuration.split(', ').some(v => parseFloat(v)));      // 先全读、再全写：读一个写一个，浏览器每次都要重算
    list.forEach((e, i) => { const was = {}; for (const k in css) { was[k] = e.style.getPropertyValue(k); e.style.setProperty(k, css[k]); } (this.taken ??= []).push([e, was, slow[i]]); });
  }
  back() {
    const l = (this.taken ?? []).reverse(); this.taken = null; for (const [e, was] of l) for (const k in was) if (k !== 'transition') e.style.setProperty(k, was[k]);
    for (const [e, , slow] of l) if (slow) getComputedStyle(e).backgroundColor; for (const [e, was] of l) if ('transition' in was) e.style.setProperty('transition', was.transition);
  }
  add(parent, css, node = document.createElement('div')) { node.style.cssText += css; parent.append(node); this.extra.push(node); return node; }

  // 起步。停着的，从第一张画面出来的那一刻算起。正在动的，等到下一帧快要画的时候才掉头：在那之前主线程要是忙，屏幕上还在照原路走，从点下去那一刻算就会一下子跳回来
  run(jobs, to, fine, framed, own = []) {
    this.end = Infinity; clearTimeout(this.timer);
    turn([this.p], [to], () => { const lay = (l, p, fine) => { l.D = p.land(fine); l.easing = p.curve(l.D); return l.map(([el, f]) => [el, f, l.D, l.easing]); }, q = own.q = new Spring(0); q.go(1, 0); const all = [...lay(jobs, this.p, fine), ...(framed ? lay(own, q, 4e-4) : [])]; return [all, Math.max(...all.map(j => j[2]))]; }, (anims, queued) => { this.anims = anims; this.queued = queued; }, (at, D) => { this.end = at + D; if (!this.fading) this.timer = setTimeout(() => this.stage.settled(this), at + D + 24 - performance.now()); }, framed);
  }
  // 半路添进来的，和已经在走的同一个起点、同一根弹簧。正等着掉头的不用管，掉头时一起排
  more(l, n) { const a = this.anims[0]; if (!a || l.length === n) return; const made = play(l.slice(n).map(([el, f]) => [el, f, l.D, l.easing]), a.startTime, a.startTime === null, () => {}); if (a.startTime === null) a.ready.then(() => { for (const m of made) m.startTime = a.startTime; }, () => {}); this.anims.push(...made); }
  // 路是出发时一样一样排好的，认的是节点。半路上 React 换了节点、添了东西，新来的身上没有路：它会照停稳的样子贴着窗口左上角，被一路斜着拖过去。
  // 所以动着的时候盯着：这一页里变了，当场给新来的补上路；要收进去的那张卡片动了，跟过去。只在动的时候盯，停稳就撤
  watch(host) {
    this.eye?.disconnect(); const ours = r => this.page.contains(r.target) && !this.rides(r.target) && (r.type === 'childList' || r.target !== this.page), eye = this.eye = new MutationObserver(l => { if (!this.bare && l.some(ours)) { this.stage.fill(this.scene); this.mend(); eye.takeRecords(); } if (host) this.stage.aim(this.scene); });
    eye.observe(this.page, WATCH); if (host) eye.observe(host, WATCH);
  }
  rides(e) { for (; e && e !== this.page; e = e.parentElement) if (this.on.has(e)) return true; return false; }      // 自己身上有路，或者跟着外层走
  // 铺满整页的底色，路上由底板代它露面：它自己是方的，会盖住圆角。从外往里一层层找，停稳了原样还回去。交回看上去的颜色
  lift(x, y) {
    const list = [], W = this.page.clientWidth, H = this.page.clientHeight;      // 滚动条占掉的那一条不算，不然带滚动条的页面都成了没铺满
    for (let e = this.page; e;) { const cs = getComputedStyle(e); if (cs.backgroundColor !== CLEAR && cs.backgroundImage === 'none') list.push(e); e = [...e.children].find(k => { const r = k.getBoundingClientRect(); return r.left <= x + 1 && r.top <= y + 1 && r.right >= x + W - 1 && r.bottom >= y + H - 1; }); }
    if (!list.length) return null; const color = ground(list.at(-1)); this.take(list, { transition: 'none', 'background-color': 'transparent' }); return color;
  }
  // 按需加载的页面，正文来得比窗口晚：来了就从当下重新排一遍，该飞过去的照样飞过去
  filled() { this.whole = true; if (!this.bare) return; this.bare = false; requestAnimationFrame(() => { const u = this.p.at(document.timeline.currentTime), going = this.moving && !this.fading && this.p.to && this.from; if (going) this.clear(); this.stage.place(this.scene); if (going) this.start(1, this.from, u); this.stage.seat(); }); }      // 圆盘的空位也是这时候才有的，趁动画撤掉的这一下量

  // late：正文来晚了，窗口已经走了几成。来之前两边都该有的东西先跟着窗口左上角留着；来了以后，里面的东西另起一根弹簧，从停着的地方重新起步，窗口走它自己的
  start(to, S, late = 0) {
    this.kind = 'card'; if (!to) this.stage.sink(this); this.from = S; this.bare = !this.whole; const between = this.scene.page.between ?? {}, spare = this.bare && S.copy.cloneNode(true); this.door.dataset.still = '';      // 被窗口盖着的门先别放过渡：悬停的底色在底下慢慢褪，没人看得见，却要一直重画
    if (getComputedStyle(this.page).backgroundColor === CLEAR) this.page.style.background = ground(this.el);      // 页面没铺满时，露出来的是应用的底色，不是底下那一页
    const st = this.el.getBoundingClientRect(), W = st.width, H = st.height, paper = this.lift(st.left, st.top), F = measure(this.page, st.left, st.top, 1, partsOf(this.page, this.scene.landing?.slot));
    const l = dot(S.r.left - st.left), t = dot(S.r.top - st.top), r = W - dot(S.r.right - st.left), b = H - dot(S.r.bottom - st.top), up = v => Math.ceil(v * devicePixelRatio) / devicePixelRatio, out = up(Math.max(...S.radius) * .3);      // 都凑到整数个屏幕像素，不然 1.5 倍屏上整扇窗差半个像素，字是糊的
    // 走到头时往外多一点点（out），圆角正好落在屏幕外面，不用另外收。盒子自己也要跟着大一圈，不然一边往外挪，对面就少盖一条
    // 四条边离屏幕边多远。半路换了目标的，从眼下的位置接着走，不从新目标重算
    const D = [t, r, b, l], u0 = this.p.at(performance.now()), was = this.ins?.(u0), A = was && to && u0 < .98 ? was.map(v => v / (1 - u0)) : [...D], Z = was && !to && u0 > .02 ? D.map((v, i) => v + (was[i] - v) / u0) : [0, 0, 0, 0];
    const ins = this.ins = u => A.map((v, i) => mix(v, Z[i], u)), wide = u => { const [, r, , l] = ins(u); return W - l - r; }, tall = u => { const [t, , b] = ins(u); return H - t - b; }, vwide = late ? () => W : wide, vtall = late ? () => H : tall;
    const edge = u => ins(u).map(v => v - out * u + out); this.boxes[0].style.inset = -out + 'px'; this.frame.style.inset = `0 ${2 * out}px ${2 * out}px 0`;
    const at2 = [0, 1], jobs = [], job = (el, f, at = at2) => jobs.push([el, at.map(u => ({ offset: u, ...f(u) }))]), px = (x, y) => ({ translate: `${r3(x)}px ${r3(y)}px` });
    const own = [], act = (el, f, at = at2) => { this.on.add(el); (late ? own : jobs).push([el, at.map(u => ({ offset: u, ...f(u) }))]); };      // 里面的东西
    [['TopLeft', ([t, , , l]) => px(l, t)], ['BottomRight', ([t, r, b, l]) => px(-r - l, -b - t)], ['TopRight', ([t, , b]) => px(0, t + b)], ['BottomLeft', ([t, r, b, l]) => px(l + r, -b - t)]].forEach(([c, f], i) => { const box = this.boxes[i]; box.style.overflow = 'clip';      // 不用 hidden：那种盒子没有滚动条，代码和键盘焦点还是能把它滚走
      job(box, u => f(edge(u))); });
    const glide = u => { const [, , B, L] = edge(u), [T, , , l] = ins(u); return px(l - L + out, T + B + out); }; job(this.frame, glide);

    // 底板：中间一块和四条边按比例拉长，四个角只平移，圆角画在角上，谁也不用裁。w4 贴着窗口的左边和下边走，所以左下角不用动
    const w4 = this.boxes[3], BW = W + 2 * out, BH = H + 2 * out, m = up(Math.max(2, ...S.radius) + 1), k7 = v => Math.max(0, Math.round(v * 1e7) / 1e7), over = u => { const [, r, , l] = edge(u); return -r - l; }, down = u => { const [t, , b] = edge(u); return t + b; };
    const nine = (lap, names, host, css, fade, before = null) => { const made = []; for (const n of names) {
      const i = m - lap, w = BW - 2 * i, h = BH - 2 * i, sx = u => k7((BW + over(u) - 2 * i) / w), sy = u => k7((BH - down(u) - 2 * i) / h), [box, f] = { tl: [`left:0;top:0;width:${m}px;height:${m}px`, u => px(0, down(u))], tr: [`right:0;top:0;width:${m}px;height:${m}px`, u => px(over(u), down(u))], br: [`right:0;bottom:0;width:${m}px;height:${m}px`, u => px(over(u), 0)], bl: [`left:0;bottom:0;width:${m}px;height:${m}px`, null], top: [`left:${i}px;top:0;width:${w}px;height:${m}px;transform-origin:0 0`, u => ({ ...px(0, down(u)), scale: `${sx(u)} 1` })], bottom: [`left:${i}px;bottom:0;width:${w}px;height:${m}px;transform-origin:0 0`, u => ({ scale: `${sx(u)} 1` })], left: [`left:0;bottom:${i}px;width:${m}px;height:${h}px;transform-origin:0 100%`, u => ({ scale: `1 ${sy(u)}` })], right: [`right:0;bottom:${i}px;width:${m}px;height:${h}px;transform-origin:0 100%`, u => ({ ...px(over(u), 0), scale: `1 ${sy(u)}` })], mid: [`left:0;bottom:${i}px;width:${BW}px;height:${h}px;transform-origin:0 100%`, u => ({ scale: `${k7((BW + over(u)) / BW)} ${sy(u)}` })] }[n];
      const e = document.createElement('div'), c = css(n); if (c === null) continue; e.style.cssText = `position:absolute;inset:auto;box-sizing:border-box;pointer-events:none;${box};${c}`; e.dataset.piece = n; host.insertBefore(e, before); this.extra.push(e); made.push(e); if (f || fade) job(e, u => ({ ...f?.(u), ...(fade && { opacity: fade(u) }) }));
    } return made; }, CORNER = { tl: ['top-left', 0], tr: ['top-right', 1], br: ['bottom-right', 2], bl: ['bottom-left', 3] }, round = n => (CORNER[n] ? `border-${CORNER[n][0]}-radius:${S.radius[CORNER[n][1]]}px;` : ''), plate = (host, color, before) => nine(1, ['mid', 'top', 'bottom', 'tl', 'tr', 'br', 'bl'], host, n => `background:${color};${round(n)}`, null, before);      // 同一个颜色的几块互相压着一个像素，中间不会漏缝
    const sheet = plate(w4, paper, this.frame);

    // 旧样子：铺满窗口的底色，上面是那张卡片的复制品
    const fx = S.r.left - st.left - l, fy = S.r.top - st.top - t;      // 卡片不在整像素上时差的那一点，不带上第一帧会挪
    const base = this.add(w4, 'position:absolute;inset:0;pointer-events:none'), hold = this.add(w4, `position:absolute;inset:0 ${2 * out}px ${2 * out}px 0;pointer-events:none`), old = this.add(hold, `position:absolute;inset:${-out}px;pointer-events:none`), c = this.add(old, '', S.copy); plate(base, S.ground); job(hold, glide); old.dataset.still = ''; if (spare) S.copy = spare;
    c.style.cssText += `;position:absolute;margin:0;box-sizing:border-box;left:${out + fx}px;top:${out + fy}px;width:${S.w}px;height:${S.h}px;overflow:visible;background-color:transparent;border-color:transparent;box-shadow:none;border-radius:0;translate:none;rotate:none;transform:none;scale:${S.z};transform-origin:0 0`;
    this.fixed = freeze(c, S.styles); job(base, u => ({ opacity: u ? 0 : 1 }), [0, .2, 1]);      // 旧底色盖在新零件上面，所以要在旧零件开始淡出之前就走完，不然两份叠到一半会发白
    // 圆角画在底板上，内容自己是方的。有东西正压在角上（卡片顶上铺满一张图、整页顶着边的横幅、整页的底是图片），那一个角还得靠裁。复制品里压着角的，自己也圆一下：卡片原来是贴着边框里沿裁的
    const cover = (root, x, y, i, out = []) => { for (const e of root.children) { const cs = getComputedStyle(e), r = e.getBoundingClientRect(); if (cs.display !== 'contents') { if (r.left > x || r.right < x || r.top > y || r.bottom < y) continue; if ((painted(cs) || e.matches('img,video,canvas,svg,iframe')) && parseFloat(cs.getPropertyValue(`border-${CORNER[ALL[i]][0]}-radius`)) < S.radius[i] - 1) out.push(e); } cover(e, x, y, i, out); } return out; };
    const ALL = ['tl', 'tr', 'br', 'bl'], v = c.getBoundingClientRect(), a = this.frame.getBoundingClientRect(); ALL.forEach((n, i) => {
      if (S.radius[i] < 1) return; const right = i === 1 || i === 2, low = i > 1, bx = S.border[right ? 1 : 3][0], by = S.border[low ? 2 : 0][0], side = `border-${CORNER[n][0]}-radius`, own = cover(c, right ? v.right - bx - 1 : v.left + bx + 1, low ? v.bottom - by - 1 : v.top + by + 1, i);
      if (own.length || cover(this.page, a.left + (right ? this.page.clientWidth - 1 : 1), a.top + (low ? this.page.clientHeight - 1 : 1), i).length) this.boxes[[0, 2, 1, 3][i]].style.setProperty(side, S.radius[i] + 'px'); for (const e of own) e.style.setProperty(side, `${Math.max(0, S.radius[i] - bx) / S.z}px ${Math.max(0, S.radius[i] - by) / S.z}px`);
    });
    // 边框跟着窗口的边走，直的到角就停。半透明的叠两层会变深，所以几块刚好挨着，不压
    if (S.border.some(b => b[0])) { const [T, Ri, B, L] = S.border, side = (n, b) => (b[0] ? `border-${n}:${b[0]}px ${b[1]} ${b[2]};` : ''), of = { top: [['top', T]], bottom: [['bottom', B]], left: [['left', L]], right: [['right', Ri]], tl: [['top', T], ['left', L]], tr: [['top', T], ['right', Ri]], br: [['bottom', B], ['right', Ri]], bl: [['bottom', B], ['left', L]] }; nine(0, Object.keys(of), w4, n => (of[n].some(([, b]) => b[0]) ? of[n].map(([k, b]) => side(k, b)).join('') + round(n) : null), u => 1 - u); }

    // 两边都有的东西：旧的那份和新的那份叠着走同一条路。离哪个角近，就挂在哪个角上
    // 半路改了道，后面那段是外推出来的，永远走不到。靠哪边走、会不会撞上、什么时候放得下，一律按从卡片到整页本来的那条路判断，不然走到一半会变卦
    const plain = late ? [() => W, () => H] : [u => W - (l + r) * (1 - u), u => H - (t + b) * (1 - u)], cw = plain[0](0), ch = plain[1](0);
    const inCopy = new Map([...c.querySelectorAll('[data-part]')].map(e => [e.dataset.part, e])); let both = [];
    const pair = (name, f) => {
      const s = S.parts.get(name), se = inCopy.get(name); if (!s || !se || !s.w || !f.w) return null;
      const kept = this.mind.get(name), k = s.size / f.size * S.z, line = between[name], q = u => (line ? seg(u, ...line) : u), P = [f.x + f.side * f.w, f.y], Q = [fx + (s.x + f.side * s.w) * S.z, fy + s.y * S.z], right = kept?.right ?? (Q[0] > cw / 2 && P[0] > W / 2), low = kept?.low ?? (Q[1] > ch / 2 && P[1] > H / 2);
      const goal = (u, vw = vwide, vh = vtall) => [right ? vw(u) - mix(cw - Q[0], W - P[0], q(u)) : mix(Q[0], P[0], q(u)), low ? vh(u) - mix(ch - Q[1], H - P[1], q(u)) : mix(Q[1], P[1], q(u))];
      const rect = (u, ...v) => { const [x, y] = goal(u, ...v), g = mix(k, 1, q(u)); return [x - f.side * f.w * g, y, f.w * g, f.h * g]; };      // 新的那份这一刻占哪
      return { name, kept, right, low, f, s, se, k, q, line, P, goal, rect };
    };
    for (const [name, f] of F) {
      const m = pair(name, f); if (!m) continue; const { s, se } = m; both.push(m);
      // 静止时浏览器会把盒子的边凑到整像素，动画时不凑，图的边上会漏一条缝。复制品照静止时的大小摆，差的那点用外边距补回来
      if (s.snap && s.snap.some(v => Math.abs(v) > .01)) { const cs = getComputedStyle(se), [dw, dh] = s.snap, box = cs.boxSizing === 'border-box'; if (box) Object.assign(se.style, { width: parseFloat(cs.width) + dw + 'px', height: parseFloat(cs.height) + dh + 'px', marginRight: parseFloat(cs.marginRight) - dw + 'px', marginBottom: parseFloat(cs.marginBottom) - dh + 'px', maxWidth: 'none', maxHeight: 'none' }); }
    }
    // 两头都不挨着、路上却会撞到一起的，小的那个不走路：原地淡出，到位再淡入。自己写了时间轴的听他的
    const lap = (a, b) => Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1])) / (Math.min(a[2] * a[3], b[2] * b[3]) || 1);
    const hit = (a, b, us) => us.some(u => lap(a.rect(u, ...plain), b.rect(u, ...plain)) > .1);
    for (const a of both) a.cross = a.kept ? a.kept.cross : !a.line && both.some(b => a !== b && a.f.w * a.f.h < b.f.w * b.f.h && !hit(a, b, at2) && hit(a, b, even));
    for (const m of both) this.mind.set(m.name, m); both = both.filter(m => !m.cross);
    // 让 m 上的 ref 这一点落在 local(goal(u))，同时缩放到 size。自己原来写的 translate 和 scale 留着，叠在上面
    const put = (m, ref, size, local) => { const [bx = '0px', by = '0px'] = m.translate === 'none' ? [] : m.translate.split(' '), bs = m.scale === 'none' ? [1] : m.scale.split(' ').map(Number); return u => { const [x, y] = local(u), g = size(u); return { translate: `calc(${bx} + ${r3(x - m.px - g * (ref[0] - m.px))}px) calc(${by} + ${r3(y - m.py - g * (ref[1] - m.py))}px)`, scale: bs.map(v => Math.round(v * g * 1e5) / 1e5).join(' ') }; }; };
    const lane = ({ f, k, q, P, goal, from, at }) => { const nu = put(f, P, u => mix(k, 1, q(u)), goal); act(f.el, u => ({ ...nu(u), opacity: f.opacity * cl((u - from + .15) / .15) }), at); };      // 整页这边那份的路
    for (const m of both) {
      const { f, s, se, k, q, line, goal, rect } = m;
      // 窗口装得下新的那份了，才换过去。两份换行不一样时，早换会被边切掉
      const fits = u => { const [x, , w] = rect(u, ...plain); return x > -1.5 && x + w < plain[0](u) + 1.5; }, from = m.from = m.kept?.from ?? Math.min(.6, Math.max(.2, ...even.filter(u => u < 1 && !fits(u)).map(u => u + .05))), at = m.at = [...new Set([...(line ? even : at2), r3(from - .15), r3(from), r3(from + .2)])].sort((a, b) => a - b);
      const was = put(s, [s.x + f.side * s.w, s.y], u => mix(1, 1 / k * S.z, q(u)), u => { const [x, y] = goal(u); return [(x - fx) / S.z, (y - fy) / S.z]; });
      lane(m); act(se, u => ({ ...was(u), opacity: s.opacity * cl((from + .2 - u) / .2) }), at);
    }
    // 只有一边有的：旧的先走，新的等窗口快装得下了再来。带着上面那些东西的外层不能动，动了会连它们一起淡
    // 屏幕外面的反正看不见，不建动画：一页平铺三百段，只管露着的那十几段
    let o = this.frame.getBoundingClientRect(); const box = r => [r.left - o.left, r.top - o.top, r.width, r.height], off = r => { const [x, y, w, h] = box(r); return y + h <= 0 || y >= H || x + w <= 0 || x >= W; };
    const dig = (el, keep, via, out = []) => { for (const e of el.children) { if (keep.includes(e)) continue; if (keep.some(p => e.contains(p))) { via.push(e); dig(e, keep, via, out); } else { const r = e.getBoundingClientRect(), flat = !r.width && !r.height; if (flat && getComputedStyle(e).display === 'contents') dig(e, keep, via, out); else if (!off(r)) out.push(e); } } return out; }, shade = l => l.map(e => [e, +getComputedStyle(e).opacity]);
    const pairs = both.map(m => m.se), named = this.bare || late ? [...inCopy.values()] : pairs, via = [[], []], gone = shade(dig(c, named, via[0])), come = shade(dig(this.page, both.map(m => m.f.el), via[1]));
    // 带着零件的外层，自己有底色、边框的：它一动，里面的也跟着动，所以不能给它路；没有路，又会被窗口斜着拖过去。底色交给一块空板，垫在后面替它走，它自己先透明，停稳了还回去
    const sheets = (list, host) => { list = list.filter(e => painted(getComputedStyle(e))); const made = list.map(e => {
      const cs = getComputedStyle(e), r = e.getBoundingClientRect(), v = host.getBoundingClientRect(), z = host === c ? S.z : 1; let opacity = 1; for (let x = e; x !== host; x = x.parentElement) opacity *= +getComputedStyle(x).opacity;
      const g = this.add(host, `position:absolute;z-index:-1;margin:0;box-sizing:border-box;pointer-events:none;left:${(r.left - v.left) / z - host.clientLeft + host.scrollLeft}px;top:${(r.top - v.top) / z - host.clientTop + host.scrollTop}px;width:${r.width / z}px;height:${r.height / z}px;${PAINT.map(k => `${k}:${cs.getPropertyValue(k)}`).join(';')}`); return [g, opacity, e];
    }); this.take(list, BARE); return made; };
    // 会裁的外层（overflow: hidden）：零件从它外面飞进来，会被它裁没。本来什么都没裁掉的，路上先不裁；松开以后排版要是动了，就照旧让它裁着
    const loosen = list => {
      const l = list.filter(e => getComputedStyle(e).overflow !== 'visible' && e.scrollWidth <= e.clientWidth + 1 && e.scrollHeight <= e.clientHeight + 1); if (!l.length) return; const at = () => l.map(e => [e, e.firstElementChild, e.lastElementChild].flatMap(x => { const r = x.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })), was = at();
      const how = l.map(e => getComputedStyle(e)).map(cs => ({ overflow: 'visible', ...(cs.display === 'block' && { display: 'flow-root' }), ...(cs.minWidth === 'auto' && { 'min-width': '0' }), ...(cs.minHeight === 'auto' && { 'min-height': '0' }) })); l.forEach((e, i) => this.take([e], how[i])); const now = at(); l.forEach((e, i) => { if (now[i].some((v, j) => Math.abs(v - was[i][j]) > .5)) { const k = this.taken.findIndex(t => t[0] === e && 'overflow' in t[1]), [[, old]] = this.taken.splice(k, 1); for (const p in old) e.style.setProperty(p, old[p]); } });
    };
    loosen(via[0]); loosen(via[1]); gone.unshift(...sheets(via[0], c)); const backs = sheets(via[1], this.page); come.unshift(...backs);
    // 只有一边有的也不钉在原地：离哪个零件最近就跟着它走，在它右边跟它的右边，在它下面跟它的下边。不然图一长大就压住自己的名字，新的又要等很久才放得下，中间空一大块
    const gap = (a, b) => Math.hypot(Math.max(a[0] - b[0] - b[2], b[0] - a[0] - a[2], 0), Math.max(a[1] - b[1] - b[3], b[1] - a[1] - a[3], 0));
    const follow = (e, t) => {
      const cs = getComputedStyle(e); if (!both.length || cs.display === 'inline') return null; const r = box(e.getBoundingClientRect()), home = m => m.rect(t, ...plain), m = both.reduce((x, y) => (gap(home(y), r) < gap(home(x), r) ? y : x)), a = home(m), right = r[0] >= a[0] + a[2] - 1, low = r[1] >= a[1] + a[3] - 1;
      const edge = (u, ...v) => { const b = m.rect(u, ...v); return [b[0] + right * b[2], b[1] + low * b[3]]; }, from = edge(t, ...plain), [bx = '0px', by = '0px'] = cs.translate === 'none' ? [] : cs.translate.split(' ');
      return { at: m.line ? even : [], by: u => { const b = edge(u, ...plain); return [b[0] - from[0], b[1] - from[1]]; }, css: u => { const b = edge(u); return { translate: `calc(${bx} + ${r3(b[0] - from[0])}px) calc(${by} + ${r3(b[1] - from[1])}px)` }; } };
    };
    // 每一块自己算：窗口长到装得下它的字了，它才出来。整行宽的不能等到最后，七成就放行
    const ready = (e, f) => { range.selectNodeContents(e); const r = box(range.getBoundingClientRect()), fits = u => { const [x, y] = f?.by(u) ?? [0, 0]; return r[0] + x > -1 && r[1] + y > -1 && r[0] + x + r[2] < plain[0](u) + 1 && Math.min(r[1] + y + 24, H) < plain[1](u) + 1; }; let u = 1; for (const v of [...even].reverse()) { if (!fits(v)) break; u = v; } return Math.min(.72, Math.max(both.length ? .3 : .2, u)); };
    const outs = gone.map(([e]) => follow(e, 0)), paths = come.map(([e]) => follow(e, 1)), starts = come.map(([e, , of], i) => this.mind.get(of ?? e) ?? (of ? .2 : r3(ready(e, paths[i])))), mixed = (f, ...at) => [...new Set([...(f?.at ?? []), ...at])].sort((a, b) => a - b), first = starts.length > backs.length ? Math.min(...starts.slice(backs.length)) : .4, fade = both.length ? [Math.max(.1, first - .3), Math.max(.45, first + .05)] : [.05, .3];      // 旧的等新的来了再走，中间不留空
    if (late) for (const e of named) if (!pairs.includes(e)) act(e, u => ({ opacity: u ? 0 : +getComputedStyle(e).opacity }), [0, .3, 1]);      // 留着的，新页面里却没有它
    const dim = late ? cl((.3 - late) / .25) : 1;      // 正文来之前已经淡了多少
    gone.forEach(([e, o], i) => act(e, u => ({ ...outs[i]?.css(u), opacity: o * dim * cl((fade[1] - u) / (fade[1] - fade[0])) }), mixed(outs[i], 0, ...fade, 1)));
    const rows = [], enter = (e, opacity, path, from, of = e) => { const end = r3(Math.min(1, from + .27)); rows.push({ e, of, r: box(e.getBoundingClientRect()), from }); this.mind.set(of, from); act(e, u => ({ ...path?.css(u), opacity: opacity * cl((u - from) / (end - from)) }), mixed(path, 0, from, end, 1)); };
    come.forEach(([e, opacity, of], i) => enter(e, opacity, paths[i], starts[i], of));

    // 半路变了。原地换上来的，接着走原来那份的路，同一个位置、同一个透明度；凭空多出来的，跟着离它最近的零件走，从眼下淡进来。正在收的，新来的就不露了
    this.mend = () => {
      const l = late ? own : jobs, n = l.length, t = document.timeline.currentTime, now = r3(cl(Math.min(.98, late && own.q ? own.q.at(t - (this.anims[0]?.startTime ?? t)) : this.p.at(t)))); o = this.frame.getBoundingClientRect();
      const fresh = this.lift(o.left, o.top); if (fresh) for (const e of sheet) e.style.background = fresh;
      for (const [name, f] of measure(this.page, o.left, o.top, 1, partsOf(this.page, this.scene.landing?.slot).filter(e => !this.rides(e)))) {
        const i = both.findIndex(m => m.name === name), old = both[i]; if (old?.f.el.isConnected || this.mind.get(name)?.cross) continue; const m = pair(name, f); if (!m) continue;
        const from = old?.from ?? Math.min(1, now + .15); Object.assign(m, { from, at: old?.at ?? [...new Set([...(m.line ? even : at2), now, r3(from)])].sort((a, b) => a - b) }); old ? both[i] = m : both.push(m); this.mind.set(name, m); lane(m);
      }
      const via = [], come = shade(dig(this.page, both.map(m => m.f.el), via)); loosen(via); for (const [e, opacity, of] of [...sheets(via, this.page), ...come]) {
        if (this.on.has(e)) continue; const r = box(e.getBoundingClientRect()), i = rows.findIndex(x => !x.of.isConnected && !of === (x.of === x.e) && Math.abs(x.r[0] - r[0]) < 2 && Math.abs(x.r[1] - r[1]) < 2), old = i < 0 ? null : rows.splice(i, 1)[0], path = follow(e, 1); if (old && of) old.e.remove();
        enter(e, opacity, path, old?.from ?? (of ? now : Math.max(now, r3(ready(e, path)))), of);
      }
      for (const x of rows) if (x.of !== x.e && !x.of.isConnected) x.e.remove();      // 外层没了，替它走的那块也收掉
      this.more(l, n);
    };
    // 要收进去的那张卡片挪了：整扇窗从眼下的位置，把差的那一截一路补完。里面的都贴着窗口走，不用动
    this.chase = r => {
      const v = this.el.getBoundingClientRect(), dx = dot(r.left - v.left) - A[3], dy = dot(r.top - v.top) - A[0], u = this.p.at(document.timeline.currentTime), g = u > .02 ? 1 - 1 / u : 1; if (Math.abs(dx) + Math.abs(dy) < .01) return;
      [dy, -dx, -dy, dx].forEach((d, i) => { A[i] += d; Z[i] += d * g; }); const f = jobs[0][1]; for (const k of f) { const [t, , , l] = edge(k.offset); Object.assign(k, px(l, t)); } this.anims[0]?.effect.setKeyframes(f);      // 头一条管最外面那层盒子，挪它就够
    };

    this.S = { ins, out }; this.run(jobs, to, .3 / Math.max(l, t, r, b, 1), late > 0, own);
    this.watch(to ? null : this.door.closest('.k-page')); after(() => { if (this.moving) this.aside(!this.p.to); });
  }
  // 正在收的窗让开鼠标，底下的先算。这个样式会传给里面每一个元素，一页一千个就要全过一遍，所以不挤在第一张画面之前做，收好以后也趁看不见才还原
  aside(on) { const v = on ? 'none' : ''; if (this.page.style.pointerEvents !== v) this.page.style.pointerEvents = v; }

  // 没有卡片带的两种来法。u 从 0 到 1 是来，倒过来就是走，所以返回和打断用的是同一份
  //   anchor：一块块从圆盘那边展开，近的先出来；往回就依次收进圆盘
  //   none：整页一起换，dir 是从右边来（往里）、从左边来（往外）、还是原地（平级）
  arrive(kind, to, { dir = 0, origin } = {}) {
    Object.assign(this, { kind, dir, origin, from: null, ins: null }); const box = this.boxes[0], view = this.el.getBoundingClientRect(), far = calm() ? 0 : pace.far, jobs = [], put = (el, at, f) => jobs.push([el, [...new Set([0, ...at, 1])].sort((a, b) => a - b).map(u => ({ offset: u, ...f(u) }))]);
    if (kind === 'none') put(box, [.2, .7], u => ({ opacity: cl((u - .2) / .5), translate: `${r3(dir * far * 2 * (1 - u))}px 0px` }));
    else {
      put(box, [.08, .3], u => ({ opacity: cl((u - .08) / .22) })); const [ox, oy] = [view.left + origin[0], view.top + origin[1]], l = units(this.page, view), dist = b => Math.hypot(b.x - ox, b.y - oy), most = Math.max(1, ...l.map(dist));
      const rows = [], enter = (b, from = 0) => { const d = dist(b), a = r3(Math.max(from, .1 + .4 * d / most)), z = r3(Math.min(1, a + .42)), k = Math.min(far, d * .2) / (d || 1), [bx = '0px', by = '0px'] = b.translate === 'none' ? [] : b.translate.split(' '); put(b.el, [a, z], u => { const g = 1 - seg(u, a, z); return { opacity: b.opacity * (1 - g), translate: `calc(${bx} + ${r3((ox - b.x) * k * g)}px) calc(${by} + ${r3((oy - b.y) * k * g)}px)` }; }); this.on.add(b.el); rows.push({ ...b, from }); }; for (const b of l) enter(b);
      this.mend = () => { const n = jobs.length, now = r3(cl(Math.min(.98, this.p.at(document.timeline.currentTime)))); for (const b of units(this.page, view)) if (!this.rides(b.el)) { const i = rows.findIndex(x => !x.el.isConnected && Math.abs(x.left - b.left) < 2 && Math.abs(x.top - b.top) < 2); enter(b, i < 0 ? now : rows.splice(i, 1)[0].from); } this.more(jobs, n); }; this.watch();
    }
    this.run(jobs, to, .004);
  }
  // 被后来的一页请走，或者请回来：圆盘带路是整页往圆盘收一点，没人带是往反方向让一点，都很快淡掉
  push(to, kind = this.pushed?.kind ?? 'none', { dir = this.pushed?.dir ?? 0, origin = this.pushed?.origin } = {}) {
    this.pushed = { kind, dir, origin }; if (this.q.to === to && !this.shifting) return; const far = calm() ? 0 : pace.far, el = this.el, f = u => ({ opacity: cl(1 - u / .4), scale: kind === 'anchor' && far ? 1 - .05 * u : 1, translate: kind === 'none' ? `${r3(-dir * far * u)}px 0px` : '0px 0px' });
    if (origin) el.style.transformOrigin = `${r3(origin[0])}px ${r3(origin[1])}px`; clearTimeout(this.awayTimer); this.awayQueued?.(); this.awayQueued = null; for (const a of this.away) a.cancel(); this.away = [];
    turn([this.q], [to], () => { const D = this.q.land(.004); return [[[el, [0, .4, 1].map(u => ({ offset: u, ...f(u) })), D, this.q.curve(D)]], D]; }, (anims, queued) => { this.away = anims; this.awayQueued = queued; }, (at, D) => { this.awayTimer = setTimeout(() => this.stage.settled(this, true), at + D + 24 - performance.now()); });
  }
  // 让开这件事停稳了。还让着的，藏起来之前样子得留着
  parked() { clearTimeout(this.awayTimer); this.awayQueued?.(); this.awayQueued = null; const gone = this.q.to === 1; this.q.x0 = this.q.to; this.q.v0 = 0; for (const a of this.away) a.cancel(); this.away = []; if (this.el) { this.el.style.opacity = gone ? 0 : ''; if (!gone) this.el.style.transformOrigin = ''; } }
  // 没有地方可收了：卡片没了，或者它自己也正往别处收。就在眼下这个样子很快淡掉，不变回整页
  drown() { if (this.fading) return; this.fading = this.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140 * pace.slow, fill: 'both' }); clearTimeout(this.timer); this.timer = setTimeout(() => this.stage.settled(this), 150 * pace.slow); }
}
