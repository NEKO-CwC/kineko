// 外部出题：翻到一半的硬页相册，能点到哪张照片。值：turn 翻到几成。透视、正反面和谁挡住谁交给 CSS 的三维变换。
import { Engine } from '../../kernel/model.js'
import { Runner } from '../../kernel/run.js'

export default function album(root) {
  // ---- 页面 ----
  root.innerHTML = `<style>
    body { margin: 0 } #desk { position: fixed; left: 160px; top: 64px; width: 960px; height: 656px; background: #ddd; perspective: 960px; perspective-origin: 480px 336px }
    .page { position: absolute; left: 480px; top: 136px; width: 320px; height: 400px } .photo { position: absolute; top: 176px; width: 80px; height: 48px }
    #A { left: 160px; background: #fbb } #D { background: #bbf } #leaf { pointer-events: none } #B, #C { pointer-events: auto } #leaf { transform-origin: 0 50%; transform-style: preserve-3d; will-change: transform }
    #B, #C { position: absolute; inset: 0; backface-visibility: hidden } #B { background: #bfb } #C { background: #ffb; transform: rotateY(180deg) }
    #A .photo, #C .photo { left: 40px; background: #a44 } #B .photo, #D .photo { left: 200px; background: #44a }
    #rail { position: fixed; left: 280px; top: 748px; width: 720px; height: 8px; background: #999 } #thumb { position: absolute; left: -12px; top: -12px; width: 24px; height: 32px; background: #333; will-change: translate }
  </style><div id="desk"><div id="A" class="page"><div class="photo" id="pA"></div></div><div id="D" class="page"><div class="photo" id="pD"></div></div>
    <div id="leaf" class="page"><div id="B"><div class="photo" id="pB"></div></div><div id="C"><div class="photo" id="pC"></div></div></div></div>
  <div id="rail"><div id="thumb"></div></div>`
  const $ = id => root.querySelector('#' + id), picked = { A: 0, B: 0, C: 0, D: 0 }
  for (const k in picked) $('p' + k).addEventListener('click', () => picked[k]++)
  // ---- 动效 ----
  const E = new Engine(), R = new Runner(E), host = E.begin({ name: '相册' }), turn = E.value('turn', { domain: [0, 1], eps: 1e-4 })
  E.prop('fold', { eps: 0.01, write: (node, x) => { node.style.transform = `rotateY(${-x}deg)` } })
  const leaf = E.element('leaf', { group: 'album' }).attach($('leaf')), thumb = E.element('thumb', { group: 'album' }).attach($('thumb'))
  E.batch(() => {
    host.rule({ on: leaf.cell('fold'), op: 'add', inputs: [turn], fn: p => 180 * p })
    host.rule({ on: thumb.cell('x'), op: 'add', inputs: [turn], fn: p => 720 * p })
  })
  $('thumb').addEventListener('pointerdown', e => {
    const x0 = e.clientX - 720 * turn.y(E.now()), pull = e => host.feed(turn, (e.clientX - x0) / 720) //! 其他
    e.target.setPointerCapture(e.pointerId); pull(e)
    e.target.addEventListener('pointermove', pull); e.target.addEventListener('pointerup', () => e.target.removeEventListener('pointermove', pull), { once: true }) //! 其他
  })
  return { E, R, picked, turn }
}
