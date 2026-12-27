// 测量元素在卡片和整页里的位置与外观
import { dot, ours } from './motion.js';

// 有底色、边框的元素和图片、视频取边框盒，纯文字取文字范围。居中、右对齐、占满整行都不需要额外声明
export const CLEAR = 'rgba(0, 0, 0, 0)',
  range = document.createRange();
// Ark UI（Chakra 的底层）也用 data-part，它的元素都带 data-scope，跳过
export const PART = '[data-part]:not([data-scope])';
// 四个圆角的实际半径。相邻两角之和超过边长时，按 CSS 的规则等比缩小
export const radii = (cs, w, h) => {
  const l = ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'].map(k => {
      const v = cs[`border${k}Radius`];
      return (parseFloat(v) || 0) * (v.includes('%') ? Math.min(w, h) / 100 : 1);
    }),
    [a, b, c, d] = l,
    f = Math.min(1, w / (a + b || 1), w / (c + d || 1), h / (a + d || 1), h / (b + c || 1));
  return l.map(v => v * f);
};
// 按 object-fit 和 object-position 计算图片在任意大小的框里的位置
const FIT = { cover: Math.max, contain: Math.min };
export const lay = ({ iw, ih, fit, at }, w, h) => {
  const k = FIT[fit]?.(w / iw, h / ih),
    pw = k ? iw * k : w,
    ph = k ? ih * k : h;
  return [(w - pw) * at[0], (h - ph) * at[1], pw, ph];
};
// 铺满元素的一张图：<img>、只包着一张 <img> 的容器、cover 或 contain 的背景图。没加载完、有内边距或边框的不算
const PCT = /^[\d.]+% [\d.]+%$/,
  bare = cs => ![cs.paddingTop, cs.paddingLeft, cs.borderTopWidth, cs.borderLeftWidth].some(parseFloat);
function photo(el, cs) {
  const of = (e, c, src, img, fit, at) =>
    img.naturalWidth && /^(cover|contain|fill)$/.test(fit) && bare(c) && PCT.test(at)
      ? { src, iw: img.naturalWidth, ih: img.naturalHeight, fit, at: at.split(' ').map(v => parseFloat(v) / 100) }
      : null;
  if (el.tagName === 'IMG') return of(el, cs, el.currentSrc || el.src, el, cs.objectFit, cs.objectPosition);
  const url = /^url\("([^"]+)"\)$/.exec(cs.backgroundImage)?.[1];
  if (url && !el.childNodes.length) {
    const img = new Image();
    img.src = url;
    return of(el, cs, url, img, cs.backgroundSize, cs.backgroundPosition);
  }
  let k = el;
  while (k.childElementCount === 1 && !wordy(k)) k = k.firstElementChild;
  if (k === el || k.tagName !== 'IMG' || !bare(cs)) return null;
  const a = el.getBoundingClientRect(),
    b = k.getBoundingClientRect(),
    c = getComputedStyle(k),
    p =
      Math.abs(a.left - b.left) +
        Math.abs(a.top - b.top) +
        Math.abs(a.width - b.width) +
        Math.abs(a.height - b.height) <
        2 && of(k, c, k.currentSrc || k.src, k, c.objectFit, c.objectPosition);
  return p ? { ...p, ...(cs.overflowX === 'visible' && { round: radii(c, b.width, b.height) }) } : null;
}
// 纯色的矩形：底色不透明，没有背景图和阴影，四边的边框一样。边框半透明时叠在底色上，得到看上去的颜色
const solidColor = c => c !== CLEAR && !/\/|^rgba/.test(c);
const flat = cs => {
  const w = ['Top', 'Right', 'Bottom', 'Left'].map(k => parseFloat(cs[`border${k}Width`]));
  return solidColor(cs.backgroundColor) &&
    cs.backgroundImage === 'none' &&
    cs.boxShadow === 'none' &&
    w.every(v => v === w[0]) &&
    (!w[0] || cs.borderTopStyle === 'solid')
    ? { color: cs.backgroundColor, edge: `linear-gradient(${cs.borderTopColor} 0 0),${cs.backgroundColor}`, line: w[0] }
    : null;
};
export function measure(root, ox, oy, z = 1, parts = root.querySelectorAll(PART)) {
  const out = new Map();
  for (const el of parts) {
    const name = el.dataset.part;
    if (out.has(name) || !el.checkVisibility()) continue;
    const cs = getComputedStyle(el),
      r = el.getBoundingClientRect(),
      text = !!el.textContent.trim();
    const solid =
      cs.backgroundColor !== CLEAR ||
      cs.backgroundImage !== 'none' ||
      parseFloat(cs.borderTopWidth) > 0 ||
      el.matches('img,svg,video,canvas,iframe');
    let c = r;
    if (!solid) {
      range.selectNodeContents(el);
      const q = range.getBoundingClientRect();
      if (q.width) c = q;
    }
    const [px, py] = cs.transformOrigin.split(' ').map(parseFloat),
      rtl = cs.direction === 'rtl',
      al = cs.textAlign;
    // core：里面内容的中心和大小
    const p = photo(el, cs);
    let core = null;
    if (solid && el.childNodes.length) {
      range.selectNodeContents(el);
      const q = range.getBoundingClientRect();
      if (q.width)
        core = [
          (q.left + q.width / 2 - ox) / z,
          (q.top + q.height / 2 - oy) / z,
          text ? parseFloat(cs.fontSize) : q.height / z,
        ];
    }
    const side = al === 'center' ? 0.5 : al === 'right' || al === (rtl ? 'start' : 'end') ? 1 : 0;
    out.set(name, {
      el,
      side,
      size: !solid && text ? parseFloat(cs.fontSize) : c.width / z,
      byFont: !solid && text,
      x: (c.left - ox) / z,
      y: (c.top - oy) / z,
      w: c.width / z,
      h: c.height / z,
      px: (r.left - ox) / z + px,
      py: (r.top - oy) / z + py,
      bl: (r.left - ox) / z,
      bt: (r.top - oy) / z,
      opacity: +cs.opacity,
      translate: cs.translate,
      scale: cs.scale,
      radius: p?.round ?? radii(cs, r.width / z, r.height / z),
      clipped: cs.clipPath !== 'none',
      photo: p,
      flat: solid ? flat(cs) : null,
      core,
      slow: cs.transitionDuration.split(', ').some(parseFloat),
      snap: solid && [dot(r.right) - dot(r.left) - r.width, dot(r.bottom) - dot(r.top) - r.height].map(v => v / z),
    });
  }
  return out;
}
// 一页可能有多张卡片，data-part 会重名。优先取落点里的，其次取页面上不属于其他入口的
export const partsOf = (page, face) => {
  const all = [...page.querySelectorAll(PART)];
  return [...all.filter(e => face?.contains(e)), ...all.filter(e => !e.closest('[data-k-door]'))];
};
// 元素看上去的底色：从自身向外叠加，直到不透明
export function ground(el) {
  const out = [];
  for (let e = el; e; e = e.parentElement) {
    const c = getComputedStyle(e).backgroundColor;
    if (c === CLEAR) continue;
    out.push(c);
    if (!/\/|^rgba/.test(c)) break;
  }
  const last = out.pop() ?? 'Canvas';
  return [...out.map(c => `linear-gradient(${c} 0 0)`), last].join(',');
}

