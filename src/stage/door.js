// 门：点开一张卡片，它变成整页；返回时收回原处。
//
//   窗：整页装在一扇窗里，窗从卡片那么大长到占满舞台。四条边都只靠平移裁出来，半路改主意就再叠一条上去，主线程多忙都不跳。
//       圆角和边框画在内容下面的底板上；整页的底色淡进来的时候，把它们盖过去。
//   脸：卡片里的内容。卡片里、整页里是同一个组件、同一批节点，两种排法由使用者用 CSS 写。
//   替身：脸飞着的时候，两头各留一份看不见的拷贝，占着地方，也靠它们量“排好以后每样东西在哪”。脸还没还回来、那张卡片却要给人看，就露出来顶着。
//   块：脸里一起动的一份。两头样子一样的，只挪；换了字号、换了行的，旧样子和新样子叠着走同一条路，很快换过去；换了长宽比的图，四条边各裁各的。
// 规矩和舞台一样：点了就走。整页没搭好，窗照样长；位子晚到、挪了、内容变了，重新瞄一次，从眼下接着走。
import { K, spring } from '../kernel/motion.js'
import { ATOM, div, put, take, carry, shift, origin, offset, rested, skin, words, astray } from './dom.js'

// 脸里自己接点击的；点在别处，都算点这张卡片
const LIVE =
  'a,button,input,select,textarea,label,summary,audio[controls],video[controls],iframe,[role=button],[role=switch],[role=slider],[role=checkbox],[role=radio],[role=tab],[role=link],[role=menuitem],[role=option],[role=combobox],[role=textbox],[tabindex],[contenteditable]'
// 点得动的那一样，连卡片也算。页自己为了接焦点也写着 tabindex，不算
export const live = n => {
  const b = n?.closest?.(LIVE + ',[data-k-link]')
  return b && !b.hasAttribute('data-k-body') ? b : null
}
// 我们自己放开点击的地方，前面都带这一句：外面把整页的点击关掉的时候（弹窗、菜单开着），跟着关（stage.js 的 #dye）
export const ON = ':where([data-k-root]:not([data-k-mute]))'
// 开着窗的页可能有几千个节点，窗一开一收只许动我们自己的几层：跟着 data-k-win 变的规则，落点都写成我们自己的属性，不写标签和 *，不然整页的样式要重算；会往里传的（pointer-events、变量）也不写在页外面
// 路上动的每一层都不写 will-change：写了，里面的字照头一次画的那零点几像素一直虚着，图边上还会多画、少画一行，坐下那一刻才忽然变清楚。动画一开始浏览器自己会单独成层，不写，一路上的重画也不多（2026-12-27 量过，六千个节点的页一样）
export const SKY = `
[data-k-back],[data-k-base],[data-k-pane],[data-k-cut],[data-k-slide],[data-k-nest],[data-k-loft]{position:absolute;inset:0}
[data-k-back]:empty,[data-k-base]:empty,[data-k-loft]:empty{display:none}
[data-k-loft]{pointer-events:none}
[data-k-win] [data-k-pane]{inset:0 auto auto 0;width:0;height:0}
[data-k-win] [data-k-cut]{inset:0 auto auto 0}
[data-k-win] [data-k-cut=tl]{overflow:clip}
[data-k-win] [data-k-cut=br]{inset:auto 0 0 auto;overflow:clip}
[data-k-win] [data-k-pane=all]{left:100%;top:100%}
[data-k-win=out] [data-k-body],[data-k-win=gone] [data-k-body],[data-k-win=gone] [data-k-host]>[data-k-box]{pointer-events:none}
[data-k-peg],[data-k-bit]{position:absolute;transition:none!important}
[data-k-peg]{width:0;height:0}
[data-k-bit]{box-sizing:border-box}
[data-k-pane],[data-k-cut],[data-k-slide],[data-k-nest]{transition:none!important}
[data-k-door]{position:relative;isolation:isolate}
[data-k-link]{position:absolute;inset:0;z-index:-1;border-radius:inherit}
[data-k-door],[data-k-door]>[data-k-box],[data-k-door]>[data-k-ghost]{pointer-events:none}
${ON} [data-k-door]>[data-k-link],${ON} [data-k-door]>[data-k-box] :is(${LIVE}),${ON} [data-k-host]>[data-k-box]{pointer-events:auto}
[data-k-ghost],[data-k-twin]{display:contents;visibility:hidden}
[data-k-ghost][data-k-seen]{visibility:visible}
[data-k-ghost]:not([data-k-seen]) *{animation:none!important}
[data-k-ghost] *{transition:none!important}
[data-k-moving] *{transition:none!important}
[data-k-shy]{display:none!important}
[data-k-bare]{background-color:transparent!important;background-image:none!important;border-color:transparent!important;box-shadow:none!important}
[data-k-free]{overflow:visible!important}
[data-k-spot][data-k-full]>:not([data-k-box],[data-k-ghost],[data-k-tray]){display:none!important}
`
const SIDES = ['top', 'right', 'bottom', 'left'],
  CORNERS = ['top-left', 'top-right', 'bottom-right', 'bottom-left']
const FAR = { width: 'calc(2*var(--k-vw))', height: 'calc(2*var(--k-vh))' },
  CLIP = { overflow: 'clip' }
export const LOOK = [
  'color',
  'fontSize',
  'fontWeight',
  'fontFamily',
  'fontStyle',
  'letterSpacing',
  'textTransform',
  'textDecorationLine',
  'backgroundColor',
  'backgroundImage',
  'boxShadow',
  'opacity',
  'fill',
  'stroke',
  'borderTopWidth',
  'borderTopColor',
  'borderTopLeftRadius',
  'borderTopRightRadius',
  'borderBottomRightRadius',
  'borderBottomLeftRadius'
] // 这些都一样，才算样子没变
const SWAP = 2.5 // 旧样子换成新样子，比走路快几倍
const QUICK = 6 // 分块、造动画估计不到这么多毫秒的，点下去那一刻就分
const REACH = 1200,
  LULL = 300 // 往回收的路上，卡片不停地挪了这么久，就是它自己一直在动；停过这么久的，重新算起
const HOLD = 80 // 点开一张没去过、也没备好的，里面的最多等整页这么久（毫秒）再动。窗一直在长
export const LAG = 350 // 换了页以后这么多毫秒以内点下来的，算照着换以前的画面点的（这里的 poke，舞台的 #meant）。这是人的反应，不跟着放慢变
const PATIENCE = 800 // 整页来了、里面没有它的位子：上次来有的，再等这么久才当真没有。上次没有、没来过的，当场就算没有

const hollow = c => c === 'transparent' || /^rgba\(.*, 0\)$|\/ 0%?\)$/.test(c),
  opaque = c => c !== 'transparent' && !/^rgba\(|\/ [\d.]+%?\)$/.test(c)
const num = (css, k) => parseFloat(css.getPropertyValue(k)) || 0,
  close = (a, b, d = 0.6) => Math.abs(a - b) <= d
const edges = r => ({ l: r.x, t: r.y, r: r.x + r.w, b: r.y + r.h })
// 照 l 那条线走，放大 n 倍、再挪 a。新起的一格先照它走，去处另叠上去：同一种弹簧，叠起来还是一条，内核就不用整条重编
const ride = (l, a = 0, n = 1) => ({
    at: q => a + n * l.at(q),
    vel: q => n * l.vel(q),
    rest: l.rest,
    period: 0,
    end: a + n * last(l)
  }),
  last = l => l.to ?? l.end ?? l.at(l.rest)
// 这扇窗眼下在做什么，写在页的 data-k-win 上：开着是空的，往回收是 out，淡掉是 gone
const mood = F => ({ B: '', S: 'out' })[F.goal] ?? F.goal
// 整页已经铺在眼前，窗从整页起；不然从卡片起
const paged = F => F.live === 'B' || F.bare
// 看上去的底色：自己没写就往外找，找到不透明的为止
const ground = n => {
  for (; n; n = n.parentElement) {
    const c = getComputedStyle(n).backgroundColor
    if (opaque(c)) return c
  }
  return 'Canvas'
}
// 四个角各多圆。写得太大的，照 CSS 的规矩一起缩小
function radii(css, w, h) {
  const r = CORNERS.map(k => {
    const v = css.getPropertyValue(`border-${k}-radius`).split(' ')[0]
    return v.endsWith('%') ? (parseFloat(v) / 100) * Math.min(w, h) : parseFloat(v) || 0
  })
  const f = Math.min(
    1,
    w / (r[0] + r[1] || 1),
    w / (r[3] + r[2] || 1),
    h / (r[0] + r[3] || 1),
    h / (r[1] + r[2] || 1)
  )
  return r.map(x => x * f)
}

// ---- 只平移的盒子 ----
// 一层套一层，每个盒子只说自己的一个角该在哪（abs，按 { l, t, r, b, … } 算），相对外面那层要挪多少，由这里减
const base = node => ({ node, ax: 0, ay: 0, abs: () => [0, 0] })
function bit(out, parent, [ax, ay], abs, style) {
  const o = div('data-k-peg'),
    i = div('data-k-bit')
  put(o, { left: parent.ax * 100 + '%', top: parent.ay * 100 + '%' })
  put(i, { [ax ? 'right' : 'left']: '0', [ay ? 'bottom' : 'top']: '0', ...FAR, ...style })
  o.append(i)
  parent.node.append(o)
  const at = e => {
    const [x, y] = abs(e),
      [u, v] = parent.abs(e)
    return { x: x - u, y: y - v }
  }
  out.push({ o, i, at })
  return { node: i, ax, ay, abs }
}
// 底板长什么样：四个角各多圆，四条边，底色。渐变的底路上只画它的头一个颜色
const looks = (css, w, h) => ({
  r: radii(css, w, h),
  wide: SIDES.map(k => num(css, `border-${k}-width`)),
  ink: SIDES.map(k => css.getPropertyValue(`border-${k}-color`)),
  kind: SIDES.map(k => css.getPropertyValue(`border-${k}-style`)),
  bg: hollow(css.backgroundColor)
    ? (css.backgroundImage.match(/(?:rgba?|oklch|oklab|lab|lch|color)\([^()]*\)/)?.[0] ?? css.backgroundColor)
    : css.backgroundColor
})
// 会变大变小的底板：横竖两条，加四个角。横的管左右两条边线，竖的管上下两条。每一块记着自己是哪一块（id），同样圆的两张底板，照着 id 就对得上
// 长到满屏的路上（e.out 从 0 到 1），圆角一点点退到窗的外面去，被窗边裁掉：到了就是方的，落下那一刻换成页，四个角不会忽然多出一块
function plate(host, { r, wide, ink, kind, bg }) {
  const out = []
  if (hollow(bg) && !wide.some(Boolean)) return out
  const far = r.some(Boolean) ? OUT * Math.max(...r) + Math.max(...wide) + 1 : 0,
    wider = f => e => {
      const d = far * (e.out ?? 0)
      return f(d ? { l: e.l - d, t: e.t - d, r: e.r + d, b: e.b + d } : e)
    }
  const line = (...ks) =>
      Object.fromEntries(
        ks.filter(k => wide[k]).map(k => [`border-${SIDES[k]}`, `${wide[k]}px ${kind[k]} ${ink[k]}`])
      ),
    flat = k => kind[k] === 'solid',
    strip = k =>
      `linear-gradient(${ink[k]},${ink[k]}) ${k === 1 ? `100% 0/${wide[k]}px 100%` : `0 100%/100% ${wide[k]}px`} no-repeat`,
    tail = (...ks) => [...ks.filter(k => wide[k] && flat(k)).map(strip), bg].join(),
    rest = (...ks) => line(...ks.filter(k => !flat(k)))
  const root = base(host),
    rl = Math.max(r[0], r[3]),
    rr = Math.max(r[1], r[2]),
    rt = Math.max(r[0], r[1]),
    rb = Math.max(r[3], r[2])
  // 横竖两条的左、上边线是一条真的边框；右、下边线，实线的画成渐变，不用多一层，虚线、点线的另起一层真的边框
  const name = id => {
      out.at(-1).id = id
    },
    bar = (id, l, t, right, b, head, background, foot) => {
      const from = wider(e => [e.l + l, e.t + t]),
        to = wider(e => [e.r - right, e.b - b]),
        a = bit(out, root, [0, 0], from, CLIP)
      name(id + ' a')
      const z = bit(out, a, [1, 1], to, { ...CLIP, background })
      name(id + ' z')
      if (Object.keys(head).length) bit(out, z, [0, 0], from, head)
      if (Object.keys(foot).length) bit(out, a, [1, 1], to, foot)
    }
  if (!r.some(Boolean)) {
    bar('all', 0, 0, 0, 0, line(0, 3), tail(1, 2), rest(1, 2))
    return out
  }
  bar('wide', rl, 0, rr, 0, line(0), tail(2), rest(2))
  bar('tall', 0, rt, 0, rb, line(3), tail(1), rest(1)) // 角比让出来的地方大一像素，接缝处叠着，不露底
  CORNERS.forEach((c, i) => {
    const x = +(i === 1 || i === 2),
      y = +(i > 1)
    bit(
      out,
      root,
      [x, y],
      wider(e => [x ? e.r : e.l, y ? e.b : e.t]),
      {
        width: (x ? rr : rl) + 1 + 'px',
        height: (y ? rb : rt) + 1 + 'px',
        background: bg,
        [`border-${c}-radius`]: r[i] + 'px',
        ...line(y ? 2 : 0, x ? 1 : 3)
      }
    )
    name(c)
  })
  return out
}
// 换了长宽比的图：外面几层各管一个圆角，里面两层裁直边，最里面是一整张图，等比放大缩小。e 里多两样：图的左上角 x、y；各个角往外让多少 q
// 圆角都往外让一像素，直边一定裁在圆角里面。浏览器画套在一起的圆角用的是遮罩，次序反过来，边落在半个像素上就漏出一条细线（2026-12-27，48 个位置漏 41 个；这样排一个不漏）
// 两头圆得不一样的：小的一直在，大的从外面平移进来，圆角就跟着一点点变大。差得不多的，走到一半直接换
const AT = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1]
  ],
  OUT = 1 - Math.SQRT1_2 // 圆角往外挪半径的这么多倍，就一点也裁不着了
function cutter(host, [ra, rz]) {
  const out = [],
    turns = [],
    corner = (i, d) => e => [AT[i][0] ? e.r + d(e) : e.l - d(e), AT[i][1] ? e.b + d(e) : e.t - d(e)],
    round = (n, i, r) => n.style.setProperty(`border-${CORNERS[i]}-radius`, (r > 0.5 ? r + 2.5 : 0) + 'px')
  let last = base(host)
  const least = i => Math.min(ra[i], rz[i]),
    most = i => Math.max(ra[i], rz[i]),
    gap = i => most(i) - least(i) > 4,
    still = i => most(i) > 0.5 && !(gap(i) && least(i) < 0.5),
    layer = (i, d) => (last = bit(out, last, AT[i], corner(i, d), CLIP))
  const dress = i => {
    const { node } = last
    if (gap(i)) round(node, i, least(i))
    else turns.push(side => round(node, i, [ra, rz][side][i]))
  }
  for (const i of [0, 1, 2, 3])
    if (gap(i)) {
      layer(i, e => e.q[i])
      round(last.node, i, most(i))
    }
  for (const i of [1, 3])
    if (still(i)) {
      layer(i, () => 1)
      dress(i)
    }
  for (const i of [0, 2]) {
    if (!still(i)) {
      layer(i, () => 0)
      continue
    }
    layer(i, () => 1)
    dress(i) // 同一个角：圆角在外，紧跟着直边，直边不用另外动
    const [ax, ay] = AT[i],
      node = div('data-k-bit')
    put(node, { [ax ? 'right' : 'left']: '1px', [ay ? 'bottom' : 'top']: '1px', ...FAR, ...CLIP })
    last.node.append(node)
    last = { node, ax, ay, abs: corner(i, () => 0) }
  }
  const q = [ra, rz].map((r, k) =>
    r.map((x, i) => (x >= [rz, ra][k][i] ? 1 : OUT * ([rz, ra][k][i] + 2.5 - x) + 0.5))
  )
  return { bits: out, last, q, round: side => turns.forEach(f => f(side)) }
}
function pane(host, img, w, h, rims, big) {
  const { bits, last, q, round } = cutter(host, rims)
  const n =
    img.tagName === 'VIDEO'
      ? film(img, big)
      : Object.assign(new Image(), { decoding: 'sync', alt: '', src: img.currentSrc || img.src })
  n.style.cssText = 'all:unset;display:block;width:100%;height:100%'
  bit(bits, last, [0, 0], e => [e.x, e.y], {
    width: w + 'px',
    height: h + 'px',
    'transform-origin': '0 0'
  }).node.append(n)
  return { bits, q, w, src: img.currentSrc, round }
}
// 内框用 overflow: clip 和平移裁切。clip-path 有时比内容的位移晚一帧。room 与 host 共用原点。
function frame(host, rims) {
  const { bits, last, q, round } = cutter(host, rims)
  return { bits, q, round, room: bit(bits, last, [0, 0], () => [0, 0], { width: '0', height: '0' }).node }
}
// 视频路上由一张画布替它：接着放，一格一格照着画。画到最大的时候那么清楚就够
function film(v, w) {
  const n = document.createElement('canvas'),
    k = Math.min(1, (w * devicePixelRatio) / v.videoWidth),
    c = n.getContext('2d')
  n.width = Math.ceil(v.videoWidth * k)
  n.height = Math.ceil(v.videoHeight * k)
  const draw = () => c.drawImage(v, 0, 0, n.width, n.height),
    next = () =>
      v.requestVideoFrameCallback(() => {
        if (n.isConnected) {
          draw()
          next()
        }
      })
  draw()
  next()
  return n
}
// ---- 量 ----
const rect = (n, o) => {
  if (!n.getClientRects().length) return null
  const r = n.getBoundingClientRect()
  return r.width || r.height ? { x: r.x - o.x, y: r.y - o.y, w: r.width, h: r.height } : null
}
const painted = c =>
  !hollow(c.backgroundColor) ||
  c.backgroundImage !== 'none' ||
  c.boxShadow !== 'none' ||
  SIDES.some(k => num(c, `border-${k}-width`))
