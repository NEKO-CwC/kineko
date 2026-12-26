// 舞台的 React 原型：换页协议、窗口长大、锚点，接在一起。
// 用的人照平常的方式排版（flex、grid、className、Hook），一个位置都不用写，这里也不写：两头长什么样全靠量，中间自己补。
// 用来验证可行，不是库的代码。跑法见同目录的 README。
import { Activity, Children, cloneElement, Component, createContext, memo, startTransition, Suspense, useContext, useEffect, useInsertionEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import { flushSync } from 'react-dom';

const cl = v => Math.max(0, Math.min(1, v)), mix = (a, b, p) => a + (b - a) * p, r3 = v => Math.round(v * 1e3) / 1e3;
const seg = (u, a, b) => { const q = cl((u - a) / (b - a)); return q * q * (3 - 2 * q); };
const dot = v => Math.round(v * devicePixelRatio) / devicePixelRatio;      // 凑到整像素，停稳那一下字才不会从糊变清

// ---------- 动 ----------
const TAIL = 200;
// 一根弹簧管一个数。任意时刻的位置和速度都能直接算，半路改去向，就从当下接着走。和小样里的是同一套。
const pace = { slow: 1 };      // 整体放慢几倍，看细节用
class Spring {
  constructor(x = 0, K = 14) { Object.assign(this, { x0: x, to: x, v0: 0, t0: 0, K, own: K }); }
  get(t) { const s = Math.max(0, t - this.t0) / 1000, a = this.x0 - this.to, b = this.v0 + this.K * a; return [a + b * s, b, Math.exp(-this.K * s)]; }
  at(t) { const [a, , e] = this.get(t); return this.to + a * e; }
  speed(t) { const [a, b, e] = this.get(t); return (b - this.K * a) * e; }
  go(to, t) { const x0 = this.at(t), v0 = this.speed(t); Object.assign(this, { x0, v0, to, t0: t, K: this.own / pace.slow }); }
  // 多少毫秒以后离终点不到 fine：肉眼已经停了
  land(fine) { const a = Math.abs(this.x0 - this.to), b = Math.abs(this.v0 + this.K * (this.x0 - this.to)), K = this.K; let lo = b ? Math.max(0, 1 / K - a / b) : 0, hi = 21 / K; while (hi - lo > .006) { const m = (lo + hi) / 2; (a + b * m) * Math.exp(-K * m) <= fine ? hi = m : lo = m; } return Math.max(40, hi * 1000); }
  // 变成 linear()：弯得急的地方点密，直的地方点疏。走完以后再原地留 TAIL 毫秒：浏览器在动画结束前 40 毫秒会每一帧都把样式重算一遍，等不到那时候我们就收走了
  curve(D, span = 1) {
    const K = this.K, p = [], put = s => p.push(`${+(this.at(this.t0 + s) / span).toFixed(5)} ${+(s / (D + TAIL) * 100).toFixed(3)}%`);
    for (let s = 0; s < D;) { put(s); const [a, b, e] = this.get(this.t0 + s), bend = K * e / Math.abs(span) * Math.max(Math.abs(K * a - 2 * b), .4 * (K * Math.abs(a) + Math.abs(b))); s += Math.max(1.5, Math.min(50 * pace.slow, 1000 * Math.sqrt(.0012 / (bend + 1e-6)))); }
    const end = +(this.to / span).toFixed(5); return `linear(${p},${end} ${+(D / (D + TAIL) * 100).toFixed(3)}%,${end} 100%)`;
  }
}
// 先全部建好，再一起开。边建边开的话，每建一条浏览器都要重算一遍样式。
// 从停着的地方起步的不写起点时间：浏览器等第一张画面真的出来了才开始数，主线程再忙，第一眼也是起点。半路改主意的要接着当下走，得写明。
// started 会收到真正的起点时间
function play(jobs, t, wait, started) {
  const made = jobs.map(([el, frames, D, easing]) => new Animation(new KeyframeEffect(el, frames, { duration: D + TAIL, easing, fill: 'both' }), document.timeline));
  for (const a of made) wait ? a.play() : a.startTime = t;
  wait ? made[0].ready.then(a => a.startTime !== null && started(a.startTime), () => {}) : started(t); return made;
}

// 这一帧排完版、马上要画的那一刻。requestAnimationFrame 还不够晚：别人排在它后面忙上一阵，就又对不上了。返回一个取消的函数
const brink = f => { const ro = new ResizeObserver(() => { ro.disconnect(); f(); }); ro.observe(document.documentElement); return () => ro.disconnect(); };
// 让几根弹簧一起改去向。make 按当时的弹簧排出动画和时长；keep 收下建好的动画，或者排着队的那一帧；started 收到真正的起点
function turn(springs, goals, make, keep, started, framed) {      // framed：现在就在"快要画了"的那一刻，不用再等
  const t = performance.now(), was = springs.map(s => Object.assign(new Spring(), s)), wait = springs.every(s => Math.abs(s.speed(t)) < 1e-3);
  const begin = t => { const [jobs, D] = make(); if (wait) for (const s of springs) s.t0 = Infinity; keep(play(jobs, t, wait, at => { for (const s of springs) s.t0 = at; started(at, D); }), null); };
  const go = () => { const now = performance.now(); springs.forEach((s, i) => { Object.assign(s, was[i]); s.go(goals[i], now); }); begin(now); };
  if (framed && !wait) return go(); springs.forEach((s, i) => s.go(goals[i], t)); wait ? begin(t) : keep([], brink(go));
}
// 不影响第一张画面的事，等它画出来以后再做
const after = f => requestAnimationFrame(() => setTimeout(f));

// ---------- 量 ----------
// 一样东西占多大：自己有底色、边框的，按盒子算；只有字的，按字算。这样居中、靠右、占满一行都不用另外交代。
const CLEAR = 'rgba(0, 0, 0, 0)', range = document.createRange();
function measure(root, ox, oy, z = 1, parts = root.querySelectorAll('[data-part]')) {
  const out = new Map();
  for (const el of parts) {
    const name = el.dataset.part; if (out.has(name) || !el.checkVisibility()) continue;
    const cs = getComputedStyle(el), r = el.getBoundingClientRect(), text = !!el.textContent.trim();
    const solid = cs.backgroundColor !== CLEAR || cs.backgroundImage !== 'none' || parseFloat(cs.borderTopWidth) > 0 || el.matches('img,svg,video,canvas,iframe');
    let c = r; if (!solid) { range.selectNodeContents(el); const q = range.getBoundingClientRect(); if (q.width) c = q; }
    const [px, py] = cs.transformOrigin.split(' ').map(parseFloat), rtl = cs.direction === 'rtl', al = cs.textAlign;
    const side = al === 'center' ? .5 : al === 'right' || al === (rtl ? 'start' : 'end') ? 1 : 0;
    out.set(name, { el, side, size: !solid && text ? parseFloat(cs.fontSize) : c.width / z, byFont: !solid && text, x: (c.left - ox) / z, y: (c.top - oy) / z, w: c.width / z, h: c.height / z, px: (r.left - ox) / z + px, py: (r.top - oy) / z + py, opacity: +cs.opacity, translate: cs.translate, scale: cs.scale, snap: solid && [dot(r.right) - dot(r.left) - r.width, dot(r.bottom) - dot(r.top) - r.height].map(v => v / z) });
  }
  return out;
}
// 一页里可能有好几张卡片，零件都同名。先认同一张脸里的，再认散在页面上的，别的门里的不算
const partsOf = (page, face) => { const all = [...page.querySelectorAll('[data-part]')]; return [...all.filter(e => face?.contains(e)), ...all.filter(e => !e.closest('[data-k-door],.k-face'))]; };
// 从自己往外，一层层叠到不透明为止，就是看上去的底色
function ground(el) { const out = []; for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (c === CLEAR) continue; out.push(c); if (!/\/|^rgba/.test(c)) break; } const last = out.pop() ?? 'Canvas'; return [...out.map(c => `linear-gradient(${c} 0 0)`), last].join(','); }

