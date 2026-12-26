export const title = '五张挤在一起的行情价签，该谁让位', title_en = 'Five crowded price labels that must share the displacement', by = 'GPT-6.3 Astra', sourceFunctions = 1
export const awkward = '内核不管互相挤的一群谁让谁，整套分配写在一个规则函数里，五张各解一遍'
const names = ['1 途中，1200 毫秒', '2 途中，1800 毫秒', '3 挤成一堆', '4 途中分成两堆', '5 贴着上边', '6 展开到一半', '7 展开完', '8 每一帧都不重叠、不出边']
const EN = [
  'At 1200 ms, dots and labels both have centre y [270,325,380,435,490], tolerance 5 px each.',
  'At 1800 ms, dots at [312,340,368,396,424], labels at [288,328,368,408,448], tolerance 5 px each.',
  'At 2300 ms, dots at [340,350,360,370,380], labels at [280,320,360,400,440], tolerance 1 px each.',
  'At 3600 ms the labels have split into two groups: dots at [225,235,245,430,445], labels at [195,235,275,417.5,457.5], tolerance 5 px each.',
  'At 4700 ms, labels at [120,160,200,480,520], tolerance 1 px each; the top edge of A at 104, tolerance 1 px.',
  'At 5100 ms, the height of B is 48, tolerance 2 px; labels at [120,168,216,480,520], tolerance 3 px each.',
  'At 5500 ms, the height of B is 64; labels at [120,176,232,480,520], tolerance 1 px each.',
  'From 200 ms to 5600 ms, checked once on every painted frame: each of the four gaps between neighbouring labels is at least 7.5 px, no label has a top edge above 103.5 or a bottom edge below 696.5.']
export const given = Object.fromEntries(names.map((n, i) => [n, EN[i]]))
const see = s => { const r = l => l.map(n => { const b = n.getBoundingClientRect(); return [b.y + b.height / 2, b.y, b.bottom] }); return { d: r(s.dots), l: r(s.tags) } }
export default async ({ page, run, clock, watch, ok }) => {
  const c = await clock(), reads = Promise.all([1200, 1800, 2300, 3600, 4700, 5100, 5500].map(ms => c.read(ms, see)))
  const frames = (async () => { await c.at(200); return watch(5400, see) })()
  await run(zero => { for (const [ms, to] of [[200, [340, 350, 360, 370, 380]], [2600, [110, 120, 130, 490, 510]]]) setTimeout(() => s.quote(to), zero + ms - performance.now()) }, c.zero)
  await c.at(4800); await page.mouse.click(240, 56)
  const r = await reads, f = await frames, near = (got, want, tol) => got.every((g, i) => Math.abs(g[0] - want[i]) <= tol), show = x => ({ 圆点: x.d.map(v => +v[0].toFixed(1)), 价签: x.l.map(v => +v[0].toFixed(1)) }), tallB = x => x.l[1][2] - x.l[1][1]
  ok(names[0], near(r[0].d, [270, 325, 380, 435, 490], 5) && near(r[0].l, [270, 325, 380, 435, 490], 5), show(r[0]))
  ok(names[1], near(r[1].d, [312, 340, 368, 396, 424], 5) && near(r[1].l, [288, 328, 368, 408, 448], 5), show(r[1]))
  ok(names[2], near(r[2].d, [340, 350, 360, 370, 380], 1) && near(r[2].l, [280, 320, 360, 400, 440], 1), show(r[2]))
  ok(names[3], near(r[3].d, [225, 235, 245, 430, 445], 5) && near(r[3].l, [195, 235, 275, 417.5, 457.5], 5), show(r[3]))
  ok(names[4], near(r[4].l, [120, 160, 200, 480, 520], 1) && Math.abs(r[4].l[0][1] - 104) <= 1, show(r[4]))
  ok(names[5], Math.abs(tallB(r[5]) - 48) <= 2 && near(r[5].l, [120, 168, 216, 480, 520], 3), { ...show(r[5]), 高: tallB(r[5]) })
  ok(names[6], Math.abs(tallB(r[6]) - 64) <= 1 && near(r[6].l, [120, 176, 232, 480, 520], 1), { ...show(r[6]), 高: tallB(r[6]) })
  const gaps = f.map(x => Math.min(...[0, 1, 2, 3].map(i => x.l[i + 1][1] - x.l[i][2]))), top = Math.min(...f.flatMap(x => x.l.map(v => v[1]))), low = Math.max(...f.flatMap(x => x.l.map(v => v[2])))
  ok(names[7], Math.min(...gaps) >= 7.5 && top >= 103.5 && low <= 696.5, { 帧: f.length, 最小空: +Math.min(...gaps).toFixed(2), 最高: +top.toFixed(1), 最低: +low.toFixed(1) })
}