// 卡片的底画在谁身上：Door 自己什么都没画的，看里面唯一的那一层是不是铺满了它
function paper(door, box) {
  if (painted(getComputedStyle(door))) return door
  const d = door.getBoundingClientRect()
  let n = box
  while (n.children.length === 1 && !words(n)) {
    n = n.firstElementChild
    const r = n.getBoundingClientRect()
    if (!close(r.width, d.width, 1) || !close(r.height, d.height, 1)) break
    if (painted(getComputedStyle(n))) return n
  }
  return door
}
const PAINT = [
  'background-color',
  'background-image',
  'background-size',
  'background-position',
  'background-repeat',
  'box-shadow',
  ...SIDES.flatMap(k => ['width', 'style', 'color'].map(x => `border-${k}-${x}`)),
  ...CORNERS.map(k => `border-${k}-radius`)
]
// 路上藏起一个节点自己的底、边、阴影（bare），放开它的裁切（free）。使用者写了 !important 的，动画压不住，改用我们那一层里的规则：层里的 !important 比外面的大
const HUSH = {
  bare: { backgroundColor: 'transparent', backgroundImage: 'none', borderColor: 'transparent', boxShadow: 'none' },
  free: { overflow: 'visible' }
}
const LOUD = {
  bare: c =>
    !hollow(c.backgroundColor) ||
    c.backgroundImage !== 'none' ||
    c.boxShadow !== 'none' ||
    SIDES.some(k => num(c, `border-${k}-width`) && !hollow(c.getPropertyValue(`border-${k}-color`))),
  free: c => c.overflowX !== 'visible'
}
const settled = n => {
  for (const a of n.getAnimations()) if (a.transitionProperty) a.finish()
} // 换这两条规则引起的过渡，当场走完
// 裁着里面的：路上放开。放开了会让上下外边距并到一起、挪动排版的，不放
const frees = (n, css) =>
  css.overflowX !== 'visible' &&
  (/flex|grid/.test(css.display) ||
    [
      [n.firstElementChild, 'margin-top'],
      [n.lastElementChild, 'margin-bottom']
    ].every(([c, k]) => !c || !num(getComputedStyle(c), k)))
// 内框在起点或终点的边界和圆角。该端不裁切时取包住所有内容的矩形。spill 表示内容伸出内框。
function rim(node, css, r, origin, clipped) {
  const all = [r]
  for (const child of node.querySelectorAll('*')) {
    if (child.ownerSVGElement) continue
    const box = rect(child, origin)
    if (box) all.push(box)
  }
  const whole = edges(hull(all))
  if (!clipped) return { ...whole, round: [0, 0, 0, 0], spill: false }
  const [t, right, b, l] = SIDES.map(k => num(css, `border-${k}-width`)),
    e = { l: r.x + l, t: r.y + t, r: r.x + r.w - right, b: r.y + r.h - b },
    round = radii(css, r.w, r.h).map((x, i) => Math.max(0, x - Math.max(i === 1 || i === 2 ? right : l, i > 1 ? b : t)))
  return {
    ...e,
    round,
    spill:
      whole.l < e.l - 0.5 ||
      whole.t < e.t - 0.5 ||
      whole.r > e.r + right + 0.5 ||
      whole.b > e.b + b + 0.5 ||
      node.scrollWidth > node.clientWidth + 1 ||
      node.scrollHeight > node.clientHeight + 1
  }
}

// 字真正占的地方，一行一块；几行合起来占多大
function ink(n, o) {
  const range = document.createRange(),
    l = []
  range.selectNodeContents(n)
  for (const b of range.getClientRects()) {
    if (b.width < 0.5) continue
    const x = b.x - o.x,
      y = b.y - o.y,
      p = l.at(-1)
    if (p && Math.abs(p.y + p.h / 2 - y - b.height / 2) < Math.min(p.h, b.height) / 2) {
      const right = Math.max(p.x + p.w, x + b.width),
        low = Math.max(p.y + p.h, y + b.height)
      p.x = Math.min(p.x, x)
      p.y = Math.min(p.y, y)
      p.w = right - p.x
      p.h = low - p.y
    } else l.push({ x, y, w: b.width, h: b.height })
  }
  return l
}
const hull = l => {
  const x = Math.min(...l.map(r => r.x)),
    y = Math.min(...l.map(r => r.y))
  return { x, y, w: Math.max(...l.map(r => r.x + r.w)) - x, h: Math.max(...l.map(r => r.y + r.h)) - y }
}
const styled = (a, z) => {
    const p = getComputedStyle(a),
      q = getComputedStyle(z)
    return p.transform === q.transform && p.rotate === q.rotate && LOOK.every(k => p[k] === q[k])
  },
  deep = (a, z) => styled(a, z) && [...a.children].every((c, i) => deep(c, z.children[i]))
const inked = (a, z, A, Z) => {
  const p = ink(a, A),
    q = ink(z, Z)
  return (
    p.length === q.length &&
    p.every(
      (l, i) =>
        close(l.w, q[i].w) &&
        close(l.h, q[i].h) &&
        close(l.x - p[0].x, q[i].x - q[0].x) &&
        close(l.y - p[0].y, q[i].y - q[0].y)
    )
  )
}
// SVG 的画笔常写在里面的 path 或分组上。整张图共用一条动画，第一处差异就够决定是否交替显示。
const INK = [
  'strokeWidth',
  'stroke',
  'fill',
  'opacity',
  'fillOpacity',
  'strokeOpacity',
  'strokeDasharray',
  'visibility'
]
function sameInk(a, z) {
  if (a.localName !== 'svg') return true
  const left = a.getElementsByTagName('*'),
    right = z.getElementsByTagName('*')
  if (left.length !== right.length) return false
  for (let i = 0; i < left.length; i++) {
    const x = getComputedStyle(left[i]),
      y = getComputedStyle(right[i])
    if (!INK.every(k => x[k] === y[k])) return false
    if (
      left[i] instanceof SVGTextContentElement &&
      !['fontSize', 'fontWeight', 'fontFamily', 'fontStyle', 'letterSpacing', 'textAnchor'].every(
        k => x[k] === y[k]
      )
    )
      return false
  }
  return true
}
// 只分解平面的平移和旋转。含透视、剪切或非等比缩放的矩阵不能只拿一个角度代替。
function angle(css) {
  if (css.translate !== 'none' || css.scale !== 'none') return null
  const turn = css.rotate
  if (turn !== 'none' && !/^-?[\d.]+deg$/.test(turn)) return null
  const base = parseFloat(turn) || 0
  if (css.transform === 'none') return base
  const m = new DOMMatrixReadOnly(css.transform)
  if (!m.is2D || !close(m.a, m.d, 0.0001) || !close(m.b, -m.c, 0.0001) || !close(Math.hypot(m.a, m.b), 1, 0.0001))
    return null
  return base + (Math.atan2(m.b, m.a) * 180) / Math.PI
}
const midPoint = r => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 })
function unturn(node) {
  const style = node.getAttribute('style')
  for (const k of ['transform', 'rotate'])
    node.style.setProperty(k, k === 'rotate' ? 'none' : 'rotate(0deg)', 'important')
  return () => (style === null ? node.removeAttribute('style') : node.setAttribute('style', style))
}

// 有固定 viewBox 的等比图，文字和图案一起缩放。普通文字仍按两端的排版处理。
function scalableText(a, z) {
  if (!a.textContent.trim()) return true
  if (a.localName !== 'svg' || !a.viewBox.baseVal.width || !a.viewBox.baseVal.height) return false
  return !a.querySelector('foreignObject') && a.getAttribute('viewBox') === z.getAttribute('viewBox')
}

// 两头一模一样，只是换了地方
function stiff(a, z, A, Z) {
  const p = rect(a, A),
    q = rect(z, Z)
  if (!p || !q) return !p && !q
  if (!close(p.w, q.w) || !close(p.h, q.h) || !styled(a, z) || (words(a) && !inked(a, z, A, Z))) return false
  if (a.tagName === 'svg') return sameInk(a, z)
  return [...a.children].every((c, i) => {
    const d = z.children[i],
      r = rect(c, A),
      s = rect(d, Z)
    return (
      (!r && !s) || (r && s && close(r.x - p.x, s.x - q.x) && close(r.y - p.y, s.y - q.y) && stiff(c, d, A, Z))
    )
  })
}
// 图在它的框里实际画在哪；拉变形了的不算
function drawn(r, css, w, h) {
  const fit = css.objectFit,
    [least, most] = [Math.min(r.w / w, r.h / h), Math.max(r.w / w, r.h / h)]
  if (fit === 'fill') return most / least < 1.01 ? r : null
  const k = fit === 'cover' ? most : fit === 'contain' ? least : fit === 'none' ? 1 : Math.min(1, least),
    size = [w * k, h * k],
    [x, y] = css.objectPosition
      .split(' ')
      .map((v, i) => (v.endsWith('%') ? (([r.w, r.h][i] - size[i]) * parseFloat(v)) / 100 : parseFloat(v) || 0))
  return { x: r.x + x, y: r.y + y, w: size[0], h: size[1] }
}
const meet = (a, b) => {
  const x = Math.max(a.x, b.x),
    y = Math.max(a.y, b.y)
  return { x, y, w: Math.min(a.x + a.w, b.x + b.w) - x, h: Math.min(a.y + a.h, b.y + b.h) - y }
}
// 四个角实际多圆：自己写的，加上外面一层层裁它的
function rims(n, v, place, o) {
  const out = radii(getComputedStyle(n), v.w, v.h),
    e = edges(v)
  for (let p = n.parentElement; p; p = p.parentElement) {
    const c = getComputedStyle(p)
    if (c.overflowX !== 'visible' && c.display !== 'contents') {
      const r = p.getBoundingClientRect(),
        m = SIDES.map(k => num(c, `border-${k}-width`)),
        R = radii(c, r.width, r.height),
        b = { l: r.x - o.x + m[3], t: r.y - o.y + m[0], r: r.right - o.x - m[1], b: r.bottom - o.y - m[2] }
      CORNERS.forEach((_, i) => {
        const x = i === 1 || i === 2 ? 'r' : 'l',
          y = i > 1 ? 'b' : 't'
        if (close(e[x], b[x], 1) && close(e[y], b[y], 1))
          out[i] = Math.max(out[i], R[i] - Math.max(m[x === 'r' ? 1 : 3], m[y === 'b' ? 2 : 0]))
      })
    }
    if (p === place) break
  }
  return out
}

// 脸换了容器，排法跟着换。使用者写了 transition 的，不许趁这时自己慢慢变过去
function move(to, box) {
  box.setAttribute('data-k-moving', '')
  shift(to, box)
  box.firstElementChild?.getBoundingClientRect()
  box.removeAttribute('data-k-moving')
}

// 换到飞行层后，原先在位子外面定位的子元素会改认新父级。把旧参照下的坐标换成相对位子的坐标。
function anchors(place, box) {
  const out = []
  for (const node of box.querySelectorAll('*')) {
    if (!(node instanceof HTMLElement)) continue
    const css = getComputedStyle(node)
    if (!/^(fixed|absolute)$/.test(css.position)) continue
    const parent = node.offsetParent
    if (parent && place.contains(parent)) continue
    const [x, y] = offset(place, parent)
    out.push([
      node,
      {
        position: css.position,
        right: 'auto',
        bottom: 'auto',
        left: node.offsetLeft - x - place.clientLeft - num(css, 'margin-left') + 'px',
        top: node.offsetTop - y - place.clientTop - num(css, 'margin-top') + 'px',
        width: css.width,
        height: css.height
      }
    ])
  }
  return out
}

// fixed 仍以外层盒子为准。改成 absolute 会多算中间定位元素的偏移。
function containFixed(host, fixed) {
  if (fixed.some(([, props]) => props.position === 'fixed')) host.style.contain = 'layout'
}

// 只让原先伸出卡片的内容越过窗口。正文和底色仍留在窗口里。
function protrudes(door, box) {
  if (!box || getComputedStyle(door).overflowX !== 'visible') return false
  const bounds = door.getBoundingClientRect()
  for (const n of box.querySelectorAll('*')) {
    if (n.ownerSVGElement) continue
    const r = n.getBoundingClientRect()
    if (
      r.width &&
      r.height &&
      (r.left < bounds.left - 0.5 ||
        r.top < bounds.top - 0.5 ||
        r.bottom > bounds.bottom + 0.5 ||
        r.right > bounds.right + 0.5)
    )
      return true
  }
  return false
}

// ---- 拷贝 ----
// 重名的编号、单选框的组名都去掉：两份同时在页里，会抢走活的那一份的焦点和选中
export function copy(box, name) {
  const n = box.cloneNode(true)
  n.removeAttribute('data-k-box')
  n.setAttribute(name, '')
  n.inert = true
  const pick = q => [box, n].map(b => [...b.querySelectorAll(q)])
  {
    const [a, b] = pick('select')
    a.forEach((s, i) => {
      b[i].selectedIndex = s.selectedIndex
    })
  }
  {
    const [a, b] = pick('canvas')
    a.forEach((c, i) => {
      if (c.width && c.height)
        try {
          b[i].getContext('2d').drawImage(c, 0, 0)
        } catch {}
    })
  }
  for (const e of n.querySelectorAll('[id],[name],[autofocus],[autoplay]')) {
    if (!e.closest('svg')) e.removeAttribute('id')
    for (const k of ['name', 'autofocus', 'autoplay']) e.removeAttribute(k)
  }
  for (const e of n.querySelectorAll('iframe,object,embed,video,audio,video>source,audio>source')) {
    e.removeAttribute('src')
    e.removeAttribute('srcdoc')
    e.removeAttribute('data')
  }
  {
    const [a, b] = pick('video')
    a.forEach((v, i) => vacant(v, b[i]))
  }
  return n
}
// 拷贝里的视频不下载，只占地方：没有内容的视频，浏览器当它是 300×150，照活的那份写上它本来多大
const vacant = ({ videoWidth: w, videoHeight: h }, n) => {
  if (w && h)
    put(n, { contain: 'size', 'contain-intrinsic-size': `${w}px ${h}px`, 'aspect-ratio': `auto ${w} / ${h}` })
}
// 内容变了，拷贝跟着改。结构没变的只改字和属性，节点不换，正走着的不断；结构变了还 false，重拷一份
const SKIP = new Set(['id', 'name', 'autofocus', 'autoplay', 'style', 'src', 'srcdoc', 'data', 'poster']),
  wears = (n, k) => k.startsWith('data-k-') || (SKIP.has(k) && !(k === 'src' && n.tagName === 'IMG'))