// ---------- 照样子留一份 ----------
// 换页的那一刻，旧样子要接着露一小会儿，新样子才叠得上去，第一帧才和点之前一模一样。留的是一份不能碰的复制品，活的那份只有一个。
const all = el => [el, ...el.querySelectorAll('*')].filter(e => !e.classList.contains('k-hit'));
const BOX = ['color', 'background-color', 'background-image', 'opacity', 'display', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'row-gap', 'column-gap', 'width', 'height', 'border-top-color', 'box-shadow', 'filter', 'translate', 'scale', 'rotate', 'fill', 'stroke'];
const TEXT = ['font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'word-spacing', 'text-align', 'text-transform', 'text-decoration-line', 'text-decoration-color', 'white-space-collapse', 'text-wrap-mode', 'direction'], LOOK = [...BOX, ...TEXT];
const wordy = e => { for (let n = e.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && n.data.trim()) return true; return false; };      // 自己身上直接有字的，才比字体那一组
const styles = el => all(el).map((e, i) => { const cs = getComputedStyle(e); return (i && !wordy(e) ? BOX : LOOK).map(p => cs.getPropertyValue(p)); });
function copy(el) {
  const c = el.cloneNode(true), was = el.querySelectorAll('canvas,video,iframe');
  if (was.length) c.querySelectorAll('canvas,video,iframe').forEach((e, i) => { const o = was[i], flat = document.createElement('canvas'); flat.className = e.className; flat.style.cssText = e.style.cssText; if (o.tagName !== 'IFRAME') { flat.width = o.videoWidth || o.width; flat.height = o.videoHeight || o.height; try { flat.getContext('2d').drawImage(o, 0, 0, flat.width, flat.height); } catch {} } e.replaceWith(flat); });      // 画布和视频照当下的样子画一张；内嵌的网页留空，不然会又加载一遍
  c.querySelectorAll('.k-hit').forEach(e => e.remove());
  for (const e of [c, ...c.querySelectorAll('[id],[name]')]) { e.removeAttribute('id'); e.removeAttribute('name'); }
  c.inert = true; c.setAttribute('aria-hidden', 'true'); return c;
}
// 搬了家的复制品，会丢掉鼠标悬停、外层给的字号和颜色。逐个比，不一样的补上
const OURS = new Set(['background-color', 'border-top-color', 'box-shadow', 'translate', 'scale', 'rotate', 'width', 'height']);      // 最外面那层的这几样归窗口管
const freeze = (c, was) => { const fix = []; all(c).forEach((e, i) => { const cs = getComputedStyle(e); was[i]?.forEach((v, j) => { const p = LOOK[j]; if (!(i === 0 && OURS.has(p)) && cs.getPropertyValue(p) !== v) fix.push([e, p, v]); }); }); for (const [e, p, v] of fix) e.style.setProperty(p, v); return fix.length; };

// 门所在的那一页自己可能也在动。要收回去的，得对准它停稳以后的位置，不是眼下看到的位置
function settled(door, r) { let x = 0, y = 0; for (let e = door; e && e !== now.root; e = e.parentElement) if (e.getAnimations().length) { const [a, b] = getComputedStyle(e).translate.split(' ').map(parseFloat); x += a || 0; y += b || 0; } return new DOMRect(r.left - x, r.top - y, r.width, r.height); }
function look(door, rest) {
  const seen = door.getBoundingClientRect(), r = rest ? settled(door, seen) : seen, cs = getComputedStyle(door), n = k => parseFloat(cs[k]) || 0, out = cs.boxSizing === 'border-box';
  // 原来的宽高要带小数。offsetWidth 是取整的，拿它算缩放会差千分之一，一整行字就糊了
  const w = n('width') + (out ? 0 : n('paddingLeft') + n('paddingRight') + n('borderLeftWidth') + n('borderRightWidth')), h = n('height') + (out ? 0 : n('paddingTop') + n('paddingBottom') + n('borderTopWidth') + n('borderBottomWidth')), k = r.width / w, z = Math.abs(k - 1) < 1e-4 ? 1 : k;
  let radius = ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'].map(k => n(`border${k}Radius`)); const [a, b, c, d] = radius, f = Math.min(1, r.width / (a + b || 1), r.width / (c + d || 1), r.height / (a + d || 1), r.height / (b + c || 1));
  radius = radius.map(v => v * f * z);
  return { door, r, z, w, h, radius, border: ['Top', 'Right', 'Bottom', 'Left'].map(k => [n(`border${k}Width`) * z, cs[`border${k}Style`], cs[`border${k}Color`]]), ground: ground(door), copy: copy(door), styles: styles(door), parts: measure(door, seen.left, seen.top, z) };
}

// ---------- 窗口 ----------
// 每一页都住在一扇窗里：四层盒子，一层管一个圆角，动的时候全部只做平移。停稳以后身上什么都不留，就是一页普通的网页。
const wins = new Map(), win = key => wins.get(key) ?? (wins.set(key, new Win(key)), wins.get(key));
const even = Array.from({ length: 21 }, (_, i) => i / 20);
class Win {
  constructor(key) { Object.assign(this, { key, p: new Spring(1), z: 0, door: null, anims: [], extra: [], timer: 0 }); }
  attach(el) { this.el = el; this.boxes = []; for (let e = el.firstElementChild; this.boxes.length < 4; e = e.firstElementChild) this.boxes.push(e); this.frame = this.boxes[3].firstElementChild; this.page = this.frame.firstElementChild; }
  get moving() { return this.anims.length > 0 || !!this.queued; }
  raise() { this.z = ++top; this.el.style.zIndex = this.z; }
  done() { this.p.x0 = this.p.to; this.p.v0 = 0; if (this.moving || this.extra.length) this.clear(); this.aside(false); this.from = this.ins = null; }
  clear() { if (this.door) delete this.door.dataset.still; clearTimeout(this.timer); this.queued?.(); this.queued = null; this.sunk = false; for (const a of this.anims) a.cancel(); for (const e of this.extra) e.remove(); this.anims = []; this.extra = []; for (const b of [...this.boxes, this.frame]) b.style.borderRadius = b.style.overflow = b.style.inset = ''; }
  add(parent, css, node = document.createElement('div')) { node.style.cssText += css; parent.append(node); this.extra.push(node); return node; }

  // 起步。停着的，从第一张画面出来的那一刻算起。正在动的，等到下一帧快要画的时候才掉头：在那之前主线程要是忙，屏幕上还在照原路走，从点下去那一刻算就会一下子跳回来
  run(jobs, to, fine, framed, own = []) {
    this.end = Infinity; clearTimeout(this.timer);
    turn([this.p], [to], () => { const lay = (l, p, fine) => { if (!l.length) return []; const D = p.land(fine), easing = p.curve(D); return l.map(([el, f]) => [el, f, D, easing]); }, q = new Spring(0); q.go(1, 0); const all = [...lay(jobs, this.p, fine), ...lay(own, q, 4e-4)]; return [all, Math.max(...all.map(j => j[2]))]; }, (anims, queued) => { this.anims = anims; this.queued = queued; }, (at, D) => { this.end = at + D; this.timer = setTimeout(() => settle(this), at + D + 24 - performance.now()); }, framed);
  }
  // 按需加载的页面，正文来得比窗口晚：来了就从当下重新排一遍，该飞过去的照样飞过去
  filled() { this.whole = true; if (!this.bare) return; this.bare = false; requestAnimationFrame(() => { if (this.key === now.key) seat(this.key); if (this.moving && this.p.to) { const u = this.p.at(document.timeline.currentTime); this.clear(); this.start(1, this.from, u); } }); }

  // late：正文来晚了，窗口已经走了几成。来之前两边都该有的东西先跟着窗口左上角留着；来了以后，里面的东西另起一根弹簧，从停着的地方重新起步，窗口走它自己的
  start(to, S, late = 0) {
    if (!to) sink(this); this.from = S; this.bare = !this.whole; const between = this.between ?? {}, face = doors.get(this.door)?.slot.mine, spare = this.bare && S.copy.cloneNode(true); this.door.dataset.still = '';      // 被窗口盖着的门先别放过渡：悬停的底色在底下慢慢褪，没人看得见，却要一直重画
    if (getComputedStyle(this.page).backgroundColor === CLEAR) this.page.style.background = ground(this.el);      // 页面没铺满时，露出来的是应用的底色，不是底下那一页
    const st = this.el.getBoundingClientRect(), W = st.width, H = st.height, F = measure(this.page, st.left, st.top, 1, partsOf(this.page, face && [...slots.values()].find(s => s.big && s.owner === this.key && s.url === face.url)?.el));
    const l = dot(S.r.left - st.left), t = dot(S.r.top - st.top), r = W - dot(S.r.right - st.left), b = H - dot(S.r.bottom - st.top), out = Math.ceil(Math.max(...S.radius) * .3);
    // 走到头时往外多一点点（out），圆角正好落在屏幕外面，不用另外收。盒子自己也要跟着大一圈，不然一边往外挪，对面就少盖一条
    // 四条边离屏幕边多远。半路换了目标的，从眼下的位置接着走，不从新目标重算
    const D = [t, r, b, l], u0 = this.p.at(performance.now()), was = this.ins?.(u0), A = was && to && u0 < .98 ? was.map(v => v / (1 - u0)) : D, Z = was && !to && u0 > .02 ? D.map((v, i) => v + (was[i] - v) / u0) : [0, 0, 0, 0];
    const ins = this.ins = u => A.map((v, i) => mix(v, Z[i], u)), wide = u => { const [, r, , l] = ins(u); return W - l - r; }, tall = u => { const [t, , b] = ins(u); return H - t - b; }, vwide = late ? () => W : wide, vtall = late ? () => H : tall;
    const edge = u => ins(u).map(v => v - out * u + out); this.boxes[0].style.inset = -out + 'px'; this.frame.style.inset = `0 ${2 * out}px ${2 * out}px 0`;
    const at2 = [0, 1], jobs = [], job = (el, f, at = at2) => jobs.push([el, at.map(u => ({ offset: u, ...f(u) }))]), px = (x, y) => ({ translate: `${r3(x)}px ${r3(y)}px` });
    const own = [], act = (el, f, at = at2) => (late ? own : jobs).push([el, at.map(u => ({ offset: u, ...f(u) }))]);      // 里面的东西
    [['TopLeft', ([t, , , l]) => px(l, t)], ['BottomRight', ([t, r, b, l]) => px(-r - l, -b - t)], ['TopRight', ([t, , b]) => px(0, t + b)], ['BottomLeft', ([t, r, b, l]) => px(l + r, -b - t)]].forEach(([c, f], i) => { const box = this.boxes[i]; box.style.overflow = 'hidden'; box.style[`border${c}Radius`] = S.radius[[0, 2, 1, 3][i]] + 'px'; job(box, u => f(edge(u))); });
    job(this.frame, u => { const [, , B, L] = edge(u), [T, , , l] = ins(u); return px(l - L + out, T + B + out); });

    // 旧样子：铺满窗口的底色，上面是那张卡片的复制品
    const fx = S.r.left - st.left - l, fy = S.r.top - st.top - t;      // 卡片不在整像素上时差的那一点，不带上第一帧会挪
    const old = this.add(this.frame, `position:absolute;inset:${-out}px;pointer-events:none`), base = this.add(old, `position:absolute;inset:0;background:${S.ground}`), c = this.add(old, '', S.copy); old.dataset.still = ''; if (spare) S.copy = spare;
    c.style.cssText += `;position:absolute;margin:0;box-sizing:border-box;left:${out + fx}px;top:${out + fy}px;width:${S.w}px;height:${S.h}px;overflow:visible;background-color:transparent;border-color:transparent;box-shadow:none;border-radius:0;translate:none;rotate:none;transform:none;scale:${S.z};transform-origin:0 0`;
    this.fixed = freeze(c, S.styles); job(base, u => ({ opacity: u ? 0 : 1 }), [0, .2, 1]);      // 旧底色盖在新零件上面，所以要在旧零件开始淡出之前就走完，不然两份叠到一半会发白
    // 边框跟着窗口的边走：四根细条，各带一个圆角
    if (S.border.some(b => b[0])) {
      const w4 = this.boxes[3], R = S.radius, [T, Ri, B, L] = S.border, side = (n, b) => (b[0] ? `border-${n}:${b[0]}px ${b[1]} ${b[2]};` : ''), thick = i => Math.max(R[i], 2) + 'px';
      const strip = (css, move) => { const h = this.add(w4, 'position:absolute;inset:0;pointer-events:none'); this.add(h, 'position:absolute;box-sizing:border-box;' + css); job(h, u => ({ ...move(edge(u)), opacity: 1 - u })); };
      strip(`left:0;top:0;width:100%;height:${thick(0)};border-top-left-radius:${R[0]}px;${side('top', T)}${side('left', L)}`, ([t, , b]) => px(0, t + b));
      strip(`right:0;top:0;height:100%;width:${thick(1)};border-top-right-radius:${R[1]}px;${side('top', T)}${side('right', Ri)}`, ([t, r, b, l]) => px(-r - l, t + b));
      strip(`right:0;bottom:0;width:100%;height:${thick(2)};border-bottom-right-radius:${R[2]}px;${side('bottom', B)}${side('right', Ri)}`, ([, r, , l]) => px(-r - l, 0));
      strip(`left:0;bottom:0;height:100%;width:${thick(3)};border-bottom-left-radius:${R[3]}px;${side('bottom', B)}${side('left', L)}`, () => px(0, 0));
    }

    // 两边都有的东西：旧的那份和新的那份叠着走同一条路。离哪个角近，就挂在哪个角上
    const inCopy = new Map([...c.querySelectorAll('[data-part]')].map(e => [e.dataset.part, e])); let both = [];
    for (const [name, f] of F) {
      const s = S.parts.get(name), se = inCopy.get(name); if (!s || !se || !s.w || !f.w) continue;
      // 静止时浏览器会把盒子的边凑到整像素，动画时不凑，图的边上会漏一条缝。复制品照静止时的大小摆，差的那点用外边距补回来
      if (s.snap && s.snap.some(v => Math.abs(v) > .01)) { const cs = getComputedStyle(se), [dw, dh] = s.snap, box = cs.boxSizing === 'border-box'; if (box) Object.assign(se.style, { width: parseFloat(cs.width) + dw + 'px', height: parseFloat(cs.height) + dh + 'px', marginRight: parseFloat(cs.marginRight) - dw + 'px', marginBottom: parseFloat(cs.marginBottom) - dh + 'px', maxWidth: 'none', maxHeight: 'none' }); }
      const k = s.size / f.size * S.z, line = between[name], q = u => (line ? seg(u, ...line) : u), P = [f.x + f.side * f.w, f.y], Q = [fx + (s.x + f.side * s.w) * S.z, fy + s.y * S.z], vw = vwide(0), vh = vtall(0), right = Q[0] > vw / 2 && P[0] > W / 2, low = Q[1] > vh / 2 && P[1] > H / 2;
      const goal = u => [right ? vwide(u) - mix(vw - Q[0], W - P[0], q(u)) : mix(Q[0], P[0], q(u)), low ? vtall(u) - mix(vh - Q[1], H - P[1], q(u)) : mix(Q[1], P[1], q(u))];
      const rect = u => { const [x, y] = goal(u), g = mix(k, 1, q(u)); return [x - f.side * f.w * g, y, f.w * g, f.h * g]; };      // 新的那份这一刻占哪
      both.push({ f, s, se, k, q, line, P, goal, rect });
    }
    // 两头都不挨着、路上却会撞到一起的，小的那个不走路：原地淡出，到位再淡入。自己写了时间轴的听他的
    const lap = (a, b) => Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1])) / (Math.min(a[2] * a[3], b[2] * b[3]) || 1);
    for (const a of both) for (const b of both) if (a !== b && !a.line && a.f.w * a.f.h < b.f.w * b.f.h && !(lap(a.rect(0), b.rect(0)) > .1) && !(lap(a.rect(1), b.rect(1)) > .1) && even.some(u => lap(a.rect(u), b.rect(u)) > .1)) a.cross = true;
    both = both.filter(m => !m.cross);
    // 让 m 上的 ref 这一点落在 local(goal(u))，同时缩放到 size。自己原来写的 translate 和 scale 留着，叠在上面
    const put = (m, ref, size, local) => { const [bx = '0px', by = '0px'] = m.translate === 'none' ? [] : m.translate.split(' '), bs = m.scale === 'none' ? [1] : m.scale.split(' ').map(Number); return u => { const [x, y] = local(u), g = size(u); return { translate: `calc(${bx} + ${r3(x - m.px - g * (ref[0] - m.px))}px) calc(${by} + ${r3(y - m.py - g * (ref[1] - m.py))}px)`, scale: bs.map(v => Math.round(v * g * 1e5) / 1e5).join(' ') }; }; };
    for (const { f, s, se, k, q, line, P, goal, rect } of both) {
      // 窗口装得下新的那份了，才换过去。两份换行不一样时，早换会被边切掉
      const fits = u => { const [x, , w] = rect(u); return x > -1.5 && x + w < vwide(u) + 1.5; }, from = Math.min(.6, Math.max(.2, ...even.filter(u => u < 1 && !fits(u)).map(u => u + .05))), at = [...new Set([...(line ? even : at2), r3(from - .15), r3(from), r3(from + .2)])].sort((a, b) => a - b);
      const nu = put(f, P, u => mix(k, 1, q(u)), goal), was = put(s, [s.x + f.side * s.w, s.y], u => mix(1, 1 / k * S.z, q(u)), u => { const [x, y] = goal(u); return [(x - fx) / S.z, (y - fy) / S.z]; });
      act(f.el, u => ({ ...nu(u), opacity: f.opacity * cl((u - from + .15) / .15) }), at); act(se, u => ({ ...was(u), opacity: s.opacity * cl((from + .2 - u) / .2) }), at);
    }
    // 只有一边有的：旧的先走，新的等窗口快装得下了再来。带着上面那些东西的外层不能动，动了会连它们一起淡
    // 屏幕外面的反正看不见，不建动画：一页平铺三百段，只管露着的那十几段
    const off = r => r.bottom <= st.top || r.top >= st.bottom || r.right <= st.left || r.left >= st.right;
    const dig = (el, keep, out = []) => { for (const e of el.children) { if (keep.includes(e)) continue; if (keep.some(p => e.contains(p))) dig(e, keep, out); else { const r = e.getBoundingClientRect(), flat = !r.width && !r.height; if (flat && getComputedStyle(e).display === 'contents') dig(e, keep, out); else if (!off(r)) out.push(e); } } return out; }, shade = l => l.map(e => [e, +getComputedStyle(e).opacity]);
    const pairs = both.map(m => m.se), named = this.bare || late ? [...inCopy.values()] : pairs, gone = shade(dig(c, named)), come = shade(dig(this.page, both.map(m => m.f.el)));
    // 只有一边有的也不钉在原地：离哪个零件最近就跟着它走，在它右边跟它的右边，在它下面跟它的下边。不然图一长大就压住自己的名字，新的又要等很久才放得下，中间空一大块
    const o = this.frame.getBoundingClientRect(), box = r => [r.left - o.left, r.top - o.top, r.width, r.height], gap = (a, b) => Math.hypot(Math.max(a[0] - b[0] - b[2], b[0] - a[0] - a[2], 0), Math.max(a[1] - b[1] - b[3], b[1] - a[1] - a[3], 0));
    const follow = (e, t) => {
      const cs = getComputedStyle(e); if (!both.length || cs.display === 'inline') return null; const r = box(e.getBoundingClientRect()), m = both.reduce((x, y) => (gap(y.rect(t), r) < gap(x.rect(t), r) ? y : x)), a = m.rect(t), right = r[0] >= a[0] + a[2] - 1, low = r[1] >= a[1] + a[3] - 1;
      const edge = u => { const b = m.rect(u); return [b[0] + right * b[2], b[1] + low * b[3]]; }, from = edge(t), [bx = '0px', by = '0px'] = cs.translate === 'none' ? [] : cs.translate.split(' ');
      return { at: m.line ? even : [], by: u => { const b = edge(u); return [b[0] - from[0], b[1] - from[1]]; }, css: u => { const b = edge(u); return { translate: `calc(${bx} + ${r3(b[0] - from[0])}px) calc(${by} + ${r3(b[1] - from[1])}px)` }; } };
    };
    // 每一块自己算：窗口长到装得下它的字了，它才出来。整行宽的不能等到最后，七成就放行
    const ready = (e, f) => { range.selectNodeContents(e); const r = box(range.getBoundingClientRect()), fits = u => { const [x, y] = f?.by(u) ?? [0, 0]; return r[0] + x > -1 && r[1] + y > -1 && r[0] + x + r[2] < vwide(u) + 1 && Math.min(r[1] + y + 24, H) < vtall(u) + 1; }; let u = 1; for (const v of [...even].reverse()) { if (!fits(v)) break; u = v; } return Math.min(.72, Math.max(both.length ? .3 : .2, u)); };
    const outs = gone.map(([e]) => follow(e, 0)), paths = come.map(([e]) => follow(e, 1)), starts = come.map(([e], i) => r3(ready(e, paths[i]))), mixed = (f, ...at) => [...new Set([...(f?.at ?? []), ...at])].sort((a, b) => a - b), first = starts.length ? Math.min(...starts) : .4, fade = both.length ? [Math.max(.1, first - .3), Math.max(.45, first + .05)] : [.05, .3];      // 旧的等新的来了再走，中间不留空
    if (late) for (const e of named) if (!pairs.includes(e)) act(e, u => ({ opacity: u ? 0 : +getComputedStyle(e).opacity }), [0, .3, 1]);      // 留着的，新页面里却没有它
    const dim = late ? cl((.3 - late) / .25) : 1;      // 正文来之前已经淡了多少
    gone.forEach(([e, o], i) => act(e, u => ({ ...outs[i]?.css(u), opacity: o * dim * cl((fade[1] - u) / (fade[1] - fade[0])) }), mixed(outs[i], 0, ...fade, 1)));
    come.forEach(([e, o], i) => act(e, u => ({ ...paths[i]?.css(u), opacity: o * cl((u - starts[i]) / .27) }), mixed(paths[i], 0, starts[i], r3(starts[i] + .27), 1)));

    this.S = { ins, out }; this.run(jobs, to, .3 / Math.max(l, t, r, b, 1), late > 0, own);
    after(() => { if (this.moving) this.aside(!this.p.to); });
  }
  // 正在收的窗让开鼠标，底下的先算。这个样式会传给里面每一个元素，一页一千个就要全过一遍，所以不挤在第一张画面之前做，收好以后也趁看不见才还原
  aside(on) { const v = on ? 'none' : ''; if (this.page.style.pointerEvents !== v) this.page.style.pointerEvents = v; }
  // 没有门可以去：整页淡进淡出
  fade(to) { this.run([[this.el, [{ opacity: 0 }, { opacity: 1 }]]], to, .004); }
}
// 现在该露着哪几页：从最上面往下数，数到一页已经铺满、不再动的为止，再往下的反正看不见
function needed() { const out = []; for (const w of now.shown.map(win).sort((a, b) => b.z - a.z)) { if (!w.p.to && !w.moving) continue; out.push(w.key); if (w.p.to && !w.moving) break; } return out; }
function show(href, shown) {
  const same = href === now.href && shown.length === now.shown.length && shown.every(k => now.shown.includes(k)); Object.assign(now, { href, shown });
  let up = false, down = false; for (const f of live) { const r = rouse(f); up ||= r > 0; down ||= r < 0; }
  if (up) stale = true; if (!same || up) flushSync(() => { if (!same) now.set({ href, shown }); if (up) now.refresh(); });
  if (down && !up) startTransition(now.refresh);      // 要醒的赶在画出来之前；要睡的不急，反正已经看不见了，让 React 有空再做
  for (const [k, w] of wins) if (!shown.includes(k)) w.done();
}
function settle(w) { w.done(); show(now.href, needed()); const floor = Math.max(0, ...now.shown.map(win).filter(w => w.p.to && !w.moving).map(w => w.z)); for (const g of ghosts) if (g.z < floor) drop(g); homeless(); }
// 应用里有圆盘，这一页却没给它留空位：多半是漏写了，开发时说一声
const told = new Set(), homeless = () => { if (process.env.NODE_ENV === 'production' || !anchor || told.has(now.key) || !win(now.key).whole || [...spots].some(s => s.owner === now.key)) return; told.add(now.key); console.error(`${now.key} 这一页没给锚点留空位（Spot），它在这一页会缩没`); };

