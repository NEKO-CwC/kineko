export const title = '一个色相管全站', title_en = 'One hue for the whole site', by = 'authors', verdict = 'all'
export const awkward = '色相绕圈，内核按直线走，近路要应用自己算'
const see = s => { // 五样东西的颜色各换算回色相
  const hue = c => { const [r, g, b] = c.match(/[\d.]+/g).map(Number), M = Math.max(r, g, b), d = M - Math.min(r, g, b); return ((M === r ? (g - b) / d : M === g ? 2 + (b - r) / d : 4 + (r - g) / d) * 60 + 360) % 360 }
  const css = (q, p) => hue(getComputedStyle(document.querySelector(q))[p]); return { k: s.hue.y(performance.now()), h: [css('.bar', 'backgroundColor'), css('.link', 'color'), css('.card', 'borderTopColor'), css('.dot', 'fill'), (css('.other', 'backgroundColor') + 180) % 360] }
}
const gap = (a, b) => Math.abs((((a - b) % 360) + 540) % 360 - 180), spring = (from, to, s) => to + (from - to) * (1 + 0.014 * s) * Math.exp(-0.014 * s)
export default async ({ run, watch, sleep, ok, within }) => {
  await run(() => { window.other = 0; new MutationObserver(l => { for (const m of l) if (m.target !== s.site.node) window.other++ }).observe(document.body, { subtree: true, attributes: true, childList: true }) })
  const go = (h, ms = 800) => [run(h => { window.t0 = performance.now(); s.theme(h) }, h), watch(ms, see)]
  let [, w] = go(300); let rows = await w; const t0 = await run(() => window.t0)
  within('五样东西逐帧同一个色相，和单独算的弹簧对得上（度）', Math.max(...rows.filter(r => r.t > t0).flatMap(r => r.h.map(h => gap(h, spring(210, 300, r.t - t0))))), 1.5, '度')
  ;[, w] = go(20); rows = await w; ok('300 到 20 走近路，经过 340，不经过 160', rows.some(r => gap(r.h[0], 340) < 25) && rows.every(r => gap(r.h[0], 160) > 60) && gap(rows.at(-1).h[0], 20) < 1.5, rows.at(-1).h)
  await run(() => { s.theme(120) }); await sleep(90); const a = await run(see.toString() ? `(${see})(s)` : ''); await run(() => { s.open(200) }); const b = await run(`(${see})(s)`); within('改到一半对话框接手，当场不跳（度）', gap(a.k, b.k), 3, '度')
  await sleep(800); const c = await run(`(${see})(s)`); ok('对话框开着，用它的 200', gap(c.h[0], 200) < 1.5, c.h[0])
  await run(() => { s.theme(60) }); await sleep(700); const d = await run(`(${see})(s)`); ok('页面这时改成 60，抢不走', gap(d.h[0], 200) < 1.5, d.h[0])
  await run(() => { s.close() }); await sleep(900); const e = await run(`(${see})(s)`); ok('对话框关了，回到页面后来定的 60', gap(e.h[0], 60) < 1.5, e.h[0])
  ok('只写了一个节点，别的一个没碰', (await run(() => window.other)) === 0)
}
