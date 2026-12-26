// 舞台的 React 原型：换页协议、窗口长大、锚点，接在一起。
// 用的人照平常的方式排版（flex、grid、className、Hook），一个位置都不用写，这里也不写：两头长什么样全靠量，中间自己补。
// 用来验证可行，不是库的代码。跑法见同目录的 README。
import { Activity, Children, cloneElement, Component, createContext, memo, Suspense, useContext, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal, flushSync } from 'react-dom';

const cl = v => Math.max(0, Math.min(1, v)), mix = (a, b, p) => a + (b - a) * p, r3 = v => Math.round(v * 1e3) / 1e3;
const seg = (u, a, b) => { const q = cl((u - a) / (b - a)); return q * q * (3 - 2 * q); };
const dot = v => Math.round(v * devicePixelRatio) / devicePixelRatio;      // 凑到整像素，停稳那一下字才不会从糊变清

// ---------- 动 ----------
// 一根弹簧管一个数。任意时刻的位置和速度都能直接算，半路改去向，就从当下接着走。和小样里的是同一套。
class Spring {
  constructor(x = 0, K = 14) { Object.assign(this, { x0: x, to: x, v0: 0, t0: 0, K }); }
  get(t) { const s = Math.max(0, t - this.t0) / 1000, a = this.x0 - this.to, b = this.v0 + this.K * a; return [a + b * s, b, Math.exp(-this.K * s)]; }
  at(t) { const [a, , e] = this.get(t); return this.to + a * e; }
  speed(t) { const [a, b, e] = this.get(t); return (b - this.K * a) * e; }
  go(to, t) { const x0 = this.at(t), v0 = this.speed(t); Object.assign(this, { x0, v0, to, t0: t }); }
  // 多少毫秒以后离终点不到 fine：肉眼已经停了
  land(fine) { const a = Math.abs(this.x0 - this.to), b = Math.abs(this.v0 + this.K * (this.x0 - this.to)), K = this.K; let lo = b ? Math.max(0, 1 / K - a / b) : 0, hi = 1.5; while (hi - lo > .006) { const m = (lo + hi) / 2; (a + b * m) * Math.exp(-K * m) <= fine ? hi = m : lo = m; } return Math.max(40, hi * 1000); }
  // 变成 linear()：弯得急的地方点密，直的地方点疏
  curve(D, span = 1) {
    const K = this.K, p = [], put = s => p.push(`${+(this.at(this.t0 + s) / span).toFixed(5)} ${+(s / D * 100).toFixed(3)}%`);
    for (let s = 0; s < D;) { put(s); const [a, b, e] = this.get(this.t0 + s), bend = K * e / Math.abs(span) * Math.max(Math.abs(K * a - 2 * b), .4 * (K * Math.abs(a) + Math.abs(b))); s += Math.max(1.5, Math.min(50, 1000 * Math.sqrt(.0012 / (bend + 1e-6)))); }
    return `linear(${p},${+(this.to / span).toFixed(5)} 100%)`;
  }
}
// 先全部建好，再一起开。边建边开的话，每建一条浏览器都要重算一遍样式
const play = (jobs, t) => { const made = jobs.map(([el, frames, duration, easing]) => new Animation(new KeyframeEffect(el, frames, { duration, easing, fill: 'both' }), document.timeline)); for (const a of made) a.startTime = t; return made; };