// ---------- 活着的脸 ----------
// 每张脸只由舞台渲染一次，住在自己的盒子里。React 以为这些盒子都排在 .k-air 里，其实盒子已经挪进了门或者页面的空位，当前这一页的空位说了算。
// 只挪盒子，盒子里面全归 React；要拆掉一张时先挪回去，React 那边就一直对得上。
// 不用 createPortal：React 给每个 portal 都挂一百多个事件监听，两百张卡片就是两万八千个。
const live = new Set(), faces = new Map(), slots = new Map(), doors = new Map(), now = { base: '', key: null, href: '', shown: [], clicked: null, still: false, set: () => {}, refresh: () => {}, kept: new Set(), air: null, root: null, pages: [] };
let stale = false, waiting = 0, ids = 0;
// 脸有增减、有睡醒，舞台补渲染一次。一口气建两百张也只补一次，而且赶在画出来之前，不然卡片会先空着露一下
const changed = () => { if (!stale) { stale = true; now.refresh(); } };

function move(slot, el) {
  if (el.parentNode === slot) return;
  if (!el.firstChild || !el.isConnected || !slot.isConnected) return void slot.append(el);      // 空盒子没什么可丢的
  if (slot.moveBefore && !globalThis.noMoveBefore) { getComputedStyle(slot).color; slot.moveBefore(el, null); return; }      // 新空位要先算过一次样式，不然里面的 CSS 动画会从头来
  // 没有 moveBefore 的浏览器：搬之前记下来，搬完还回去。内嵌的网页会重新加载，这个没办法
  const times = el.getAnimations({ subtree: true }).map(a => a.currentTime), scrolls = [...el.querySelectorAll('*')].filter(n => n.scrollTop || n.scrollLeft).map(n => [n, n.scrollTop, n.scrollLeft]), focused = el.contains(document.activeElement) ? document.activeElement : null;
  slot.append(el); el.getAnimations({ subtree: true }).forEach((a, i) => { if (times[i] != null) a.currentTime = times[i]; }); for (const [n, top, left] of scrolls) { n.scrollTop = top; n.scrollLeft = left; } focused?.focus({ preventScroll: true });
}
class Guard extends Component {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  render() { return this.state.broken ? <p>这张没能显示</p> : this.props.children; }
}
const FaceContext = createContext(null), PageContext = createContext(null);
// 先建盒子，盒子到了自己的空位上，再渲染里面：里面的组件一出现就能量到自己真正的大小
const host = f => <div key={f.id} className="k-face" ref={f.ref}>{f.el && <Activity mode={f.awake ? 'visible' : 'hidden'}>{f.body}</Activity>}</div>;
// 待着的那一页露着，脸才醒着。睡着的停掉所有 effect，不跟着重新渲染，状态和 DOM 都留着
const rouse = f => { const on = !!f.want && now.shown.includes(f.want.owner); if (on === f.awake) return 0; f.awake = on; f.node = host(f); return on ? 1 : -1; };
// want 是它现在待着的、或者盒子一建好就要去的空位；door 是把它当成自己内容的那扇门；users 是所有要它的空位，一个都没了才拆
function create(page, params) {
  const f = { id: ++ids, url: page.url(params), el: null, want: null, door: null, users: new Set(), awake: false, open: false, subs: new Set(), sub: g => (f.subs.add(g), () => f.subs.delete(g)), get: () => f.open, turn(open) { if (f.el) f.el.dataset.state = open ? 'open' : 'closed'; if (f.open !== open) { f.open = open; for (const g of f.subs) g(); } } };
  f.ref = el => { if (!el || el === f.el) return; f.el = el; f.turn(f.open); f.want?.take(); f.node = host(f); changed(); };
  f.body = <FaceContext value={f}><Guard><Suspense fallback={null}><page.Face {...page.pick(params)} /></Suspense></Guard></FaceContext>; f.node = host(f);
  live.add(f); faces.set(f.url, [...(faces.get(f.url) ?? []), f]); changed(); return f;
}
const rest = f => { f.want = null; if (f.el) move(now.air, f.el); if (rouse(f)) changed(); };
// 现在是大的样子还是小的样子。只想用 CSS 的，看 data-state 就行，不用这个
const never = () => () => {}, no = () => false;
export const useOpen = () => { const f = useContext(FaceContext); return useSyncExternalStore(f?.sub ?? never, f?.get ?? no); };