// ---------- 副本 ----------
// 动画前段继续显示旧样子，第一帧才能与点击之前一致。副本不可交互，真正的组件只有一份
export const all = el => [el, ...el.querySelectorAll('*')].filter(e => !e.classList.contains('k-hit'));
const BOX = [
  'color',
  'background-color',
  'background-image',
  'opacity',
  'display',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'row-gap',
  'column-gap',
  'width',
  'height',
  'border-top-color',
  'box-shadow',
  'filter',
  'translate',
  'scale',
  'rotate',
  'fill',
  'stroke',
];
export const TEXT = [
    'font-family',
    'font-size',
    'font-weight',
    'font-style',
    'line-height',
    'letter-spacing',
    'word-spacing',
    'text-align',
    'text-transform',
    'text-decoration-line',
    'text-decoration-color',
    'white-space-collapse',
    'text-wrap-mode',
    'direction',
  ],
  LOOK = [...BOX, ...TEXT];
// 只有自身直接含有文字的元素才需要比较字体属性
export const wordy = e => {
  for (let n = e.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && n.data.trim()) return true;
  return false;
};
export const styles = el =>
  all(el).map((e, i) => {
    const cs = getComputedStyle(e);
    return (i && !wordy(e) ? BOX : LOOK).map(p => cs.getPropertyValue(p));
  });