// ---------- 量 ----------
// 一样东西占多大：自己有底色、边框的，按盒子算；只有字的，按字算。这样居中、靠右、占满一行都不用另外交代。
const CLEAR = 'rgba(0, 0, 0, 0)', range = document.createRange();
function measure(root, ox, oy, z = 1) {
  const out = new Map();
  for (const el of root.querySelectorAll('[data-part]')) {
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
// 从自己往外，一层层叠到不透明为止，就是看上去的底色
function ground(el) { const out = []; for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (c === CLEAR) continue; out.push(c); if (!/\/|^rgba/.test(c)) break; } const last = out.pop() ?? 'Canvas'; return [...out.map(c => `linear-gradient(${c} 0 0)`), last].join(','); }

// ---------- 照样子留一份 ----------
// 换页的那一刻，旧样子要接着露一小会儿，新样子才叠得上去，第一帧才和点之前一模一样。留的是一份不能碰的复制品，活的那份只有一个。
const all = el => [el, ...el.querySelectorAll('*')].filter(e => !e.classList.contains('k-hit'));
const LOOK = ['color', 'background-color', 'background-image', 'opacity', 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'word-spacing', 'text-align', 'text-transform', 'text-decoration-line', 'text-decoration-color', 'white-space-collapse', 'text-wrap-mode', 'direction', 'display', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'row-gap', 'column-gap', 'width', 'height', 'border-top-color', 'box-shadow', 'filter', 'translate', 'scale', 'rotate', 'fill', 'stroke'];
const styles = el => all(el).map(e => { const cs = getComputedStyle(e); return LOOK.map(p => cs.getPropertyValue(p)); });
function copy(el) {
  const c = el.cloneNode(true); c.querySelectorAll('.k-hit').forEach(e => e.remove());
  for (const e of [c, ...c.querySelectorAll('[id],[name]')]) { e.removeAttribute('id'); e.removeAttribute('name'); }
  c.inert = true; c.setAttribute('aria-hidden', 'true'); return c;
}
// 搬了家的复制品，会丢掉鼠标悬停、外层给的字号和颜色。逐个比，不一样的补上
const OURS = new Set(['background-color', 'border-top-color', 'box-shadow', 'translate', 'scale', 'rotate', 'width', 'height']);      // 最外面那层的这几样归窗口管
const freeze = (c, was) => { const fix = []; all(c).forEach((e, i) => { const cs = getComputedStyle(e); LOOK.forEach((p, j) => { if (was[i] && !(i === 0 && OURS.has(p)) && cs.getPropertyValue(p) !== was[i][j]) fix.push([e, p, was[i][j]]); }); }); for (const [e, p, v] of fix) e.style.setProperty(p, v); return fix.length; };

function look(door) {
  const r = door.getBoundingClientRect(), cs = getComputedStyle(door), n = k => parseFloat(cs[k]) || 0, out = cs.boxSizing === 'border-box';
  // 原来的宽高要带小数。offsetWidth 是取整的，拿它算缩放会差千分之一，一整行字就糊了
  const w = n('width') + (out ? 0 : n('paddingLeft') + n('paddingRight') + n('borderLeftWidth') + n('borderRightWidth')), h = n('height') + (out ? 0 : n('paddingTop') + n('paddingBottom') + n('borderTopWidth') + n('borderBottomWidth')), k = r.width / w, z = Math.abs(k - 1) < 1e-4 ? 1 : k;
  let radius = ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'].map(k => n(`border${k}Radius`)); const [a, b, c, d] = radius, f = Math.min(1, r.width / (a + b || 1), r.width / (c + d || 1), r.height / (a + d || 1), r.height / (b + c || 1));
  radius = radius.map(v => v * f * z);
  return { door, r, z, w, h, radius, border: ['Top', 'Right', 'Bottom', 'Left'].map(k => [n(`border${k}Width`) * z, cs[`border${k}Style`], cs[`border${k}Color`]]), ground: ground(door), copy: copy(door), styles: styles(door), parts: measure(door, r.left, r.top, z) };
}

// ---------- 窗口 ----------
// 每一页都住在一扇窗里：四层盒子，一层管一个圆角，动的时候全部只做平移。停稳以后身上什么都不留，就是一页普通的网页。
const wins = new Map(), win = key => wins.get(key) ?? (wins.set(key, new Win(key)), wins.get(key));
const even = Array.from({ length: 21 }, (_, i) => i / 20);
class Win {
  constructor(key) { Object.assign(this, { key, p: new Spring(1), z: 0, door: null, anims: [], extra: [], timer: 0 }); }
  attach(el) { this.el = el; this.boxes = []; for (let e = el.firstElementChild; this.boxes.length < 4; e = e.firstElementChild) this.boxes.push(e); this.frame = this.boxes[3].firstElementChild; this.page = this.frame.firstElementChild; }
  get moving() { return this.anims.length > 0; }
  raise() { this.z = ++top; this.el.style.zIndex = this.z; }
  done() { this.p.x0 = this.p.to; this.p.v0 = 0; if (this.moving || this.extra.length) this.clear(); }
  clear() { if (this.door) delete this.door.dataset.still; clearTimeout(this.timer); for (const a of this.anims) a.cancel(); for (const e of this.extra) e.remove(); this.anims = []; this.extra = []; for (const b of [...this.boxes, this.frame]) b.style.borderRadius = b.style.overflow = b.style.inset = ''; }
  add(parent, css, node = document.createElement('div')) { node.style.cssText += css; parent.append(node); this.extra.push(node); return node; }

  start(to, S) {
    const between = this.between ?? {}; this.door.dataset.still = '';      // 被窗口盖着的门先别放过渡：悬停的底色在底下慢慢褪，没人看得见，却要一直重画
    if (getComputedStyle(this.page).backgroundColor === CLEAR) this.page.style.background = ground(this.el);      // 页面没铺满时，露出来的是应用的底色，不是底下那一页
    const st = this.el.getBoundingClientRect(), W = st.width, H = st.height, F = measure(this.page, st.left, st.top);
    const l = dot(S.r.left - st.left), t = dot(S.r.top - st.top), r = W - dot(S.r.right - st.left), b = H - dot(S.r.bottom - st.top), cw = W - l - r, ch = H - t - b, out = Math.ceil(Math.max(...S.radius) * .3);
    // 走到头时往外多一点点（out），圆角正好落在屏幕外面，不用另外收。盒子自己也要跟着大一圈，不然一边往外挪，对面就少盖一条
    const edge = u => [t, r, b, l].map(v => v * (1 - u) - out * u + out); this.boxes[0].style.inset = -out + 'px'; this.frame.style.inset = `0 ${2 * out}px ${2 * out}px 0`;
    const at2 = [0, 1], jobs = [], job = (el, f, at = at2) => jobs.push([el, at.map(u => ({ offset: u, ...f(u) }))]), px = (x, y) => ({ translate: `${r3(x)}px ${r3(y)}px` });
    [['TopLeft', ([t, , , l]) => px(l, t)], ['BottomRight', ([t, r, b, l]) => px(-r - l, -b - t)], ['TopRight', ([t, , b]) => px(0, t + b)], ['BottomLeft', ([t, r, b, l]) => px(l + r, -b - t)]].forEach(([c, f], i) => { const box = this.boxes[i]; box.style.overflow = 'hidden'; box.style[`border${c}Radius`] = S.radius[[0, 2, 1, 3][i]] + 'px'; job(box, u => f(edge(u))); });
    job(this.frame, u => { const [, , B, L] = edge(u); return px(l * (1 - u) - L + out, t * (1 - u) + B + out); });

    // 旧样子：铺满窗口的底色，上面是那张卡片的复制品
    const fx = S.r.left - st.left - l, fy = S.r.top - st.top - t;      // 卡片不在整像素上时差的那一点，不带上第一帧会挪
    const old = this.add(this.frame, `position:absolute;inset:${-out}px;pointer-events:none`), base = this.add(old, `position:absolute;inset:0;background:${S.ground}`), c = this.add(old, '', S.copy); old.dataset.still = '';
    c.style.cssText += `;position:absolute;margin:0;box-sizing:border-box;left:${out + fx}px;top:${out + fy}px;width:${S.w}px;height:${S.h}px;overflow:visible;background-color:transparent;border-color:transparent;box-shadow:none;border-radius:0;translate:none;rotate:none;transform:none;scale:${S.z};transform-origin:0 0`;
    this.fixed = freeze(c, S.styles); job(base, u => ({ opacity: u <= .15 ? 1 : 0 }), [0, .15, .35, 1]);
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
      const k = s.size / f.size * S.z, line = between[name], q = u => (line ? seg(u, ...line) : u), P = [f.x + f.side * f.w, f.y], Q = [fx + (s.x + f.side * s.w) * S.z, fy + s.y * S.z], right = Q[0] > cw / 2 && P[0] > W / 2, low = Q[1] > ch / 2 && P[1] > H / 2;
      const goal = u => [right ? mix(cw, W, u) - mix(cw - Q[0], W - P[0], q(u)) : mix(Q[0], P[0], q(u)), low ? mix(ch, H, u) - mix(ch - Q[1], H - P[1], q(u)) : mix(Q[1], P[1], q(u))];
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
      const fits = u => { const [x, , w] = rect(u); return x > -1.5 && x + w < mix(cw, W, u) + 1.5; }, from = Math.min(.6, Math.max(.15, ...even.filter(u => u < 1 && !fits(u)).map(u => u + .05))), at = [...new Set([...(line ? even : [0, 1]), r3(from - .15), r3(from), r3(from + .2)])].sort((a, b) => a - b);
      const nu = put(f, P, u => mix(k, 1, q(u)), goal), was = put(s, [s.x + f.side * s.w, s.y], u => mix(1, 1 / k * S.z, q(u)), u => { const [x, y] = goal(u); return [(x - fx) / S.z, (y - fy) / S.z]; });
      job(f.el, u => ({ ...nu(u), opacity: f.opacity * cl((u - from + .15) / .15) }), at); job(se, u => ({ ...was(u), opacity: s.opacity * cl((from + .2 - u) / .2) }), at);
    }
    // 只有一边有的：旧的先走，新的等窗口快装得下了再来。带着上面那些东西的外层不能动，动了会连它们一起淡
    const dig = (el, keep, out = []) => { for (const e of el.children) { if (keep.includes(e)) continue; keep.some(p => e.contains(p)) || getComputedStyle(e).display === 'contents' ? dig(e, keep, out) : out.push(e); } return out; }, shade = l => l.map(e => [e, +getComputedStyle(e).opacity]);
    const gone = shade(dig(c, both.map(m => m.se))), come = shade(dig(this.page, both.map(m => m.f.el)));
    // 每一块自己算：窗口长到装得下它的字了，它才出来。整行宽的不能等到最后，七成就放行
    const ready = e => { range.selectNodeContents(e); const r = range.getBoundingClientRect(); return Math.min(.72, Math.max(both.length ? .5 : .25, (r.right - st.left - cw) / (W - cw || 1), (Math.min(r.top + 24, st.bottom) - st.top - ch) / (H - ch || 1))); }, starts = come.map(([e]) => r3(ready(e)));
    for (const [e, o] of gone) job(e, u => ({ opacity: u <= .05 ? o : 0 }), [0, .05, .3, 1]); come.forEach(([e, o], i) => job(e, u => ({ opacity: u <= starts[i] ? 0 : o }), [0, starts[i], r3(starts[i] + .27), 1]));

    const now = performance.now(), far = Math.max(l, t, r, b, 1); this.p.go(to, now); this.S = { l, t, r, b, out };
    const D = this.p.land(.3 / far), easing = this.p.curve(D);
    this.anims = play(jobs.map(([el, f]) => [el, f, D, easing]), now); this.end = now + D;
    this.el.style.pointerEvents = to ? '' : 'none'; this.page.style.pointerEvents = to ? '' : 'none';
    clearTimeout(this.timer); this.timer = setTimeout(() => settle(this), D + 24);
  }
  // 没有门可以去：整页淡进淡出
  fade(to) { const now = performance.now(); this.p.go(to, now); const D = this.p.land(.004), easing = this.p.curve(D); this.anims = play([[this.el, [{ opacity: 0 }, { opacity: 1 }], D, easing]], now); this.end = now + D; clearTimeout(this.timer); this.timer = setTimeout(() => settle(this), D + 24); }
}
// 现在该露着哪几页：从最上面往下数，数到一页已经铺满、不再动的为止，再往下的反正看不见
function needed() { const out = []; for (const w of now.shown.map(win).sort((a, b) => b.z - a.z)) { if (!w.p.to && !w.moving) continue; out.push(w.key); if (w.p.to && !w.moving) break; } return out; }
function show(href, shown) { const same = href === now.href && shown.length === now.shown.length && shown.every(k => now.shown.includes(k)); Object.assign(now, { href, shown }); if (!same) flushSync(() => now.set({ href, shown })); for (const [k, w] of wins) if (!shown.includes(k)) w.done(); }
function settle(w) { w.done(); show(now.href, needed()); }