// 收拾没人要的脸。空位还露着、或者跟着自己那一页收着，都算还要；那一页没留住，或者门被删了，就不算
function sweep() {
  clearTimeout(waiting);
  waiting = setTimeout(() => {
    let gone = 0;
    for (const f of live) {
      for (const s of f.users) if (!s.on && !(now.kept.has(s.owner) && (!now.shown.includes(s.owner) || s.el.isConnected))) f.users.delete(s);
      if (f.users.size) { if (f.el && !f.el.isConnected) rest(f); continue; }
      if (f.el) now.air.append(f.el); live.delete(f); faces.set(f.url, faces.get(f.url).filter(o => o !== f)); if (!faces.get(f.url).length) faces.delete(f.url); gone++;
    }
    if (gone) changed();
  });
}

// 脸被请走的时候，那扇窗要是正在动，动画也得交给留在原地的那份。不交的话，原地的会一下子跳到头，被请走的那张又带着别人的动画
function hand(w, from, to) {
  if (!w.anims.length) return; const a = all(from), b = all(to), same = a.length === b.length && a.every((e, i) => e.tagName === b[i].tagName), named = new Map(b.map(e => [e.dataset?.part, e])), at = new Map(a.map((e, i) => [e, same ? b[i] : named.get(e.dataset?.part ?? 0)]));
  w.anims = w.anims.map(x => { const e = at.get(x.effect.target); if (!e) return x; const n = new Animation(new KeyframeEffect(e, x.effect.getKeyframes(), x.effect.getTiming()), document.timeline); x.startTime === null ? n.play() : n.startTime = x.startTime; x.cancel(); return n; });
}
class Slot {
  constructor(owner, big) { Object.assign(this, { owner, big, el: null, url: '', mine: null, double: null, on: false }); }
  // 整页要的：先认被点的那张，再找一张没在这一页待着的。门要的：找一张没被同一页里别的门占着的。都没有才新建
  claim(page, params) {
    const before = this.mine, all = faces.get(this.url) ?? [], free = this.big ? f => f.want?.owner !== this.owner : f => f !== now.clicked && !(f.door && f.door !== this && f.door.owner === this.owner && f.door.url === f.url && f.door.el.isConnected);
    const f = this.mine = (this.big && all.includes(now.clicked) && free(now.clicked) && now.clicked) || all.find(free) || create(page, params);
    if (before && before !== f) { before.users.delete(this); if (before.door === this) before.door = null; if (before.want === this) rest(before); }      // 门换了参数，原来那张让出来
  }
  // 把脸请到自己这里。那一页要是还看得见，在原地留一份一模一样的，不然会突然空一块
  take() {
    const f = this.mine, was = f.want; f.want = this; if (!f.el) { f.open = this.big; return; }      // 盒子还没建好，建好了会自己过来
    if (f.el.parentNode !== this.el) { if (was && was !== this && was.on) { was.double?.remove(); was.el.append(was.double = copy(f.el)); hand(win(was.owner), f.el, was.double); } if (now.still) f.el.dataset.still = ''; move(this.el, f.el); if (this.double) hand(win(this.owner), this.double, f.el); }
    this.double?.remove(); this.double = null; f.turn(this.big); if (rouse(f)) changed();
  }
  // 页面收起来时，自己的卡片留在原地跟着一起收，只有借来的要还。两百张全搬走再搬回来，返回就要卡一下。页面还露着却轮到这里，是门自己没了，也还回去
  leave() { this.on = false; this.double?.remove(); this.double = null; const f = this.mine; if (f.want === this && (this.big || f.door !== this || now.shown.includes(this.owner))) rest(f); sweep(); }
}
function useSlot(page, params, big, door) {
  const el = useRef(null), slot = useRef(null), owner = useContext(PageContext).key, url = page.url(params), s = slot.current ??= new Slot(owner, big);
  useInsertionEffect(() => { s.url = url; }, [url]);      // 同一次提交里，先全都报好自己现在要谁，后面认领时才知道哪张脸已经没人要了
  useLayoutEffect(() => {
    s.el = el.current; s.on = true; slots.set(s.el, s); if (!live.has(s.mine) || s.mine.url !== url) s.claim(page, params);
    s.mine.users.add(s); if (!big) s.mine.door = s;
    if (owner === now.key || !s.mine.want?.on) s.take();
    if (door) doors.set(door.current, { url, owner, slot: s });
    return () => { slots.delete(s.el); if (door) doors.delete(door.current); s.leave(); };
  }, [url]);
  return el;
}

