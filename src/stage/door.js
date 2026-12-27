// 门：点开一张卡片，它变成整页；返回时收回原处。
//
//   窗：整页装在一扇窗里，窗从卡片那么大长到占满舞台。四条边都只靠平移裁出来，半路改主意就再叠一条上去，主线程多忙都不跳。
//       圆角和边框画在内容下面的底板上；整页的底色淡进来的时候，把它们盖过去。
//   脸：卡片里的内容。卡片里、整页里是同一个组件、同一批节点，两种排法由使用者用 CSS 写。
//   替身：脸飞着的时候，两头各留一份看不见的拷贝，占着地方，也靠它们量“排好以后每样东西在哪”。脸还没还回来、那张卡片却要给人看，就露出来顶着。
//   块：脸里一起动的一份。两头样子一样的，只挪；换了字号、换了行的，旧样子和新样子叠着走同一条路，很快换过去；换了长宽比的图，四条边各裁各的。
// 规矩和舞台一样：点了就走。整页没搭好，窗照样长；位子晚到、挪了、内容变了，重新瞄一次，从眼下接着走。
import { K, spring } from '../kernel/motion.js'
import { ATOM, div, put, take, carry, shift, origin, rolled, rested, skin, words } from './dom.js'

// 脸里自己接点击的；点在别处，都算点这张卡片
const LIVE = 'a,button,input,select,textarea,label,summary,audio,video,iframe,[role=button],[role=switch],[role=slider],[tabindex],[contenteditable]'
export const SKY = `
[data-k-back],[data-k-pane],[data-k-pane]>div,[data-k-slide],[data-k-slide]>div,[data-k-loft]{position:absolute;inset:0}
[data-k-back]:empty,[data-k-loft]:empty{display:none}
[data-k-loft]{pointer-events:none}
[data-k-win] [data-k-pane]{inset:0 auto auto 0;width:0;height:0;will-change:translate,transform}
[data-k-win] [data-k-pane]>div{will-change:translate}
[data-k-win] [data-k-pane=tl]>div{inset:0 auto auto 0;width:calc(2*var(--k-vw));height:calc(2*var(--k-vh));overflow:clip}
[data-k-win] [data-k-pane=br]>div{inset:auto 0 0 auto;width:calc(2*var(--k-vw));height:calc(2*var(--k-vh));overflow:clip}
[data-k-win] [data-k-pane=all]{left:100%;top:100%}
[data-k-win] [data-k-pane=all]>div{inset:0 auto auto 0;width:var(--k-vw);height:var(--k-vh)}
[data-k-win] [data-k-slide],[data-k-win] [data-k-slide]>div{will-change:translate,transform}
[data-k-win=out] [data-k-body],[data-k-win=gone] :is([data-k-body],[data-k-host]>*){pointer-events:none}
[data-k-peg],[data-k-bit]{position:absolute;transition:none!important}
[data-k-peg]{width:0;height:0;will-change:translate,transform}
[data-k-bit]{box-sizing:border-box;will-change:translate}
[data-k-pane],[data-k-pane]>div,[data-k-slide],[data-k-slide]>div{transition:none!important}
[data-k-door]{position:relative;isolation:isolate}
[data-k-link]{position:absolute;inset:0;z-index:-1;border-radius:inherit}
[data-k-door]>[data-k-box],[data-k-door]>[data-k-ghost]{pointer-events:none}
[data-k-door]>[data-k-box] :is(${LIVE}),[data-k-host]>*{pointer-events:auto}
[data-k-ghost],[data-k-twin]{display:contents;visibility:hidden}
[data-k-ghost][data-k-seen]{visibility:visible}
[data-k-ghost]:not([data-k-seen]) *{animation:none!important}
[data-k-ghost] *{transition:none!important}
[data-k-moving] *{transition:none!important}
[data-k-spot][data-k-full]>:not([data-k-box],[data-k-ghost],[data-k-tray]){display:none!important}
`
const SIDES = ['top', 'right', 'bottom', 'left'], CORNERS = ['top-left', 'top-right', 'bottom-right', 'bottom-left']
const FAR = { width: 'calc(2*var(--k-vw))', height: 'calc(2*var(--k-vh))' }, CLIP = { overflow: 'clip' }
export const LOOK = ['color', 'fontSize', 'fontWeight', 'fontFamily', 'fontStyle', 'letterSpacing', 'textTransform', 'textDecorationLine', 'backgroundColor', 'backgroundImage', 'boxShadow', 'opacity', 'fill', 'stroke', 'borderTopWidth', 'borderTopColor', 'borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomRightRadius', 'borderBottomLeftRadius'] // 这些都一样，才算样子没变
const SWAP = 2.5 // 旧样子换成新样子，比走路快几倍
const PATIENCE = 800 // 整页来了、里面没有它的位子：上次来有的，再等这么久才当真没有。上次没有、没来过的，当场就算没有

const hollow = c => c === 'transparent' || /^rgba\(.*, 0\)$|\/ 0%?\)$/.test(c), opaque = c => c !== 'transparent' && !/^rgba\(|\/ [\d.]+%?\)$/.test(c)
const num = (css, k) => parseFloat(css.getPropertyValue(k)) || 0, close = (a, b, d = .6) => Math.abs(a - b) <= d
const edges = r => ({ l: r.x, t: r.y, r: r.x + r.w, b: r.y + r.h })
// 照 l 那条线走，放大 n 倍、再挪 a。新起的一格先照它走，去处另叠上去：同一种弹簧，叠起来还是一条，内核就不用整条重编
const ride = (l, a = 0, n = 1) => ({ at: q => a + n * l.at(q), vel: q => n * l.vel(q), rest: l.rest, period: 0, end: a + n * last(l) }), last = l => l.to ?? l.end ?? l.at(l.rest)
// 看上去的底色：自己没写就往外找，找到不透明的为止
const ground = n => { for (; n; n = n.parentElement) { const c = getComputedStyle(n).backgroundColor; if (opaque(c)) return c } return 'Canvas' }
// 四个角各多圆。写得太大的，照 CSS 的规矩一起缩小
function radii(css, w, h) {
  const r = CORNERS.map(k => { const v = css.getPropertyValue(`border-${k}-radius`).split(' ')[0]; return v.endsWith('%') ? parseFloat(v) / 100 * Math.min(w, h) : parseFloat(v) || 0 })
  const f = Math.min(1, w / (r[0] + r[1] || 1), w / (r[3] + r[2] || 1), h / (r[0] + r[3] || 1), h / (r[1] + r[2] || 1)); return r.map(x => x * f)
}