// 替身跟着 React 更新文字和属性时，保留起飞前记录的交互状态。
const initialStyle = new WeakMap()
function mirror(a, b) {
  const p = a.childNodes,
    q = b.childNodes
  if (p.length !== q.length) return false
  for (let i = 0; i < p.length; i++) {
    const x = p[i],
      y = q[i]
    if (x.nodeName !== y.nodeName) return false
    if (x.nodeType !== 1) {
      if (x.data !== y.data) y.data = x.data
      continue
    }
    for (const { name: k, value: v } of x.attributes)
      if (!wears(x, k) && y.getAttribute(k) !== v) y.setAttribute(k, v)
    for (const { name: k } of [...y.attributes]) if (!wears(x, k) && !x.hasAttribute(k)) y.removeAttribute(k)
    if (x.style) {
      const on = y.style.visibility,
        own = x.style.cssText
      if (own !== y.style.cssText && (own || !on)) {
        y.style.cssText = own
        const initial = initialStyle.get(y)
        if (initial) Object.assign(y.style, initial)
        if (on) y.style.visibility = on
      }
    }
    for (const k of ['value', 'checked', 'selectedIndex'])
      if (k in x && typeof x[k] !== 'object' && x[k] !== y[k] && x.type !== 'file') y[k] = x[k]
    if (x.nodeName === 'VIDEO') vacant(x, y)
    if (!mirror(x, y)) return false
  }
  return true
}
// 拷贝里的 CSS 动画和活的那份走到同一处；活的已经放完的，拷贝也直接放完
function tune(live, twin) {
  const l = [...live.querySelectorAll('*')],
    t = [...twin.querySelectorAll('*')],
    own = twin.getAnimations({ subtree: true }).filter(a => a.animationName)
  if (!own.length) return
  const on = live.getAnimations({ subtree: true }).filter(a => a.animationName)
  for (const a of own) {
    const i = t.indexOf(a.effect.target),
      b = on.find(
        b =>
          b.animationName === a.animationName &&
          b.effect.pseudoElement === a.effect.pseudoElement &&
          l.indexOf(b.effect.target) === i
      )
    if (!b)
      try {
        a.finish()
      } catch {
        a.cancel()
      }
    else if (b.startTime !== null) a.startTime = b.startTime
    else a.currentTime = b.currentTime
  }
}
// 脸飞着的时候待的盒子：照原来那个容器浅浅抄一份，尺寸写死，所以里面的排版一点不变。底和边由底板画。没分块以前，照原来的样子裁着（loose 以后才放开）
const loose = n => n.style.setProperty('overflow', 'visible', 'important')
export function shell(place, w, h, vars) {
  const n = place.cloneNode(false)
  for (const a of [...n.attributes]) if (a.name.startsWith('data-k-') || a.name === 'id') n.removeAttribute(a.name)
  n.setAttribute('data-k-host', '')
  put(n, carry(place, vars))
  const fixed = {
    position: 'absolute',
    left: '0',
    top: '0',
    right: 'auto',
    bottom: 'auto',
    margin: '0',
    width: w + 'px',
    height: h + 'px',
    'min-width': '0',
    'max-width': 'none',
    'min-height': '0',
    'max-height': 'none',
    'box-sizing': 'border-box',
    background: 'none',
    'border-color': 'transparent',
    'box-shadow': 'none',
    outline: 'none',
    translate: 'none',
    rotate: 'none',
    scale: 'none',
    transform: 'none',
    filter: 'none',
    'backdrop-filter': 'none',
    opacity: '1',
    transition: 'none',
    animation: 'none',
    'pointer-events': 'none'
  }
  for (const k in fixed) n.style.setProperty(k, fixed[k], 'important')
  return n
}

export class Doors {
  // 页 → 卡片。flying 表示窗还在，画面停稳后仍要等拆窗。拆窗后卡片留在落点。
  faces = new Map()
  voices = new WeakMap()
  presses = new Map()
  shies = new Map()
  n = 0
  runs = 0
  constructor(stage) {
    Object.assign(this, { s: stage, E: stage.E, act: stage.act })
  }

