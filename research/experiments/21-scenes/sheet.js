// 外部出题：地图上的三档抽屉，一次手势里抽屉和列表接力。
// 值：pull，抽屉顶边想在哪。80 以上是抽屉在走，80 以下那一截换成列表滚了多少，所以接力不用记状态。
import { Engine } from '../../kernel/model.js'
import { Runner } from '../../kernel/run.js'

const STOPS = [80, 380, 660]
export default function sheet(root) {
  // ---- 页面 ----
  root.innerHTML = `<style>
    body { margin: 0; overflow: hidden } #map, #backdrop { position: fixed; inset: 0 } #map { background: #cdc } #backdrop { background: #000; opacity: 0; will-change: opacity }
    #pin-top { position: absolute; left: 622px; top: 202px; width: 36px; height: 36px } #sheet { position: fixed; left: 320px; top: 0; width: 640px; height: 720px; background: #fff; will-change: translate }
    #sheet-header { height: 56px; background: #eee } #sheet-list { height: 664px; overflow-y: auto } .item { height: 80px; box-sizing: border-box; border-bottom: 1px solid #ccc }
  </style><div id="map"><button id="pin-top"></button></div><div id="backdrop"></div>
  <div id="sheet"><div id="sheet-header"></div><div id="sheet-list">${'<div class="item"></div>'.repeat(24)}</div></div>`
  const $ = id => root.querySelector('#' + id); let pins = 0; $('pin-top').addEventListener('click', () => pins++)
  // ---- 动效 ----
  const E = new Engine(), R = new Runner(E), host = E.begin({ name: '抽屉' }), pull = E.value('pull', { initial: 380, eps: 0.02 })
  E.prop('scrolled', { eps: 0.2, write: (node, x) => { node.scrollTop = x } })
  E.prop('blocks', { eps: 0.5, write: (node, x) => { node.style.pointerEvents = x > 0.5 ? 'auto' : 'none' } })
  const [box, list, shade] = [['sheet', 'sheet'], ['list', 'sheet-list'], ['shade', 'backdrop']].map(([k, id]) => E.element(k, { group: 'sheet' }).attach($(id)))
  const y = box.cell('y'), rule = (on, op, inputs, fn) => host.rule({ on, op, inputs, fn, change: 'now' })
  E.batch(() => {
    rule(y, 'add', [pull], p => p); rule(y, 'clamp', [], () => [80, 660])
    rule(list.cell('scrolled'), 'add', [pull], p => 80 - p); rule(list.cell('scrolled'), 'clamp', [], () => [0, 24 * 80 - 664])
    rule(shade.cell('opacity'), 'mul', [y], y => 0.4 * (380 - y) / 300)
    rule(shade.cell('blocks'), 'add', [y], y => y < 230 ? 1 : 0)
  })
  let grab = null, trace = []
  $('sheet').addEventListener('pointerdown', e => {
    e.currentTarget.setPointerCapture(e.pointerId); grab = e.clientY - pull.y(E.now()); trace = [] //! 其他
    host.feed(pull, e.clientY - grab, { change: 'now' }) // 当场停住：不写 now，偶尔会带着原来的速度再滑一截
  })
  $('sheet').addEventListener('pointermove', e => {
    if (grab === null) return //! 其他
    host.feed(pull, e.clientY - grab); trace.push([e.timeStamp, e.clientY]) //! 其他
  })
  $('sheet').addEventListener('pointerup', e => {
    if (grab === null) return //! 其他
    grab = null; const near = trace.filter(p => e.timeStamp - p[0] < 70), a = near[0], b = near.at(-1), here = pull.y(E.now()) //! 其他
    const v = near.length > 1 ? (b[1] - a[1]) / (b[0] - a[0]) : 0 //! 其他
    if (here < 80 && Math.abs(v) < 0.6) return //! 其他
    const i = STOPS.reduce((m, s, i) => Math.abs(s - here) < Math.abs(STOPS[m] - here) ? i : m, 0) //! 其他
    host.to(pull, STOPS[Math.abs(v) < 0.6 ? i : Math.min(2, Math.max(0, i + Math.sign(v)))], { v }) //! 其他
  })
  return { E, R, get pins() { return pins } }
}
