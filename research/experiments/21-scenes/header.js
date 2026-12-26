// 往下滚，顶栏缩小。值：scrolled 滚了多少，small 缩到几成。
import { Engine } from '../../kernel/model.js'
import { Runner } from '../../kernel/run.js'

export default function header(root) {
  // ---- 页面 ----
  root.innerHTML = `<style>
    body { margin: 0; height: 5000px; background: linear-gradient(#fff, #9bd) } header, header * { position: fixed; transform-origin: 0 0; will-change: translate, scale }
    .bar { left: 0; top: 0; width: 100%; height: 100px; background: #234 } .name { left: 40px; top: 30px; font: 40px/40px sans-serif; color: #fff }
    .nav { left: 900px; top: 38px; font: 20px/24px sans-serif; color: #fff } .line { left: 0; top: 98px; width: 100%; height: 2px; background: #000 }
  </style><header><div class="bar"></div><div class="name">站名</div><div class="nav">导航 导航 导航</div><div class="line"></div></header>`
  // ---- 动效 ----
  const E = new Engine(), R = new Runner(E), host = E.begin({ name: '全局' })
  const [bar, name, nav, line] = ['bar', 'name', 'nav', 'line'].map(k => E.element(k, { group: 'header' }).attach(root.querySelector('.' + k)))
  const scrolled = E.value('scrolled'), small = E.value('small', { domain: [0, 1] })
  const link = (cell, op, fn) => host.rule({ on: cell, op, inputs: [small], fn })
  E.batch(() => {
    host.feed(scrolled, { read: () => scrollY, wake: cb => { addEventListener('scroll', cb); return () => removeEventListener('scroll', cb) } })
    host.rule({ on: small, op: 'add', inputs: [scrolled], fn: y => y / 160 })
    link(bar.cell('scaleY'), 'mul', p => 1 - 0.44 * p)
    link(name.cell('scale'), 'mul', p => 1 - 0.4 * p)
    link(name.cell('y'), 'add', p => -14 * p)
    link(nav.cell('y'), 'add', p => -22 * p)
    link(line.cell('y'), 'add', p => -44 * p)
    link(line.cell('opacity'), 'mul', p => p)
  })
  return { E, R, bar, line }
}