// ---- 只平移的盒子 ----
// 一层套一层，每个盒子只说自己的一个角该在哪（abs，按 { l, t, r, b, … } 算），相对外面那层要挪多少，由这里减
const base = node => ({ node, ax: 0, ay: 0, abs: () => [0, 0] })
function bit(out, parent, [ax, ay], abs, style) {
  const o = div('data-k-peg'), i = div('data-k-bit'); put(o, { left: parent.ax * 100 + '%', top: parent.ay * 100 + '%' }); put(i, { [ax ? 'right' : 'left']: '0', [ay ? 'bottom' : 'top']: '0', ...FAR, ...style }); o.append(i); parent.node.append(o)
  const at = e => { const [x, y] = abs(e), [u, v] = parent.abs(e); return { x: x - u, y: y - v } }; out.push({ o, i, at }); return { node: i, ax, ay, abs }
}
// 会变大变小的底板：横竖两条，加四个角。横的管左右两条边线，竖的管上下两条
function plate(host, css, w, h) {
  const out = [], r = radii(css, w, h), wide = SIDES.map(k => num(css, `border-${k}-width`)), ink = SIDES.map(k => css.getPropertyValue(`border-${k}-color`)), kind = SIDES.map(k => css.getPropertyValue(`border-${k}-style`)), bg = hollow(css.backgroundColor) ? css.backgroundImage.match(/(?:rgba?|oklch|oklab|lab|lch|color)\([^()]*\)/)?.[0] ?? css.backgroundColor : css.backgroundColor; if (hollow(bg) && !wide.some(Boolean)) return out // 渐变的底路上只画它的头一个颜色
  const line = (...ks) => Object.fromEntries(ks.filter(k => wide[k]).map(k => [`border-${SIDES[k]}`, `${wide[k]}px ${kind[k]} ${ink[k]}`])), flat = k => kind[k] === 'solid', strip = k => `linear-gradient(${ink[k]},${ink[k]}) ${k === 1 ? `100% 0/${wide[k]}px 100%` : `0 100%/100% ${wide[k]}px`} no-repeat`, tail = (...ks) => [...ks.filter(k => wide[k] && flat(k)).map(strip), bg].join(), rest = (...ks) => line(...ks.filter(k => !flat(k)))
  const root = base(host), rl = Math.max(r[0], r[3]), rr = Math.max(r[1], r[2]), rt = Math.max(r[0], r[1]), rb = Math.max(r[3], r[2])
  // 横竖两条的左、上边线是一条真的边框；右、下边线，实线的画成渐变，不用多一层，虚线、点线的另起一层真的边框
  const bar = (l, t, right, b, head, background, foot) => {
    const from = e => [e.l + l, e.t + t], a = bit(out, root, [0, 0], from, CLIP), z = bit(out, a, [1, 1], e => [e.r - right, e.b - b], { ...CLIP, background }); if (Object.keys(head).length) bit(out, z, [0, 0], from, head); if (Object.keys(foot).length) bit(out, a, [1, 1], e => [e.r - right, e.b - b], foot)
  }
  if (!r.some(Boolean)) { bar(0, 0, 0, 0, line(0, 3), tail(1, 2), rest(1, 2)); return out }
  bar(rl, 0, rr, 0, line(0), tail(2), rest(2)); bar(0, rt, 0, rb, line(3), tail(1), rest(1)) // 角比让出来的地方大一像素，接缝处叠着，不露底
  CORNERS.forEach((c, i) => { const x = +(i === 1 || i === 2), y = +(i > 1); bit(out, root, [x, y], e => [x ? e.r : e.l, y ? e.b : e.t], { width: (x ? rr : rl) + 1 + 'px', height: (y ? rb : rt) + 1 + 'px', background: bg, [`border-${c}-radius`]: r[i] + 'px', ...line(y ? 2 : 0, x ? 1 : 3) }) }); return out
}
// 换了长宽比的图：外面几层各管一个圆角，里面两层裁直边，最里面是一整张图，等比放大缩小。e 里多两样：图的左上角 x、y；各个角往外让多少 q
// 圆角都往外让一像素，直边一定裁在圆角里面。浏览器画套在一起的圆角用的是遮罩，次序反过来，边落在半个像素上就漏出一条细线（2026-12-27，48 个位置漏 41 个；这样排一个不漏）
// 两头圆得不一样的：小的一直在，大的从外面平移进来，圆角就跟着一点点变大。差得不多的，走到一半直接换
const AT = [[0, 0], [1, 0], [1, 1], [0, 1]], OUT = 1 - Math.SQRT1_2 // 圆角往外挪半径的这么多倍，就一点也裁不着了
function pane(host, img, w, h, [ra, rz]) {
  const out = [], turns = [], corner = (i, d) => e => [AT[i][0] ? e.r + d(e) : e.l - d(e), AT[i][1] ? e.b + d(e) : e.t - d(e)], round = (n, i, r) => n.style.setProperty(`border-${CORNERS[i]}-radius`, (r > .5 ? r + 2.5 : 0) + 'px'); let last = base(host)
  const least = i => Math.min(ra[i], rz[i]), most = i => Math.max(ra[i], rz[i]), gap = i => most(i) - least(i) > 4, still = i => most(i) > .5 && !(gap(i) && least(i) < .5), layer = (i, d) => last = bit(out, last, AT[i], corner(i, d), CLIP)
  const dress = i => { const { node } = last; if (gap(i)) round(node, i, least(i)); else turns.push(side => round(node, i, [ra, rz][side][i])) }
  for (const i of [0, 1, 2, 3]) if (gap(i)) { layer(i, e => e.q[i]); round(last.node, i, most(i)) }
  for (const i of [1, 3]) if (still(i)) { layer(i, () => 1); dress(i) }
  for (const i of [0, 2]) {
    if (!still(i)) { layer(i, () => 0); continue } layer(i, () => 1); dress(i) // 同一个角：圆角在外，紧跟着直边，直边不用另外动
    const [ax, ay] = AT[i], node = div('data-k-bit'); put(node, { [ax ? 'right' : 'left']: '1px', [ay ? 'bottom' : 'top']: '1px', ...FAR, ...CLIP, 'will-change': 'auto' }); last.node.append(node); last = { node, ax, ay, abs: corner(i, () => 0) }
  }
  const n = new Image; n.decoding = 'sync'; n.alt = ''; n.src = img.currentSrc || img.src; n.style.cssText = 'all:unset;display:block;width:100%;height:100%'
  bit(out, last, [0, 0], e => [e.x, e.y], { width: w + 'px', height: h + 'px', 'transform-origin': '0 0' }).node.append(n)
  const q = [ra, rz].map((r, k) => r.map((x, i) => x >= [rz, ra][k][i] ? 1 : OUT * ([rz, ra][k][i] + 2.5 - x) + .5)); return { bits: out, q, w, src: img.currentSrc, round: side => turns.forEach(f => f(side)) }
}
// ---- 量 ----
const rect = (n, o) => { if (!n.getClientRects().length) return null; const r = n.getBoundingClientRect(); return r.width || r.height ? { x: r.x - o.x, y: r.y - o.y, w: r.width, h: r.height } : null }
const painted = c => !hollow(c.backgroundColor) || c.backgroundImage !== 'none' || c.boxShadow !== 'none' || SIDES.some(k => num(c, `border-${k}-width`))
// 卡片的底画在谁身上：Door 自己什么都没画的，看里面唯一的那一层是不是铺满了它
function paper(door, box) {
  if (painted(getComputedStyle(door))) return door; const d = door.getBoundingClientRect(); let n = box
  while (n.children.length === 1 && !words(n)) { n = n.firstElementChild; const r = n.getBoundingClientRect(); if (!close(r.width, d.width, 1) || !close(r.height, d.height, 1)) break; if (painted(getComputedStyle(n))) return n } return door
}
const PAINT = ['background-color', 'background-image', 'background-size', 'background-position', 'background-repeat', 'box-shadow', ...SIDES.flatMap(k => ['width', 'style', 'color'].map(x => `border-${k}-${x}`)), ...CORNERS.map(k => `border-${k}-radius`)]
// 裁着里面的：路上放开。放开了会让上下外边距并到一起、挪动排版的，不放
const frees = (n, css) => css.overflowX !== 'visible' && (/flex|grid/.test(css.display) || [[n.firstElementChild, 'margin-top'], [n.lastElementChild, 'margin-bottom']].every(([c, k]) => !c || !num(getComputedStyle(c), k)))
// 字真正占的地方，一行一块；几行合起来占多大
function ink(n, o) {
  const range = document.createRange(), l = []; range.selectNodeContents(n)
  for (const b of range.getClientRects()) { if (b.width < .5) continue; const x = b.x - o.x, y = b.y - o.y, p = l.at(-1); if (p && Math.abs(p.y + p.h / 2 - y - b.height / 2) < Math.min(p.h, b.height) / 2) { const right = Math.max(p.x + p.w, x + b.width), low = Math.max(p.y + p.h, y + b.height); p.x = Math.min(p.x, x); p.y = Math.min(p.y, y); p.w = right - p.x; p.h = low - p.y } else l.push({ x, y, w: b.width, h: b.height }) }
  return l
}
const hull = l => { const x = Math.min(...l.map(r => r.x)), y = Math.min(...l.map(r => r.y)); return { x, y, w: Math.max(...l.map(r => r.x + r.w)) - x, h: Math.max(...l.map(r => r.y + r.h)) - y } }
const styled = (a, z) => { const p = getComputedStyle(a), q = getComputedStyle(z); return LOOK.every(k => p[k] === q[k]) }, deep = (a, z) => styled(a, z) && [...a.children].every((c, i) => deep(c, z.children[i]))
const inked = (a, z, A, Z) => { const p = ink(a, A), q = ink(z, Z); return p.length === q.length && p.every((l, i) => close(l.w, q[i].w) && close(l.h, q[i].h) && close(l.x - p[0].x, q[i].x - q[0].x) && close(l.y - p[0].y, q[i].y - q[0].y)) }
// 两头一模一样，只是换了地方
function stiff(a, z, A, Z) {
  const p = rect(a, A), q = rect(z, Z); if (!p || !q) return !p && !q; if (!close(p.w, q.w) || !close(p.h, q.h) || !styled(a, z) || (words(a) && !inked(a, z, A, Z))) return false; if (a.tagName === 'svg') return true
  return [...a.children].every((c, i) => { const d = z.children[i], r = rect(c, A), s = rect(d, Z); return (!r && !s) || (r && s && close(r.x - p.x, s.x - q.x) && close(r.y - p.y, s.y - q.y) && stiff(c, d, A, Z)) })
}
// 图在它的框里实际画在哪；拉变形了的不算
function drawn(r, css, w, h) {
  const fit = css.objectFit, [least, most] = [Math.min(r.w / w, r.h / h), Math.max(r.w / w, r.h / h)]; if (fit === 'fill') return most / least < 1.01 ? r : null
  const k = fit === 'cover' ? most : fit === 'contain' ? least : fit === 'none' ? 1 : Math.min(1, least), size = [w * k, h * k], [x, y] = css.objectPosition.split(' ').map((v, i) => v.endsWith('%') ? ([r.w, r.h][i] - size[i]) * parseFloat(v) / 100 : parseFloat(v) || 0); return { x: r.x + x, y: r.y + y, w: size[0], h: size[1] }
}
const meet = (a, b) => { const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y); return { x, y, w: Math.min(a.x + a.w, b.x + b.w) - x, h: Math.min(a.y + a.h, b.y + b.h) - y } }
// 四个角实际多圆：自己写的，加上外面一层层裁它的
function rims(n, v, place, o) {
  const out = radii(getComputedStyle(n), v.w, v.h), e = edges(v)
  for (let p = n.parentElement; p; p = p.parentElement) {
    const c = getComputedStyle(p); if (c.overflowX !== 'visible' && c.display !== 'contents') { const r = p.getBoundingClientRect(), m = SIDES.map(k => num(c, `border-${k}-width`)), R = radii(c, r.width, r.height), b = { l: r.x - o.x + m[3], t: r.y - o.y + m[0], r: r.right - o.x - m[1], b: r.bottom - o.y - m[2] }; CORNERS.forEach((_, i) => { const x = i === 1 || i === 2 ? 'r' : 'l', y = i > 1 ? 'b' : 't'; if (close(e[x], b[x], 1) && close(e[y], b[y], 1)) out[i] = Math.max(out[i], R[i] - Math.max(m[x === 'r' ? 1 : 3], m[y === 'b' ? 2 : 0])) }) }
    if (p === place) break
  }
  return out
}