// ---------- 给人用的 ----------
// 脸只收网址里写着的那几个参数，而且都是字符串：不管从门里点进来还是直接打开网址，收到的都一样
export const page = (path, parts) => { let pattern; const names = [...path.matchAll(/:(\w+)/g)].map(m => m[1]); return { path, get pattern() { return pattern ??= new URLPattern({ pathname: now.base + path }); }, pick: p => Object.fromEntries(names.map(k => [k, String(p[k])])), url: p => now.base + path.replace(/:(\w+)/g, (_, k) => encodeURIComponent(p[k])), ...parts }; };
const plain = v => { try { return decodeURIComponent(v); } catch { return v; } };
const find = (pages, href) => { for (const p of pages) { const m = p.pattern.exec(href); if (m) return { page: p, params: Object.fromEntries(Object.entries(m.pathname.groups).map(([k, v]) => [k, plain(v)])) }; } };
const keyOf = href => new URL(href, location.href).pathname;

// 门就是一个普通的盒子，类名、样式、ref 照常传。真链接垫在内容下面，里面的按钮照常能点
export function Door({ to, params = {}, ref, children, ...rest }) {
  const el = useRef(null), slot = useSlot(to, params, false, el);
  return <div data-k-door="" ref={n => { el.current = n ?? el.current; if (typeof ref === 'function') ref(n); else if (ref) ref.current = n; }} {...rest}><a className="k-hit" href={to.url(params)} aria-label={rest['aria-label']} /><div className="k-slot" ref={slot} /></div>;
}
export function PageFace({ page: p, params: q, ...rest }) { const here = useContext(PageContext), slot = useSlot(p ?? here.page, q ?? here.params, true); return <div {...rest}><div className="k-slot" ref={slot} /></div>; }
// 两种样子里都有的东西，起同一个名字。className 可以写成函数，收到"现在是不是打开的"：只有它自己重新渲染，整张卡片不用跟着跑
export function Part({ name, asChild, as: Tag = 'div', className, children, ...rest }) {
  const f = useContext(FaceContext), live = typeof className === 'function', open = useSyncExternalStore(live && f ? f.sub : never, live && f ? f.get : no); const mine = live ? className(open) : className; if (!asChild) rest.className = mine; else if (mine) rest.className = `${Children.only(children).props.className ?? ''} ${mine}`.trim();
  return asChild ? cloneElement(Children.only(children), { 'data-part': name, ...rest }) : <Tag data-part={name} {...rest}>{children}</Tag>; }

