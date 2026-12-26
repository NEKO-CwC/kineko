export const title = '地图上的三档抽屉：抽屉和列表接力，甩手选档，半空接住', title_en = 'A map sheet with three stops that hands one drag over to its inner list', by = 'Gemini 4 Neon'
export const awkward = '半空接住要写 change: now，照默认的写法，两次读钟之间差了一格就会带着原来的速度再滑十几像素；松手速度、选哪一档、谁按着，都要应用自己算；手势不归内核管'
const names = ['1 不松手，抽屉到顶后接着滚列表', '2 反向先滚回列表，抽屉不动', '3 甩下去跨过一档，地图上的按钮点得到', '4 半空按住就停', '5 不带速度松手，落到最近的一档']
const EN = [
  'At 540 ms: top of #sheet 80 (4 px); scrollTop of #sheet-list 160 (8 px); computed opacity of #backdrop 0.4 (0.05); elementFromPoint(640,220) returns #sheet or a descendant, not #pin-top.',
  'At 790 ms: top of #sheet still 80 (4 px); scrollTop 0 (4 px).',
  'At 1720 ms: top of #sheet 660 (4 px), having skipped the stop at 380; backdrop opacity at most 0.02; elementFromPoint(640,220) hits #pin-top. At 1760 ms, after a click at 1740 ms, the click count of #pin-top is 1.',
  'Let y1 be the top of #sheet at 2000 ms and y2 at 2110 ms: 120 <= y1 <= 450 (caught in flight) and |y2 - y1| <= 3 px.',
  'At 2700 ms, with d the stop of {80,380,660} nearest to y2 (either neighbour allowed within 10 px of 230 or 520): top of #sheet is d (4 px) and scrollTop is exactly 0.']
export const given = Object.fromEntries(names.map((n, i) => [n, EN[i]]))
const see = s => ({ top: document.querySelector('#sheet').getBoundingClientRect().top, scroll: document.querySelector('#sheet-list').scrollTop, o: +getComputedStyle(document.querySelector('#backdrop')).opacity, hit: document.elementFromPoint(640, 220).closest('#sheet, #pin-top')?.id ?? '', pins: s.pins })
export default async ({ page, clock, ok }) => {
  await page.mouse.move(640, 500); const c = await clock(), reads = Promise.all([540, 790, 1720, 1760, 2000, 2110, 2700].map(ms => c.read(ms, see))), p = y => [640, y], m = page.mouse
  await c.at(0); await m.down(); await c.slide(0, 300, p(500), p(200)); await c.slide(300, 500, p(200), p(40)); await c.slide(560, 760, p(40), p(200)); await c.slide(800, 1040, p(200), p(410)); await c.slide(1040, 1120, p(410), p(520)); await m.up()
  await c.at(1740); await m.click(640, 220); await c.at(1765); await m.move(640, 720); await c.at(1800); await m.down(); await c.slide(1800, 1880, p(720), p(560)); await m.up()
  await c.at(1910); await m.move(640, 720); await c.at(1980); await m.down(); await c.at(2120); await m.up()
  const r = await reads, d = [80, 380, 660].filter(x => Math.abs(x - r[5].top) <= Math.min(...[80, 380, 660].map(x => Math.abs(x - r[5].top))) + 20)
  ok(names[0], Math.abs(r[0].top - 80) <= 4 && Math.abs(r[0].scroll - 160) <= 8 && Math.abs(r[0].o - 0.4) <= 0.05 && r[0].hit === 'sheet', r[0]); ok(names[1], Math.abs(r[1].top - 80) <= 4 && Math.abs(r[1].scroll) <= 4, r[1])
  ok(names[2], Math.abs(r[2].top - 660) <= 4 && r[2].o <= 0.02 && r[2].hit === 'pin-top' && r[3].pins === 1, [r[2], r[3].pins])
  ok(names[3], r[4].top >= 120 && r[4].top <= 450 && Math.abs(r[5].top - r[4].top) <= 3, [r[4].top, r[5].top]); ok(names[4], d.some(x => Math.abs(r[6].top - x) <= 4) && r[6].scroll === 0, [r[6].top, r[6].scroll])
}
