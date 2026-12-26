// 三种入口各走一趟去和回，数中间画布重做几张、多少兆。尺寸从每一遍的大小按 64 一档算
const v = process.argv[2], { project } = await import(`./副本/${v}/装包.mjs`)
import { stage, HIS, sleep, cleanup } from './台子.mjs'
const NM = '<node_modules>', app = await project(NM, { app: '骨架/小应用.jsx', lib: '骨架/react.jsx' }), free = !!process.env.FREE
const { page, trace } = await stage(app.serve, HIS, { free }), cats = ['viz', 'blink.user_timing']
const run = async (p, act) => { const ev = await trace(cats, async () => { await p.run(`performance.mark('kk-go');${act};0`); await sleep(1000) }), t0 = ev.filter(e => e.name === 'kk-go').at(-1).ts; const inn = e => e.ts > t0 && e.ts < t0 + 900e3; return `重做 ${String(ev.filter(e => inn(e) && e.name === 'SkiaOutputSurfaceImpl::DestroySharedImage').length).padStart(3)} 张（${new Set(ev.filter(e => inn(e) && e.name === 'Display::DrawAndSwap' && e.ph !== 'E').map(e => e.ts)).size} 张画面）` }
const out = []
for (const [what, url, go] of [['卡片', '/songs', "document.querySelector('[data-testid=south] .k-hit').click()"], ['圆盘', '/menu', "(document.querySelector('[data-testid=to-list] .k-hit')??document.querySelector('[data-testid=to-list]')).click()"], ['没人带', '/menu', `document.querySelector('header a[href="/about"]').click()`]]) { const p = await page(url); await sleep(2000); const a = await run(p, go); await sleep(700); const b = await run(p, 'history.back()'); out.push(`${what} 去 ${a} 回 ${b}`); await p.close() }
console.log(`${v}${free ? '，不限帧' : ''}\n   ` + out.join('\n   ')); for (const c of cleanup) await c(); app.clean(); process.exit()