// ---------- 活着的脸 ----------
// 每张脸只由舞台渲染一次，渲染进它自己的宿主节点。门和页面都只留一个空位，当前这一页的空位说了算。
const live = new Set(), faces = new Map(), slots = new Map(), doors = new Map(), now = { base: '', key: null, href: '', shown: [], clicked: null, still: false, set: () => {}, refresh: () => {}, kept: new Set(), air: null };
let stale = false, waiting = 0;
// 脸有增减，舞台补渲染一次。一口气建两百张也只补一次，而且赶在画出来之前，不然卡片会先空着露一下
const changed = () => { if (!stale) { stale = true; now.refresh(); } };

function move(slot, el) {
  if (el.parentNode === slot) return;
  if (slot.moveBefore && el.isConnected && slot.isConnected) { getComputedStyle(slot).color; slot.moveBefore(el, null); return; }
  slot.append(el);
}
class Guard extends Component {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  render() { return this.state.broken ? <p>这张没能显示</p> : this.props.children; }
}
const FaceContext = createContext(null), PageContext = createContext(null);
function create(page, params, owner) {
  const el = document.createElement('div'), Face = memo(page.Face); el.className = 'k-face';
  const face = { page, params, url: page.url(params), el, owner, open: false, subs: new Set(), sub: f => (face.subs.add(f), () => face.subs.delete(f)), get: () => face.open, turn(open) { el.dataset.state = open ? 'open' : 'closed'; if (face.open !== open) { face.open = open; for (const f of face.subs) f(); } } };
  face.node = createPortal(<FaceContext value={face}><Guard><Suspense fallback={null}><Face {...params} /></Suspense></Guard></FaceContext>, el, `${page.path}${Math.random()}`);
  live.add(face); faces.set(face.url, [...(faces.get(face.url) ?? []), face]); changed(); return face;
}
// 现在是大的样子还是小的样子。只想用 CSS 的，看 data-state 就行，不用这个
const never = () => () => {}, no = () => false;
export const useOpen = () => { const f = useContext(FaceContext); return useSyncExternalStore(f?.sub ?? never, f?.get ?? no); };

