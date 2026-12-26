export const title = '实时折线图：点数不同也能变过去，途中光标贴着线', title_en = 'A live line chart that morphs between series of different lengths under a moving cursor', by = 'Gemini 4 Neon'
export const awkward = '自己加的属性一次只收一个数，整条线要绕一下才写得出；刻度的增减由应用管'
const names = ['1 一天换一周的途中', '2 途中打断换成一月，停稳', '3 新行情进来，光标同时右移', '4 停稳，提示框翻到左边']
const EN = [
  'At 180 ms: curveY, the rendered y of #chart-line at viewport x = 664, is within 318 to 420; the centre of #hover-dot is at x 664 (3 px) and within 4 px of curveY; the red channel of the computed stroke is within 45 to 200.',
  'At 820 ms: the .y-tick elements with opacity >= 0.95 are exactly 0, 60, 120, 180, 240, the old 40, 80, 160 removed or at opacity <= 0.05; the grid line of 120 at y 418 (4 px); #hover-dot at (664 (3 px), 322 (4 px)); stroke rgb(22,163,74) (8 per channel); the tooltip right of the crosshair.',
  'At 1080 ms: the rendered y at x = 664 is within 335 to 448; #hover-dot at x 831 (35 px) and within 4 px of the rendered curve at its own x.',
  'At 1520 ms: visible ticks exactly 0, 100, 200, 300, 400, the old 60, 120, 180, 240 gone; the tops of #chart-line and #chart-area at 260.5 (5 px), the bottom of #chart-area at 628 (3 px); #hover-dot at (1036 (3 px), 313.5 (5 px)); right edge of the tooltip <= 1120 and <= the left edge of the crosshair.']
export const given = Object.fromEntries(names.map((n, i) => [n, EN[i]]))
const see = s => {
  const q = id => document.querySelector(id).getBoundingClientRect(), path = document.querySelector('#chart-line'), len = path.getTotalLength(), box = document.querySelector('#chart-svg').getBoundingClientRect()
  const at = x => { let a = 0, b = len; for (let i = 0; i < 30; i++) { const m = (a + b) / 2; path.getPointAtLength(m).x + box.left < x ? a = m : b = m } return path.getPointAtLength(a).y + box.top }
  const d = q('#hover-dot'), x = d.x + d.width / 2, t = q('#tooltip'), c = q('#crosshair'), ticks = [...document.querySelectorAll('.y-tick')].map(g => [+g.dataset.value, +getComputedStyle(g).opacity, g.querySelector('line').getBoundingClientRect().y])
  return { curve: at(664), own: at(x), dot: [x, d.y + d.height / 2], rgb: getComputedStyle(path).stroke.match(/\d+/g).map(Number), ticks: ticks.filter(t => t[1] >= 0.95).map(t => t[0]).sort((a, b) => a - b), half: ticks.filter(t => t[1] > 0.05 && t[1] < 0.95).map(t => t[0]), y120: ticks.find(t => t[0] === 120)?.[2], tip: [t.left, t.right], cross: [c.left, c.right], line: q('#chart-line').top, area: [q('#chart-area').top, q('#chart-area').bottom] }
}
export default async ({ page, sleep, run, clock, ok }) => {
  await page.mouse.move(296, 148); await sleep(900); const c = await clock(), reads = Promise.all([180, 820, 1080, 1520].map(ms => c.read(ms, see)))
  await run(zero => { setTimeout(() => s.push(350), zero + 860 - performance.now()) }, c.zero)
  await c.at(0); await page.mouse.click(296, 148); await c.slide(20, 100, [296, 148], [664, 350]); await c.at(220); await page.keyboard.press('3'); await c.slide(900, 1300, [664, 350], [1036, 350])
  const r = await reads, near = (a, b, tol) => Math.abs(a - b) <= tol, same = (a, b) => JSON.stringify(a) === JSON.stringify(b), n = x => JSON.stringify(x, (k, v) => typeof v === 'number' ? +v.toFixed(2) : v)
  ok(names[0], r[0].curve >= 318 && r[0].curve <= 420 && near(r[0].dot[0], 664, 3) && near(r[0].dot[1], r[0].curve, 4) && r[0].rgb[0] >= 45 && r[0].rgb[0] <= 200, n(r[0]))
  ok(names[1], same(r[1].ticks, [0, 60, 120, 180, 240]) && !r[1].half.length && near(r[1].y120, 418, 4) && near(r[1].dot[0], 664, 3) && near(r[1].dot[1], 322, 4) && [22, 163, 74].every((v, i) => near(r[1].rgb[i], v, 8)) && r[1].tip[0] >= r[1].cross[1], n(r[1]))
  ok(names[2], r[2].curve >= 335 && r[2].curve <= 448 && near(r[2].dot[0], 831, 35) && near(r[2].dot[1], r[2].own, 4), n(r[2]))
  ok(names[3], same(r[3].ticks, [0, 100, 200, 300, 400]) && !r[3].half.length && near(r[3].line, 260.5, 5) && near(r[3].area[0], 260.5, 5) && near(r[3].area[1], 628, 3) && near(r[3].dot[0], 1036, 3) && near(r[3].dot[1], 313.5, 5) && r[3].tip[1] <= 1120 && r[3].tip[1] <= r[3].cross[0], n(r[3]))
}
