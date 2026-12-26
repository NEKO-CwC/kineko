// 示意图的数：同一个版面，打开，走到一半反悔。用内核和协调算，不是量出来的。跑：node research/analysis/timeline.mjs
// 两种排法：现在这版（在动的马上掉头）；第一版（在动的也等波）
import fs from 'node:fs'
import { Engine } from '../kernel/model.js'
import { coordinate, moving, perform } from '../kernel/coordinate.js'
const view = { x: 0, y: 0, w: 1280, h: 800 }, D = [0, 60, 200, 350, 500, 640], BACK = 170, OUT = new URL('../paper/figures/', import.meta.url)
const items = D.map((d, i) => ({ id: 'e' + i, role: i ? 'secondary' : 'anchor', from: { x: i ? 300 + d : 280, y: 380, w: 40, h: 40 }, to: { x: i ? 300 + d : 280, y: 480, w: 40, h: 40 } }))
fs.mkdirSync(OUT, { recursive: true })
for (const [name, now] of [['turn-at-once', true], ['turn-by-wave', false]]) {
  let T = 0; const E = new Engine({ now: () => T }), els = items.map(i => E.element(i.id, { role: i.role })), a = E.begin({ name: 'open' })
  const change = to => { const plan = coordinate({ view, items: items.map((i, k) => ({ ...i, from: to ? i.from : i.to, to: to ? i.to : i.from, moving: now && moving([els[k].cell('y')], T) })) }); perform(E, a, plan, Object.fromEntries(els.map(e => [e.key, [[e.cell('y'), to]]]))); return plan.delay }
  const d1 = change(1); let d2; const rows = []
  for (T = 0; T <= 900; T += 5) { if (T === BACK) d2 = change(0); rows.push([T, ...els.map(e => e.cell('y').y(T).toFixed(4))]) }
  fs.writeFileSync(new URL(name + '.dat', OUT), ['t', ...els.map((_, i) => 'e' + i)].join(' ') + '\n' + rows.map(r => r.join(' ')).join('\n') + '\n'); console.log(name, d1, d2)
}
