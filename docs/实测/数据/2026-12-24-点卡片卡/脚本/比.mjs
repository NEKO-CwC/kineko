// node 比.mjs 版本 [倍数]：停在几个位置上，一张画面分几遍、涂几屏；不限帧时画一张要多久
const v = process.argv[2], z = +(process.argv[3] ?? 1.5), { project } = await import(`./副本/${v}/装包.mjs`)
import { stage, HIS, sleep, cleanup } from './台子.mjs'
const NM = '<node_modules>', app = await project(NM, { app: '骨架/小应用.jsx', lib: '骨架/react.jsx' }), size = { ...HIS, z }, full = size.w * size.h * z * z
const { page, trace } = await stage(app.serve, size, { free: true }), p = await page('/songs'); await sleep(2200)
const count = async () => { const ev = await trace(['disabled-by-default-cc.debug', 'disabled-by-default-cc.debug.quads', 'disabled-by-default-viz.quads', 'cc.debug', 'viz.quads'], () => sleep(40)); let last; for (const e of ev) if (e.args?.snapshot?.frame?.render_passes?.length) last = e.args.snapshot; if (!last) return '没画'; const ps = last.frame.render_passes; let w = 0; for (const q of ps) for (const u of q.quad_list) { const r = u.visible_rect ?? u.rect ?? [0, 0, 0, 0]; w += r[2] * r[3] } return `${ps.length} 遍 涂 ${(w / full).toFixed(1)} 屏` }
const cost = async (ms = 350) => { const ev = await trace(['viz', 'blink.user_timing'], async () => { await p.run("performance.mark('kk-a')"); await sleep(ms); await p.run("performance.mark('kk-z')") }), a = ev.find(e => e.name === 'kk-a').ts, y = ev.find(e => e.name === 'kk-z').ts, n = new Set(ev.filter(e => e.name === 'Display::DrawAndSwap' && e.ph !== 'E' && e.ts > a && e.ts < y).map(e => e.ts)).size; return (y - a) / 1000 / n }
const med = async () => { const l = []; for (let i = 0; i < 3; i++) l.push(await cost()); return l.sort((a, b) => a - b)[1].toFixed(1) }
const out = [`停着 ${await count()} ${await med()} 毫秒`]
await p.run(`document.querySelector('[data-testid=south] .k-hit').click();0`)
await p.run(`new Promise(r=>setTimeout(()=>{clearTimeout(kineko.stage.top.win.timer);for(const a of kineko.stage.top.win.anims)a.updatePlaybackRate(.002);r()},60))`); await sleep(500)
for (const f of [.1, .3, .7]) { await p.run(`for(const a of kineko.stage.top.win.anims)a.currentTime=(a.effect.getTiming().duration-200)*${f};0`); await sleep(250); out.push(`${f * 100}% ${await count()} ${await med()} 毫秒`) }
console.log(`${v} @${z}：` + out.join(' ｜ ')); for (const c of cleanup) await c(); app.clean(); process.exit()