// 收拾没有主人的脸：主人那一页还留着，就留着；主人没了但脸正被别的页用着，就过户；都没有才销毁
function sweep() {
  clearTimeout(waiting);
  waiting = setTimeout(() => {
    const kept = now.kept, shown = now.key; let gone = 0;
    for (const f of live) {
      const at = slots.get(f.el.parentNode);
      if (at) { if (!kept.has(f.owner)) f.owner = at.owner; continue; }                                 // 正露着
      if (f.el.parentNode === now.air ? kept.has(f.owner) && f.owner !== shown : f.el.isConnected && kept.has(f.owner)) continue;      // 主人那一页先收着，或者就待在自己收着的卡片里
      f.el.remove(); live.delete(f); faces.set(f.url, faces.get(f.url).filter(o => o !== f)); if (!faces.get(f.url).length) faces.delete(f.url); gone++;
    }
    if (gone) changed();
  });
}

class Slot {
  constructor(el, owner, big) { Object.assign(this, { el, owner, big, mine: null, double: null }); }
  // 把脸请到自己这里。那一页要是还看得见，在原地留一份一模一样的，不然会突然空一块
  take() {
    const f = this.mine, was = f.el.parentNode; if (was === this.el) return;
    const old = slots.get(was); if (old) { old.double?.remove(); was.append(old.double = copy(f.el)); }
    this.double?.remove(); this.double = null;
    if (now.still) f.el.dataset.still = ''; move(this.el, f.el); f.turn(this.big);
  }
  // 页面收起来时，卡片里的东西留在原地跟着一起收，只有借来的要还。两百张全搬走再搬回来，返回就要卡一下
  leave() { this.double?.remove(); this.double = null; if ((this.big || this.mine.owner !== this.owner) && this.mine.el.parentNode === this.el) move(now.air, this.mine.el); sweep(); }
}
function useSlot(page, params, big, door) {
  const el = useRef(null), slot = useRef(null), owner = useContext(PageContext).key;
  useLayoutEffect(() => {
    const s = slot.current ??= new Slot(el.current, owner, big); s.el = el.current; slots.set(s.el, s);
    if (!live.has(s.mine)) {
      // 第一次出现：先认领被点的那张，再找一张没在当前这一页露着的同一首歌，都没有才新建
      const all = faces.get(page.url(params)) ?? [], free = big ? f => slots.get(f.el.parentNode)?.owner !== owner : f => !(f.door && f.door !== s && f.door.owner === owner && f.door.el.isConnected);      // 整页要的：没在这一页露着就行。门要的：不是同一页里另一扇门的
      s.mine = all.includes(now.clicked) && free(now.clicked) ? now.clicked : all.find(f => free(f) && f !== now.clicked) ?? create(page, params, owner);
    }
    if (!big) s.mine.door = s;
    if (owner === now.key || s.mine.el.parentNode === now.air || !s.mine.el.parentNode) s.take();
    if (door) doors.set(door.current, { page, params, url: page.url(params), owner, slot: s });
    return () => { slots.delete(s.el); if (door) doors.delete(door.current); s.leave(); };
  }, []);
  return el;
}

