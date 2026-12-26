// 给工具自己开的 Chrome 的每一页都挂上悬浮窗。走调试接口塞进去，网页自己的安全规则拦不住，也不用改网页
// 比自己加一行多两样：主线程忙多久由浏览器直接报（分脚本、样式、排版），还有监听器个数
import fs from 'node:fs'
import { HUD, save, watch } from './live.mjs'
import { gpuPid } from './system.mjs'

export async function dress(browser, { saved } = {}) {
  const src = fs.readFileSync(HUD, 'utf8'), gpu = await gpuPid(browser), pages = new Map(); let last = 0
  const add = async page => {
    if (!page || pages.has(page)) return; const c = await page.createCDPSession(); pages.set(page, { c, was: null }); page.once('close', () => pages.delete(page))
    await c.send('Performance.enable'); await page.evaluateOnNewDocument(src); await page.evaluate(src).catch(() => {}) // 已经开着的那一页也补上；重复挂会自己跳过
  }
  // 送数过去，顺便把“存下来”按出来的那一份带回来。网页能冒充，所以只收认得的，两秒最多一份
  const tell = async (x, m) => { const r = await x.c.send('Runtime.evaluate', { expression: `window.__hud?.feed(${JSON.stringify(m)})`, returnByValue: true }).catch(() => null), d = r?.result?.value; if (d?.类 === '悬浮窗' && Date.now() - last > 2000) { last = Date.now(); const name = save(d); saved?.(name) } }
  const stop = watch(m => { for (const x of pages.values()) tell(x, m) }, () => [gpu])
  const metrics = async x => {
    const r = await x.c.send('Performance.getMetrics').catch(() => null); if (!r) return; const m = Object.fromEntries(r.metrics.map(v => [v.name, v.value])), w = x.was; x.was = m; if (!w || m.Timestamp <= w.Timestamp) return
    const per = k => Math.max(0, (m[k] - w[k]) / (m.Timestamp - w.Timestamp) * 1000); await tell(x, { main: { busy: per('TaskDuration'), script: per('ScriptDuration'), style: per('RecalcStyleDuration'), layout: per('LayoutDuration'), listeners: m.JSEventListeners } })
  }
  const clock = setInterval(() => { for (const x of pages.values()) metrics(x) }, 1000)
  browser.on('targetcreated', async t => { if (t.type() === 'page') add(await t.page().catch(() => null)).catch(() => {}) }); for (const p of await browser.pages()) await add(p)
  return () => { stop(); clearInterval(clock) }
}