  // ---- 开和收 ----
  // 换页了：从 from 去 P。同时有几扇窗在路上都行，每扇只看自己和 P 的关系：
  //   从 P 里开出来的、还看得见的：往回收。看不见的：脸直接还回去，P 一露面就是活的（早被别的窗盖住、还在底下飞着的也算看不见）
  //   P 自己的那扇：开（正收着、正淡掉的，掉头）
  //   和 P 从同一页里点开的（点错了，改点旁边那张）：撤掉，从眼下退回自己的卡片，新的那扇在它上面开
  //   别的：P 是从它里面那一页点开的，它在下面照旧开完，等着被盖住；P 不是从门里打开的，整扇淡掉
  //   可要回的、垫着它的那一页自己也在收、在淡的（连着退两次）：没有地方可回了，跟着淡掉。不然孤零零停在那，等那一页藏起来才突然没有
  //   P 还看得见，又不是点了卡片去的：不另找卡片来开。它的脸还坐在里面，从眼下的浓淡接着回来就行
  // grows：这条路是不是“长大”。别的几种，点在卡片上也不开窗
  turn(from, P, by, grows = true) {
    const { s } = this,
      { calm } = s,
      seen = X => X.phase === 'leaving' || X.phase === 'shown',
      hit = grows ? by?.closest?.('[data-k-door]') : null
    for (const F of [...this.faces.values()]) if (F.wait && F.P !== P) this.#home(F)
    const mine = [...this.faces.values()].filter(F => F.Q === P),
      back = !hit || seen(P) ? mine.filter(F => F.flying || seen(F.P)) : []
    for (const F of back)
      if (F.P === from) {
        if (!F.aside) {
          if (!F.flying) astray(F.door, P.body, true)
        } else if (astray(F.door, P.body)) {
          back.splice(back.indexOf(F), 1)
          break
        }
      } // 那张卡片滚到外面去了（在里面按过几下“下一首”）：等整页盖住了，才可以先滚过去再收。本来就不是从它点进去的，回他自己滚到的地方，不收了
    for (const F of mine)
      if (back.includes(F)) calm ? this.#home(F) : this.#close(F)
      else if (F.flying) {
        this.#home(F)
        s.gone(F.P)
      } else if (!seen(F.P)) this.#home(F)
    // 离开的这一页没有记着的卡片（绕了一圈回来的、列表整个重来过的、直接打开的，或者里面没给它留位子），可要去的那一页里眼前正好有一张通往它的：借来收。没留位子的（bare），窗照样从整页收起，脸在卡片里没动过，收的时候淡进来
    if (grows && !hit && !calm && !back.length && !this.faces.get(from)?.flying) {
      const door = this.#toward(P, from),
        F = door && this.#open(door, P, from, true)
      if (F) {
        this.#wed(F)
        if (F.wait && from.laid && from.body) {
          F.wait = false
          F.bare = true
        }
        if (F.wait) this.#home(F)
        else {
          this.#close(F)
          back.push(F)
        }
      }
    }
    const door = back.length || !grows ? null : (hit ?? (seen(P) ? null : this.#toward(from, P))),
      Q = door && s.owner(door),
      own =
        Q && Q !== P
          ? this.#open(door, Q, P, calm)
          : (this.faces.get(P) ?? (back.length && !P.lost ? null : this.#fetch(P)))
    P.lost = false
    if (own?.flying) {
      own.goal = 'B'
      this.runs = 3
    }
    if (!own?.flying || back.length)
      for (const F of this.faces.values()) if (F.flying && F !== own && F.goal === 'B') F.goal = 'gone'
    for (const F of this.faces.values())
      if (F.flying && F !== own && F.goal === 'B' && F.Q === own.Q) this.#close(F)
    const lost = X => {
      const G = this.faces.get(X)
      return G?.flying ? G.goal !== 'B' : !own?.flying
    }
    for (const F of this.faces.values())
      if (F.flying && F !== own && F.goal !== 'gone' && F.Q !== P && lost(F.Q)) F.goal = 'gone' // 先开的排在前面，一层层往里传
    if (back.length && P.sheet?.hasAttribute('data-k-off'))
      P.sheet.style.setProperty('background-color', this.#tone(P).tone) // 窗往回收的头一帧，底下那页的内容还没掀开（舞台的 #enter）。先铺上它的底色，窗外不露一圈空
    this.#stack(P)
    for (const F of this.faces.values()) if (F.Q === P && !F.wait) this.#cover(F, F.goal !== 'S') // P 借出去、又不往回收的：从里面的卡片点回了 P。那张脸要等它坐着的那一页藏起来才还
  }
  // 谁压着谁。P 自己的窗在开：它盖住别的页，得排在它们上面，不然开在底下，看着像没点着。正往 P 收的窗：留在 P 上面，比它还靠上、正淡掉的也留着。两样都没有的，等它进来再排（舞台的 #enter）
  #stack(P) {
    const { s } = this,
      open = this.faces.get(P)?.flying,
      top = this.over(P),
      z = Q => Q.z ?? 0
    if (!open && !top) return
    const near = [...s.pages.values()].filter(Q => Q !== P && (Q.phase === 'leaving' || Q.phase === 'shown')),
      stays = Q => {
        const F = this.faces.get(Q)
        return F?.flying ? F.goal === 'gone' || (F.goal === 'S' && F.Q === P) : !open
      }
    if (top && z(P) < top && near.every(Q => z(Q) < z(P) || stays(Q))) return
    for (const Q of [P, ...(top ? near.filter(Q => z(Q) >= top && stays(Q)).sort((a, b) => z(a) - z(b)) : [])])
      s.raise(Q)
  }
  // 这一页的内容掀开了，先铺上的底色拿掉。它自己有窗开着的不动，那是窗的底色
  lifted(P) {
    if (!this.faces.get(P)?.flying) P.sheet.style.removeProperty('background-color')
  }
  // 眼前有没有一扇通往 P 的门：按“前进”、代码里跳转的，也从那张卡片开
  #toward(from, P) {
    return from.laid ? (this.#sight(from).find(a => this.s.accepts(a, P))?.parentNode ?? null) : null
  }
  #sight(from) {
    const v = this.s.root.getBoundingClientRect()
    return [...(from.body?.querySelectorAll('[data-k-door]>[data-k-link]') ?? [])].filter(a => {
      const r = a.getBoundingClientRect()
      return r.width && r.bottom > v.top && r.top < v.bottom && r.right > v.left && r.left < v.right
    })
  }
  // 排练：停着没事的时候，自己搭两页小布景，把点开、收回各走一遍，同一个任务里拆掉，画面上什么也看不见，也不碰使用者的东西。头一次跑的代码慢一倍多，留给真点的那一下，图和字就要晚一两帧才分得开
  // 走三遍，每遍一个任务，中间有人点了就让开：前两遍热代码，最后一遍量出分块要花多久（#quick）。做了就还 true
  warm(from) {
    const { s, E, eager } = this
    if (
      this.runs > 2 ||
      this.busy ||
      document.hidden ||
      s.still?.matches ||
      !from.body?.querySelector('[data-k-door]')
    )
      return false
    const make = (name, value = '', css = {}, ...kids) => {
        const n = div('data-k-' + name)
        n.setAttribute('data-k-' + name, value)
        put(n, css)
        n.append(...kids)
        return n
      },
      node = (tag, css, ...kids) => {
        const n = document.createElement(tag)
        put(n, css)
        n.append(...kids)
        return n
      }
    const page = (...kids) => {
      const body = make('body', '', {}, node('div', {}, ...kids)),
        nest = make('nest', '', {}, body),
        slide = make('slide', '', {}, nest),
        base = make('base'),
        sheet = make('sheet', '', {}, base, slide),
        float = make('float', '', {}, sheet),
        loft = make('loft'),
        back = make('back'),
        panes = []
      let n = [back, float, loft]
      for (const k of ['all', 'br', 'tl']) {
        const p = make('pane', k, {}, make('cut', k, {}, ...n))
        panes.unshift(p)
        n = [p]
      }
      const P = {
        box: make('page', '', {}, ...n),
        sheet,
        slide,
        nest,
        body,
        back,
        base,
        loft,
        panes,
        laid: true,
        vars: [],
        el: E.element('warm ' + ++this.n)
      }
      P.el.attach(float, sheet)
      return P
    }
    const photo = [...from.body.querySelectorAll('img')].find(n => n.complete && n.naturalWidth),
      img = photo && node('img', { width: '20%', height: '30px', 'object-fit': 'cover', 'border-radius': '8px' })
    if (img) img.src = photo.currentSrc
    const face = make(
        'box',
        '',
        {},
        ...(img ? [img] : []),
        node('div', { background: 'red', width: '30%', height: '20px' }),
        node('div', { font: 'inherit' }, '一句话'),
        node('div', {}, node('b', {}, '两个'), node('i', {}, '字')),
        node('button', { font: 'inherit' }, '好')
      ),
      link = node('a', {})
    link.setAttribute('data-k-link', '')
    const door = make(
        'door',
        'warm',
        {
          width: '300px',
          padding: '10px',
          border: '1px solid red',
          background: 'white',
          'border-radius': '12px',
          'font-size': '14px'
        },
        link,
        face
      ),
      Q = page(door),
      P = page(make('spot', 'warm', { width: '600px', margin: '60px', 'font-size': '30px' })),
      scene = node(
        'div',
        { position: 'absolute', inset: '0', visibility: 'hidden', contain: 'strict' },
        Q.box,
        P.box
      )
    this.eager = true
    s.root.append(scene)
    try {
      const F = this.#open(door, Q, P, false)
      try {
        for (const goal of ['B', 'S']) {
          F.goal = goal
          this.#aim(F)
          this.go()
        }
      } finally {
        this.#home(F)
      }
    } catch (e) {
      E.fail(e, '排练')
    } finally {
      this.eager = eager
      if (++this.runs < 3) this.cost = undefined
      for (const X of [P, Q]) X.el.release()
      scene.remove()
    }
    return true
  }
  // 眼前没有，去过的页里有：不飞，等位子来了直接坐进去，还是原来那一个
  #fetch(P) {
    const { s } = this
    for (const Q of [...s.pages.values()]
      .filter(Q => Q !== P && Q.since && Q.body)
      .sort((a, b) => b.used - a.used))
      for (const a of Q.body.querySelectorAll('[data-k-door]>[data-k-link]'))
        if (this.s.accepts(a, P)) {
          const F = this.#open(a.parentNode, Q, P, true)
          if (F) {
            F.aside = Q === s.at
            s.awake(Q)
            return F
          }
        }
    return null
  }
  // 两个入口通往同一份页面。把还在飞的第一张移到独立的空窗中收回，页面和状态留给第二张。
  redirect(Q, P, by) {
    const door = by?.closest?.('[data-k-door]'),
      first = this.faces.get(P)
    if (!door || !first || first.door === door || first.Q !== Q) return false
    if (!first.flying || this.s.calm) this.#home(first)
    else {
      const box = div('data-k-return'),
        panes = []
      put(box, { position: 'absolute', inset: 0, 'z-index': P.z, 'pointer-events': 'none' })
      P.box.before(box)
      let host = box
      for (const n of P.panes) {
        const outer = n.cloneNode(false),
          inner = n.firstElementChild.cloneNode(false)
        host.append(outer)
        outer.append(inner)
        panes.push(outer)
        host = inner
      }
      const back = P.back.cloneNode(false),
        loft = P.loft.cloneNode(false)
      host.append(back, loft)
      const slide = div('data-k-slide')
      slide.append(div('data-k-nest'))
      this.#transfer(first, { box, panes, back, loft, slide, returning: true, el: P.el, z: P.z, kind: P.kind })
      this.#close(first)
    }
    const prior = [...this.faces.values()].find(F => F.P.returning && F.door === door)
    if (prior) {
      this.#transfer(prior, P)
      prior.goal = 'B'
      prior.sig = null
    } else this.#open(door, Q, P, this.s.calm)
    return true
  }
  #transfer(F, next) {
    const old = F.P
    this.#unbind(F)
    this.#unhitch(F)
    this.#unbase(F)
    F.B?.ghost?.remove()
    F.B?.place.removeAttribute('data-k-full')
    F.B = F.based = null
    this.faces.delete(old)
    F.P = next
    this.faces.set(next, F)
    if (F.outside) shift(next.box, F.outside)
    next.box.setAttribute('data-k-win', next.returning ? 'out' : '')
    for (const n of [...old.back.children]) shift(next.back, n)
    for (const n of [...old.loft.children]) shift(next.loft, n)
    for (const [i, pane] of next.panes.entries()) {
      const b = F.frame[i]
      pane.firstElementChild.style.cssText = old.panes[i].firstElementChild.style.cssText
      b.el.attach((b.o = pane), (b.i = pane.firstElementChild))
    }
    F.slide.attach(next.slide, next.slide.firstElementChild)
    F.veil.attach(next.box, null)
    F.hint = null
    F.slid = false
    for (const n of [...old.panes, old.slide]) {
      n.removeAttribute('style')
      n.firstElementChild.removeAttribute('style')
    }
    if (old.returning) old.box.remove()
  }
  #open(door, Q, P, calm) {
    const old = this.faces.get(P)
    if (old?.door === door) {
      old.goal = 'B'
      return old
    }
    if (old) this.#home(old)
    const box = door.querySelector(':scope>[data-k-box]')
    if (!box) return null
    const F = {
        n: ++this.n,
        id: door.dataset.kDoor,
        door,
        box,
        Q,
        P,
        live: 'S',
        goal: 'B',
        flying: false,
        wait: calm,
        S: { place: door },
        B: null,
        news: new Set(this.shies.get(door)?.keys())
      },
      { s } = this
    for (const k of this.shies.get(door)?.values() ?? []) k.off()
    this.shies.delete(door)
    if (!P.box) {
      P.bare = true
      s.paint?.(s.list(), true)
    }
    if (!P.box) return null
    this.faces.set(P, F) // 没去过的页还没有盒子：先要一个空的，内容等这一帧出去再搭（stage.js 的 #paint）。不能先当藏着的页放进去：React 一闲就去搭，等到要露出来又从头搭一遍
    F.eye = new MutationObserver(l => {
      this.#grow(F, l)
      F.heard()
    })
    F.heard = () => {
      F.stale = true
      if (F.flying) s.later()
      else if (F.cover) this.#cover(F, true)
    }
    this.#hark(F)
    if (!calm) {
      this.#lift(F)
      this.#say(F)
    }
    return F
  }
  // 听着脸里的动静；不听了
  #hark(F) {
    F.eye.observe(F.box, { childList: true, subtree: true, characterData: true, attributes: true })
    for (const k of ['load', 'input']) F.box.addEventListener(k, F.heard, true)
  }
  #deaf(F) {
    F.eye.disconnect()
    for (const k of ['load', 'input']) F.box.removeEventListener(k, F.heard, true)
  }
  #close(F) {
    F.goal = 'S'
    F.near = -Infinity
    F.shut = performance.now()
    if (!F.flying) this.#lift(F)
  }
  // 不飞的：位子来了就坐。原来那一页还在淡掉的，替身露出来顶着，不然卡片一下子空了
  #wed(F) {
    const spot = this.#spot(F)
    if (!spot) return
    F.cover = F.Q.phase === 'leaving'
    this.#stand(F, 'S')
    F.B = { place: spot, ghost: null }
    spot.setAttribute('data-k-full', '')
    move(spot, F.box)
    F.live = 'B'
    F.wait = false
    this.#bind(F, spot)
    this.#say(F)
  }
  // 端起来：脸搬进窗的最上层，原处留替身；整页套进窗里
  #lift(F) {
    const { s } = this,
      { P, live } = F,
      L = F[live],
      page = live === 'S' ? F.Q : P
    F.squeeze = this.#unpress(F.door)
    const r = L.place.getBoundingClientRect(),
      css = getComputedStyle(paper(F.door, live === 'S' ? F.box : F.S.ghost)),
      d = F.door.getBoundingClientRect(),
      vars = (page.vars ??= s.vars(page))
    if (F.Q.body) this.#measure(F.S, F.Q)
    F.own = painted(getComputedStyle(F.door)) // 底画在 Door 自己身上
    F.flying = true
    F.size = [d.width, d.height]
    F.since = this.E.now()
    F.els = new Map()
    F.blocks = new Map()
    F.skins = new Map()
    F.tucked = new Map()
    F.sig = null
    F.hint = null
    F.slid = false
    F.based = null
    F.look = looks(css, d.width, d.height)
    F.u = this.E.value((F.clock = `door ${F.n} ${++this.n}`))
    {
      const W = s.root.clientWidth,
        H = s.root.clientHeight
      for (const n of [P.back, P.base, P.loft]) put(n, { '--k-vw': W + 'px', '--k-vh': H + 'px' })
      P.panes.forEach((n, i) =>
        put(n.firstElementChild, { width: (i < 2 ? 2 : 1) * W + 'px', height: (i < 2 ? 2 : 1) * H + 'px' })
      )
    }
    P.box.setAttribute('data-k-win', '')
    // 半路掉头，窗、脸、脸里的块要一起转：块里带大小的只能晚三格（内核的 GRACE），窗和脸也跟着晚。各转各的，窗先缩了，图还往外冲，就被窗边切掉一截
    // 所以它们走起来以后就当只有一层的用（flat，见 go）。头一次出发不行：底下那一页自己还浮着的时候点开，窗先照着它走，要去的那一截得叠在第二层上，几层才同一刻走
    // 三样各算一组，不并成一组：点开的时候窗先走，块后走，并在一起，块就得等窗，白晚三格
    const [tl, br, all] = P.panes,
      late = group => ({ group: group + ' ' + F.n })
    F.frame = [
      { o: tl, i: tl.firstElementChild, at: e => ({ x: e.l, y: e.t }) },
      { o: br, i: br.firstElementChild, at: e => ({ x: e.r - e.l, y: e.b - e.t }) },
      { o: all, i: all.firstElementChild, at: e => ({ x: -e.r, y: -e.b }) },
      ...(F.plate = plate(P.back, F.look))
    ]
    F.frame.forEach((b, i) => {
      b.el = this.#el(F, 'frame ' + i, b.o, b.i, late('win'))
    })
    F.peg = div('data-k-peg')
    F.tray = div('data-k-bit')
    F.tray.style.transformOrigin = `${r.width / 2}px ${r.height / 2}px`
    F.peg.append(F.tray)
    P.loft.append(F.peg)
    F.face = this.#el(F, 'face', F.peg, F.tray, late('peg'))
    F.slide = this.#el(F, 'slide', P.slide, P.slide.firstElementChild, late('peg'))
    // 幕罩住整扇窗。从整页起的窗，整页的浓淡连着快慢交给它，整页自己归到全浓：底板和脸也在幕下面，不会一下全浓
    F.veil = this.#el(F, 'veil', P.box, null)
    const veil = F.veil.cell('opacity'),
      sheet = P.el.cell('opacity')
    this.#feed(paged(F) ? [[veil, this.#line(sheet)], [sheet, 1]] : [[veil, 1]])
    // 移到飞行层后，原来的 :hover 和 :focus-within 可能立即消失。先读起点，搬完再比较。
    const fixed = anchors(L.place, F.box)
    // 替身不播 CSS 动画。正在转的图和替身角度不同，不能把这一帧当作悬停样式。
    const animated = new WeakMap()
    for (const anim of F.box.getAnimations({ subtree: true })) {
      if (!(anim instanceof CSSAnimation)) continue
      const node = anim.effect.target
      const keys = animated.get(node) ?? new Set()
      for (const frame of anim.effect.getKeyframes()) for (const k of Object.keys(frame)) keys.add(k)
      animated.set(node, keys)
    }
    F.animated = animated
    const held = live === 'S' && L.place.matches(':hover,:active,:focus-within')
    const face =
      held &&
      [...F.box.querySelectorAll('*')].map(node => {
        if (node.ownerSVGElement) return null
        const css = getComputedStyle(node)
        const { opacity, transform, visibility } = css
        const state = { node, opacity, transform, visibility }
        // 悬停会改变绝对定位的边距。底色离开原节点后，不能让节点内的图案还自己滑一段。
        if (css.position === 'absolute' && css.transitionDuration !== '0s') {
          const sides = css.transitionProperty.split(', ')
          for (const k of ['left', 'top', 'right', 'bottom'])
            if (
              (sides.includes(k) || sides.includes('all')) &&
              node.computedStyleMap().get(k)?.toString() !== 'auto'
            )
              state[k] = css[k]
        }
        return state
      })
    F.host = shell(L.place, r.width, r.height, vars)
    containFixed(F.host, fixed)
    F.tray.append(F.host)
    this.#stand(F, live)
    move(F.host, F.box) // 先放替身再搬走，搬完才量：中间空一下，页会变矮，滚到哪就丢了
    const freeze = (node, props) => {
      if (!F.skins.has(node)) F.skins.set(node, { ...skin(node), how: new Set(), firm: new Set() })
      Object.assign(F.skins.get(node).style, props)
    }
    if (face) {
      const copy = L.ghost.querySelectorAll('*'),
        changed = []
      face.forEach((was, i) => {
        if (!was) return
        const { node, ...style } = was,
          now = getComputedStyle(node)
        const start = getComputedStyle(copy[i])
        const diff = Object.entries(style).filter(
          ([k, v]) =>
            !animated.get(node)?.has(k) &&
            (v !== now[k] || (k !== 'visibility' && v !== start[k]) || /^(left|top|right|bottom)$/.test(k))
        )
        if (diff.length) changed.push([node, copy[i], Object.fromEntries(diff)])
      })
      for (const [node, ghost, props] of changed) {
        freeze(node, props)
        initialStyle.set(ghost, props)
        Object.assign(ghost.style, props)
      }
    }
    for (const [node, props] of fixed) freeze(node, props)
    if (protrudes(F.door, F.S.ghost)) {
      F.outside = P.loft.cloneNode(false)
      P.box.append(F.outside)
      shift(F.outside, F.peg)
    }
    F.placed = false
  }
  #el(F, key, o, i, opts) {
    const el = this.E.element(`door ${F.n} ${key}`, opts).attach(o, i)
    F.els.set(key, el)
    this.s.R.leads.add(el.key)
    return el
  } // 刚造出来的就算带头的：摆在起点那一批也要直接交给浏览器，块一多先进了循环，头一次出发就叠不上去
  // 在一头放一份替身：占着地方，也拿来量
  #stand(F, name) {
    const L = F[name]
    L.ghost?.remove()
    L.ghost = copy(F.box, 'data-k-ghost')
    if (name === 'S') this.#tuck(F, L.ghost)
    L.place.append(L.ghost)
    if (name === 'B') L.place.setAttribute('data-k-full', '')
    else if (F.cover) this.#seen(F)
  }
  // 点开以后才长出来的（里面有人用 useOpen）：只在整页里才要，在卡片那一头不占地方，卡片还是点开以前那么大。替身里藏着；活的那份待在卡片那头的样子里时，也压着
  // 顶替了原来东西的不算，绝对定位的本来就不占地方，也不算
  #grow(F, l) {
    // 固定宽度的文字换了，几何尺寸仍可能完全相同。让裁切框里的两份拷贝也收到新内容。
    if (F.flying && l.some(r => r.type === 'characterData' || r.type === 'childList'))
      for (const b of F.blocks.values()) {
        if (!b.pane?.room) continue
        F.sig = ''
        break
      }
    if (!this.voices.get(F.door)?.heard?.size) return
    const lost = new Map(),
      each = (r, k) => [...r[k]].filter(n => n.nodeType === 1)
    for (const r of l)
      for (const n of each(r, 'removedNodes')) lost.set(r.target, (lost.get(r.target) ?? true) && F.news.has(n))
    for (const r of l) for (const n of each(r, 'addedNodes')) if (lost.get(r.target) ?? true) F.news.add(n)
  }
  #extra(F) {
    return [...F.news].filter(n => F.box.contains(n) && !/absolute|fixed/.test(getComputedStyle(n).position))
  }
  #tuck(F, twin) {
    const l = this.#extra(F)
    if (!l.length) return
    const a = [...F.box.querySelectorAll('*')],
      z = twin.querySelectorAll('*')
    for (const n of l) z[a.indexOf(n)]?.setAttribute('data-k-shy', '')
  }
  #away(l, skins) {
    for (const n of l)
      if (!skins.has(n)) {
        const k = skin(n)
        k.style.display = 'none'
        skins.set(n, k)
      }
    return skins
  }
  // 卡片落回去了：等 React 把它们拿走再放开。过一会儿还在的，是真的多出来的（数据来了），这时才露面
  #settle(door, shy) {
    if (!shy.size) return
    this.shies.set(door, shy)
    // 连续短定时器在后台会被限速，不能用回调次数估计已过的时间。
    setTimeout(() => {
      if (this.shies.get(door) !== shy) return
      this.shies.delete(door)
      for (const k of shy.values()) k.off()
    }, 600)
  }
  // 卡片那头的替身露不露。露着的时候内容跟着脸改，里面的动画和脸走到同一处，还回来那一下看不出换过
  #cover(F, on) {
    F.cover = on
    if (!on) F.S.ghost?.removeAttribute('data-k-seen')
    else if (F.S.ghost && mirror(F.box, F.S.ghost)) this.#seen(F)
    else this.#stand(F, 'S')
    this.#husk(F)
  }
  #seen(F) {
    const { ghost } = F.S
    ghost.setAttribute('data-k-seen', '')
    const l = F.box.querySelectorAll('video')
    if (l.length)
      this.s.after(() =>
        ghost.querySelectorAll('video').forEach((n, i) => {
          if (l[i]?.readyState > 1)
            try {
              n.poster = film(l[i], n.clientWidth).toDataURL('image/webp', 0.8)
            } catch {}
        })
      ) // 视频露出来的是眼下这一格；别的网站上的视频，浏览器不让抄
    for (const n of ghost.querySelectorAll('img')) n.decoding = 'sync'
    tune(F.box, ghost)
  }
  // 滚动或重新排版会让原处露出空壳。比较原位和窗的边界时，去掉两者共有的滚动位移。
  #husk(F) {
    if (!F.own) return
    const { S, door } = F,
      w = F.flying && F.placed && !F.cover && F.goal !== 'gone' && this.#sides({ frame: F.frame }),
      off = !!w && (S.x < w.l - 1 || S.y < w.t - 1 || S.x + S.w > w.r + 1 || S.y + S.h > w.b + 1)
    if (off !== door.hasAttribute('data-k-bare')) this.#shed(door, off)
  }
  #shed(door, off) {
    door.toggleAttribute('data-k-bare', off)
    settled(door)
  }
  // 途中换主题时，恢复背景并结束样式过渡，避免读到过渡色。读完再隐藏。
  #paper(F, read) {
    const off = F.door.hasAttribute('data-k-bare')
    if (F.own) this.#shed(F.door, false)
    const out = read(getComputedStyle(F.own ? F.door : paper(F.door, F.S.ghost)))
    if (off) this.#shed(F.door, true)
    return out
  }
  // 藏起来的底、边、裁切都还给使用者的节点
  #bare(F) {
    for (const [n, k] of F.skins) {
      k.off()
      if (k.firm.size) {
        for (const how of k.firm) n.removeAttribute('data-k-' + how)
        settled(n)
      }
    }
    F.skins.clear()
  }
  // 拆掉窗，动画、底板都不留
  #strip(F) {
    F.ride?.cut()
    F.ride = null
    this.#unbase(F)
    for (const el of F.els.values()) el.release()
    for (const b of F.blocks.values()) b.skin?.off()
    for (const k of F.tucked.values()) k.off()
    this.#bare(F)
    const { P } = F
    for (const n of [...P.panes, P.slide]) {
      n.removeAttribute('style')
      n.firstElementChild.removeAttribute('style')
    }
    P.back.replaceChildren()
    P.loft.replaceChildren()
    F.outside?.remove()
    F.outside = null
    if (P.box.getAttribute('data-k-win')) P.stale = true
    P.box.removeAttribute('data-k-win')
    P.box.style.removeProperty('opacity')
    if (P.returning) {
      P.box.remove()
      P.box = null
    }
    F.flying = false
    this.#husk(F)
    this.E.values.delete(F.clock)
    F.els =
      F.blocks =
      F.skins =
      F.tucked =
      F.frame =
      F.plate =
      F.look =
      F.based =
      F.host =
      F.twin =
      F.lit =
      F.u =
      F.veil =
      F.aimed =
        null
  }
  // 路上换了深浅色：抄来的颜色重抄一遍
  dye() {
    for (const F of this.faces.values()) {
      if (!F.flying) continue
      const { S, B, P, Q, live } = F,
        vars = X => (X.vars ??= this.s.vars(X))
      put(F.host, carry(F[live].place, vars(live === 'S' ? Q : P)))
      if (F.twin) put(F.twin, carry((live === 'S' ? (B ?? S) : S).place, vars(live === 'S' ? P : Q)))
      const old = F.plate,
        fresh = plate(div('data-k-back'), (F.look = this.#paper(F, css => looks(css, ...F.size))))
      if (fresh.length === old.length)
        fresh.forEach(({ i }, k) => {
          for (const p of PAINT) old[k].i.style.setProperty(p, i.style.getPropertyValue(p))
        })
      if (F.based) {
        const set = []
        this.#base(F, set)
        this.#feed(set)
      }
    }
  }
  // 整页的底色：这一页最外层铺满了的，用它的；不然往外找。own：路上要藏起自己底色的是哪几层
  #tone(P) {
    const { root } = this.s,
      n = P.body.firstElementChild,
      r = n?.getBoundingClientRect(),
      whole = r && r.width >= root.clientWidth * 0.9 && r.height >= root.clientHeight * 0.9
    return { tone: ground(whole ? n : P.body), own: [P.body, ...(whole ? [n] : [])] }
  }
  // 窗里整页的底，跟着整页的内容一起淡进来
  // 卡片是圆角的，底不能是方方的一张：四个角会从圆角外面露出来。改成同样圆的一张底板，和窗一起变大；页自己写的底也是方的，路上藏着，落下那一刻还。和卡片一个颜色的，连这一张也不用
  // 底是图、是渐变的不藏，藏了路上就少一样东西
  #base(F, set) {
    const { P, look } = F
    this.#unbase(F)
    this.s.coat(P)
    const { tone, own } = this.#tone(P),
      round =
        F.plate.length && look.r.some(Boolean) && own.every(x => getComputedStyle(x).backgroundImage === 'none')
    F.based = P.body.firstElementChild ?? P.body
    if (!round) return P.sheet.style.setProperty('background-color', tone)
    F.mute = own
      .filter(x => !hollow(getComputedStyle(x).backgroundColor))
      .map(x => {
        const k = skin(x)
        k.style.backgroundColor = 'transparent'
        const firm = !hollow(getComputedStyle(x).backgroundColor)
        if (firm) x.setAttribute('data-k-bare', '')
        return () => {
          k.off()
          if (firm) {
            x.removeAttribute('data-k-bare')
            settled(x)
          }
        }
      }) // 写了 !important 的，动画压不住，用规则
    if (tone === look.bg) return
    F.under = plate(P.base, { ...look, wide: [0, 0, 0, 0], bg: tone })
    const t = this.E.now()
    F.under.forEach((b, i) => {
      b.el = this.#el(F, 'base ' + i, b.o, b.i, { flat: F.frame[0].el.flat, group: 'win ' + F.n })
      const twin = F.placed && F.plate.find(a => a.id === b.id)
      if (twin)
        for (const k of ['x', 'y']) {
          const l = this.#line(twin.el.cell(k), true)
          set.push([b.el.cell(k), l.rest > t ? ride(l) : l.at(t)])
        }
    }) // 半路才来的整页：窗已经在长了，照同一块的那条线走
    F.frame.push(...F.under)
  }
  #unbase(F) {
    for (const off of F.mute ?? []) off()
    F.mute = null
    F.P.sheet?.style.removeProperty('background-color')
    if (!F.under) return
    for (const [i, b] of F.under.entries()) {
      b.el.release()
      F.els.delete('base ' + i)
    }
    F.frame = F.frame.filter(b => !F.under.includes(b))
    F.under = null
    F.P.base.replaceChildren()
  }
  // 到了：脸坐进位子，从此跟着页走
  #sit(F) {
    const { place, ghost } = F.B
    ghost.remove()
    F.B.ghost = null
    move(place, F.box)
    this.#strip(F)
    F.live = 'B'
    this.#bind(F, place)
    this.s.cover(F.P)
  }
  // 回家：脸放回卡片里
  #home(F) {
    this.#unbind(F)
    this.faces.delete(F.P)
    this.#deaf(F)
    if (F.wait) return
    this.#say(F)
    F.S.ghost?.remove()
    this.#settle(F.door, this.#away(this.#extra(F), new Map()))
    if (F.door.isConnected) move(F.door, F.box)
    else F.box.remove()
    if (F.B) {
      F.B.ghost?.remove()
      F.B.place.removeAttribute('data-k-full')
    }
    if (F.flying) this.#strip(F)
  }
  // 卡片被删了（React 刚动过手）：坐着的那份没人管了，位子换回替身；正飞着的，看一眼就会淡掉
  // 列表整个重来过一遍的，同一个去处换了一张新的卡片：新的顶上，接着走
  drop(door) {
    queueMicrotask(() => {
      if (door.isConnected) return
      for (const F of [...this.faces.values()])
        if (F.door === door && !this.#heir(F)) F.flying ? this.s.later() : this.#home(F)
    })
  }
  #heir(F) {
    const door = [...(F.Q.body?.querySelectorAll(`[data-k-door="${CSS.escape(F.id)}"]`) ?? [])].find(n =>
        this.s.accepts(n.querySelector(':scope>[data-k-link]'), F.P)
      ),
      box = door?.querySelector(':scope>[data-k-box]')
    if (!box || box === F.box) return false
    this.#unbind(F)
    this.#deaf(F)
    const old = F.box,
      at = old.parentNode
    F.box = box
    F.door = door
    F.own = painted(getComputedStyle(door))
    F.S.ghost?.remove()
    F.S = { place: door }
    F.news = new Set()
    for (const k of F.tucked?.values() ?? []) k.off()
    F.tucked?.clear()
    if (F.skins) this.#bare(F)
    this.#hark(F)
    if (F.wait) {
      old.remove()
      return true
    }
    this.#stand(F, 'S')
    move(at, box)
    old.remove()
    if (F.B?.ghost) this.#stand(F, 'B')
    F.sig = ''
    if (F.live === 'B' && !F.flying) this.#bind(F, F.B?.place)
    this.#say(F)
    this.s.later()
    return true
  }
  // 位子要拆了（React 正要动手）：坐着的先端走。眼前这一页自己换了排版的，新位子来了再坐进去；整页要停掉、拆掉的，还给卡片
  vacate(node) {
    for (const F of [...this.faces.values()])
      if (F.B?.place === node) {
        this.#unbind(F)
        if (F.flying) {
          if (!F.ride?.back) this.#unhitch(F)
          F.B.ghost?.remove()
          F.B = null
          F.since = this.E.now()
          this.s.later()
        } else if (F.door.isConnected && (F.P === this.s.at || F.P.phase === 'leaving')) {
          F.S.ghost?.remove()
          move(F.door, F.box)
          Object.assign(F, { B: null, live: 'S', wait: true })
          this.s.later()
        } else this.#home(F)
      }
  }

  // 按着：卡片缩一点点，只说“听到了”，不说要去哪。松开就回来；真点开了，窗从按着的样子起步
  press(e) {
    if (this.#miss(e)) return
    const link = e.button === 0 && e.target.closest?.('[data-k-link]'),
      door = link?.parentNode,
      m = this.s.manners.press
    if (!door || !(m > 0) || this.s.still?.matches) return
    let p = this.presses.get(door)
    if (!p) {
      const k = skin(door)
      this.presses.set(door, (p = { skin: k, el: this.E.element('press ' + ++this.n, { flat: true }).attach(k) }))
    }
    p.down = true
    this.act.to(p.el.cell('scale'), 1 - Math.min(m, 12 / Math.max(door.offsetWidth, door.offsetHeight)), {
      k: K * 2
    })
    this.s.wake() // 很宽的一条，最多也只缩十来个像素
  }
  lift() {
    for (const p of this.presses.values())
      if (p.down) {
        p.down = false
        this.act.to(p.el.cell('scale'), 1, { k: K * 2 })
        this.s.wake()
      }
  }
  // 不按了：撤干净，还撤以前缩到了几成
  #unpress(door) {
    const p = this.presses.get(door)
    if (!p) return 1
    const k = this.E.state(p.el.cell('scale')).y
    p.el.release()
    p.skin.off()
    this.presses.delete(door)
    return k
  }

  // 正往回收的那张又被点了一下：等于再点一次它的卡片，从眼下掉头开。窗里别的地方放行，点到的是底下那一页；底下那一处没有点得动的，才还算点这扇窗
  // 刚按了返回就点下来的（LAG 以内），人还没来得及看它收，是照着记得的地方点的：点在正收着的图上，底下那一页里那一处是另一张卡片，就算点那一张
  poke(e) {
    const { s } = this,
      box = e.target.closest?.('[data-k-host]>[data-k-box]'),
      own = live(e.target),
      all = [...this.faces.values()].filter(F => F.flying && F.goal === 'S')
    if (e.defaultPrevented || !s.root.contains(e.target) || (own && (!box || box.contains(own)))) return
    const o = origin(s.air),
      x = e.clientX - o.x,
      y = e.clientY - o.y,
      F = box
        ? all.find(F => F.box === box)
        : all
            .filter(
              F => F.placed && F.Q === s.at && (w => x > w.l && x < w.r && y > w.t && y < w.b)(this.#sides(F))
            )
            .sort((a, b) => a.P.z - b.P.z)
            .at(-1)
    if (!F) return
    if (box && F.Q === s.at && e.timeStamp - F.shut < LAG) {
      const b = live(document.elementsFromPoint(e.clientX, e.clientY).find(n => s.at.box.contains(n)))
      if (b && !F.door.contains(b)) return void b.dispatchEvent(new MouseEvent('click', e))
    }
    F.door.querySelector(':scope>[data-k-link]')?.dispatchEvent(new MouseEvent('click', e)) // 按着的修饰键一起带过去
  }

  // 卡片里的内容想知道自己开着没有（useOpen）：从点开起，到收回原处为止。等动起来的头一帧出去再说，重新渲染不耽误它
  // 数据只交给实际占用这个节点的一方。不能按网址广播，同一个网址可以有几张卡片。
  spots = new WeakMap()
  register(node, stand) {
    this.spots.set(node, { stand })
  }
  unregister(node) {
    this.spots.get(node)?.guest?.(undefined)
    this.spots.delete(node)
  }
  publish(node, value) {
    const spot = this.spots.get(node)
    if (!spot) return
    spot.value = value
    if (spot.guest) spot.guest(value)
    else spot.stand.send(value)
  }
  #bind(F, node) {
    const spot = this.spots.get(node)
    if (!spot) return
    const next = this.voices.get(F.door)?.data
    if (spot.guest !== next) spot.guest?.(undefined)
    spot.guest = next
    if (spot.guest) {
      spot.stand.send(undefined)
      spot.guest(spot.value)
    }
  }
  #unbind(F) {
    const spot = this.spots.get(F.B?.place)
    if (!spot?.guest) return
    // 退回列表时保留路上的内容，等节点归位或位子撤掉再清空。
    spot.guest(undefined)
    spot.guest = null
    spot.stand.send(spot.value)
  }
  tell(door, f) {
    this.voices.set(door, f)
    f(this.#out(door))
    for (const F of this.faces.values())
      if (F.door === door && F.live === 'B' && !F.flying) this.#bind(F, F.B?.place)
    return () => {
      if (this.voices.get(door) === f) this.voices.delete(door)
    }
  }
  #out(door) {
    return [...this.faces.values()].some(F => F.door === door && !F.wait)
  }
  #say(F) {
    this.s.after(() => this.voices.get(F.door)?.(this.#out(F.door)))
  }
  // 脸坐着、正要去坐的那个位子
  seat(box) {
    const F = [...this.faces.values()].find(F => F.box === box)
    return F?.goal === 'B' || !F?.flying ? F?.B?.place : null
  }

  // ---- 给舞台问的 ----
  // 这一页怎么进来。under：有窗正往它身上收，它在下面，一直是实的；in：装在窗里
  way(P) {
    const F = this.faces.get(P)
    return this.over(P) ? 'under' : F?.flying && F.goal === 'B' ? 'in' : null
  }
  over(P) {
    const l = this.#onto(P).map(F => F.P.z)
    return l.length ? Math.min(...l) : 0
  }
  #onto(P) {
    return [...this.faces.values()].filter(F => F.flying && F.goal === 'S' && F.Q === P)
  }
  // 正往 P 身上收的窗有多浓。P 在下面照它起步：窗是全浓的，P 就是实的；窗还透着，P 一下画实会从窗里跳出来
  thick(P) {
    return Math.max(...this.#onto(P).map(F => this.E.state(F.veil.cell('opacity')).y))
  }
  // 正在走的这一页要不要淡掉。自己的窗还在开的，照旧开；正收着、正淡掉的，只淡里面的内容，不挪。没有窗的，眼前这一页的窗会盖住它，不用淡
  fades(Q) {
    const F = this.faces.get(Q),
      G = this.faces.get(this.s.at)
    return F?.flying ? (F.goal === 'B' ? null : 'still') : G?.flying && G.goal === 'B' ? null : 'plain'
  }
  // 一页藏起来了：坐在里面的脸，如果是眼前这一页借出去的，还回去
  hid(P) {
    const F = this.faces.get(P)
    if (F && !F.flying && F.Q === this.s.at) {
      this.#home(F)
      P.lost = true
    }
    for (const F of this.faces.values()) if (F.Q === P && F.cover) this.#cover(F, false)
  }
  // 脸要去坐的那个位子。整页刚来、还没瞄过的也认得：晚一步，包着位子的那一层会被当成别的内容，自己先浮上来
  place(F) {
    return F.B?.place ?? this.#spot(F)
  }
  // 这一页里的内容还跟着脸在滑。滑着的时候谁也不坐进去，坐了会被带着走
  sways(P) {
    const F = this.faces.get(P)
    return !!F?.flying && F.slid && !rested(F.slide, this.E.now())
  }
  // 要坐的地方有没有窗挡着：压在这一页上面的（往它身上收的、正淡掉的）还盖着那里，或者这一页自己的窗还没长到那里。挡着就先不坐，坐进去就看不见了
  shades(P, n) {
    const o = origin(this.s.air),
      r = n.getBoundingClientRect(),
      x = r.x - o.x,
      y = r.y - o.y
    for (const F of this.faces.values()) {
      const own = F.P === P
      if (!F.flying || (!own && (F.P.z ?? 0) < (P.z ?? 0))) continue
      if (!F.placed) return true
      const { l, t: u, r: e, b } = this.#sides(F)
      if (
        own
          ? x < l - 1 || y < u - 1 || x + r.width > e + 1 || y + r.height > b + 1
          : x < e && x + r.width > l && y < b && y + r.height > u
      )
        return true
    }
    return false
  }
  // 窗眼下的四条边，从舞台的左上角算
  #sides({ frame: [a, z], ride }) {
    const t = this.E.now(),
      v = (b, k) => b.el.cell(k).y(t),
      o = ride?.back ? ride.by : { x: 0, y: 0 },
      l = v(a, 'x') + o.x,
      u = v(a, 'y') + o.y
    return { l, t: u, r: l + v(z, 'x'), b: u + v(z, 'y') }
  }
  lent(P, to) {
    return [...this.faces.values()].some(F => F.Q === P && !F.wait && (!to || F.P === to || F.flying))
  }
  // 焦点在这张脸里，而它正要去、或者已经坐在这一页
  brings(P, on) {
    return [...this.faces.values()].some(F => (F.goal === 'B' ? F.P : F.Q) === P && F.box.contains(on))
  }
  get busy() {
    return [...this.faces.values()].some(F => F.flying)
  }
  *keys() {
    for (const F of this.faces.values()) if (F.flying) for (const el of F.els.values()) yield el.key
  }
  // 交给协调：窗是带头的，别的从它那里一圈圈跟上
  items() {
    const W = this.s.root.clientWidth,
      H = this.s.root.clientHeight,
      full = { x: 0, y: 0, w: W, h: H }
    return [...this.faces.values()]
      .filter(F => F.flying && F.S.w)
      .map(F => {
        const o = F.ride?.back ? F.ride.by : { x: 0, y: 0 },
          r = { x: F.S.x + o.x, y: F.S.y + o.y, w: F.S.w, h: F.S.h }
        return {
          id: 'door ' + F.n,
          role: 'primary',
          from: F.goal === 'B' ? r : full,
          to: F.goal === 'B' ? full : r,
          moving: true,
          page: F.P
        }
      })
  }

  // ---- 瞄 ----
  // 量一头：这块地方在它那一页的哪里（页自己正在动的减掉）、多大；里面每样东西在哪
  // ride：跟着这一头滚的那一层。从它算起，滚了也不变
  #measure(L, page, ride) {
    const o = origin(page.nest),
      r = L.place.getBoundingClientRect(),
      f = this.s.flow.shift(L.place),
      d = ride?.by ?? { x: 0, y: 0 },
      z = this.s.zoom(page)
    Object.assign(L, {
      x: (r.x - o.x) / z - f.x - d.x,
      y: (r.y - o.y) / z - f.y - d.y,
      w: r.width / z,
      h: r.height / z,
      o: { x: r.x, y: r.y }
    })
    return L
  }
  #sign(L) {
    return L.ghost
      ? [
          L.w,
          L.h,
          ...[...L.ghost.querySelectorAll('*')].flatMap(n => {
            const r = rect(n, L.o)
            return r ? [r.x, r.y, r.w, r.h] : [-1]
          })
        ]
          .map(v => Math.round(v * 2))
          .join()
      : ''
  }
  #spot(F) {
    const { P } = F
    return P.laid && P.body
      ? ([...P.body.querySelectorAll(`[data-k-spot="${CSS.escape(F.id)}"]`)].findLast(
          n => !n.closest('[inert]')
        ) ?? null)
      : null
  }
  // 两头现在各在哪；和上次瞄的时候比，变了没有
  #see(F) {
    const l = F.eye.takeRecords()
    if (l.length) {
      this.#grow(F, l)
      F.stale = true
    }
    if (F.live === 'S' && F.flying && F.news.size) this.#away(this.#extra(F), F.tucked)
    const spot = this.#spot(F)
    if (spot !== (F.B?.place ?? null)) {
      if (F.B && !F.B.place.isConnected) F.B = null
      if (spot && F.live === 'S') {
        F.B?.ghost?.remove()
        F.B?.place.removeAttribute('data-k-full')
        F.B = { place: spot }
        this.#stand(F, 'B')
      }
    }
    if (F.stale) {
      F.stale = false
      for (const k of ['S', 'B']) if (F[k]?.ghost && !mirror(F.box, F[k].ghost)) this.#stand(F, k)
      if (F.twin && !mirror(F.box, F.twin.firstElementChild)) F.sig = ''
    }
    if (F.flying) this.#hitch(F)
    const { ride } = F
    if (F.B) this.#measure(F.B, F.P, ride?.back ? null : ride)
    if (!F.door.isConnected) return F.sig ?? ''
    if (F.Q.body) this.#measure(F.S, F.Q, ride?.back ? ride : null)
    return (
      [F.S, F.B].map(L => (L ? this.#sign(L) : '')).join('|') +
      [...F.box.querySelectorAll('img')]
        .map(n => (n.complete && n.naturalWidth ? n.naturalWidth + n.currentSrc.slice(-60) : ''))
        .join('|')
    ) // 图晚到、换了一张，也要重新分块
  }
  // 位子挪了、内容变了，要重新瞄吗
  look() {
    let turn = false
    for (const F of this.faces.values()) {
      if (F.wait) this.#wed(F)
      if (!F.flying) continue
      const was = F.aimed
      if (!was) {
        turn = true
        continue
      }
      const sig = this.#see(F),
        L = F.goal === 'S' ? F.S : F.B
      if (F.goal === 'gone') continue
      const t = this.E.now(),
        off =
          L &&
          (!close(L.x, was.x, 0.5) ||
            !close(L.y, was.y, 0.5) ||
            (F.goal === 'S' && (!close(L.w, was.w) || !close(L.h, was.h))))
      if (off && F.goal === 'S') {
        if (t - F.near > Math.max(LULL, 150 * this.E.rate)) F.hunt = t
        F.near = t
      }
      if (sig !== F.sig || !F.B !== !was.B || off) turn = true
      if (
        (F.goal === 'S' && !F.door.isConnected) ||
        (F.held && !F.B && this.E.now() - F.since >= HOLD * this.E.rate)
      )
        turn = true
      if (
        F.goal === 'B' &&
        !F.B &&
        !F.none &&
        F.P.laid &&
        !this.s.waits(F.P) &&
        this.E.now() - Math.max(F.since, F.P.came ?? 0) > PATIENCE * this.E.rate
      )
        turn = true
    }
    return turn
  }
  // 有刚端起来、还没分块的
  get raw() {
    return [...this.faces.values()].some(F => F.flying && F.sig === null)
  }
  aim() {
    for (const F of this.faces.values())
      if (F.wait) this.#wed(F)
      else if (F.flying) this.#aim(F)
  }
  #aim(F) {
    const { E, act, s } = this,
      { P, Q } = F,
      W = s.root.clientWidth,
      H = s.root.clientHeight,
      full = { l: 0, t: 0, r: W, b: H, out: 1 },
      sig = this.#see(F),
      { S, B } = F
    if (F.goal === 'S' && !F.door.isConnected) F.goal = 'gone'
    const set = [],
      go = [],
      to = (el, p) => {
        for (const k in p) go.push([el.cell(k), p[k], k === 'opacity' ? { k: K * SWAP } : undefined])
      }
    if (P.laid && F.based !== (P.body.firstElementChild ?? P.body)) this.#base(F, set) // 换过最外层的（“加载中”换成内容），重看一遍
    // 头一次：摆在点下去那一刻的样子上。那一页自己正在动的，跟着它眼下的位置
    // 整页自己正浮着的那几像素（刚当成普通页走了几步，又改成往回收），并进窗和脸的起点，它自己当场归零，不然里面的内容算了两遍
    // 那一页还在走的，不是只抄眼下的位置：窗和脸先照它那条线接着走，改去处再叠上去，和半路改终点一样。只抄位置，速度就断了，那一下会顿住
    // 页和窗的位移通常能合成一条弹簧。浏览器已收到一次转向、但还没画到那里时，
    // 单靠当前速度推不出后几帧的位置。保留这段转向，窗、卡片和内容一起从它接过去。
    // place：它待的那块地方自己也正滑着的，一起算进去
    const drift = (page, place) => {
      const G = this.faces.get(page),
        d = { x: 0, y: 0, line: {} },
        sum = {},
        on = el => [
          [el, 'x'],
          [el, 'y']
        ],
        all = [
          [page.el, 'y'],
          ...(G?.flying ? on(G.slide) : []),
          ...(place ? s.flow.over(place).flatMap(([, el]) => on(el)) : [])
        ].filter(([el, k]) => el.cells.has(k))
      return E.batch(() => {
        // 同一刻读、同一刻写起：上面那一行要量排版，隔着一两毫秒，快慢就记偏了
        for (const [el, k] of all) {
          const c = el.cell(k),
            { b, w } = E.state(c),
            l = this.#line(c),
            o = (sum[k] ??= { from: 0, v: 0, to: 0, eps: c.eps })
          if (c.base.make && E.now() < c.base.t0 && !s.R.owes(c)) {
            o.turns ??= []
            o.turns.push([l, c.base])
          }
          o.from += b
          o.v += w
          o.to += last(l)
        }
        for (const k in sum) {
          const o = sum[k]
          d[k] = o.from
          if (o.turns) {
            const base = spring({ ...o, t0: E.now(), k: K })
            const shifted = (method, q) =>
              o.turns.reduce((x, [old, next]) => x + next[method](q) - old[method](q), base[method](q))
            d.line[k] = {
              at: q => shifted('at', q),
              vel: q => shifted('vel', q),
              rest: Math.max(base.rest, ...o.turns.flatMap(([a, b]) => [a.rest, b.rest])),
              period: 0
            }
            for (const b of F.frame) b.el.flat = true
            F.face.flat = F.slide.flat = true
          } else if (Math.abs(o.from - o.to) > o.eps || Math.abs(o.v) > o.eps * K)
            d.line[k] = spring({ ...o, t0: E.now(), k: K })
        }
        return d
      })
    }
    const t = E.now(),
      fresh = !F.placed
    let from = null
    if (fresh) {
      F.placed = true
      const small = !paged(F),
        { x, y, w, h } = F[F.live],
        L = F.bare ? { x: 0, y: 0 } : { x, y },
        k = F.squeeze,
        R = small
          ? { x: x + (w * (1 - k)) / 2, y: y + (h * (1 - k)) / 2, w: w * k, h: h * k }
          : { x: 0, y: 0, w: W, h: H },
        here = F.bare ? drift(P) : drift(small ? Q : P, F[F.live].place),
        d = (from = small || F.bare ? here : drift(P)),
        box = d => ({ ...edges({ ...R, x: R.x + d.x, y: R.y + d.y }), out: small ? 0 : 1 }) // 数先抄下来：S 和 B 每量一次就原地改
      const lay = (el, f, d = from) => {
        const p = f(d),
          far = f({ x: d.x + 1, y: d.y + 1 })
        for (const k in p) {
          const n = Math.round(far[k] - p[k]),
            l = d.line[k]
          set.push([el.cell(k), n && l ? ride(l, p[k] - n * d[k], n) : p[k]])
        }
      } // f：那一页偏了这么多的时候，这一层该在哪。里面几层是相对外面那层摆的，跟着偏 1 倍、-1 倍，或者不动
      if (P.el.cells.has('y')) set.push([P.el.cell('y'), 0])
      for (const b of F.frame) lay(b.el, d => b.at(box(d)))
      lay(F.face, d => ({ x: L.x + d.x, y: L.y + d.y }), here)
      set.push([F.face.cell('opacity'), F.bare ? 0 : 1])
      if (small && k !== 1) set.push([F.face.cell('scale'), k])
      F.end = { x: L.x + d.x, y: L.y + d.y }
    }
    // 两头都知道了：分块；整页的内容和脸连成一体，一起过来
    // 分得快的，点下去那一刻就分，头一格就对。分得慢的（机器慢、卡片大）不让点击等它：这一帧交出去以后再来一次（舞台的 go 里约好了）
    const u = F.live === (F.goal === 'S' ? 'S' : 'B') ? 0 : 1
    if (B?.ghost && S.ghost && sig !== F.sig && (!fresh || this.#quick(F)) && F.door.isConnected)
      this.#plan(F, set)
    const cut = F.blocks.size > 0,
      guess = !B && (s.recall(P, F.id) ?? (F.hint && P.body && !s.waits(P) ? null : F.hint))
    // 等待中的页面可能先排出占位内容，覆盖同类页的记录。这次飞行仍朝原先的落点走。
    F.hint = guess || null
    // 还没分好块的，里面的先不动，分好了一起走。先让脸整张跟着窗的左上角走，靠右的会往左冲一截再回来
    // 点开：窗照样先长，里面的等分块（下一帧）；整页还没来、又没有记着的位子的，等 HOLD 这么久。收回：窗也等这一帧，它先缩的话，靠右、靠下的会被它的边裁掉。这一帧里整页的内容已经在淡了，不是没反应
    const both = !!B?.ghost && !!S.ghost && F.door.isConnected,
      hold = (F.held =
        !cut &&
        F.goal !== 'gone' &&
        F.live !== F.goal &&
        (B ? fresh && both : !guess && !P.laid && (fresh || F.held) && t - F.since < HOLD * E.rate))
    // 记得落点时，整页和卡片从第一帧就共用起点。等页面到来才抄轨迹，可能抄到浏览器尚未确认的时刻。
    const seat = B || (fresh && guess)
    if (seat && !F.slid) {
      F.slid = true
      if (fresh)
        for (const k of ['x', 'y']) {
          const l = from.line[k],
            a = F[F.live][k] - seat[k]
          set.push([F.slide.cell(k), l?.rest > t ? ride(l, a) : F.end[k] - seat[k]])
        }
      else set.push(...this.#tie(F))
    }
    F.sig = fresh && !cut ? null : sig
    const L = F.goal === 'S' ? S : B,
      end =
        F.goal === 'S'
          ? { x: S.x, y: S.y }
          : B
            ? { x: B.x, y: B.y }
            : guess
              ? { x: guess.x, y: guess.y }
              : { x: 0, y: 0 },
      none =
        F.goal === 'B' &&
        !B &&
        P.laid &&
        !s.waits(P) &&
        (!guess || E.now() - Math.max(F.since, P.came ?? 0) > PATIENCE * E.rate)
    to(F.veil, { opacity: F.goal === 'gone' ? 0 : 1 })
    if (F.goal !== 'gone') {
      if (!hold || F.goal === 'B') for (const b of F.frame) to(b.el, b.at(F.goal === 'S' ? edges(S) : full))
      if (!hold) {
        to(F.face, { ...end, opacity: none ? 0 : 1, ...(F.face.cells.has('scale') ? { scale: 1 } : {}) })
        if (F.slid) to(F.slide, F.goal === 'S' && B ? { x: S.x - B.x, y: S.y - B.y } : { x: 0, y: 0 })
      }
      if (P.returning || (B && (!fresh || cut))) {
        for (const b of F.blocks.values()) to(b.el, b.at[u])
        go.push([F.u, u])
      }
    }
    if (!hold) F.end = end
    F.none = none
    F.aimed = { B: !!B, ...(L ?? end) }
    this.#hollow(F)
    this.#feed(set)
    this.#husk(F)
    this.pending = [...(this.pending ?? []), ...go]
  }
  #feed(set) {
    if (set.length)
      this.E.batch(() => {
        for (const [c, v] of set)
          typeof v === 'number' ? this.act.to(c, v, { from: v }) : this.act.feed(c, v, { change: 'now' })
      })
  }
  // 整页的内容和脸连成一体：脸走到哪，它就偏多少，照脸眼下的那条线抄
  #tie(F) {
    const t = this.E.now()
    return ['x', 'y'].map(k => {
      const l = this.#line(F.face.cell(k))
      return [F.slide.cell(k), l?.rest > t ? ride(l, -F.B[k]) : F.end[k] - F.B[k]]
    })
  }
  // 往回收的、淡掉的那一页不接点击，点到的是底下那一页。这一条会传给页里每一个节点，内容多的页要重算几十毫秒，所以等头两帧出去、块也分好了再换；收完藏起来以后变回去的那一次，留到闲下来再算（#strip 里的 stale）
  #hollow(F) {
    if (F.P.box.getAttribute('data-k-win') !== mood(F))
      this.s.after(() =>
        this.s.after(() => {
          if (F.flying && F.P.box) F.P.box.setAttribute('data-k-win', mood(F))
        })
      )
  }
  // 还没换，就有人点下来了：当场换。这一下算点在底下那一页上，等它抬起来，照原样转过去
  #miss(e) {
    this.missed = false
    for (const F of this.faces.values()) {
      if (
        !F.flying ||
        F.goal === 'B' ||
        !F.P.box.contains(e.target) ||
        F.P.box.getAttribute('data-k-win') === mood(F)
      )
        continue
      F.P.box.setAttribute('data-k-win', mood(F))
      // 返回后的第一帧，底下那页可能还藏着。这时重新命中只会点到空窗。
      if (F.goal === 'S' && F.Q === this.s.at) F.Q.sheet?.removeAttribute('data-k-off')
      this.missed ||= F.goal === 'gone' || !F.host.contains(e.target)
    }
    return this.missed
  }
  through(e) {
    if (!this.missed) return false
    this.missed = false
    e.stopImmediatePropagation()
    e.preventDefault()
    document.elementFromPoint(e.clientX, e.clientY)?.dispatchEvent(new MouseEvent('click', e))
    return true
  }
  // 这一格眼下走的那条线：任一刻在哪、几时停稳。改终点时整条换新的，旧的不动，所以抄走以后不会变。约好了还没转的不算；all：连它也要
  #line(c, all) {
    this.E.state(c)
    let l = c.base
    const t = this.E.now()
    while (!all && l.make) l = t < l.t0 ? l.prev : l.next
    return l
  }
  // 和舞台别的东西同一刻出发，但自己成一批：块一多就过了内核的条数（一批动画超过 48 条，只有带头的交给浏览器），会把别的东西挤到主线程上放
  go() {
    const l = this.pending
    this.pending = null
    if (l?.length) {
      // 整组走起来、上过屏了，从这一次起改去处和块一起晚三格转。一帧都没画出来的不算：这时改去处就是重新起步，当一层用的话，边上几层重写、中间那层不重写，差出半格
      const out = new Set(
        [...this.s.R.groups.values()]
          .filter(g => [...g.slots].some(s => s.steps.some(p => p.sure || p.seen)))
          .map(g => g.key)
      )
      for (const F of this.faces.values())
        for (const el of F.els?.values() ?? []) if (out.has('g:' + el.group)) el.flat = true
      this.E.batch(() => {
        for (const [c, v, o] of l) this.act.to(c, v, { k: (o?.k ?? K) * this.s.pace, law: this.s.law })
      })
    }
    if (this.cut) {
      const [t, n] = this.cut
      this.cost = (performance.now() - t) / n
      this.cut = null
    }
  }

  // ---- 分块 ----
  // 分块、造动画要花多久，照上一次的估：花了几毫秒，除以有几样东西。没分过的当慢的。eager：检查用，写死快还是慢
  #quick(F) {
    const count = F.box.getElementsByTagName('*').length
    return this.eager ?? (count < 128 && (this.cost ?? Infinity) * count < QUICK)
  }
  // 照两头替身的样子，把脸分成几块，每块写明两头各是什么样。at[0]：活的那份现在的排法；at[1]：另一头的
  // set：先摆好的
  #plan(F, set) {
    const { s, E } = this,
      shifts = [],
      size = (n, L) => {
        for (const [k, v] of [
          ['width', L.w],
          ['height', L.h]
        ])
          n.style.setProperty(k, v + 'px', 'important')
      },
      one = F.live === 'S',
      A = one ? F.S : F.B,
      Z = one ? F.B : F.S,
      old = F.blocks,
      next = (F.blocks = new Map()),
      group = 'face ' + F.n,
      card = F.own ? F.door : paper(F.door, F.S.ghost)
    let n = 0,
      shown = 0
    loose(F.host)
    if (!old.size) this.cut ??= [performance.now(), F.box.getElementsByTagName('*').length] // 分块加上造动画花了多久，记给下一次（#quick）
    // 半路上再分一次的：新添的块照同伴那条线走，走到几成就从几成接着。透明度换得快，另算
    const phase = ks => {
        for (const b of old.values())
          for (const k of ks) {
            const d = b.el.cells.has(k) ? b.at[1][k] - b.at[0][k] : 0
            if (Math.abs(d) > (k === 'x' || k === 'y' ? 4 : 0.05)) {
              return ride(this.#line(b.el.cell(k), true), -b.at[0][k] / d, 1 / d)
            }
          }
        return null
      },
      t = E.now(),
      step = phase(['x', 'y', 'scale']) ?? { at: () => 0, vel: () => 0, rest: -Infinity },
      fade = phase(['opacity']) ?? step,
      now = step.at(t)
    // 直接写在卡片里、没包标签的字，没有节点可动：装着它的整个盒子跟着它走，里面别的块各自减掉这一截
    const bare = L => {
        const l = [...L.ghost.childNodes].filter(n => n.nodeType === 3 && n.data.trim()).flatMap(n => ink(n, L.o))
        return l.length ? hull(l) : null
      },
      from = bare(A),
      to = from && bare(Z),
      lead = to && { x: to.x - from.x, y: to.y - from.y }
    // 另一头的拷贝：还合用就接着用，节点不换，正走着的不断
    if (!F.twin || !mirror(F.box, F.twin.firstElementChild)) {
      F.twin?.remove()
      F.twin = shell(Z.place, Z.w, Z.h, ((one ? F.P : F.Q).vars ??= s.vars(one ? F.P : F.Q)))
      loose(F.twin)
      F.twin.append(copy(F.box, 'data-k-twin'))
      if (!one) this.#tuck(F, F.twin.firstElementChild)
    } else size(F.twin, Z)
    size(F.host, A)
    const twin = F.twin.firstElementChild,
      lit = t => {
        shown++
        F.lit.add(t)
        t.style.setProperty('visibility', 'visible')
      }
    for (const t of F.lit ?? []) t.style.removeProperty('visibility')
    F.lit = new Set()
    // pose：不挪的时候，缩到几成，它的锚点画在哪
    let layer = F.tray
    // 裁着的框里，路上画的是拷贝：活的节点 → 拷贝里的那一个
    let swap = new Map(), windowEdges = null
    // 活的节点待在自己也在挪的父级里，终点要减去父级挪的这一截。图、底、裁切框单独画在托盘里，不跟父级走，不减
    let pull = lead
    const add = (key, node, inner, at, own, pose) => {
      if (own) node = swap.get(node) ?? node
      const was = old.get(key),
        same = was?.node === node
      old.delete(key)
      let b = same ? was : null
      if (b?.pose && pose) {
        const k = b.el.cells.has('scale') ? E.state(b.el.cell('scale')).b : 1,
          p = b.pose(k),
          q = pose(k),
          [x, y] = [p[0] - q[0], p[1] - q[1]]
        if (Math.hypot(x, y) > 0.3) shifts.push([b.el, x, y])
      }
      if (!b) {
        if (was) {
          was.el.release()
          was.skin?.off()
        }
        const k = own ? skin(node) : null
        b = { node, skin: k, el: this.#el(F, key, k ?? node, inner, { flat: true, group }) }
      }
      if (pull && own && F.box.contains(node) && 'x' in at[1])
        at = [at[0], { ...at[1], x: at[1].x - pull.x, y: at[1].y - pull.y }]
      for (const k in at[0])
        if (!b.el.cells.has(k)) {
          const l = k === 'opacity' ? fade : step,
            a = at[0][k],
            d = at[1][k] - a
          set.push([b.el.cell(k), d && l.rest > t ? ride(l, a, d) : a + d * l.at(t)])
        }
      b.at = at
      b.pose = pose
      if (b.skin && pose?.spin && b.spin !== pose.spin) b.skin.style.transformOrigin = b.spin = pose.spin
      next.set(key, b)
      return b
    }
    // 缩放绕着锚点本身：路上换了排版、盒子变宽了，锚点没挪，它就不动。使用者自己在节点上写了变形的，不改它的原点，照它的算
    const plain = css => ['transform', 'rotate', 'scale'].every(k => css[k] === 'none'),
      core = (css, p, from) => {
        if (plain(css)) return from
        const [x, y] = css.transformOrigin.split(' ').map(parseFloat)
        return [p.x + x, p.y + y]
      }
    const posed = (css, p, from) => {
        const O = core(css, p, from)
        return Object.assign(s => [O[0] + s * (from[0] - O[0]), O[1] + s * (from[1] - O[1])], {
          spin: O === from ? `${(from[0] - p.x).toFixed(2)}px ${(from[1] - p.y).toFixed(2)}px` : null
        })
      },
      pin = (css, p, s, from, to) => {
        const [x, y] = posed(css, p, from)(s)
        return { x: to[0] - x, y: to[1] - y }
      } // 要落在 to，得平移多少
    // 旧样子和新样子叠着走：锚点重合，大小按字号对齐
    const morph = (key, l, a, z, t, p, q, tight) => {
      const ca = getComputedStyle(a),
        cz = getComputedStyle(z),
        rtl = ca.direction === 'rtl',
        side = { center: 0.5, right: 1, start: +rtl, end: +!rtl }[ca.textAlign] ?? 0,
        text = a.textContent.trim() || 'value' in a,
        k = text ? num(cz, 'font-size') / num(ca, 'font-size') : Math.sqrt((q.w * q.h) / (p.w * p.h)) || 1
      const ra = tight ? hull(ink(a, A.o)) : p,
        rz = tight ? hull(ink(z, Z.o)) : q,
        mid = tight ? 0 : 0.5,
        pa = [ra.x + ra.w * side, ra.y + ra.h * mid],
        qa = [rz.x + rz.w * side, rz.y + rz.h * mid],
        oa = +ca.opacity,
        oz = +cz.opacity
      lit(t)
      add(
        key + ' a',
        l,
        null,
        [
          { x: 0, y: 0, scale: 1, opacity: oa },
          { ...pin(ca, p, k, pa, qa), scale: k, opacity: 0 }
        ],
        true,
        posed(ca, p, pa)
      )
      add(
        key + ' z',
        t,
        null,
        [
          { ...pin(cz, q, 1 / k, qa, pa), scale: 1 / k, opacity: 0 },
          { x: 0, y: 0, scale: 1, opacity: oz }
        ],
        true,
        posed(cz, q, qa)
      )
    }
    const image = (key, l, a, z, p, q) => {
      const ca = getComputedStyle(a),
        cz = getComputedStyle(z),
        video = l.tagName === 'VIDEO',
        w = video ? l.readyState > 1 && l.videoWidth : l.naturalWidth,
        h = video ? l.videoHeight : l.naturalHeight
      if (!video && !l.complete) {
        add(key + ' live', l, null, [{ opacity: 0 }, { opacity: 0 }], true)
        return true
      } // 还没下载完的先藏着，到了再分一次块，不然露出来的是没裁过的
      if (!w || !h || [ca, cz].some(c => SIDES.some(k => num(c, `border-${k}-width`) || num(c, `padding-${k}`))))
        return false
      const ia = drawn(p, ca, w, h),
        iz = drawn(q, cz, w, h)
      if (!ia || !iz) return false
      const va = meet(p, ia),
        vz = meet(q, iz),
        ra = rims(a, va, A.place, A.o),
        rz = rims(z, vz, Z.place, Z.o),
        own = radii(ca, p.w, p.h)
      if (stiff(a, z, A.o, Z.o) && ra.every((r, i) => close(r, rz[i]) && close(r, own[i]))) return false
      const was = old.get(key + ' 0')?.pane ?? null,
        shape = [...ra, ...rz].map(Math.round).join(),
        pic =
          was?.src === l.currentSrc && was.shape === shape
            ? was
            : pane(layer, l, iz.w, iz.h, [ra, rz], Math.max(ia.w, iz.w))
      pic.shape = shape
      if (was && was !== pic) was.bits[0].o.remove()
      layer.prepend(pic.bits[0].o)
      pic.round((pic.side = +(now > 0.5)))
      const ea = { ...edges(va), x: ia.x, y: ia.y, q: pic.q[0] },
        ez = { ...edges(vz), x: iz.x, y: iz.y, q: pic.q[1] }
      pic.bits.forEach((b, i) => {
        const zoom = i === pic.bits.length - 1 ? [{ scale: ia.w / pic.w }, { scale: iz.w / pic.w }] : [{}, {}]
        add(`${key} ${i}`, b.o, b.i, [
          { ...b.at(ea), ...zoom[0] },
          { ...b.at(ez), ...zoom[1] }
        ]).pane = pic
      })
      add(key + ' live', l, null, [{ opacity: 0 }, { opacity: 0 }], true)
      return true
    }
    const hush = (l, how) => {
      l = swap.get(l) ?? l
      let k = F.skins.get(l)
      if (!k) F.skins.set(l, (k = { ...skin(l), how: new Set(), firm: new Set() }))
      if (!k.how.has(how)) {
        k.how.add(how)
        Object.assign(k.style, HUSH[how])
      }
    }
    // 有底色、边框，里面还有东西的：底另画一层，跟着变大变小，里面的各走各的。卡片自己的那张底已经画在窗上了
    const under = (key, l, a, z, ca, cz, p, q) => {
      hush(l, 'bare')
      const on = [painted(ca) && a !== card, painted(cz) && z !== card]
      const sheet = (name, css, r, to, fade) => {
        const was = old.get(key + name),
          o = was?.node ?? div('data-k-peg'),
          i = was?.inner ?? div('data-k-bit')
        put(i, {
          left: '0',
          top: '0',
          width: r.w + 'px',
          height: r.h + 'px',
          'transform-origin': '0 0',
          ...take(css, PAINT)
        })
        if (!was) o.append(i)
        if (o.parentNode !== layer) layer.append(o)
        o.style.zIndex = n - 9999
        const ends = [r, to].map(t => ({ x: t.x, y: t.y, scaleX: t.w / r.w, scaleY: t.h / r.h }))
        add(
          key + name,
          o,
          i,
          (r === p ? ends : ends.reverse()).map((e, k) => ({ ...e, opacity: fade[k] }))
        ).inner = i
      }
      if (on[0]) sheet(' under a', ca, p, q, [1, on[1] ? 1 : 0])
      if (on[1]) sheet(' under z', cz, q, p, [0, 1]) // 两头都有底的，旧的一直垫着，新的盖上来：中间不透
    }
    // 旋转只做一次。原节点、另一头的文字和单独画的底在同一中心转，子节点在各自的局部坐标内移动。
    const turn = (key, l, a, z, t, p, q, ca, cz) => {
      if (!(a instanceof HTMLElement) || (l.tagName !== 'BUTTON' && ATOM.has(l.tagName)) || words(l)) return false
      if (ca.transform === 'none' && cz.transform === 'none' && ca.rotate === 'none' && cz.rotate === 'none')
        return false
      const start = angle(ca),
        end = angle(cz)
      if (start === null || end === null || (!start && !end)) return false
      const centers = [midPoint(p), midPoint(q)]
      const angles = [start, start + ((((end - start) % 360) + 540) % 360) - 180]
      // 只在两份量尺寸的替身上去掉旋转，取真正的宽高。外接矩形比一条倾斜的细线宽得多。
      const restoreA = unturn(a),
        restoreZ = unturn(z)
      const outside = layer,
        before = A.o,
        after = Z.o,
        pulled = pull
      try {
        const size = [rect(a, before), rect(z, after)]
        if (!size.every(r => r?.w && r.h)) return false
        const local = size.map(midPoint)
        const motion = anchor =>
          centers.map(({ x, y }, i) => ({ x: x - anchor.x, y: y - anchor.y, rotate: angles[i] }))
        const spin = (name, node, index) => {
          const b = add(key + name, node, null, motion(local[index]), true)
          if (!b.turned) {
            b.skin.style.transform = 'none'
            b.skin.style.transformOrigin = '50% 50%'
            b.turned = true
          }
        }
        spin(' turn', l, 0)
        const oldShown = shown
        const backing = old.get(key + ' axis')
        const o = backing?.node ?? div('data-k-peg'),
          i = backing?.inner ?? div('data-k-bit')
        if (!backing) {
          put(i, { left: '0', top: '0', width: '0', height: '0' })
          o.append(i)
        }
        if (o.parentNode !== outside) outside.append(o)
        o.style.zIndex = n - 9999
        const b = add(key + ' axis', o, i, motion({ x: 0, y: 0 }))
        b.inner = i
        layer = i
        pull = null
        A.o = { x: before.x + local[0].x, y: before.y + local[0].y }
        Z.o = { x: after.x + local[1].x, y: after.y + local[1].y }
        const [r, u] = size.map(({ w, h }) => ({ x: -w / 2, y: -h / 2, w, h }))
        if (painted(ca) || painted(cz)) under(key, l, a, z, ca, cz, r, u)
        const left = frees(l, ca),
          right = frees(t, cz)
        if (l.children.length && (left || right) && a !== card && z !== card)
          framed(key, l, a, z, t, r, u, ca, cz, left, right, true)
        else each(l, a, z, t)
        if (shown !== oldShown) spin(' twin turn', t, 1)
        return true
      } finally {
        layer = outside
        pull = pulled
        A.o = before
        Z.o = after
        restoreA()
        restoreZ()
      }
    }
    const visit = (l, a, z, t) => {
      const p = rect(a, A.o),
        q = rect(z, Z.o),
        key = 'b' + n++
      if (!p && !q) return
      if (!q) {
        const o = +getComputedStyle(a).opacity
        add(key + ' a', l, null, [{ opacity: o }, { opacity: 0 }], true)
        return
      }
      if (!p) {
        const o = +getComputedStyle(z).opacity
        lit(t)
        add(key + ' z', t, null, [{ opacity: 0 }, { opacity: o }], true)
        return
      } // 只在一头有的：跟着脸走，淡掉、淡进来
      if (l.tagName === 'IMG' && image(key, l, a, z, p, q)) return
      const rigid = (from, to) => {
        const d = { x: to.x - from.x, y: to.y - from.y }
        if (lead || old.has(key + ' a') || Math.hypot(d.x, d.y) > 0.05)
          add(key + ' a', l, null, [{ x: 0, y: 0 }, d], true, () => [from.x, from.y])
      }
      const ca = getComputedStyle(a),
        cz = getComputedStyle(z)
      // 自转由原节点上的动画继续管。连同里面的图案一起平移、等比缩放，保留兄弟节点间的遮挡顺序。
      const anim = F.animated.get(l)
      if ((anim?.has('transform') || anim?.has('rotate')) && p.w && p.h && close(q.w / p.w, q.h / p.h, 0.01)) {
        const from = midPoint(p),
          to = midPoint(q)
        add(
          key + ' spin',
          l,
          null,
          [
            { x: 0, y: 0, scale: 1 },
            { x: to.x - from.x, y: to.y - from.y, scale: q.w / p.w }
          ],
          true
        )
        return
      }
      if (turn(key, l, a, z, t, p, q, ca, cz)) return
      if (stiff(a, z, A.o, Z.o)) return rigid(p, q)
      const solid = painted(ca) || painted(cz)
      // 一段裸文字旁边的插图能独立移动。只拿文字定父级的位置，子级的终点减去这段位移。
      if (
        words(l) &&
        !solid &&
        l.children.length &&
        ca.fontSize === cz.fontSize &&
        ca.color === cz.color &&
        [...l.children].some(c => c.matches('svg,img') || c.querySelector('svg,img'))
      ) {
        const left = bare({ ghost: a, o: A.o }),
          right = bare({ ghost: z, o: Z.o })
        if (left && right && close(left.w, right.w) && close(left.h, right.h)) {
          const dx = right.x - left.x,
            dy = right.y - left.y,
            outer = pull
          add(
            key + ' caption',
            l,
            null,
            [
              { x: 0, y: 0 },
              { x: dx, y: dy }
            ],
            true,
            () => [left.x, left.y]
          )
          pull = { x: dx, y: dy }
          each(l, a, z, t)
          pull = outer
          return
        }
      }
      if (words(l) && !solid)
        return deep(a, z) && inked(a, z, A.o, Z.o)
          ? rigid(ink(a, A.o)[0], ink(z, Z.o)[0])
          : morph(key, l, a, z, t, p, q, true)
      const box = l.tagName === 'BUTTON' || !ATOM.has(l.tagName),
        holds = l.children.length && box && !words(l)
      if (holds) {
        const left = frees(l, ca),
          right = frees(t, cz)
        if (solid) under(key, l, a, z, ca, cz, p, q) // 框自己的底和边不归它自己裁
        if ((left || right) && a !== card && z !== card) return framed(key, l, a, z, t, p, q, ca, cz, left, right)
        if (ca.opacity !== cz.opacity)
          add(key + ' opacity', l, null, [{ opacity: +ca.opacity }, { opacity: +cz.opacity }], true)
        if (left) hush(l, 'free')
        if (right) t.style.setProperty('overflow', 'visible', 'important')
        each(l, a, z, t)
        return
      }
      {
        const k = q.w / p.w,
          ra = radii(ca, p.w, p.h),
          rz = radii(cz, q.w, q.h),
          even =
            scalableText(a, z) &&
            !('value' in l) &&
            close(q.h / p.h / k, 1, 0.01) &&
            ra.every((r, i) => close(r * k, rz[i], 0.75)) &&
            SIDES.every(m => close(num(ca, `border-${m}-width`) * k, num(cz, `border-${m}-width`), 0.75)) &&
            ['color', 'backgroundColor', 'backgroundImage', 'fill', 'stroke', 'strokeWidth', 'opacity'].every(
              m => ca[m] === cz[m]
            ) &&
            sameInk(a, z)
        // 有底色、换了长宽比的（纯色的封面、拉满宽的按钮）：底另画一层，跟着变宽变高，字单独走。整块拿去叠着换，路上是两块形状不一样的
        if (!even && solid && box && ![ca, cz].some(c => c.backgroundImage.includes('url('))) {
          under(key, l, a, z, ca, cz, p, q)
          if (!words(l)) return
          for (const [k, v] of [
            ['background', 'none'],
            ['border-color', 'transparent'],
            ['box-shadow', 'none']
          ])
            t.style.setProperty(k, v, 'important')
          return morph(key, l, a, z, t, p, q, true)
        }
        if (!even && l.tagName === 'VIDEO' && image(key, l, a, z, p, q)) return
        if (!even) return morph(key, l, a, z, t, p, q, false)
        // 缩放和平移各自取整，会在重合的边缘露出一条底色。两端都填满内框的纯色块多铺一个像素，由内框裁出四条边。
        const fill = windowEdges && p.w > 0 && p.h > 0 && !l.childNodes.length && !ATOM.has(l.tagName) &&
          [ca, cz].every(c => plain(c) && c.backgroundImage === 'none' && c.boxShadow === 'none' &&
            c.outlineStyle === 'none' && c.backgroundClip === 'border-box' && /^rgb\(/.test(c.backgroundColor) &&
            !SIDES.some(m => num(c, 'border-' + m + '-width'))) &&
          ![...ra, ...rz].some(Boolean) &&
          [p, q].every((r, j) => Object.entries(edges(r)).every(([e, v]) => close(v, windowEdges[j][e], 0.05)))
        const extra = fill ? 2 / Math.min(p.w, p.h) : 0
        const c = [p.x + p.w / 2, p.y + p.h / 2]
        add(
          key + ' a',
          l,
          null,
          [
            { x: 0, y: 0, scale: 1 + extra },
            { ...pin(ca, p, k, c, [q.x + q.w / 2, q.y + q.h / 2]), scale: k + extra }
          ],
          true,
          posed(ca, p, c)
        )
      }
    }
    // 两端都不溢出时，图片能自行裁圆角，直角框也不必额外裁切。
    // 其余内框用平移的盒子裁切。保留 React 管理的原节点，临时隐藏，在盒子里分别画起点和终点的拷贝。
    const home = [A.o, Z.o],
      nodes = r => [...r.querySelectorAll('*')]
    // 裁切层的平移会改变 fixed 的定位参照。每次分块时，两端各量一次，所有拷贝共用。
    const layouts = new Map()
    const placeCopy = (X, host, copies) => {
      if (!layouts.has(X)) {
        const all = nodes(X.ghost)
        layouts.set(X, anchors(X.place, X.ghost).map(([node, props]) => [all.indexOf(node), props]))
      }
      const fixed = layouts.get(X)
      containFixed(host, fixed)
      for (const [i, props] of fixed) Object.assign(copies[i].style, props)
    }
    const framed = (key, l, a, z, t, p, q, ca, cz, left, right, turned) => {
      const ea = rim(a, ca, p, A.o, left),
        ez = rim(z, cz, q, Z.o, right),
        inside = nodes(l),
        shots = inside.every(
          n =>
            /^(IMG|VIDEO|PICTURE|SOURCE)$/.test(n.tagName) ||
            (n.children.length && !words(n) && !painted(getComputedStyle(n)))
        )
      if (!ea.spill && !ez.spill && (shots || ![...ea.round, ...ez.round].some(r => r > 0.5))) {
        if (ca.opacity !== cz.opacity)
          add(key + ' opacity', l, null, [{ opacity: +ca.opacity }, { opacity: +cz.opacity }], true)
        if (left) hush(l, 'free')
        if (right) t.style.setProperty('overflow', 'visible', 'important')
        return each(l, a, z, t)
      }
      const shape = [...ea.round, ...ez.round].map(Math.round).join()
      let w = old.get(key + ' win 0')?.pane
      const lay = X => {
        const Y = X === F.S ? F.Q : F.P,
          n = shell(X.place, X.w, X.h, (Y.vars ??= s.vars(Y))),
          c = copy(X.ghost, 'data-k-twin'),
          to = nodes(c)
        for (const k of ['data-k-ghost', 'data-k-seen']) c.removeAttribute(k)
        nodes(X.ghost).forEach((g, i) => initialStyle.has(g) && initialStyle.set(to[i], initialStyle.get(g)))
        loose(n)
        n.append(c)
        return n
      }
      if (
        w?.shape !== shape ||
        !mirror(F.box, w.a.firstElementChild) ||
        !mirror(F.box, w.z.firstElementChild)
      ) {
        w?.bits[0].o.remove()
        w = frame(layer, [ea.round, ez.round])
        w.shape = shape
        w.room.append((w.a = lay(A)), (w.z = lay(Z)))
        for (const n of [w.a, w.z]) tune(F.box, n.firstElementChild)
      } else {
        size(w.a, A)
        size(w.z, Z)
      }
      const { o } = w.bits[0]
      if (o.parentNode !== layer) layer.append(o)
      o.style.zIndex = n - 9999
      const i = nodes(A.ghost).indexOf(a),
        pair = [w.a, w.z].map((c, k) => {
          for (const [x, d] of [
            ['left', home[k].x - [A, Z][k].o.x],
            ['top', home[k].y - [A, Z][k].o.y]
          ])
            c.style.setProperty(x, d + 'px', 'important')
          const copies = nodes(c.firstElementChild)
          placeCopy(k ? Z : A, c, copies)
          const n = copies[i]
          for (const [x, v] of [
            ['overflow', 'visible'],
            ['background', 'none'],
            ['border-color', 'transparent'],
            ['box-shadow', 'none'],
            ['opacity', '1'],
            ...(turned
              ? [
                  ['transform', 'none'],
                  ['rotate', 'none']
                ]
              : [])
          ])
            n.style.setProperty(x, v, 'important')
          return n
        })
      pair[0].style.setProperty('visibility', 'visible')
      add(key + ' live', l, null, [{ opacity: 0 }, { opacity: 0 }], true)
      const dim = [{ opacity: +ca.opacity }, { opacity: +cz.opacity }]
      w.bits.forEach((b, j) => {
        const end = j === w.bits.length - 1 && (dim[0].opacity < 1 || dim[1].opacity < 1) ? dim : [{}, {}]
        add(`${key} win ${j}`, b.o, b.i, [
          { ...b.at({ ...ea, q: w.q[0] }), ...end[0] },
          { ...b.at({ ...ez, q: w.q[1] }), ...end[1] }
        ]).pane = w
      })
      w.round((w.side = +(now > 0.5)))
      const outer = [layer, swap, shown, windowEdges],
        into = nodes(pair[0])
      layer = w.room
      windowEdges = [ea, ez]
      swap = new Map(swap)
      inside.forEach((c, j) => swap.set(c, into[j]))
      each(l, a, z, pair[1])
      if (shown === outer[2]) w.z.style.setProperty('display', 'none', 'important')
      else w.z.style.removeProperty('display')
      ;[layer, swap, shown, windowEdges] = outer
    }
    const each = (l, a, z, t) => {
      ;[...l.children].forEach((c, i) => visit(c, a.children[i], z.children[i], t.children[i]))
    }
    if (lead) {
      F.host.style.setProperty('translate', 'none')
      add('host', F.host, null, [{ x: 0, y: 0 }, lead])
    }
    each(F.box, A.ghost, Z.ghost, twin) // translate 原来带着 !important（shell），动画压不住，换掉
    for (const [el, x, y] of shifts) s.slide(el, x, y)
    for (const [n, k] of F.skins)
      for (const how of k.how)
        if (!k.firm.has(how) && LOUD[how](getComputedStyle(n))) {
          k.firm.add(how)
          n.setAttribute('data-k-' + how, '')
          settled(n)
        }
    for (const [k, b] of old) {
      b.el.release()
      b.skin?.off()
      if (b.pane && ![...next.values()].some(x => x.pane === b.pane)) b.pane.bits[0].o.remove()
      if (b.inner) b.node.remove()
      F.els.delete(k)
    }
    if (!shown) {
      F.twin.remove()
      F.twin = null
    } else if (!F.twin.isConnected) {
      placeCopy(Z, F.twin, nodes(twin))
      F.tray.append(F.twin)
      tune(F.box, twin)
    }
  }

  // ---- 隔一会儿看一眼 ----
  // 坐下要等三样都停稳：自己；整页自己；往回收的，还有要回的那一页（它自己的窗也还在开，里面的内容正滑着，这时坐进去就差那一截）
  tick(t) {
    let busy = false
    for (const [door, p] of this.presses)
      if (!door.isConnected || (!p.down && rested(p.el, t))) this.#unpress(door)
      else if (!p.down) busy = true
    const calm = X => rested(X.el, t) && !this.sways(X)
    for (const F of [...this.faces.values()]) {
      if (!F.flying) continue
      if (
        F.goal === 'S' &&
        F.placed &&
        t - F.near < LULL &&
        t - F.hunt > REACH * (calm(F.Q) && !this.s.flow.busy(F.S.place) ? 1 : 3)
      ) {
        this.#home(F)
        this.s.gone(F.P)
        continue
      } // 卡片自己一直在动，追不上的：到了时候就放进去。列表正被挤着滑、那一页自己还在走的，早晚会停，多等一会儿
      if (F.placed) this.#husk(F)
      const side = +(F.u.y(t) > 0.5)
      for (const b of F.blocks.values()) if (b.pane && b.pane.side !== side) b.pane.round((b.pane.side = side))
      if (
        !F.placed ||
        F.held ||
        ![...F.els.values()].every(el => rested(el, t)) ||
        (F.goal !== 'gone' && !rested(F.P.el, t)) ||
        (F.goal === 'S' && !calm(F.Q)) ||
        this.s.flow.busy(F.goal === 'S' ? F.S.place : F.B?.place)
      ) {
        busy = true
        continue
      }
      if (F.goal !== 'B') {
        this.#home(F)
        this.s.gone(F.P)
      } else if (F.B && F.door.isConnected) this.#sit(F)
      else if (F.B || F.none) {
        this.#home(F)
        this.s.cover(F.P)
      } else busy = true // 半路上卡片被删了的，落下换成替身
    }
    return busy
  }
  // 跟着滚：往回收的，整扇窗挂在卡片外面那几层上（back）；打开的，只有脸挂在位子外面那几层上，窗是整页的边，不动。换一处挂以前，已经挪了的并进各层自己的数里，画面不动
  #hitch(F) {
    const { P, Q, ride, goal } = F,
      back = goal === 'S',
      place = back ? F.door : F.B?.place,
      body = (back ? Q : P).body
    if (goal === 'gone' || (ride && ride.place === place && ride.back === back)) return
    this.#unhitch(F)
    if (place && body?.contains(place))
      F.ride = Object.assign(this.s.ride(back ? P.box : (F.outside ?? P.loft), place, body), { back })
  }
  #unhitch(F) {
    const { ride } = F
    if (!ride) return
    const { x, y } = ride.by
    ride.cut()
    F.ride = null
    this.#shift(F, x, y, ride.back)
  }
  #shift(F, dx, dy, all) {
    if (!F.placed || (!dx && !dy)) return
    const list = [[F.face, dx, dy]],
      at = d => ({ l: d.x, t: d.y, r: d.x, b: d.y })
    if (all) {
      for (const b of F.frame) {
        const p = b.at(at({ x: dx, y: dy })),
          q = b.at(at({ x: 0, y: 0 }))
        list.push([b.el, p.x - q.x, p.y - q.y])
      }
      if (F.slid) list.push([F.slide, dx, dy])
    }
    F.end = { x: F.end.x + dx, y: F.end.y + dy }
    if (F.aimed) {
      F.aimed.x += dx
      F.aimed.y += dy
    }
    this.E.batch(() => {
      for (const [el, x, y] of list) this.s.slide(el, x, y)
    })
  }
  // 页滚了：挂着的自己会跟，这里只补没挂上的
  sync() {
    for (const F of this.faces.values())
      if (F.flying && F.ride) {
        const [dx, dy] = F.ride.sync()
        this.#shift(F, dx, dy, F.ride.back)
      }
  }
}
