// 外部出题：实时折线图，换周期时点数不同也要变过去，变的途中光标还贴着线。
// 值：曲线在 23 个横坐标上的高度各一个（三种点数的拐点合起来正好这些），纵轴上界，涨跌，指针在哪。
import { Engine } from '../../kernel/model.js'
import { Runner } from '../../kernel/run.js'

const DATA = { '1d': [100, 124, 112, 138, 130, 144], '1w': [140, 128, 116, 104, 92, 80, 68, 76, 84, 72, 60, 52], '1m': [90, 110, 145, 130, 175, 160, 195, 210, 220] }
const L = 72, WIDE = 824, T = 24, TALL = 420, XS = [...new Set([5, 11, 8].flatMap(n => Array.from({ length: n + 1 }, (_, i) => +(i / n).toFixed(9))))].sort((a, b) => a - b)
const on = (ys, p, xs = ys.map((_, i) => i / (ys.length - 1))) => { // 折线在横向 p 处多高
  let i = 1; while (i < xs.length - 1 && xs[i] < p) i++ //! 其他
  return ys[i - 1] + (ys[i] - ys[i - 1]) * (p - xs[i - 1]) / (xs[i] - xs[i - 1]) //! 其他
}
export default function chart(root) {
  // ---- 页面 ----
  root.innerHTML = `<style>
    body { margin: 0; overflow: hidden } #chart-card { position: fixed; left: 160px; top: 120px; width: 960px; height: 560px; background: #fff }
    #toolbar button { position: absolute; top: 12px; width: 64px; height: 32px } #chart-svg { position: absolute; left: 20px; top: 64px; width: 920px; height: 480px }
    #tooltip { position: absolute; left: 20px; top: 80px; width: 140px; height: 56px; background: #234; color: #fff; pointer-events: none } #crosshair, #hover-dot, .y-tick, #tooltip { will-change: translate }
  </style><div id="chart-card"><div id="toolbar">${['1d', '1w', '1m'].map((k, i) => `<button id="btn-${k}" style="left:${28 + 76 * i}px">${k}</button>`).join('')}</div>
  <svg id="chart-svg" viewBox="0 0 920 480"><g id="y-axis"></g><path id="chart-area" fill="#1111"/><path id="chart-line" fill="none" stroke-width="2.5"/>
    <line id="crosshair" y1="24" y2="444" stroke="#666"/><circle id="hover-dot" r="5"/></svg><div id="tooltip"></div></div>`
  const $ = id => root.querySelector('#' + id), svg = n => document.createElementNS('http://www.w3.org/2000/svg', n)
  // ---- 动效 ----
  const E = new Engine(), R = new Runner(E), host = E.begin({ name: '图' }), part = (k, id = k) => E.element(k, { group: 'chart' }).attach($(id))
  const h = XS.map((_, i) => E.value('h' + i, { eps: 0.02 })), top = E.value('top', { initial: 160, eps: 0.02 }), down = E.value('down'), px = E.value('px')
  let now = [], n = 0 // 一次要写一整条线，内核一次只给一个数：规则把这些数留在这里，还一个每次都变的数，叫它来写
  const Y = (v, top) => T + TALL * (1 - v / top)
  E.prop('drawn', { eps: 0.5, write: () => { //! 其他
    const line = XS.map((x, i) => `${i ? 'L' : 'M'}${(L + WIDE * x).toFixed(2)} ${Y(now[i], now.at(-1)).toFixed(2)}`).join('') //! 其他
    $('chart-line').setAttribute('d', line); $('chart-area').setAttribute('d', line + `L${L + WIDE} ${T + TALL}L${L} ${T + TALL}Z`) //! 其他
  } })
  E.prop('tone', { eps: 1e-3, write: (node, x) => { node.style.stroke = `rgb(${[[22, 220], [163, 38], [74, 38]].map(([a, b]) => Math.round(a + (b - a) * x))})` } })
  const line = part('line', 'chart-line'), cross = part('cross', 'crosshair'), dot = part('dot', 'hover-dot'), tip = part('tip', 'tooltip')
  const rule = (cell, inputs, fn, op = 'add') => host.rule({ on: cell, op, inputs, fn, change: 'now' })
  E.batch(() => {
    rule(line.cell('drawn'), [...h, top], (...v) => { now = v; return ++n }) //! 其他
    rule(line.cell('tone'), [down], d => d); rule(cross.cell('x'), [px], x => x); rule(dot.cell('x'), [px], x => x)
    rule(dot.cell('y'), [px, top, ...h], (x, top, ...v) => Y(on(v, (x - L) / WIDE, XS), top))
    rule(tip.cell('x'), [px], x => x + 12 + 140 > L + WIDE ? x - 12 - 140 : x + 12)
    for (const e of [cross, dot, tip]) host.to(e.cell('opacity'), 0, { from: 0 })
  })
  const ticks = new Map()
  const tick = v => { // 一条刻度：第一次用到时才建，不用了只淡掉
    if (ticks.has(v)) return ticks.get(v) //! 其他
    const g = $('y-axis').appendChild(svg('g')); g.setAttribute('class', 'y-tick'); g.dataset.value = v; g.innerHTML = `<line x1="${L}" x2="${L + WIDE}" stroke="#ccc"/><text x="30">${v}</text>`
    const e = E.element('tick' + v, { group: 'chart' }).attach(g); ticks.set(v, e); rule(e.cell('y'), [top], top => Y(v, top)); host.to(e.cell('opacity'), 0, { from: 0 }); return e
  }
  const show = ys => E.batch(() => {
    const max = Math.ceil(Math.max(...ys) * 1.08 / 80) * 80, want = [0, 1, 2, 3, 4].map(i => max * i / 4)
    XS.forEach((x, i) => host.to(h[i], on(ys, x))); host.to(top, max); host.to(down, ys.at(-1) < ys[0] ? 1 : 0)
    want.forEach(tick); for (const [v, e] of ticks) host.to(e.cell('opacity'), want.includes(v) ? 1 : 0) //! 其他
  })
  let data = DATA['1d']; const pick = k => show(data = DATA[k])
  for (const [i, k] of ['1d', '1w', '1m'].entries()) { $('btn-' + k).addEventListener('click', () => pick(k)); addEventListener('keydown', e => { if (e.key === String(i + 1)) pick(k) }) }
  let hover = null
  addEventListener('pointermove', e => {
    const x = e.clientX - 180, y = e.clientY - 184, inside = x >= L && x <= L + WIDE && y >= T && y <= T + TALL
    if (inside && !hover) { hover = E.begin({ name: '指着' }); E.batch(() => { for (const e of [cross, dot, tip]) hover.to(e.cell('opacity'), 1) }) }
    if (!inside && hover) { hover.end('移开'); hover = null }
    if (inside) hover.feed(px, x, { change: 'now' })
  })
  show(data)
  return { E, R, push(v) { show(data = [...data.slice(1), v]) } }
}
