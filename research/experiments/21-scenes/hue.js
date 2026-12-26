// 一个色相管全站。值：hue。页面和对话框都能改它，对话框优先；谁走了露出下面那个。
import { Engine } from '../../kernel/model.js'
import { Runner } from '../../kernel/run.js'

export default function oneHue(root) {
  // ---- 页面 ----
  root.innerHTML = `<style>
    body { margin: 0 } .site { padding: 40px; font: 20px sans-serif } .site > * { margin: 20px }
    .bar { height: 60px; background: hsl(var(--hue) 70% 50%) } .link { color: hsl(var(--hue) 70% 50%) }
    .card { width: 300px; height: 80px; border: 6px solid hsl(var(--hue) 70% 50%) } .dot { fill: hsl(var(--hue) 70% 50%) }
    .other { width: 200px; height: 40px; background: hsl(calc(var(--hue) + 180) 70% 50%) }
  </style><div class="site"><div class="bar"></div><a class="link">链接</a><div class="card"></div><svg width="60" height="60"><circle class="dot" cx="30" cy="30" r="30"/></svg><div class="other"></div></div>`
  // ---- 动效 ----
  const E = new Engine(), R = new Runner(E), site = E.element('site').attach(root.querySelector('.site'))
  E.prop('hue', { eps: 0.05, write: (node, x) => node.style.setProperty('--hue', x.toFixed(2)) })
  const hue = E.value('hue', { eps: 0.05 }), page = E.begin({ name: '全站' }); let dialog = null
  const near = h => { const x = hue.y(E.now()); return x + (((h - x) % 360) + 540) % 360 - 180 } //! 其他
  E.batch(() => {
    page.to(hue, 210, { from: 210 })
    page.rule({ on: site.cell('hue'), op: 'add', inputs: [hue], fn: h => h, change: 'now' })
  })
  return {
    E, R, hue, site,
    theme(h) { page.to(hue, near(h)) },
    open(h) { dialog = E.begin({ name: '对话框', prio: 1 }); dialog.to(hue, near(h)) },
    close() { dialog?.end(); dialog = null },
  }
}