// ---------- 给人用的 ----------
export const page = (path, parts) => { let pattern; return { path, get pattern() { return pattern ??= new URLPattern({ pathname: now.base + path }); }, url: p => now.base + path.replace(/:(\w+)/g, (_, k) => p[k]), ...parts }; };
const find = (pages, href) => { for (const p of pages) { const m = p.pattern.exec(href); if (m) return { page: p, params: m.pathname.groups }; } };
const keyOf = href => new URL(href, location.href).pathname;

// 门就是一个普通的盒子，类名、样式、ref 照常传。真链接垫在内容下面，里面的按钮照常能点
export function Door({ to, params = {}, ref, children, ...rest }) {
  const el = useRef(null), slot = useSlot(to, params, false, el);
  return <div data-k-door="" ref={n => { el.current = n ?? el.current; if (typeof ref === 'function') ref(n); else if (ref) ref.current = n; }} {...rest}><a className="k-hit" href={to.url(params)} aria-label={rest['aria-label']} /><div className="k-slot" ref={slot} /></div>;
}
export function PageFace({ page: p, params: q, ...rest }) { const here = useContext(PageContext), slot = useSlot(p ?? here.page, q ?? here.params, true); return <div {...rest}><div className="k-slot" ref={slot} /></div>; }
// 两种样子里都有的东西，起同一个名字。className 可以写成函数，收到"现在是不是打开的"：只有它自己重新渲染，整张卡片不用跟着跑
export function Part({ name, asChild, as: Tag = 'div', className, children, ...rest }) {
  const f = useContext(FaceContext), live = typeof className === 'function', open = useSyncExternalStore(live && f ? f.sub : never, live && f ? f.get : no); rest.className = live ? className(open) : className; return asChild ? cloneElement(Children.only(children), { 'data-part': name, ...rest }) : <Tag data-part={name} {...rest}>{children}</Tag>; }

