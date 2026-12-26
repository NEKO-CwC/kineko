export const title = '往下滚，顶栏缩小', title_en = 'A header that shrinks on scroll', by = 'authors', verdict = 'all'
export const awkward = '滚动只能在主线程里每帧读一次，内核接不了浏览器自己的滚动时间轴'
const see = s => { const b = s.bar.node.getBoundingClientRect(), l = s.line.node.getBoundingClientRect(); return { y: s.E.value('scrolled').y(0), h: b.height, line: l.bottom, frames: s.R.frames } }
export default async ({ page, run, watch, asleep, sleep, ok, within }) => {
  await page.mouse.move(640, 500); const first = await asleep(400); ok('还没滚，循环睡着', first.asleep, first)
  const w = watch(1500, see); for (let i = 0; i < 8; i++) { await page.mouse.wheel({ deltaY: 30 }); await sleep(90) }
  const rows = await w, p = y => Math.min(1, y / 160)
  within('栏高逐帧 = 100 − 44 × 缩到几成（像素）', Math.max(...rows.map(r => Math.abs(r.h - 100 + 44 * p(r.y)))), 0.5, 'px')
  within('细线一直贴着栏底（像素）', Math.max(...rows.map(r => Math.abs(r.line - r.h))), 0.5, 'px')
  ok('滚的途中有缩到一半的时候', rows.some(r => r.h > 60 && r.h < 95), rows.length + ' 帧')
  const end = await run(() => ({ y: scrollY, h: s.bar.node.getBoundingClientRect().height })); ok('滚过 160 以后停在 56', end.y > 160 && Math.abs(end.h - 56) < 0.5, end)
  const rest = await asleep(700); ok('停手以后循环睡了', rest.asleep, rest)
  await page.mouse.wheel({ deltaY: -2000 }); await sleep(500); const top = await run(() => ({ y: scrollY, h: s.bar.node.getBoundingClientRect().height })); ok('滚回顶，自己醒来，栏高回到 100', top.y === 0 && Math.abs(top.h - 100) < 0.1, top)
}