// ---------- 点击归谁 ----------
// 规矩和小样里的一样。平时不跑，按下的那一刻才查：点在哪样东西上、它露清楚了没有、是不是手抖的第二下。锁写在页对象上，只在这时读，改了谁也不用重画。
const LAG = 350, AGAIN = 500, NEAR = 24, NEED = { none: 0, shake: .001, clear: .8 }, PRESS = 'a,button,input,select,textarea,label,summary,[role=button],[role=switch],[role=tab],[role=menuitem],[role=checkbox],[data-k-door]';
const inside = (r, x, y) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom, linkOf = door => door.querySelector(':scope>.k-hit');
let last = null, pressed = { t: -1e9, x: 0, y: 0 }, verdict = null;
const clearness = el => { let v = 1; for (let e = el; e && !e.classList.contains('k-win'); e = e.parentElement) v *= +getComputedStyle(e).opacity; return v; };      // 自己和外面每一层乘起来，露出几成
function judge(t, x, y, target) {
  const leaving = [...wins.values()].some(w => !w.p.to && w.el?.contains(target)), lock = win(now.key).lock ?? 'shake', again = last && t - last.t < AGAIN && Math.hypot(x - last.x, y - last.y) < NEAR, el = leaving ? null : target.closest?.(PRESS), door = el?.closest('[data-k-door]'), always = !target.closest?.('.k-win');
  if (always) return {};      // 一直在台上的，任何时候都能点
  if (again && lock !== 'none') return { drop: '同一个地方连点两下，底下换成了别的' };
  // 刚被盖住的同级，0.35 秒内按它刚才的位置算：人是看着盖住之前的画面点的
  const left = last && t - last.t < LAG && last.doors.find(([d, r]) => d !== last.door && d.isConnected && inside(r, x, y))?.[0];
  if (left && left !== door && (lock !== 'none' || !el)) return { go: linkOf(left) };
  if (!el) {      // 正在收的窗让开，底下的先算；底下没有别的，点它还露着的地方，就是又要它
    for (const w of [...wins.values()].filter(w => w.moving && !w.p.to && w.door?.isConnected).sort((a, b) => b.z - a.z)) { const a = w.boxes[0].getBoundingClientRect(), b = w.boxes[1].getBoundingClientRect(); if (w.p.at(t) > .02 && inside({ left: a.left, top: a.top, right: b.right, bottom: b.bottom }, x, y)) return { go: linkOf(w.door) }; }
    return {};
  }
  if (again && el.href && keyOf(el.href) === last.from) return { drop: '连点的第二下不走回头路' };
  return clearness(el) >= NEED[lock] ? { el } : { drop: '还没露清楚' };
}
const guard = {
  pointerdown(e) { if (e.button || !e.isPrimary || !e.target.closest('[data-k-stage]')) return; pressed = { t: e.timeStamp, x: e.clientX, y: e.clientY }; verdict = judge(e.timeStamp, e.clientX, e.clientY, e.target); globalThis.kineko.verdict = { ...verdict, t: e.timeStamp }; if (verdict.drop || verdict.go) { e.preventDefault(); e.stopImmediatePropagation(); } },
  mousedown(e) { if (verdict?.drop || verdict?.go) { e.preventDefault(); e.stopImmediatePropagation(); } },
  // 人按一下要八九十毫秒，这中间窗口可能正好从底下经过，浏览器就会把这一下算到别人头上，甚至谁都不算。按下时点中的是谁，就是谁；手自己挪开了的不算
  click(e) {
    if (!e.isTrusted || !e.detail || !verdict) return; const v = verdict, held = Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) < NEAR; verdict = null;
    const go = v.go ?? (held && v.el?.isConnected && !v.el.contains(e.target) ? v.el : null); if (!v.drop && !go) return; e.preventDefault(); e.stopImmediatePropagation(); go?.click();
  },
  keydown(e) { if (e.repeat && (e.key === 'Enter' || e.key === ' ') && e.target.closest?.('[data-k-stage]') && !e.target.matches('input,textarea,select,[contenteditable]')) e.preventDefault(); },
};

// ---------- 舞台 ----------
// 每一页自己兜住"还在加载"：窗口先开，正文后到。不兜的话会一路冒到应用最外层，整个舞台都没了
const Ready = ({ id }) => { useLayoutEffect(() => win(id).filled(), [id]); return null; };
const Frame = memo(function Frame({ id, children }) {
  const ref = useRef(null); useLayoutEffect(() => { win(id).attach(ref.current); return () => win(id).clear(); }, [id]);
  return <div className="k-win" ref={ref}><div><div><div><div><div><div className="k-page"><Suspense fallback={null}>{children}<Ready id={id} /></Suspense></div></div></div></div></div></div></div>;
});
// 通往某一页的门。有好几扇时先要看得见的
const doorTo = (key, owner) => { const all = [...doors].filter(([, d]) => d.owner === owner && d.url === key).map(([el]) => el); return all.find(el => { const r = el.getBoundingClientRect(); return r.width && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth; }) ?? all[0]; };

