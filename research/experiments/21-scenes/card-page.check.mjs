export const title = '点卡片展开成整页', title_en = 'A card that opens into a page', by = 'authors', verdict = 'all'
export const awkward = '值的精度要按它被放大多少倍来定，默认的千分之一带八百像素的位移，停稳后差 0.7 像素；停稳了没有通知，只好用一条“大于 0 才看得见”的规则收尾；叠放次序要应用自己写'
const see = i => `s => { const p = s.pages[${i}], r = p.win.node.getBoundingClientRect(), b = p.win.node.querySelector('b').getBoundingClientRect(), btn = p.win.node.querySelector('button'), q = btn.getBoundingClientRect()
  const hit = document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2) === btn; const had = document.activeElement; btn.focus(); const focus = document.activeElement === btn; if (focus) had?.focus?.()
  return { x: r.x, y: r.y, w: r.width, h: r.height, o: p.open.y(performance.now()), ratio: b.width / b.height, hit, focus } }`
const spring = s => 1 - (1 + 0.014 * s) * Math.exp(-0.014 * s)
export default async ({ page, run, watch, jump, asleep, sleep, ok, within, still }) => {
  const nat = await run(() => { const b = document.querySelector('.win b'); return b.offsetWidth / b.offsetHeight })
  let w = watch(900, see(0)); await sleep(60); await page.mouse.click(240, 540); const rows = await w, t0 = await run(() => s.pages[0].open.base.t0), on = rows.filter(r => r.t > t0)
  const lerp = (a, b, o) => a * (1 - o) + b * o
  within('窗口的位置和大小逐帧等于卡片和整页之间的那一处（像素）', Math.max(...on.map(r => { const o = spring(r.t - t0); return Math.max(Math.abs(r.x - lerp(120, 0, o)), Math.abs(r.y - lerp(480, 0, o)), Math.abs(r.w - lerp(240, 1280, o)), Math.abs(r.h - lerp(150, 800, o))) })), 1, 'px')
  within('里面的字没有被拉扁：宽高比差多少', Math.max(...on.map(r => Math.abs(r.ratio / nat - 1))), 0.02)
  const early = on.filter(r => spring(r.t - t0) < 0.45), lateRows = on.filter(r => spring(r.t - t0) > 0.55)
  ok('不到一半，点不到也聚焦不到；过半，都行', early.length > 1 && early.every(r => !r.hit && !r.focus) && lateRows.every(r => r.hit && r.focus), { 不到一半: early.length + ' 帧', 过半: lateRows.length + ' 帧' })
  const tabs = async () => { await run(() => { document.activeElement?.blur() }); const got = []; for (let i = 0; i < 5; i++) { await page.keyboard.press('Tab'); got.push(await run(() => document.activeElement.textContent.slice(0, 4))) } return got }
  const inOpen = await tabs(); ok('整页开着，真按 Tab 走得到里面的按钮，走不到别的页里的', inOpen.includes('按钮 0') && !inOpen.includes('按钮 1') && !inOpen.includes('按钮 2'), inOpen)
  await page.keyboard.press('Escape'); await sleep(900); const shut = await run(`(${see(0)})(s)`), vis = await run(() => getComputedStyle(s.pages[0].win.node).visibility)
  ok('返回以后收成卡片大小，藏起来，聚焦不到，焦点回到卡片', Math.abs(shut.w - 240) < 1 && vis === 'hidden' && !shut.focus && await run(() => document.activeElement === s.pages[0].card), { w: shut.w, vis })
  const inShut = await tabs(); ok('都关着时，真按 Tab 只走得到卡片', inShut.every(t => !t.startsWith('按钮')), inShut)
  await run(() => { s.load = i => new Promise(r => setTimeout(() => r('内容 ' + i), 400)); s.go(1) }); await sleep(100); still('展开一半返回，当场不跳', await jump(s => s.back()))
  await run(() => { s.go(2) }); await watch(900, see(2)); const t = await run(() => [1, 2].map(i => s.pages[i].win.node.querySelector('p').textContent)), log = await run(() => s.E.log.filter(x => x.dropped).map(x => x.dropped))
  ok('第一页迟到的内容不生效，第二页的生效', t[0] === '' && t[1] === '内容 2' && log.length === 1, { t, log })
  const rest = await asleep(500); ok('停稳以后循环睡了', rest.asleep, rest)
}
