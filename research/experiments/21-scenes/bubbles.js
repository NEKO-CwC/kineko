// 外部出题：互动气泡关系图。写不出：气泡两两互相推，甲的位置要读乙，乙的又要读甲，规则不许绕圈；让开的路还取决于前面每一帧推到了哪。
// 这里只写内核写得出的那部分：半径、连线两端跟着圆心、拖着走、不出边。没有替内核在外面另写一套物理。
import { Engine } from '../../kernel/model.js'
import { Runner } from '../../kernel/run.js'

const AT = [[640, 400], [744, 400], [640, 296], [536, 400], [640, 504], [848, 400], [432, 400]], EDGES = [[0, 1], [0, 2], [0, 3], [0, 4], [1, 5], [3, 6]]
export default function bubbles(root) {
  // ---- 页面 ----
  root.innerHTML = `<style>
    body { margin: 0; overflow: hidden } #stage { position: fixed; left: 160px; top: 80px; width: 960px; height: 640px; background: #eef } #edges { position: absolute; inset: 0; width: 960px; height: 640px; pointer-events: none }
    .b { position: absolute; left: -44px; top: -44px; width: 88px; height: 88px; border-radius: 50%; background: #58c; will-change: translate, scale }
  </style><div id="stage"><svg id="edges">${EDGES.map(([a, b]) => `<line id="edge-${a}-${b}" stroke="#666"/>`).join('')}</svg>${AT.map((_, i) => `<div class="b" id="b${i}"></div>`).join('')}</div>`
  const $ = id => root.querySelector('#' + id)
  // ---- 动效 ----
  const E = new Engine(), R = new Runner(E), host = E.begin({ name: '图' }), rule = (on, op, inputs, fn) => host.rule({ on, op, inputs, fn, change: 'now' })
  for (const k of ['x1', 'y1', 'x2', 'y2']) E.prop(k, { eps: 0.05, write: (node, x) => node.setAttribute(k, x) })
  const r = AT.map((_, i) => E.value('r' + i, { initial: 44, eps: 0.02 })), el = AT.map((_, i) => E.element('b' + i, { group: 'graph' }).attach($('b' + i)))
  E.batch(() => {
    el.forEach((e, i) => {
      rule(e.cell('scale'), 'mul', [r[i]], r => r / 44)
      host.to(e.cell('x'), AT[i][0] - 160, { from: AT[i][0] - 160 }); host.to(e.cell('y'), AT[i][1] - 80, { from: AT[i][1] - 80 })
      rule(e.cell('x'), 'clamp', [r[i]], r => [r, 960 - r]); rule(e.cell('y'), 'clamp', [r[i]], r => [r, 640 - r])
    })
    for (const [a, b] of EDGES) { const l = E.element(`edge${a}${b}`, { group: 'graph' }).attach($(`edge-${a}-${b}`)); for (const [k, from, axis] of [['x1', a, 'x'], ['y1', a, 'y'], ['x2', b, 'x'], ['y2', b, 'y']]) rule(l.cell(k), 'add', [el[from].cell(axis)], v => v) }
  })
  // 照题目的意思写互相推开：每个气泡离每个别的气泡至少 r + r + 8。第二条就绕圈了，整批不生效
  let refused = ''; const push = i => { for (let j = 0; j < 7; j++) if (j !== i) rule(el[i].cell('x'), 'add', [el[j].cell('x'), r[i], r[j]], (x, a, b) => a + b + 8 - Math.abs(AT[i][0] - 160 - x)) }
  try { E.batch(() => el.forEach((_, i) => push(i))) } catch (e) { refused = e.message }
  let grab = null; $('b0').addEventListener('click', () => size(0, 104)); const size = (i, to) => host.to(r[i], to)
  el.forEach((e, i) => e.node.addEventListener('pointerdown', p => { e.node.setPointerCapture(p.pointerId); grab = { i, x: p.clientX - e.cell('x').y(E.now()), y: p.clientY - e.cell('y').y(E.now()) } }))
  addEventListener('pointermove', p => { if (grab) E.batch(() => { host.feed(el[grab.i].cell('x'), p.clientX - grab.x); host.feed(el[grab.i].cell('y'), p.clientY - grab.y) }) }); addEventListener('pointerup', () => { grab = null })
  return { E, R, el, size, refused }
}