export function copy(el) {
  const c = el.cloneNode(true),
    was = el.querySelectorAll('canvas,video,iframe');
  // canvas 和 video 画成当前画面；iframe 留空，避免重新加载
  if (was.length)
    c.querySelectorAll('canvas,video,iframe').forEach((e, i) => {
      const o = was[i],
        flat = document.createElement('canvas');
      flat.className = e.className;
      flat.style.cssText = e.style.cssText;
      if (o.tagName !== 'IFRAME') {
        flat.width = o.videoWidth || o.width;
        flat.height = o.videoHeight || o.height;
        try {
          flat.getContext('2d').drawImage(o, 0, 0, flat.width, flat.height);
        } catch {}
      }
      e.replaceWith(flat);
    });
  c.querySelectorAll('.k-hit').forEach(e => e.remove());
  for (const e of [c, ...c.querySelectorAll('[id],[name]')]) {
    e.removeAttribute('id');
    e.removeAttribute('name');
  }
  c.removeAttribute('data-still');
  c.inert = true;
  c.setAttribute('aria-hidden', 'true');
  return c;
}
// 副本换了父级，会丢失 :hover 样式和继承来的字体、颜色。逐个比对，不同的写成行内样式
// 根元素的这几项由窗口控制
const OURS = new Set([
  'background-color',
  'border-top-color',
  'box-shadow',
  'translate',
  'scale',
  'rotate',
  'width',
  'height',
]);
export const freeze = (c, was) => {
  const fix = [];
  all(c).forEach((e, i) => {
    const cs = getComputedStyle(e);
    was[i]?.forEach((v, j) => {
      const p = LOOK[j];
      if (!(i === 0 && OURS.has(p)) && cs.getPropertyValue(p) !== v) fix.push([e, p, v]);
    });
  });
  for (const [e, p, v] of fix) e.style.setProperty(p, v);
  return fix.length;
};

// 入口所在的页面可能也在移动，取它停稳以后的位置。只扣除引擎自己的动画，应用的动画保留
export const rest = door => settled(door, door.getBoundingClientRect());
function settled(door, r) {
  let x = 0,
    y = 0;
  for (let e = door; e && !e.hasAttribute('data-k-stage'); e = e.parentElement)
    if (e.getAnimations().some(a => ours.has(a))) {
      const [a, b] = getComputedStyle(e).translate.split(' ').map(parseFloat);
      x += a || 0;
      y += b || 0;
    }
  return new DOMRect(r.left - x, r.top - y, r.width, r.height);
}
export function look(door, rest) {
  const seen = door.getBoundingClientRect(),
    r = rest ? settled(door, seen) : seen,
    cs = getComputedStyle(door),
    n = k => parseFloat(cs[k]) || 0,
    out = cs.boxSizing === 'border-box';
  // 宽高保留小数。offsetWidth 取整，用它计算缩放会差千分之一，整行文字变模糊
  const w =
      n('width') + (out ? 0 : n('paddingLeft') + n('paddingRight') + n('borderLeftWidth') + n('borderRightWidth')),
    h = n('height') + (out ? 0 : n('paddingTop') + n('paddingBottom') + n('borderTopWidth') + n('borderBottomWidth')),
    k = r.width / w,
    z = Math.abs(k - 1) < 1e-4 ? 1 : k;
  const radius = radii(cs, w, h).map(v => v * z);
  return {
    door,
    r,
    z,
    w,
    h,
    radius,
    border: ['Top', 'Right', 'Bottom', 'Left'].map(k => [
      n(`border${k}Width`) * z,
      cs[`border${k}Style`],
      cs[`border${k}Color`],
    ]),
    ground: ground(door),
    copy: copy(door),
    styles: styles(door),
    parts: measure(door, seen.left, seen.top, z),
  };
}

// 主视觉带路时逐个展开的块：有底色、边框、图片或文字的元素。面积过大的继续拆分，视口外的跳过
const OWN = `img,svg,video,canvas,button,input,textarea,select,h1,h2,h3,h4,p,li,${PART},[data-k-door]`;
export function units(page, view, max = 48) {
  const out = [],
    text = e => [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim());
  (function walk(el) {
    for (const e of el.children) {
      if (out.length >= max) return;
      const cs = getComputedStyle(e);
      if (cs.display === 'contents') {
        walk(e);
        continue;
      }
      if (cs.display === 'none' || cs.visibility === 'hidden' || e.hasAttribute('data-k-spot')) continue;
      const r = e.getBoundingClientRect();
      if (
        !r.width ||
        !r.height ||
        r.bottom <= view.top ||
        r.top >= view.bottom ||
        r.right <= view.left ||
        r.left >= view.right
      )
        continue;
      const solid = cs.backgroundColor !== CLEAR || cs.backgroundImage !== 'none' || parseFloat(cs.borderTopWidth) > 0,
        big = r.width * r.height > view.width * view.height * 0.3,
        inline = [...e.children].some(c => getComputedStyle(c).display === 'inline');
      if (!e.firstElementChild || text(e) || inline || ((solid || e.matches(OWN)) && !big))
        out.push({
          el: e,
          x: r.left + r.width / 2,
          y: r.top + r.height / 2,
          left: r.left,
          top: r.top,
          translate: cs.translate,
          opacity: +cs.opacity,
        });
      else walk(e);
    }
  })(page);
  return out;
}