// 脸换了容器，排法跟着换。使用者写了 transition 的，不许趁这时自己慢慢变过去
function move(to, box) { box.setAttribute('data-k-moving', ''); shift(to, box); box.firstElementChild?.getBoundingClientRect(); box.removeAttribute('data-k-moving') }

// ---- 拷贝 ----
// 重名的编号、单选框的组名都去掉：两份同时在页里，会抢走活的那一份的焦点和选中
export function copy(box, name) {
  const n = box.cloneNode(true); n.removeAttribute('data-k-box'); n.setAttribute(name, ''); n.inert = true; const pick = q => [box, n].map(b => [...b.querySelectorAll(q)])
  { const [a, b] = pick('select'); a.forEach((s, i) => { b[i].selectedIndex = s.selectedIndex }) } { const [a, b] = pick('canvas'); a.forEach((c, i) => { if (c.width && c.height) try { b[i].getContext('2d').drawImage(c, 0, 0) } catch {} }) }
  for (const e of n.querySelectorAll('[id],[name],[autofocus],[autoplay]')) { if (!e.closest('svg')) e.removeAttribute('id'); for (const k of ['name', 'autofocus', 'autoplay']) e.removeAttribute(k) } for (const e of n.querySelectorAll('iframe,object,embed')) { e.removeAttribute('src'); e.removeAttribute('srcdoc'); e.removeAttribute('data') } return n
}
// 内容变了，拷贝跟着改。结构没变的只改字和属性，节点不换，正走着的不断；结构变了还 false，重拷一份
const SKIP = new Set(['id', 'name', 'autofocus', 'autoplay', 'style', 'src', 'srcdoc', 'data']), wears = (n, k) => k.startsWith('data-k-') || SKIP.has(k) && !(k === 'src' && n.tagName === 'IMG')
function mirror(a, b) {
  const p = a.childNodes, q = b.childNodes; if (p.length !== q.length) return false
  for (let i = 0; i < p.length; i++) {
    const x = p[i], y = q[i]; if (x.nodeName !== y.nodeName) return false; if (x.nodeType !== 1) { if (x.data !== y.data) y.data = x.data; continue }
    for (const { name: k, value: v } of x.attributes) if (!wears(x, k) && y.getAttribute(k) !== v) y.setAttribute(k, v); for (const { name: k } of [...y.attributes]) if (!wears(x, k) && !x.hasAttribute(k)) y.removeAttribute(k)
    if (x.style) { const on = y.style.visibility, own = x.style.cssText; if (own !== y.style.cssText && (own || !on)) { y.style.cssText = own; if (on) y.style.visibility = on } } for (const k of ['value', 'checked', 'selectedIndex']) if (k in x && typeof x[k] !== 'object' && x[k] !== y[k] && x.type !== 'file') y[k] = x[k]
    if (!mirror(x, y)) return false
  } return true
}
// 拷贝里的 CSS 动画和活的那份走到同一处；活的已经放完的，拷贝也直接放完
function tune(live, twin) {
  const l = [...live.querySelectorAll('*')], t = [...twin.querySelectorAll('*')], own = twin.getAnimations({ subtree: true }).filter(a => a.animationName); if (!own.length) return
  const on = live.getAnimations({ subtree: true }).filter(a => a.animationName); for (const a of own) { const i = t.indexOf(a.effect.target), b = on.find(b => b.animationName === a.animationName && b.effect.pseudoElement === a.effect.pseudoElement && l.indexOf(b.effect.target) === i); if (!b) try { a.finish() } catch { a.cancel() } else if (b.startTime !== null) a.startTime = b.startTime; else a.currentTime = b.currentTime }
}
// 脸飞着的时候待的盒子：照原来那个容器浅浅抄一份，尺寸写死，所以里面的排版一点不变。底和边由底板画。没分块以前，照原来的样子裁着（loose 以后才放开）
const loose = n => n.style.setProperty('overflow', 'visible', 'important')
export function shell(place, w, h, vars) {
  const n = place.cloneNode(false); for (const a of [...n.attributes]) if (a.name.startsWith('data-k-') || a.name === 'id') n.removeAttribute(a.name); n.setAttribute('data-k-host', ''); put(n, carry(place, vars))
  const fixed = { position: 'absolute', left: '0', top: '0', right: 'auto', bottom: 'auto', margin: '0', width: w + 'px', height: h + 'px', 'min-width': '0', 'max-width': 'none', 'min-height': '0', 'max-height': 'none', 'box-sizing': 'border-box', background: 'none', 'border-color': 'transparent', 'box-shadow': 'none', outline: 'none', translate: 'none', rotate: 'none', scale: 'none', transform: 'none', filter: 'none', 'backdrop-filter': 'none', opacity: '1', transition: 'none', animation: 'none', 'pointer-events': 'none' }
  for (const k in fixed) n.style.setProperty(k, fixed[k], 'important'); return n
}

export class Doors {
  faces = new Map(); voices = new WeakMap(); presses = new Map(); n = 0 // 页 → 去那一页的那张脸：正飞着的（flying），和停稳了坐在位子里的
  constructor(stage) { Object.assign(this, { s: stage, E: stage.E, act: stage.act }) }