// ---------- 点击归谁 ----------
// 规矩和小样里的一样。平时不跑，按下的那一刻才查：点在哪样东西上、它露清楚了没有、是不是手抖的第二下。锁写在页对象上，只在这时读，改了谁也不用重画。
const LAG = 350, AGAIN = 500, NEAR = 24, NEED = { none: 0, shake: .001, clear: .8 }, PRESS = 'a,button,input,select,textarea,label,summary,[role=button],[role=switch],[role=tab],[role=menuitem],[role=checkbox],[data-k-door]';
const inside = (r, x, y) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom, linkOf = door => door.querySelector(':scope>.k-hit');
let last = null, pressed = { t: -1e9, x: 0, y: 0 }, verdict = null;
const clearness = el => { let v = 1; for (let e = el; e && !e.classList.contains('k-win'); e = e.parentElement) v *= +getComputedStyle(e).opacity; return v; };      // 自己和外面每一层乘起来，露出几成
function judge(t, x, y, target) {
  const lock = win(now.key).lock ?? 'shake', again = last && t - last.t < AGAIN && Math.hypot(x - last.x, y - last.y) < NEAR, el = target.closest?.(PRESS), door = el?.closest('[data-k-door]'), always = !target.closest?.('.k-win');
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
  return clearness(el) >= NEED[lock] ? {} : { drop: '还没露清楚' };
}
const guard = {
  pointerdown(e) { if (e.button || !e.isPrimary || !e.target.closest('[data-k-stage]')) return; pressed = { t: e.timeStamp, x: e.clientX, y: e.clientY }; verdict = judge(e.timeStamp, e.clientX, e.clientY, e.target); globalThis.kineko.verdict = verdict; if (verdict.drop || verdict.go) { e.preventDefault(); e.stopImmediatePropagation(); } },
  mousedown(e) { if (verdict?.drop || verdict?.go) { e.preventDefault(); e.stopImmediatePropagation(); } },
  click(e) { if (!e.isTrusted || !e.detail || !verdict) return; const v = verdict; verdict = null; if (!v.drop && !v.go) return; e.preventDefault(); e.stopImmediatePropagation(); v.go?.click(); },
  keydown(e) { if (e.repeat && (e.key === 'Enter' || e.key === ' ') && e.target.closest?.('[data-k-stage]') && !e.target.matches('input,textarea,select,[contenteditable]')) e.preventDefault(); },
};

