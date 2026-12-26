// 量：两头各长什么样，全靠量。不认识 React
import { dot } from './motion.js';

// 一样东西占多大：自己有底色、边框的，按盒子算；只有字的，按字算。这样居中、靠右、占满一行都不用另外交代。
export const CLEAR = 'rgba(0, 0, 0, 0)', range = document.createRange();
export function measure(root, ox, oy, z = 1, parts = root.querySelectorAll('[data-part]')) {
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
export const partsOf = (page, face) => { const all = [...page.querySelectorAll('[data-part]')]; return [...all.filter(e => face?.contains(e)), ...all.filter(e => !e.closest('[data-k-door]'))]; };
// 从自己往外，一层层叠到不透明为止，就是看上去的底色
export function ground(el) { const out = []; for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (c === CLEAR) continue; out.push(c); if (!/\/|^rgba/.test(c)) break; } const last = out.pop() ?? 'Canvas'; return [...out.map(c => `linear-gradient(${c} 0 0)`), last].join(','); }

// ---------- 照样子留一份 ----------
// 换页的那一刻，旧样子要接着露一小会儿，新样子才叠得上去，第一帧才和点之前一模一样。留的是一份不能碰的复制品，活的那份只有一个。
export const all = el => [el, ...el.querySelectorAll('*')].filter(e => !e.classList.contains('k-hit'));
const BOX = ['color', 'background-color', 'background-image', 'opacity', 'display', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'row-gap', 'column-gap', 'width', 'height', 'border-top-color', 'box-shadow', 'filter', 'translate', 'scale', 'rotate', 'fill', 'stroke'];
const TEXT = ['font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'letter-spacing', 'word-spacing', 'text-align', 'text-transform', 'text-decoration-line', 'text-decoration-color', 'white-space-collapse', 'text-wrap-mode', 'direction'], LOOK = [...BOX, ...TEXT];
const wordy = e => { for (let n = e.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && n.data.trim()) return true; return false; };      // 自己身上直接有字的，才比字体那一组
export const styles = el => all(el).map((e, i) => { const cs = getComputedStyle(e); return (i && !wordy(e) ? BOX : LOOK).map(p => cs.getPropertyValue(p)); });
export function copy(el) {
  const c = el.cloneNode(true), was = el.querySelectorAll('canvas,video,iframe');
  if (was.length) c.querySelectorAll('canvas,video,iframe').forEach((e, i) => { const o = was[i], flat = document.createElement('canvas'); flat.className = e.className; flat.style.cssText = e.style.cssText; if (o.tagName !== 'IFRAME') { flat.width = o.videoWidth || o.width; flat.height = o.videoHeight || o.height; try { flat.getContext('2d').drawImage(o, 0, 0, flat.width, flat.height); } catch {} } e.replaceWith(flat); });      // 画布和视频照当下的样子画一张；内嵌的网页留空，不然会又加载一遍
  c.querySelectorAll('.k-hit').forEach(e => e.remove());
  for (const e of [c, ...c.querySelectorAll('[id],[name]')]) { e.removeAttribute('id'); e.removeAttribute('name'); }
  c.inert = true; c.setAttribute('aria-hidden', 'true'); return c;
}
// 搬了家的复制品，会丢掉鼠标悬停、外层给的字号和颜色。逐个比，不一样的补上
const OURS = new Set(['background-color', 'border-top-color', 'box-shadow', 'translate', 'scale', 'rotate', 'width', 'height']);      // 最外面那层的这几样归窗口管
export const freeze = (c, was) => { const fix = []; all(c).forEach((e, i) => { const cs = getComputedStyle(e); was[i]?.forEach((v, j) => { const p = LOOK[j]; if (!(i === 0 && OURS.has(p)) && cs.getPropertyValue(p) !== v) fix.push([e, p, v]); }); }); for (const [e, p, v] of fix) e.style.setProperty(p, v); return fix.length; };

// 门所在的那一页自己可能也在动。要收回去的，得对准它停稳以后的位置，不是眼下看到的位置
export const rest = door => settled(door, door.getBoundingClientRect());
function settled(door, r) { let x = 0, y = 0; for (let e = door; e && !e.hasAttribute('data-k-stage'); e = e.parentElement) if (e.getAnimations().length) { const [a, b] = getComputedStyle(e).translate.split(' ').map(parseFloat); x += a || 0; y += b || 0; } return new DOMRect(r.left - x, r.top - y, r.width, r.height); }
export function look(door, rest) {
  const seen = door.getBoundingClientRect(), r = rest ? settled(door, seen) : seen, cs = getComputedStyle(door), n = k => parseFloat(cs[k]) || 0, out = cs.boxSizing === 'border-box';
  // 原来的宽高要带小数。offsetWidth 是取整的，拿它算缩放会差千分之一，一整行字就糊了
  const w = n('width') + (out ? 0 : n('paddingLeft') + n('paddingRight') + n('borderLeftWidth') + n('borderRightWidth')), h = n('height') + (out ? 0 : n('paddingTop') + n('paddingBottom') + n('borderTopWidth') + n('borderBottomWidth')), k = r.width / w, z = Math.abs(k - 1) < 1e-4 ? 1 : k;
  let radius = ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'].map(k => n(`border${k}Radius`)); const [a, b, c, d] = radius, f = Math.min(1, r.width / (a + b || 1), r.width / (c + d || 1), r.height / (a + d || 1), r.height / (b + c || 1));
  radius = radius.map(v => v * f * z);
  return { door, r, z, w, h, radius, border: ['Top', 'Right', 'Bottom', 'Left'].map(k => [n(`border${k}Width`) * z, cs[`border${k}Style`], cs[`border${k}Color`]]), ground: ground(door), copy: copy(door), styles: styles(door), parts: measure(door, seen.left, seen.top, z) };
}

// 一页里能各自动的块：有底色、边框、图、字的算一块，太大的往里拆。屏幕外的不管
const OWN = 'img,svg,video,canvas,button,input,textarea,select,h1,h2,h3,h4,p,li,[data-part],[data-k-door]';
export function units(page, view, max = 48) {
  const out = [], text = e => [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim());
  (function walk(el) {
    for (const e of el.children) {
      if (out.length >= max) return; const cs = getComputedStyle(e); if (cs.display === 'contents') { walk(e); continue; } if (cs.display === 'none' || cs.visibility === 'hidden' || e.hasAttribute('data-k-spot')) continue;
      const r = e.getBoundingClientRect(); if (!r.width || !r.height || r.bottom <= view.top || r.top >= view.bottom || r.right <= view.left || r.left >= view.right) continue;
      const solid = cs.backgroundColor !== CLEAR || cs.backgroundImage !== 'none' || parseFloat(cs.borderTopWidth) > 0, big = r.width * r.height > view.width * view.height * .3, inline = [...e.children].some(c => getComputedStyle(c).display === 'inline');
      if (!e.firstElementChild || text(e) || inline || ((solid || e.matches(OWN)) && !big)) out.push({ el: e, x: r.left + r.width / 2, y: r.top + r.height / 2, left: r.left, top: r.top, translate: cs.translate, opacity: +cs.opacity }); else walk(e);
    }
  })(page);
  return out;
}