// 往前点，就一直往前。一页只有一扇窗，要是它还在台上（铺在底下，或者正往别处收），原地就留一个替身：样子一样，走到一半的动画替它走完，活的那扇从刚点的卡片重新长出来。
// 替身走完了、或者被盖严了就拿掉
const ghosts = new Set(), drop = g => { ghosts.delete(g); clearTimeout(g.timer); g.anims.forEach(a => a.cancel()); g.el.remove(); };
function ghost(w) {
  const el = copy(w.el), g = { el, z: w.z, door: w.door, p: w.p, anims: [], timer: 0 }, from = all(w.el), to = all(el), at = from.map((e, i) => (e.scrollTop || e.scrollLeft ? [to[i], e.scrollTop, e.scrollLeft] : null)).filter(Boolean);
  now.root.append(el); for (const [e, y, x] of at) { e.scrollTop = y; e.scrollLeft = x; } hand(w, w.el, el); g.anims = w.anims; w.anims = [];
  if (!w.p.to) g.timer = setTimeout(drop, Math.max(0, Math.min(w.end - performance.now(), 900 * pace.slow)) + 24, g); ghosts.add(g);
}
// 一扇窗开始收的时候，别的窗要是正往它里面的卡片收，那张卡片已经跟着走了，收过去也对不上，不如很快淡掉
function sink(host) { for (const x of [...wins.values(), ...ghosts]) if (x !== host && x.door && !x.p.to && x.anims.length && !x.sunk && host.page.contains(x.door)) { x.sunk = true; x.anims.push(x.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140 * pace.slow, fill: 'both' })); if (ghosts.has(x)) { clearTimeout(x.timer); x.timer = setTimeout(drop, 150 * pace.slow, x); } } }
let top = 0, churn = 0;
function travel(url, source, back) {
  const next = keyOf(url), prev = now.key;
  if (next === prev) return show(url, now.shown);
  // 点了一张卡片，就一定从那张卡片长出来，除非它正往这张卡片里收，那就从当下长回来。不是从卡片点过去的（返回、普通链接），要去的那一页要是还铺在底下，就把盖着它的收回去
  const tapped = source?.closest?.('[data-k-door]'), from = doors.get(tapped)?.url === next ? tapped : null, seen = now.shown.includes(next), it = win(next), fresh = from && seen && !(it.moving && !it.p.to && it.door === from);
  const lying = seen && !fresh && it.p.to === 1, nest = back && seen && (doors.get(win(prev).door)?.owner === next || doorTo(prev, next)), leaving = seen && !fresh && !lying && !nest && it.moving && it.door?.isConnected && it.door.checkVisibility() ? it.door : null, hit = lying ? null : leaving ?? from ?? (back || doors.get(win(prev).door)?.owner === next ? null : doorTo(next, prev)), info = doors.get(hit), via = doors.get(from) ?? info, S = hit && look(hit); if (fresh) { ghost(it); it.clear(); it.p = new Spring(0); it.ins = null; it.door = null; }
  // 最多五扇一起动。再多，最早动起来的那几扇直接走完
  const busy = [...wins.values()].filter(w => w.moving && w.key !== next && w.key !== prev).sort((x, y) => x.end - y.end); for (const w of busy.slice(0, Math.max(0, busy.length - 3))) w.done();
  now.clicked = info?.slot.mine ?? null; now.key = next; now.still = true;
  // 记下这一下点在哪、当时旁边有哪些同级，后面判断手抖和"刚被盖住"要用
  if (source) last = { ...pressed, from: prev, door: hit, doors: hit ? [...doors].filter(([, d]) => d.owner === info.owner).map(([el]) => [el, el.getBoundingClientRect()]) : [] };
  show(url, [...new Set([...needed(), prev, next])]);
  flushSync(() => { for (const s of slots.values()) if (s.owner === next) s.take(); });
  const a = win(next), b = win(prev), mine = doors.get(b.door), home = mine?.owner === next && mine.url === prev ? b.door : doorTo(prev, next), go = [];
  // 要收的这一扇，只要压得住底下那页就行，不提到最上面：上面可能还有别的窗正往它里面收，提上去就一下子把人家盖没了。非提不可的，把那些一起带上去
  const over = now.shown.map(win).filter(w => w !== a && w !== b && w.z > b.z && w.moving && !w.p.to).concat([...ghosts].filter(g => g.z > b.z)).sort((x, y) => x.z - y.z), keep = () => { if (a.z > b.z) for (const w of [b, ...over]) { w.z = ++top; w.el.style.zIndex = w.z; } };
  // 只动该动的：别的窗正走到哪就让它接着走
  const open = () => { a.clear(); if (!seen) { a.p = new Spring(0); a.ins = null; } a.raise(); };
  if (hit) { open(); a.door = hit; go.push(() => a.start(1, S)); if (via.owner !== prev && b.door?.isConnected && now.shown.includes(doors.get(b.door)?.owner)) { b.clear(); const T = look(b.door, true); go.push(() => b.start(0, T)); } }
  else if (home) {
    // 盖在它上面的，要是都从它里面长出来的，就一起收回各自的卡片
    const above = now.shown.filter(k => k !== next && k !== prev && win(k).p.to && win(k).z > a.z), tuck = lying && above.every(k => { const d = doors.get(win(k).door); return d?.owner === next && d.url === k; }); if (tuck) for (const k of above) { const w = win(k); w.clear(); const T = look(w.door, true); go.push(() => w.start(0, T)); }
    // 退回去的那一页自己也得是铺满的。它正收到一半又被要回来，就原路长回去；早就收起来了，或者上面压着别的，就重新摆到上面
    const whole = b.p.at(performance.now()) > .999, again = seen && !a.p.to && a.moving && a.door?.isConnected, under = !tuck && above.length > 0; b.clear();
    if (again) { ghost(a); over.push(...[...ghosts].slice(-1)); a.clear(); a.raise(); a.p = new Spring(1); a.ins = null; }      // 它正往上面这页的卡片里收，却又要退回到它更早的那一次：收着的由替身收完，活的铺到底下等着
    else if (!seen || !a.p.to || under) { a.clear(); a.raise(); a.p = new Spring(whole ? 1 : 0); a.ins = null; if (!whole) go.push(() => a.fade(1)); }
    b.door = home; keep(); const T = look(home, true); go.push(() => b.start(0, T));
  }
  else if (lying) { b.clear(); if (now.shown.some(k => k !== next && k !== prev && win(k).p.to && win(k).z > a.z)) { a.clear(); a.raise(); a.p = new Spring(1); a.ins = null; } keep(); go.push(() => b.fade(0)); }      // 没有卡片可以收回去：上面这页淡掉，露出它
  else { open(); go.push(() => a.fade(1)); }
  seat(next); for (const f of go) f();
  for (const f of live) if (f.el) delete f.el.dataset.still; now.still = false;
}

const setAir = el => { if (el) now.air = el; }, setRoot = el => { now.root = el; };      // 要固定的函数：写在里面的话，每次渲染 React 都会先清空它
// 舞台整个没了（比如退出登录换了一套界面），把手里的全放掉
function reset() { for (const w of wins.values()) { clearTimeout(w.timer); w.queued?.(); w.anims.forEach(a => a.cancel()); } for (const m of [wins, live, faces, slots, doors]) m.clear(); clearTimeout(waiting); clearTimeout(landing); queued?.(); queued = null; flying.forEach(a => a.cancel()); flying = []; for (const g of ghosts) drop(g); last = null; stale = false; now.clicked = null; now.kept = new Set(); }

