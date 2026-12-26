// 三种入口，停在路上几个位置，一张画面分几遍、涂几屏
import fs from 'node:fs'
import { project } from '<仓库>/docs/实测/装包.mjs'
import { stage, HIS, sleep, cleanup } from './台子.mjs'
const NM = '<node_modules>'
const app = await project(NM, { app: '骨架/小应用.jsx', lib: process.env.LIB ?? '骨架/react.jsx' }), full = 3840 * 1906.5
const { page, trace } = await stage(app.serve, HIS)
const count = async () => { const ev = await trace(['disabled-by-default-cc.debug', 'disabled-by-default-cc.debug.quads', 'disabled-by-default-viz.quads', 'cc.debug', 'viz.quads'], () => sleep(90)); let last; for (const e of ev) if (e.args?.snapshot?.frame?.render_passes?.length) last = e.args.snapshot; if (!last) return '没画'; const ps = last.frame.render_passes; let t = 0, w = 0; for (const q of ps) { t += q.output_rect[2] * q.output_rect[3]; for (const u of q.quad_list) { const r = u.visible_rect ?? u.rect ?? [0, 0, 0, 0]; w += r[2] * r[3] } } return `${ps.length} 遍，中间画布 ${(t / full).toFixed(1)} 屏，涂 ${(w / full).toFixed(1)} 屏` }
for (const [what, url, act] of [['卡片带路', '/songs', "document.querySelector('[data-testid=south] .k-hit').click()"], ['圆盘带路', '/menu', "document.querySelector('[data-testid=to-list] .k-hit, [data-testid=to-list]').click()"], ['没人带', '/menu', `document.querySelector('header a[href="/about"]').click()`]]) {
  const p = await page(url); await sleep(2200); console.log(what, '｜ 停着：', await count())
  await p.run(`kineko.pace.slow=60;${act};0`); await sleep(500)
  for (const f of [.05, .15, .3, .5, .8]) { await p.run(`for(const s of kineko.stage.scenes.values())for(const a of [...s.win.anims,...s.win.away]){const d=a.effect.getTiming().duration-200;a.pause();a.currentTime=d*${f}}0`); await sleep(200); console.log(`   走了 ${f * 100}% 的时间：`, await count()) }
  await p.close()
}
for (const c of cleanup) await c(); app.clean(); process.exit()
