// 点卡片展开成整页。open 的精度要写细：它被放大成八百多像素的位移，默认的千分之一停下来会差半个多像素。
// 值：每张卡片各一个 open，展开到几成。过半才能点，键盘也算；中途可以返回、可以马上开另一张。
import { Engine } from '../../kernel/model.js'
import { Runner } from '../../kernel/run.js'

const W = 1280, H = 800
export default function cardPage(root, load = () => new Promise(() => {})) {
  // ---- 页面 ----
  root.innerHTML = `<style>
    body { margin: 0; overflow: hidden } .card, .win, .in { position: fixed; transform-origin: 0 0 } .card { width: 240px; height: 150px; background: #fff; border: 0 }
    body { background: #9ab } .win { left: 0; top: 0; width: ${W}px; height: ${H}px; background: #fff; overflow: hidden; will-change: translate, scale }
    .in { inset: 0; will-change: scale } .in b { position: absolute; left: 60px; top: 60px; font: 60px/60px sans-serif } .in button { position: absolute; left: 60px; top: 200px; width: 200px; height: 60px }
  </style>${[0, 1, 2].map(i => `<button class="card" style="left:${120 + i * 380}px;top:${480 - i * 120}px">卡片 ${i}</button>`).join('')}
  ${[0, 1, 2].map(i => `<div class="win"><div class="in"><b>第 ${i} 页</b><button>按钮 ${i}</button><p></p></div></div>`).join('')}`
  const cards = [...root.querySelectorAll('.card')], wins = [...root.querySelectorAll('.win')]
  // ---- 动效 ----
  const E = new Engine(), R = new Runner(E), host = E.begin({ name: '全局' }); let now = null
  E.prop('usable', { eps: 0.5, write: (node, x) => { node.inert = x < 0.5 } }).prop('shown', { eps: 0.5, write: (node, x) => { node.style.visibility = x < 0.5 ? 'hidden' : 'visible' } })
  const pages = cards.map((card, i) => {
    const open = E.value('open' + i, { eps: 1e-5 }), win = E.element('win' + i, { group: 'win' + i }).attach(wins[i]), inner = E.element('in' + i, { group: 'win' + i }).attach(wins[i].firstChild)
    const r = card.getBoundingClientRect(), link = (el, name, op, fn, inputs = [open]) => host.rule({ on: el.cell(name), op, inputs, fn, change: 'now' })
    E.batch(() => {
      link(win, 'x', 'add', o => r.x * (1 - o)); link(win, 'y', 'add', o => r.y * (1 - o))
      link(win, 'scaleX', 'mul', o => (r.width / W) * (1 - o) + o); link(win, 'scaleY', 'mul', o => (r.height / H) * (1 - o) + o)
      link(inner, 'scaleY', 'mul', (a, b) => a / b, [win.cell('scaleX'), win.cell('scaleY')]) // 外面压扁多少，里面撑回来多少
      link(win, 'usable', 'add', o => o > 0.5 ? 1 : 0); link(win, 'shown', 'add', o => o > 0.002 ? 1 : 0)
    })
    return { open, win, inner, card }
  })
  const back = () => { if (now) { now.end('返回'); now.card.focus(); now = null } }
  const go = i => {
    back(); const a = now = E.begin({ name: '第 ' + i + ' 页开着' }); a.card = cards[i]
    wins[i].style.zIndex = E.gen //! 冲突
    a.to(pages[i].open, 1); load(i).then(a.late(text => { wins[i].querySelector('p').textContent = text }, '内容'))
  }
  cards.forEach((c, i) => c.addEventListener('click', () => go(i))); addEventListener('keydown', e => { if (e.key === 'Escape') back() })
  return { E, R, pages, go, back, set load(f) { load = f } }
}