export function Stage({ pages, base = '', keep = 3, always, ...rest }) {
  const [{ href, shown }, set] = useState(() => { reset(); const key = keyOf(location.href); Object.assign(now, { base, key, href: location.href, shown: [key] }); return { href: now.href, shown: now.shown }; }), [kept, setKept] = useState([]);
  const [version, refresh] = useReducer(v => v + 1, 0), was = now.pages;
  if (process.env.NODE_ENV !== 'production') { churn = pages.some(p => was.some(o => o !== p && o.path === p.path)) ? churn + 1 : 0; if (churn === 4) console.error('page() 写在了组件里面，每次渲染都是新的一页。挪到组件外面'); }      // 热更新只会换一次，连着几次都换才是写错了
  const air = useMemo(() => { stale = false; return <div className="k-air" ref={setAir}>{[...live].map(f => f.node)}</div>; }, [version]);      // 换页时是同一个元素，React 在门口就跳过，不用挨个比
  useInsertionEffect(() => { Object.assign(now, { pages, set, refresh }); });      // 要赶在卡片们登记之前。网址表每次渲染都换新的也没关系，监听只挂一次
  useLayoutEffect(() => {
    const hear = e => {
      if (!e.canIntercept || e.hashChange || e.downloadRequest !== null || e.formData || e.navigationType === 'reload' || !find(now.pages, e.destination.url)) return;
      const back = e.navigationType === 'traverse' && e.destination.index < navigation.currentEntry.index, source = e.sourceElement ?? e.info?.source, cur = win(now.key);
      // 刚点开、还没停稳，就又点了它底下的别处：那一页等于没去过，用新的顶掉它，返回时不会再撞见。在它里面接着点的不算，那是真的去过
      if (e.navigationType === 'push' && cur.moving && cur.p.to && !cur.old && source && !cur.el.contains(source)) { e.preventDefault(); const r = navigation.navigate(e.destination.url, { history: 'replace', info: { source } }); r.committed.catch(() => {}); r.finished.catch(() => {}); return; }
      e.intercept({ focusReset: 'manual', scroll: 'manual', handler: async () => { try { travel(e.destination.url, source, back); win(now.key).old = e.navigationType === 'traverse'; } catch (error) { reportError(error); throw error; } } });      // 浏览器会把这里的错吞掉，要自己报出来
    };
    for (const k in guard) addEventListener(k, guard[k], true);
    navigation.addEventListener('navigate', hear); const ro = new ResizeObserver(() => { for (const w of [...wins.values()]) if (w.moving) settle(w); seat(now.key, true); homeless(); }); ro.observe(now.root);      // 窗口大小变了，按旧大小算的动画直接走完
    return () => { for (const k in guard) removeEventListener(k, guard[k], true); navigation.removeEventListener('navigate', hear); ro.disconnect(); setTimeout(() => now.root?.isConnected || reset()); };
  }, []);
  const key = keyOf(href), old = kept.find(p => p.key === key); let list = kept;
  if (old?.href !== href) {
    const { page, params } = find(pages, href), one = { key, href, used: performance.now(), view: <PageContext value={{ key, page, params }}><Frame id={key}><page.View {...params} /></Frame></PageContext> };
    Object.assign(win(key), { between: page.between, lock: page.lock });
    list = old ? kept.map(p => (p === old ? one : p)) : [...kept, one];
    for (const p of [...list].sort((a, b) => a.used - b.used)) if (list.length > keep && p !== one && !shown.includes(p.key)) list = list.filter(o => o !== p);
    setKept(list);
  } else old.used = performance.now();
  useEffect(() => { for (const k of wins.keys()) if (!list.some(p => p.key === k)) wins.delete(k); now.kept = new Set(list.map(p => p.key)); sweep(); });
  return <div data-k-stage="" ref={setRoot} {...rest}>{air}{list.map(p => <Activity key={p.key} mode={shown.includes(p.key) ? 'visible' : 'hidden'}>{p.view}</Activity>)}{always}</div>;
}

// ---------- 锚点 ----------
// 全应用一个。页面只留一个空位，写在平常的排版里；它自己量空位在哪、多大，走过去。
const spots = new Set(); let anchor = null; const X = new Spring(0), Y = new Spring(0), Z = new Spring(1); let flying = [], landing = 0, queued = null;
function seat(key, jump) {
  // 没留空位的那一页，圆盘就地缩没；再到有空位的一页，从那儿长出来。这样不管从哪来，同一页看到的都一样。正文还没到的先不动
  const spot = [...spots].find(s => s.owner === key)?.el, on = win(key); if (!anchor || (!spot && (!on.whole || !anchor.style.translate))) return;
  // 从那一页自己的左上角算起，不从舞台算：抢着返回时那一页可能还没展开完，从舞台算会把它走到一半的位置当成终点
  // 那一页还在动的话，空位自己也正跟着旁边的东西走，要用它没动之前量下的
  const me = anchor, inner = me.firstElementChild, w = inner.offsetWidth; if (spot && (!on.moving || !on.spot)) { const st = on.page.getBoundingClientRect(), r = spot.getBoundingClientRect(); on.spot = [r.left - st.left + r.width / 2, r.top - st.top + r.height / 2, r.width]; }
  const [sx, sy, sw] = on.spot ?? [], st = me.parentElement.getBoundingClientRect(), t = performance.now(), goal = spot ? [dot(sx), dot(sy), sw / w] : [X.to, Y.to, 0]; if (spot && !Z.to && Z.at(t) < .01) [X, Y].forEach((s, i) => Object.assign(s, { x0: goal[i], to: goal[i], v0: 0 })); const rest = () => { queued?.(); queued = null; flying.forEach(a => a.cancel()); flying = []; me.style.translate = `${goal[0]}px 0px`; me.style.transform = `translateY(${goal[1]}px)`; inner.style.scale = goal[2]; };
  clearTimeout(landing); if (jump || !me.style.translate) { [X, Y, Z].forEach((s, i) => Object.assign(s, { x0: goal[i], to: goal[i], v0: 0 })); return rest(); }
  const all = [X, Y, Z]; if (all.every((s, i) => Math.abs(s.speed(t)) < 1e-3 && Math.abs(s.at(t) - goal[i]) < 1e-3)) return rest();      // 本来就在那儿
  queued?.(); const size = Math.max(st.width, st.height, 1), old = flying;
  turn(all, goal, () => { const D = Math.max(X.land(.3), Y.land(.3), Z.land(.3 / w)); return [[[me, [{ translate: '0px 0px' }, { translate: `${size}px 0px` }], D, X.curve(D, size)], [me, [{ transform: 'translateY(0px)' }, { transform: `translateY(${size}px)` }], D, Y.curve(D, size)], [inner, [{ scale: 0 }, { scale: 1 }], D, Z.curve(D)]], D]; },
    (anims, q) => { queued = q; if (!q) { old.forEach(a => a.cancel()); flying = anims; } }, (at, D) => { landing = setTimeout(rest, at + D + 24 - performance.now()); });
}
export const Spot = props => { const ref = useRef(null), owner = useContext(PageContext).key; useLayoutEffect(() => { const s = { el: ref.current, owner }; spots.add(s); queueMicrotask(() => { if (!anchor?.style.translate) seat(now.key, true); }); return () => { spots.delete(s); }; }, [owner]); return <i aria-hidden="true" ref={ref} {...props} />; };
export const Anchor = ({ children, ...rest }) => <div className="k-anchor" ref={el => { if (el && anchor && anchor !== el) throw new Error('锚点全应用只能有一个'); anchor = el; }}><div {...rest}>{children}</div></div>;

// ---------- 自带的样式 ----------
// 放进自己的层，并且插在最前面：这一层最弱，用的人随便一个类名都压得过它；带 !important 的反过来，这一层最强。
const css = `@layer kineko{
[data-k-stage]{position:relative;overflow:hidden;height:100dvh}
.k-air{position:absolute;inset:0;overflow:hidden;visibility:hidden;pointer-events:none}
.k-win,.k-win>div,.k-win>div>div,.k-win>div>div>div,.k-win>div>div>div>div,.k-win>div>div>div>div>div{position:absolute;inset:0;pointer-events:none}
.k-win{isolation:isolate}
.k-page{position:absolute;inset:0;overflow:auto;pointer-events:auto}
[data-k-door]{position:relative;isolation:isolate}
.k-hit{position:absolute;inset:0;z-index:-1;border-radius:inherit}
.k-slot,.k-face{display:contents}
[data-k-door]>.k-slot{pointer-events:none}
[data-k-door]>.k-slot :is(a,button,input,select,textarea,label){pointer-events:auto}
.k-anchor{position:absolute;left:0;top:0;width:0;height:0;z-index:1000}
.k-anchor:not([style*=translate]){visibility:hidden}
.k-anchor>*{position:absolute;translate:-50% -50%}
:is(a,abbr,b,cite,code,em,i,kbd,label,mark,q,s,small,span,strong,sub,sup,time,u,var)[data-part]{display:inline-block}
[data-still],[data-still] *{transition:none!important}
}`;
if (!document.querySelector('style[data-kineko]')) { const s = document.createElement('style'); s.dataset.kineko = ''; s.textContent = css; document.head.prepend(s); }

// 给测试用：把所有动画停在走到几成的那一格。还没起步的先不停：浏览器正要把它们交给显卡，这时候叫停，画上去的是错的
const freezeAt = u => { let n = 0; for (const w of wins.values()) if (!w.anims.some(a => a.pending && a.startTime === null && a.playState === 'running')) for (const a of w.anims) { a.effect.updateTiming({ easing: 'linear', duration: 1000 }); a.pause(); a.currentTime = u * 1000; clearTimeout(w.timer); n++; } return n; };
globalThis.kineko = { pace, ghosts, win, wins, live, faces, slots, doors, now, freezeAt, settle };