  // ---- 开和收 ----
  // 换页了：从 from 去 P。同时有几扇窗在路上都行，每扇只看自己和 P 的关系：
  //   从 P 里开出来的、还看得见的：往回收。看不见的：脸直接还回去，P 一露面就是活的（早被别的窗盖住、还在底下飞着的也算看不见）
  //   P 自己的那扇：开（正收着、正淡掉的，掉头）
  //   别的：P 也是从一扇门打开的，它们在下面照旧开完，等着被盖住；不是，就整扇淡掉
  //   正往回收、可要回的那一页自己也在收、在淡的（连着退两次）：没有地方可回了，跟着淡掉。不然孤零零停在那，等那一页藏起来才突然没有
  turn(from, P, by) {
    const { s } = this, calm = s.still?.matches, seen = X => X.phase === 'leaving' || X.phase === 'shown', hit = by?.closest?.('[data-k-door]'); for (const F of [...this.faces.values()]) if (F.wait && F.P !== P) this.#home(F)
    const mine = [...this.faces.values()].filter(F => F.Q === P), back = !hit || seen(P) ? mine.filter(F => F.flying || seen(F.P)) : []
    for (const F of mine) if (back.includes(F)) calm ? this.#home(F) : this.#close(F); else if (F.flying) { this.#home(F); s.gone(F.P) } else if (!seen(F.P)) this.#home(F)
    const door = back.length ? null : hit ?? this.#toward(from, P), Q = door && s.owner(door), own = Q && Q !== P ? this.#open(door, Q, P, calm) : this.faces.get(P) ?? (back.length ? null : this.#fetch(P)); if (own?.flying) own.goal = 'B'
    if (!own?.flying || back.length) for (const F of this.faces.values()) if (F.flying && F !== own && F.goal === 'B') F.goal = 'gone'
    const lost = X => { const G = this.faces.get(X); return G?.flying ? G.goal !== 'B' : !own?.flying }; for (const F of this.faces.values()) if (F.flying && F.goal === 'S' && F.Q !== P && lost(F.Q)) F.goal = 'gone'
    this.#stack(P); for (const F of this.faces.values()) if (F.Q === P && !F.wait) this.#cover(F, F.goal !== 'S') // P 借出去、又不往回收的：从里面的卡片点回了 P。那张脸要等它坐着的那一页藏起来才还
  }
  // 谁压着谁。P 自己的窗在开：它盖住别的页，得排在它们上面，不然开在底下，看着像没点着。正往 P 收的窗：留在 P 上面，比它还靠上、正淡掉的也留着。两样都没有的，等它进来再排（舞台的 #enter）
  #stack(P) {
    const { s } = this, open = this.faces.get(P)?.flying, top = this.over(P), z = Q => Q.z ?? 0; if (!open && !top) return
    const near = [...s.pages.values()].filter(Q => Q !== P && (Q.phase === 'leaving' || Q.phase === 'shown')), stays = Q => { const F = this.faces.get(Q); return F?.flying ? F.goal === 'gone' || (F.goal === 'S' && F.Q === P) : !open }
    if (top && z(P) < top && near.every(Q => z(Q) < z(P) || stays(Q))) return; for (const Q of [P, ...(top ? near.filter(Q => z(Q) >= top && stays(Q)).sort((a, b) => z(a) - z(b)) : [])]) s.raise(Q)
  }
  // 眼前有没有一扇通往 P 的门：按“前进”、代码里跳转的，也从那张卡片开
  #toward(from, P) { const v = this.s.root.getBoundingClientRect(); for (const a of from.body?.querySelectorAll('[data-k-door]>[data-k-link]') ?? []) { if (a.pathname !== P.key) continue; const r = a.getBoundingClientRect(); if (r.width && r.bottom > v.top && r.top < v.bottom && r.right > v.left && r.left < v.right) return a.parentNode } return null }
  // 眼前没有，去过的页里有：不飞，等位子来了直接坐进去，还是原来那一个
  #fetch(P) {
    const { s } = this; for (const Q of [...s.pages.values()].filter(Q => Q !== P && Q.since && Q.body).sort((a, b) => b.used - a.used)) for (const a of Q.body.querySelectorAll('[data-k-door]>[data-k-link]')) if (a.pathname === P.key) { const F = this.#open(a.parentNode, Q, P, true); if (F) { s.awake(Q); return F } } return null
  }
  #open(door, Q, P, calm) {
    const old = this.faces.get(P); if (old?.door === door) { old.goal = 'B'; return old } if (old) this.#home(old)
    const box = door.querySelector(':scope>[data-k-box]'); if (!box) return null; const F = { n: ++this.n, id: door.dataset.kDoor, door, box, Q, P, live: 'S', goal: 'B', flying: false, wait: calm, S: { place: door }, B: null }, { s } = this
    if (!P.box) { P.bare = true; s.paint?.(s.list(), true) } if (!P.box) return null; this.faces.set(P, F) // 没去过的页还没有盒子：先要一个空的，内容等这一帧出去再搭（stage.js 的 #paint）。不能先当藏着的页放进去：React 一闲就去搭，等到要露出来又从头搭一遍
    F.eye = new MutationObserver(() => F.heard()); F.heard = () => { F.stale = true; if (F.flying) s.later(); else if (F.cover) this.#cover(F, true) }; F.eye.observe(box, { childList: true, subtree: true, characterData: true, attributes: true }); for (const k of ['load', 'input']) box.addEventListener(k, F.heard, true)
    if (!calm) { this.#lift(F); this.#say(F) } return F
  }
  #close(F) { F.goal = 'S'; if (!F.flying) this.#lift(F) }
  // 不飞的：位子来了就坐。原来那一页还在淡掉的，替身露出来顶着，不然卡片一下子空了
  #wed(F) { const spot = this.#spot(F); if (!spot) return; F.cover = F.Q.phase === 'leaving'; this.#stand(F, 'S'); F.B = { place: spot, ghost: null }; spot.setAttribute('data-k-full', ''); move(spot, F.box); F.live = 'B'; F.wait = false; this.#say(F) }
  // 端起来：脸搬进窗的最上层，原处留替身；整页套进窗里
  #lift(F) {
    const { s } = this, { P, live } = F, L = F[live], page = live === 'S' ? F.Q : P; F.squeeze = this.#unpress(F.door); const r = L.place.getBoundingClientRect(), css = getComputedStyle(paper(F.door, live === 'S' ? F.box : F.S.ghost)), d = F.door.getBoundingClientRect(), vars = page.vars ??= s.vars(page); if (F.Q.body) this.#measure(F.S, F.Q)
    F.flying = true; F.size = [d.width, d.height]; F.since = this.E.now(); F.els = new Map(); F.blocks = new Map(); F.skins = new Map(); F.sig = null; F.slid = false; F.u = this.E.value(F.clock = `door ${F.n} ${++this.n}`); put(P.box, { '--k-vw': s.root.clientWidth + 'px', '--k-vh': s.root.clientHeight + 'px' }); P.box.setAttribute('data-k-win', '')
    const [tl, br, all] = P.panes; F.frame = [{ o: tl, i: tl.firstElementChild, at: e => ({ x: e.l, y: e.t }) }, { o: br, i: br.firstElementChild, at: e => ({ x: e.r - e.l, y: e.b - e.t }) }, { o: all, i: all.firstElementChild, at: e => ({ x: -e.r, y: -e.b }) }, ...plate(P.back, css, d.width, d.height)]; F.frame.forEach((b, i) => { b.el = this.#el(F, 'frame ' + i, b.o, b.i) })
    F.peg = div('data-k-peg'); F.tray = div('data-k-bit'); F.tray.style.transformOrigin = `${r.width / 2}px ${r.height / 2}px`; F.peg.append(F.tray); P.loft.append(F.peg); F.face = this.#el(F, 'face', F.peg, F.tray); F.slide = this.#el(F, 'slide', P.slide, P.slide.firstElementChild)
    F.host = shell(L.place, r.width, r.height, vars); F.tray.append(F.host); this.#stand(F, live); move(F.host, F.box) // 先放替身再搬走，搬完才量：中间空一下，页会变矮，滚到哪就丢了
    F.placed = false
  }
  #el(F, key, o, i, opts) { const el = this.E.element(`door ${F.n} ${key}`, opts).attach(o, i); F.els.set(key, el); return el }
  // 在一头放一份替身：占着地方，也拿来量
  #stand(F, name) { const L = F[name]; L.ghost?.remove(); L.ghost = copy(F.box, 'data-k-ghost'); L.place.append(L.ghost); if (name === 'B') L.place.setAttribute('data-k-full', ''); else if (F.cover) this.#seen(F) }
  // 卡片那头的替身露不露。露着的时候内容跟着脸改，里面的动画和脸走到同一处，还回来那一下看不出换过
  #cover(F, on) { F.cover = on; if (!on) F.S.ghost?.removeAttribute('data-k-seen'); else if (F.S.ghost && mirror(F.box, F.S.ghost)) this.#seen(F); else this.#stand(F, 'S') }
  #seen(F) { const { ghost } = F.S; ghost.setAttribute('data-k-seen', ''); for (const n of ghost.querySelectorAll('img')) n.decoding = 'sync'; tune(F.box, ghost) }
  // 拆掉窗，动画、底板都不留
  #strip(F) { for (const el of F.els.values()) el.release(); for (const b of F.blocks.values()) b.skin?.off(); for (const k of F.skins.values()) k.off(); const { P } = F; for (const n of [...P.panes, P.slide]) { n.removeAttribute('style'); n.firstElementChild.removeAttribute('style') } P.back.replaceChildren(); P.loft.replaceChildren(); P.box.removeAttribute('data-k-win'); P.box.style.removeProperty('opacity'); P.sheet.style.removeProperty('background-color'); F.flying = false; this.E.values.delete(F.clock); F.els = F.blocks = F.skins = F.frame = F.host = F.twin = F.lit = F.u = F.veil = F.aimed = null }
  // 路上换了深浅色：抄来的颜色重抄一遍
  dye() {
    for (const F of this.faces.values()) {
      if (!F.flying) continue; const { S, B, P, Q, live } = F, vars = X => X.vars ??= this.s.vars(X); put(F.host, carry(F[live].place, vars(live === 'S' ? Q : P))); if (F.twin) put(F.twin, carry((live === 'S' ? B ?? S : S).place, vars(live === 'S' ? P : Q)))
      const css = getComputedStyle(paper(F.door, F.S.ghost)), old = F.frame.slice(3), fresh = plate(div('data-k-back'), css, ...F.size); if (fresh.length === old.length) fresh.forEach(({ i }, k) => { for (const p of PAINT) old[k].i.style.setProperty(p, i.style.getPropertyValue(p)) })
      if (P.sheet.style.backgroundColor) { P.sheet.style.backgroundColor = ''; this.#base(F) }
    }
  }
  // 整页的底色：这一页最外层铺满了的，用它的；不然往外找
  #base({ P }) { const { s } = this, n = P.body.firstElementChild, r = n?.getBoundingClientRect(), whole = r && r.width >= s.root.clientWidth * .9 && r.height >= s.root.clientHeight * .9; P.sheet.style.setProperty('background-color', ground(whole ? n : P.body)) }
  // 到了：脸坐进位子，从此跟着页走
  #sit(F) { const { place, ghost } = F.B; ghost.remove(); F.B.ghost = null; move(place, F.box); this.#strip(F); F.live = 'B'; this.s.cover(F.P) }
  // 回家：脸放回卡片里
  #home(F) { this.faces.delete(F.P); F.eye.disconnect(); for (const k of ['load', 'input']) F.box.removeEventListener(k, F.heard, true); if (F.wait) return; this.#say(F); F.S.ghost?.remove(); if (F.door.isConnected) move(F.door, F.box); else F.box.remove(); if (F.B) { F.B.ghost?.remove(); F.B.place.removeAttribute('data-k-full') } if (F.flying) this.#strip(F) }
  // 卡片被删了（React 刚动过手）：坐着的那份没人管了，位子换回替身；正飞着的，看一眼就会淡掉
  drop(door) { queueMicrotask(() => { if (door.isConnected) return; for (const F of [...this.faces.values()]) if (F.door === door) F.flying ? this.s.later() : this.#home(F) }) }
  // 位子要拆了（React 正要动手）：坐着的先端走
  vacate(node) { for (const F of [...this.faces.values()]) if (F.B?.place === node) { if (F.flying) { F.B.ghost?.remove(); F.B = null; F.since = this.E.now(); this.s.later() } else this.#home(F) } }

  // 按着：卡片缩一点点，只说“听到了”，不说要去哪。松开就回来；真点开了，窗从按着的样子起步
  press(e) {
    const link = e.button === 0 && e.target.closest?.('[data-k-link]'), door = link?.parentNode, m = this.s.manners.press; if (!door || !(m > 0) || this.s.still?.matches) return; let p = this.presses.get(door); if (!p) { const k = skin(door); this.presses.set(door, p = { skin: k, el: this.E.element('press ' + ++this.n, { flat: true }).attach(k) }) }
    p.down = true; this.act.to(p.el.cell('scale'), 1 - Math.min(m, 12 / Math.max(door.offsetWidth, door.offsetHeight)), { k: K * 2 }); this.s.wake() // 很宽的一条，最多也只缩十来个像素
  }
  lift() { for (const p of this.presses.values()) if (p.down) { p.down = false; this.act.to(p.el.cell('scale'), 1, { k: K * 2 }); this.s.wake() } }
  // 不按了：撤干净，还撤以前缩到了几成
  #unpress(door) { const p = this.presses.get(door); if (!p) return 1; const k = this.E.state(p.el.cell('scale')).y; p.el.release(); p.skin.off(); this.presses.delete(door); return k }

  // 正往回收的那张又被点了一下：等于再点一次它的卡片，从眼下掉头开。窗里别的地方放行，点到的是底下那一页
  poke(e) {
    const box = e.target.closest?.('[data-k-host]>[data-k-box]'), F = box && [...this.faces.values()].find(F => F.box === box), own = e.target.closest?.(LIVE); if (F?.goal !== 'S' || e.defaultPrevented || (own && box.contains(own))) return
    F.door.querySelector(':scope>[data-k-link]')?.dispatchEvent(new MouseEvent('click', e)) // 按着的修饰键一起带过去
  }

  // 卡片里的内容想知道自己开着没有（useOpen）：从点开起，到收回原处为止。等动起来的头一帧出去再说，重新渲染不耽误它
  tell(door, f) { this.voices.set(door, f); f(this.#out(door)); return () => this.voices.delete(door) }
  #out(door) { return [...this.faces.values()].some(F => F.door === door && !F.wait) }
  #say(F) { this.s.after(() => this.voices.get(F.door)?.(this.#out(F.door))) }
  // 脸坐着、正要去坐的那个位子
  seat(box) { const F = [...this.faces.values()].find(F => F.box === box); return F?.goal === 'B' || !F?.flying ? F?.B?.place : null }

  // ---- 给舞台问的 ----
  // 这一页怎么进来。under：有窗正往它身上收，它在下面，一直是实的；in：装在窗里
  way(P) { const F = this.faces.get(P); return this.over(P) ? 'under' : F?.flying && F.goal === 'B' ? 'in' : null }
  over(P) { const l = [...this.faces.values()].filter(F => F.flying && F.goal === 'S' && F.Q === P).map(F => F.P.z); return l.length ? Math.min(...l) : 0 }
  // 正在走的这一页要不要淡掉。自己的窗还在开的，照旧开；正收着、正淡掉的，只淡里面的内容，不挪。没有窗的，眼前这一页的窗会盖住它，不用淡
  fades(Q) { const F = this.faces.get(Q), G = this.faces.get(this.s.at); return F?.flying ? (F.goal === 'B' ? null : 'still') : G?.flying && G.goal === 'B' ? null : 'plain' }
  // 一页藏起来了：坐在里面的脸，如果是眼前这一页借出去的，还回去
  hid(P) { const F = this.faces.get(P); if (F && !F.flying && F.Q === this.s.at) this.#home(F); for (const F of this.faces.values()) if (F.Q === P && F.cover) this.#cover(F, false) }
  lent(P) { return [...this.faces.values()].some(F => F.Q === P && !F.wait) }
  get busy() { return [...this.faces.values()].some(F => F.flying) }
  *keys() { for (const F of this.faces.values()) if (F.flying) for (const el of F.els.values()) yield el.key }
  // 交给协调：窗是带头的，别的从它那里一圈圈跟上
  items() { const W = this.s.root.clientWidth, H = this.s.root.clientHeight, full = { x: 0, y: 0, w: W, h: H }; return [...this.faces.values()].filter(F => F.flying && F.S.w).map(F => { const r = { x: F.S.x, y: F.S.y, w: F.S.w, h: F.S.h }; return { id: 'door ' + F.n, role: 'primary', from: F.goal === 'B' ? r : full, to: F.goal === 'B' ? full : r, moving: true, page: F.P } }) }

  // ---- 瞄 ----
  // 量一头：这块地方在它那一页的哪里（页自己正在动的减掉）、多大；里面每样东西在哪
  #measure(L, page) { const o = origin(page.nest), r = L.place.getBoundingClientRect(), f = this.s.flow.shift(L.place); Object.assign(L, { x: r.x - o.x - f.x, y: r.y - o.y - f.y, w: r.width, h: r.height, o: { x: r.x, y: r.y }, roll: rolled(L.place, page.body) }); return L }
  #sign(L) { return L.ghost ? [L.w, L.h, ...[...L.ghost.querySelectorAll('*')].flatMap(n => { const r = rect(n, L.o); return r ? [r.x, r.y, r.w, r.h] : [-1] })].map(v => Math.round(v * 2)).join() : '' }
  #spot(F) { const { P } = F; return P.laid && P.body ? [...P.body.querySelectorAll(`[data-k-spot="${CSS.escape(F.id)}"]`)].findLast(n => !n.closest('[inert]')) ?? null : null }
  // 两头现在各在哪；和上次瞄的时候比，变了没有
  #see(F) {
    const spot = this.#spot(F); if (spot !== (F.B?.place ?? null)) { if (F.B && !F.B.place.isConnected) F.B = null; if (spot && F.live === 'S') { F.B?.ghost?.remove(); F.B?.place.removeAttribute('data-k-full'); F.B = { place: spot }; this.#stand(F, 'B') } }
    if (F.stale) { F.stale = false; for (const k of ['S', 'B']) if (F[k]?.ghost && !mirror(F.box, F[k].ghost)) this.#stand(F, k); if (F.twin && !mirror(F.box, F.twin.firstElementChild)) F.sig = '' }
    if (F.B) this.#measure(F.B, F.P); if (!F.door.isConnected) return F.sig ?? ''; if (F.Q.body) this.#measure(F.S, F.Q)
    return [F.S, F.B].map(L => L ? this.#sign(L) : '').join('|')
  }
  // 位子挪了、内容变了，要重新瞄吗
  look() {
    let turn = false
    for (const F of this.faces.values()) { if (F.wait) this.#wed(F); if (!F.flying) continue; const was = F.aimed; if (!was) { turn = true; continue } const sig = this.#see(F), L = F.goal === 'S' ? F.S : F.B; if (F.goal === 'gone') continue; if (sig !== F.sig || !F.B !== !was.B || (L && (!close(L.x, was.x, .5) || !close(L.y, was.y, .5) || (F.goal === 'S' && (!close(L.w, was.w) || !close(L.h, was.h)))))) turn = true; if (F.goal === 'S' && !F.door.isConnected) turn = true }
    return turn
  }
  // 有刚端起来、还没分块的
  get raw() { return [...this.faces.values()].some(F => F.flying && F.sig === null) }
  aim() { for (const F of this.faces.values()) if (F.wait) this.#wed(F); else if (F.flying) this.#aim(F) }
  #aim(F) {
    const { E, act, s } = this, { P, Q } = F, W = s.root.clientWidth, H = s.root.clientHeight, full = { l: 0, t: 0, r: W, b: H }, sig = this.#see(F), { S, B } = F; if (F.goal === 'S' && !F.door.isConnected) F.goal = 'gone'
    if (P.laid && !P.sheet.style.backgroundColor) this.#base(F)
    const set = [], go = [], to = (el, p) => { for (const k in p) go.push([el.cell(k), p[k], k === 'opacity' ? { k: K * SWAP } : undefined]) }
    // 头一次：摆在点下去那一刻的样子上。那一页自己正在动的，跟着它眼下的位置
    // 整页自己正浮着的那几像素（刚当成普通页走了几步，又改成往回收），并进窗和脸的起点，它自己当场归零，不然里面的内容算了两遍
    // 那一页还在走的，不是只抄眼下的位置：窗和脸先照它那条线接着走，改去处再叠上去，和半路改终点一样。只抄位置，速度就断了，那一下会顿住
    // 几样加在一起的（页自己浮的，加上窗里的内容滑的），照眼下的位置和快慢合成一条弹簧。约好了、还没转的那次不算：它还没发生，抄进来就不是一条弹簧了，几层会各走各的
    // place：它待的那块地方自己也正滑着的，一起算进去
    const drift = (page, place) => {
      const G = this.faces.get(page), d = { x: 0, y: 0, line: {} }, sum = {}, on = el => [[el, 'x'], [el, 'y']]; for (const [el, k] of [[page.el, 'y'], ...(G?.flying ? on(G.slide) : []), ...(place ? s.flow.over(place).flatMap(([, el]) => on(el)) : [])]) if (el.cells.has(k)) { const c = el.cell(k), { b, w } = E.state(c), l = this.#line(c), o = sum[k] ??= { from: 0, v: 0, to: 0, eps: c.eps }; o.from += b; o.v += w; o.to += last(l) }
      for (const k in sum) { const o = sum[k]; d[k] = o.from; if (Math.abs(o.from - o.to) > o.eps || Math.abs(o.v) > o.eps * K) d.line[k] = spring({ ...o, t0: t, k: K }) } return d
    }
    const t = E.now(), fresh = !F.placed; let from = null; if (fresh) {
      F.placed = true; const { x, y, w, h } = F[F.live], L = { x, y }, k = F.squeeze, R = F.live === 'S' ? { x: x + w * (1 - k) / 2, y: y + h * (1 - k) / 2, w: w * k, h: h * k } : { x: 0, y: 0, w: W, h: H }, here = drift(F.live === 'S' ? Q : P, F[F.live].place), d = from = F.live === 'S' ? here : drift(P), box = d => edges({ ...R, x: R.x + d.x, y: R.y + d.y }) // 数先抄下来：S 和 B 每量一次就原地改
      const lay = (el, f, d = from) => { const p = f(d), far = f({ x: d.x + 1, y: d.y + 1 }); for (const k in p) { const n = Math.round(far[k] - p[k]), l = d.line[k]; set.push([el.cell(k), n && l ? ride(l, p[k] - n * d[k], n) : p[k]]) } } // f：那一页偏了这么多的时候，这一层该在哪。里面几层是相对外面那层摆的，跟着偏 1 倍、-1 倍，或者不动
      if (P.el.cells.has('y')) set.push([P.el.cell('y'), 0]); for (const b of F.frame) lay(b.el, d => b.at(box(d))); lay(F.face, d => ({ x: L.x + d.x, y: L.y + d.y }), here); set.push([F.face.cell('opacity'), 1]); if (F.live === 'S' && k !== 1) set.push([F.face.cell('scale'), k]); F.end = { x: L.x + d.x, y: L.y + d.y }
    }
    // 两头都知道了：分块；整页的内容和脸连成一体，一起过来
    // 点下去的那一刻先不分：窗和脸先走，这一帧交出去以后再来一次（舞台的 go 里约好了），块从静止跟上
    const u = F.live === (F.goal === 'S' ? 'S' : 'B') ? 0 : 1; if (B?.ghost && S.ghost && sig !== F.sig && !fresh && F.door.isConnected) this.#plan(F, set)
    if (B && !F.slid) { F.slid = true; for (const k of ['x', 'y']) { const l = fresh ? from.line[k] : this.#line(F.face.cell(k)), a = (fresh ? F[F.live][k] : 0) - B[k]; set.push([F.slide.cell(k), l?.rest > t ? ride(l, a) : F.end[k] - B[k]]) } }
    F.sig = fresh ? null : sig
    const L = F.goal === 'S' ? S : B, guess = !B && s.recall(P, F.id), end = F.goal === 'S' ? { x: S.x, y: S.y } : B ? { x: B.x, y: B.y } : guess ? { x: guess.x, y: guess.y } : { x: 0, y: 0 }, none = F.goal === 'B' && !B && P.laid && !s.waits(P) && (!guess || E.now() - Math.max(F.since, P.came ?? 0) > PATIENCE * E.rate)
    if (F.goal === 'gone') F.veil ??= this.#el(F, 'veil', P.box, null); if (F.veil) to(F.veil, { opacity: F.goal === 'gone' ? 0 : 1 })
    if (F.goal !== 'gone') { for (const b of F.frame) to(b.el, b.at(F.goal === 'S' ? edges(S) : full)); to(F.face, { ...end, opacity: none ? 0 : 1, ...(F.face.cells.has('scale') ? { scale: 1 } : {}) }); if (F.slid) to(F.slide, F.goal === 'S' && B ? { x: S.x - B.x, y: S.y - B.y } : { x: 0, y: 0 }); if (B && !fresh) { for (const b of F.blocks.values()) to(b.el, b.at[u]); go.push([F.u, u]) } }
    F.end = end; F.none = none; F.aimed = { B: !!B, ...(L ?? end) }; P.box.setAttribute('data-k-win', { B: '', S: 'out' }[F.goal] ?? F.goal)
    if (set.length) E.batch(() => { for (const [c, v] of set) typeof v === 'number' ? act.to(c, v, { from: v }) : act.feed(c, v, { change: 'now' }) }); this.pending = [...this.pending ?? [], ...go]
  }
  // 这一格眼下走的那条线：任一刻在哪、几时停稳。改终点时整条换新的，旧的不动，所以抄走以后不会变。约好了还没转的不算；all：连它也要
  #line(c, all) { this.E.state(c); let l = c.base; const t = this.E.now(); while (!all && l.make) l = t < l.t0 ? l.prev : l.next; return l }
  // 和舞台别的东西同一批出发
  go() { const l = this.pending; this.pending = null; for (const [c, v, o] of l ?? []) this.act.to(c, v, o) }

  // ---- 分块 ----
  // 照两头替身的样子，把脸分成几块，每块写明两头各是什么样。at[0]：活的那份现在的排法；at[1]：另一头的
  // set：先摆好的
  #plan(F, set) {
    const { s, E } = this, one = F.live === 'S', A = one ? F.S : F.B, Z = one ? F.B : F.S, old = F.blocks, next = F.blocks = new Map(), group = 'face ' + F.n, card = paper(F.door, F.S.ghost); let n = 0, shown = 0; loose(F.host)
    // 半路上再分一次的：新添的块照同伴那条线走，走到几成就从几成接着。透明度换得快，另算
    const phase = ks => { for (const b of old.values()) for (const k of ks) { const d = b.el.cells.has(k) ? b.at[1][k] - b.at[0][k] : 0; if (Math.abs(d) > (k === 'x' || k === 'y' ? 4 : .05)) { return ride(this.#line(b.el.cell(k), true), -b.at[0][k] / d, 1 / d) } } return null }, t = E.now(), step = phase(['x', 'y', 'scale']) ?? { at: () => 0, vel: () => 0, rest: -Infinity }, fade = phase(['opacity']) ?? step, now = step.at(t)
    // 另一头的拷贝：还合用就接着用，节点不换，正走着的不断
    if (!F.twin || !mirror(F.box, F.twin.firstElementChild)) { F.twin?.remove(); F.twin = shell(Z.place, Z.w, Z.h, (one ? F.P : F.Q).vars ??= s.vars(one ? F.P : F.Q)); loose(F.twin); F.twin.append(copy(F.box, 'data-k-twin')) } else for (const [k, v] of [['width', Z.w], ['height', Z.h]]) F.twin.style.setProperty(k, v + 'px', 'important')
    const twin = F.twin.firstElementChild, lit = t => { shown++; F.lit.add(t); t.style.setProperty('visibility', 'visible') }; for (const t of F.lit ?? []) t.style.removeProperty('visibility'); F.lit = new Set()
    const add = (key, node, inner, at, own) => {
      const was = old.get(key), same = was && was.node === node; old.delete(key); let b = same ? was : null
      if (!b) { if (was) { was.el.release(); was.skin?.off() } const k = own ? skin(node) : null; b = { node, skin: k, el: this.#el(F, key, k ?? node, inner, { flat: true, group }) } }
      for (const k in at[0]) if (!b.el.cells.has(k)) { const l = k === 'opacity' ? fade : step, a = at[0][k], d = at[1][k] - a; set.push([b.el.cell(k), d && l.rest > t ? ride(l, a, d) : a + d * l.at(t)]) }
      b.at = at; next.set(key, b); return b
    }
    const pin = (css, p, s, from, to) => { const [ox, oy] = css.transformOrigin.split(' ').map(parseFloat), O = [p.x + ox, p.y + oy]; return { x: to[0] - O[0] - s * (from[0] - O[0]), y: to[1] - O[1] - s * (from[1] - O[1]) } } // 缩放绕着节点自己的原点，要落在 to，得平移多少
    // 旧样子和新样子叠着走：锚点重合，大小按字号对齐
    const morph = (key, l, a, z, t, p, q, tight) => {
      const ca = getComputedStyle(a), cz = getComputedStyle(z), rtl = ca.direction === 'rtl', side = { center: .5, right: 1, start: +rtl, end: +!rtl }[ca.textAlign] ?? 0, text = a.textContent.trim() || 'value' in a, k = text ? num(cz, 'font-size') / num(ca, 'font-size') : Math.sqrt(q.w * q.h / (p.w * p.h)) || 1
      const ra = tight ? hull(ink(a, A.o)) : p, rz = tight ? hull(ink(z, Z.o)) : q, mid = tight ? 0 : .5, pa = [ra.x + ra.w * side, ra.y + ra.h * mid], qa = [rz.x + rz.w * side, rz.y + rz.h * mid], oa = +ca.opacity, oz = +cz.opacity; lit(t)
      add(key + ' a', l, null, [{ x: 0, y: 0, scale: 1, opacity: oa }, { ...pin(ca, p, k, pa, qa), scale: k, opacity: 0 }], true); add(key + ' z', t, null, [{ ...pin(cz, q, 1 / k, qa, pa), scale: 1 / k, opacity: 0 }, { x: 0, y: 0, scale: 1, opacity: oz }], true)
    }
    const image = (key, l, a, z, p, q) => {
      const ca = getComputedStyle(a), cz = getComputedStyle(z), w = l.naturalWidth, h = l.naturalHeight; if (!l.complete || !w || !h || [ca, cz].some(c => SIDES.some(k => num(c, `border-${k}-width`) || num(c, `padding-${k}`)))) return false
      const ia = drawn(p, ca, w, h), iz = drawn(q, cz, w, h); if (!ia || !iz) return false; const va = meet(p, ia), vz = meet(q, iz), ra = rims(a, va, A.place, A.o), rz = rims(z, vz, Z.place, Z.o), own = radii(ca, p.w, p.h); if (stiff(a, z, A.o, Z.o) && ra.every((r, i) => close(r, rz[i]) && close(r, own[i]))) return false
      const was = old.get(key + ' 0')?.pane ?? null, shape = [...ra, ...rz].map(Math.round).join(), pic = was?.src === l.currentSrc && was.shape === shape ? was : pane(F.tray, l, iz.w, iz.h, [ra, rz]); pic.shape = shape; if (was && was !== pic) was.bits[0].o.remove(); F.tray.prepend(pic.bits[0].o); pic.round(pic.side = +(now > .5))
      const ea = { ...edges(va), x: ia.x, y: ia.y, q: pic.q[0] }, ez = { ...edges(vz), x: iz.x, y: iz.y, q: pic.q[1] }; pic.bits.forEach((b, i) => { const zoom = i === pic.bits.length - 1 ? [{ scale: ia.w / pic.w }, { scale: iz.w / pic.w }] : [{}, {}]; add(`${key} ${i}`, b.o, b.i, [{ ...b.at(ea), ...zoom[0] }, { ...b.at(ez), ...zoom[1] }]).pane = pic }); add(key + ' live', l, null, [{ opacity: 0 }, { opacity: 0 }], true); return true
    }
    const hush = (l, how) => { let k = F.skins.get(l); if (!k) F.skins.set(l, k = skin(l)); for (const p in how) k.style[p] = how[p] }
    // 有底色、边框，里面还有东西的：底另画一层，跟着变大变小，里面的各走各的。卡片自己的那张底已经画在窗上了
    const under = (key, l, a, z, ca, cz, p, q) => {
      hush(l, { backgroundColor: 'transparent', backgroundImage: 'none', borderColor: 'transparent', boxShadow: 'none' }); const on = [painted(ca) && a !== card, painted(cz) && z !== card]
      const sheet = (name, css, r, to, fade) => { const was = old.get(key + name), o = was?.node ?? div('data-k-peg'), i = was?.inner ?? div('data-k-bit'); put(i, { left: '0', top: '0', width: r.w + 'px', height: r.h + 'px', 'transform-origin': '0 0', ...take(css, PAINT) }); if (!was) { o.append(i); F.tray.append(o) } o.style.zIndex = n - 9999; const ends = [r, to].map(t => ({ x: t.x, y: t.y, scaleX: t.w / r.w, scaleY: t.h / r.h })); add(key + name, o, i, (r === p ? ends : ends.reverse()).map((e, k) => ({ ...e, opacity: fade[k] }))).inner = i }
      if (on[0]) sheet(' under a', ca, p, q, [1, on[1] ? 1 : 0]); if (on[1]) sheet(' under z', cz, q, p, [0, 1]) // 两头都有底的，旧的一直垫着，新的盖上来：中间不透
    }
    const visit = (l, a, z, t) => {
      const p = rect(a, A.o), q = rect(z, Z.o), key = 'b' + n++; if (!p && !q) return
      if (!q) { const o = +getComputedStyle(a).opacity; add(key + ' a', l, null, [{ opacity: o }, { opacity: 0 }], true); return } if (!p) { const o = +getComputedStyle(z).opacity; lit(t); add(key + ' z', t, null, [{ opacity: 0 }, { opacity: o }], true); return } // 只在一头有的：跟着脸走，淡掉、淡进来
      if (l.tagName === 'IMG' && image(key, l, a, z, p, q)) return
      const rigid = (from, to) => { const d = { x: to.x - from.x, y: to.y - from.y }; if (Math.hypot(d.x, d.y) > .05) add(key + ' a', l, null, [{ x: 0, y: 0 }, d], true) }
      if (stiff(a, z, A.o, Z.o)) return rigid(p, q); const ca = getComputedStyle(a), cz = getComputedStyle(z), solid = painted(ca) || painted(cz)
      if (words(l) && !solid) return deep(a, z) && inked(a, z, A.o, Z.o) ? rigid(ink(a, A.o)[0], ink(z, Z.o)[0]) : morph(key, l, a, z, t, p, q, true)
      const holds = l.children.length && !ATOM.has(l.tagName) && !words(l); if (holds) { if (frees(l, ca)) hush(l, { overflow: 'visible' }); if (frees(t, cz)) t.style.setProperty('overflow', 'visible', 'important'); if (solid) under(key, l, a, z, ca, cz, p, q); return each(l, a, z, t) }
      {
        const k = q.w / p.w, ra = radii(ca, p.w, p.h), rz = radii(cz, q.w, q.h), even = !a.textContent.trim() && !('value' in l) && close(q.h / p.h / k, 1, .01) && ra.every((r, i) => close(r * k, rz[i], .75)) && SIDES.every(m => close(num(ca, `border-${m}-width`) * k, num(cz, `border-${m}-width`), .75)) && ['color', 'backgroundColor', 'backgroundImage', 'fill', 'stroke'].every(m => ca[m] === cz[m])
        if (!even) return morph(key, l, a, z, t, p, q, false); const c = [p.x + p.w / 2, p.y + p.h / 2]; add(key + ' a', l, null, [{ x: 0, y: 0, scale: 1 }, { ...pin(ca, p, k, c, [q.x + q.w / 2, q.y + q.h / 2]), scale: k }], true)
      }
    }
    const each = (l, a, z, t) => { [...l.children].forEach((c, i) => visit(c, a.children[i], z.children[i], t.children[i])) }; each(F.box, A.ghost, Z.ghost, twin)
    for (const [k, b] of old) { b.el.release(); b.skin?.off(); if (b.pane && ![...next.values()].some(x => x.pane === b.pane)) b.pane.bits[0].o.remove(); if (b.inner) b.node.remove(); F.els.delete(k) } if (!shown) { F.twin.remove(); F.twin = null } else if (!F.twin.isConnected) { F.tray.append(F.twin); tune(F.box, twin) }
  }

  // ---- 隔一会儿看一眼 ----
  // 坐下要等三样都停稳：自己；整页自己；往回收的，还有要回的那一页（它自己的窗也还在开，里面的内容正滑着，这时坐进去就差那一截）
  tick(t) {
    let busy = false; for (const [door, p] of this.presses) if (!door.isConnected || (!p.down && rested(p.el, t))) this.#unpress(door); else if (!p.down) busy = true; const calm = X => { const G = this.faces.get(X); return rested(X.el, t) && !(G?.flying && G.slid && !rested(G.slide, t)) }
    for (const F of [...this.faces.values()]) {
      if (!F.flying) continue; const side = +(F.u.y(t) > .5); for (const b of F.blocks.values()) if (b.pane && b.pane.side !== side) b.pane.round(b.pane.side = side)
      if (!F.placed || ![...F.els.values()].every(el => rested(el, t)) || (F.goal !== 'gone' && !rested(F.P.el, t)) || (F.goal === 'S' && !calm(F.Q)) || this.s.flow.busy(F.goal === 'S' ? F.S.place : F.B?.place)) { busy = true; continue }
      if (F.goal !== 'B') { this.#home(F); this.s.gone(F.P) } else if (F.B && F.door.isConnected) this.#sit(F); else if (F.B || F.none) { this.#home(F); this.s.cover(F.P) } else busy = true // 半路上卡片被删了的，落下换成替身
    }
    return busy
  }
  // 页滚了：脸跟着位子挪一样多；正往回收的，窗也跟着卡片挪
  sync(P) {
    for (const F of this.faces.values()) {
      if (!F.flying || !F.placed) continue; const L = F.goal === 'S' && F.Q === P ? F.S : F.goal === 'B' && F.P === P ? F.B : null; if (!L?.roll || !P.body?.contains(L.place)) continue; const now = rolled(L.place, P.body), dx = L.roll.x - now.x, dy = L.roll.y - now.y; if ((!dx && !dy) || now.h !== L.roll.h) continue
      L.roll = now; L.x += dx; L.y += dy; F.end = { x: F.end.x + dx, y: F.end.y + dy }; F.aimed.x += dx; F.aimed.y += dy; const list = [[F.face, dx, dy]]; if (L === F.S) { const e = edges(L), was = { l: e.l - dx, t: e.t - dy, r: e.r - dx, b: e.b - dy }; for (const b of F.frame) { const p = b.at(e), q = b.at(was); list.push([b.el, p.x - q.x, p.y - q.y]) } if (F.slid) list.push([F.slide, dx, dy]) } this.E.batch(() => { for (const [el, x, y] of list) this.s.slide(el, x, y) })
    }
  }
}