// ---------- 舞台 ----------
const Frame = memo(function Frame({ id, children }) {
  const ref = useRef(null); useLayoutEffect(() => { win(id).attach(ref.current); return () => win(id).clear(); }, [id]);
  return <div className="k-win" ref={ref}><div><div><div><div><div><div className="k-page">{children}</div></div></div></div></div></div></div>;
});
// 通往某一页的门。有好几扇时先要看得见的
const doorTo = (key, owner) => { const all = [...doors].filter(([, d]) => d.owner === owner && d.url === key).map(([el]) => el); return all.find(el => { const r = el.getBoundingClientRect(); return r.width && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth; }) ?? all[0]; };

let top = 0;
function travel(url, source, back) {
  const next = keyOf(url), prev = now.key;
  if (next === prev) return show(url, now.shown);
  const hit = source?.closest?.('[data-k-door]') ?? (back || doors.get(win(prev).door)?.owner === next ? null : doorTo(next, prev)), info = doors.get(hit), S = hit && look(hit);
  // 最多五扇一起动。再多，最早动起来的那几扇直接走完
  const busy = [...wins.values()].filter(w => w.moving && w.key !== next && w.key !== prev).sort((x, y) => x.end - y.end); for (const w of busy.slice(0, Math.max(0, busy.length - 3))) w.done();
  now.clicked = info?.slot.mine ?? null; now.key = next; now.still = true;
  // 记下这一下点在哪、当时旁边有哪些同级，后面判断手抖和"刚被盖住"要用
  if (source) last = { ...pressed, from: prev, door: hit, doors: hit ? [...doors].filter(([, d]) => d.owner === info.owner).map(([el]) => [el, el.getBoundingClientRect()]) : [] };
  const seen = now.shown.includes(next); show(url, [...new Set([...needed(), prev, next])]);
  flushSync(() => { for (const s of slots.values()) if (s.owner === next) s.take(); });
  const a = win(next), b = win(prev), home = b.door?.isConnected && doors.get(b.door)?.owner === next ? b.door : doorTo(prev, next), go = [];
  // 只动该动的：别的窗正走到哪就让它接着走
  const open = () => { a.clear(); if (!seen) a.p = new Spring(0); a.raise(); };
  if (hit) { open(); a.door = hit; go.push(() => a.start(1, S)); if (info.owner !== prev && b.door?.isConnected && now.shown.includes(doors.get(b.door)?.owner)) { b.clear(); const T = look(b.door); go.push(() => b.start(0, T)); } }
  else if (home) {
    // 退回去的那一页自己也得是铺满的。它正收到一半又被要回来，就原路长回去；早就收起来了，或者上面压着别的，就重新摆到上面
    const whole = b.p.at(performance.now()) > .999, again = seen && !a.p.to && a.moving && a.door?.isConnected, under = now.shown.some(k => k !== next && k !== prev && win(k).p.to && win(k).z > a.z); b.clear();
    if (again) { a.clear(); const Q = look(a.door); go.push(() => a.start(1, Q)); } else if (!seen || !a.p.to || under) { a.clear(); a.raise(); a.p = new Spring(whole ? 1 : 0); if (!whole) go.push(() => a.fade(1)); }
    b.door = home; b.raise(); const T = look(home); go.push(() => b.start(0, T));
  }
  else { open(); go.push(() => a.fade(1)); }
  seat(next); for (const f of go) f();
  for (const f of live) delete f.el.dataset.still; now.still = false;
}

const setAir = el => { if (el) now.air = el; };      // 要固定的一个函数：写在里面的话，每次渲染 React 都会先清空它

export function Stage({ pages, base = '', keep = 3, always, ...rest }) {
  const [{ href, shown }, set] = useState(() => { const key = keyOf(location.href); Object.assign(now, { base, key, href: location.href, shown: [key] }); return { href: now.href, shown: now.shown }; }), [kept, setKept] = useState([]);
  const [version, refresh] = useReducer(v => v + 1, 0), root = useRef(null); now.refresh = refresh;
  const bodies = useMemo(() => { stale = false; return <>{[...live].map(f => f.node)}</>; }, [version]);      // 换页时是同一个元素，React 在门口就跳过，不用挨个比
  useLayoutEffect(() => {
    now.set = set;
    const hear = e => {
      if (!e.canIntercept || e.hashChange || e.downloadRequest !== null || e.formData || e.navigationType === 'reload' || !find(pages, e.destination.url)) return;
      const back = e.navigationType === 'traverse' && e.destination.index < navigation.currentEntry.index, source = e.sourceElement;
      e.intercept({ focusReset: 'manual', scroll: 'manual', handler: async () => { try { travel(e.destination.url, source, back); } catch (error) { reportError(error); throw error; } } });      // 浏览器会把这里的错吞掉，要自己报出来
    };
    for (const k in guard) addEventListener(k, guard[k], true);
    navigation.addEventListener('navigate', hear); const ro = new ResizeObserver(() => seat(now.key, true)); ro.observe(root.current);
    return () => { for (const k in guard) removeEventListener(k, guard[k], true); navigation.removeEventListener('navigate', hear); ro.disconnect(); };
  }, [pages]);
  const key = keyOf(href), old = kept.find(p => p.key === key); let list = kept;
  if (old?.href !== href) {
    const { page, params } = find(pages, href), one = { key, href, used: performance.now(), view: <PageContext value={{ key, page, params }}><Frame id={key}><page.View {...params} /></Frame></PageContext> };
    Object.assign(win(key), { between: page.between, lock: page.lock });
    list = old ? kept.map(p => (p === old ? one : p)) : [...kept, one];
    for (const p of [...list].sort((a, b) => a.used - b.used)) if (list.length > keep && p !== one && !shown.includes(p.key)) list = list.filter(o => o !== p);
    setKept(list);
  } else old.used = performance.now();
  useEffect(() => { for (const k of wins.keys()) if (!list.some(p => p.key === k)) wins.delete(k); now.kept = new Set(list.map(p => p.key)); sweep(); });
  return <div data-k-stage="" ref={root} {...rest}><div className="k-air" ref={setAir} />{list.map(p => <Activity key={p.key} mode={shown.includes(p.key) ? 'visible' : 'hidden'}>{p.view}</Activity>)}{bodies}{always}</div>;
}

// ---------- 锚点 ----------
// 全应用一个。页面只留一个空位，写在平常的排版里；它自己量空位在哪、多大，走过去。
const spots = new Set(); let anchor = null; const X = new Spring(0), Y = new Spring(0), Z = new Spring(1); let flying = [], landing = 0;
function seat(key, jump) {
  const spot = [...spots].find(s => s.owner === key)?.el; if (!anchor || !spot) return;
  const st = anchor.parentElement.getBoundingClientRect(), r = spot.getBoundingClientRect(), inner = anchor.firstElementChild, w = inner.offsetWidth, goal = [dot(r.left - st.left + r.width / 2), dot(r.top - st.top + r.height / 2), r.width / w], t = performance.now(), rest = () => { flying.forEach(a => a.cancel()); flying = []; anchor.style.translate = `${goal[0]}px 0px`; anchor.style.transform = `translateY(${goal[1]}px)`; inner.style.scale = goal[2]; };
  clearTimeout(landing); if (jump || !anchor.style.translate) { [X, Y, Z].forEach((s, i) => Object.assign(s, { x0: goal[i], to: goal[i], v0: 0 })); return rest(); }
  [X, Y, Z].forEach((s, i) => s.go(goal[i], t)); const D = Math.max(X.land(.3), Y.land(.3), Z.land(.3 / w)), size = Math.max(st.width, st.height, 1);
  flying.forEach(a => a.cancel()); flying = play([[anchor, [{ translate: '0px 0px' }, { translate: `${size}px 0px` }], D, X.curve(D, size)], [anchor, [{ transform: 'translateY(0px)' }, { transform: `translateY(${size}px)` }], D, Y.curve(D, size)], [inner, [{ scale: 0 }, { scale: 1 }], D, Z.curve(D)]], t);
  landing = setTimeout(rest, D + 24);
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
.k-anchor>*{position:absolute;translate:-50% -50%}
:is(a,abbr,b,cite,code,em,i,kbd,label,mark,q,s,small,span,strong,sub,sup,time,u,var)[data-part]{display:inline-block}
[data-still],[data-still] *{transition:none!important}
}`;
if (!document.querySelector('style[data-kineko]')) { const s = document.createElement('style'); s.dataset.kineko = ''; s.textContent = css; document.head.prepend(s); }

// 给测试用：把所有动画停在走到几成的那一格
const freezeAt = u => { let n = 0; for (const w of wins.values()) for (const a of w.anims) { a.effect.updateTiming({ easing: 'linear', duration: 1000 }); a.pause(); a.currentTime = u * 1000; clearTimeout(w.timer); n++; } return n; };
globalThis.kineko = { win, wins, live, slots, doors, now, freezeAt, settle };
