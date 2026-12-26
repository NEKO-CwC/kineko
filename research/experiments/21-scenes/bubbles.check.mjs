export const title = '互动气泡关系图：两两推开，连线牵引', title_en = 'A bubble graph whose nodes push one another apart and pull along elastic links', by = 'Gemini 4 Neon', verdict = 'none'
export const awkward = '缺两样：几个元素互为因果的约束，和逐帧累积的状态。能做到只能在内核外另写一套物理，每帧喂进来，那样活全是应用的'
const names = ['1 展开后二跳推开', '2 拖着穿过去，同时缩放', '3 松手时被连线拉过来', '4 停稳']
const EN = [
  'At 650 ms: b0 is 208 (3 px) wide and high; every one of the 21 pairs has centre distance >= r_i + r_j + 8 - 3 px; centre of b1 at x >= 794, of b5 at x >= 890, of b6 within x 346 to 392.',
  'At 1200 ms, pointer at (667.5,381.25): the displacement of b6 since 650 ms is within 24 px per axis of (+287.5,-18.75); all 21 distances >= r_i + r_j + 8 - 6 px; all boxes within [156,1124] x [76,724]; both ends of #edge-3-6 within 4 px of the centres of b3 and b6.',
  'At 1500 ms, on release: the centre of b3 has been pulled to x >= 560.',
  'At 2300 ms: b5 is 176 (3 px), b0 is 88 (3 px); all boxes within [158,1122] x [78,722]; all 21 distances >= r_i + r_j + 8 - 2 px; the ends of the 6 lines within 2 px of the centres; elementFromPoint at the centre of b5 hits b5. Between 2300 and 2400 ms every centre moves less than 2 px.']
export const given = Object.fromEntries(names.map((n, i) => [n, EN[i]]))
const see = s => { const b = s.el.map(e => { const r = e.node.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, r: r.width / 2 } }), l = document.querySelector('#edge-3-6'), g = k => +l.getAttribute(k); return { b, edge: [g('x1') + 160, g('y1') + 80, g('x2') + 160, g('y2') + 80], hit: document.elementFromPoint(b[5].x, b[5].y)?.id } }
export default async ({ page, run, clock, ok }) => {
  ok('照字面登记互相推开的规则，内核报绕圈', (await run(() => s.refused)).startsWith('绕圈了'), await run(() => s.refused))
  await page.mouse.move(640, 400); const c = await clock(), reads = Promise.all([650, 1200, 1500, 2300, 2400].map(ms => c.read(ms, see)))
  await run(zero => { setTimeout(() => { s.size(0, 44); s.size(5, 88) }, zero + 1050 - performance.now()) }, c.zero)
  await c.at(50); await page.mouse.click(640, 400); await c.at(680); await page.mouse.move(380, 400); await c.at(700); await page.mouse.down(); await c.slide(700, 1500, [380, 400], [840, 370]); await page.mouse.up()
  const r = await reads, gap = b => { let m = Infinity; for (let i = 0; i < 7; i++) for (let j = i + 1; j < 7; j++) m = Math.min(m, Math.hypot(b[i].x - b[j].x, b[i].y - b[j].y) - b[i].r - b[j].r - 8); return m }, near = (a, b, t) => Math.abs(a - b) <= t
  const inside = (b, [x0, x1], [y0, y1]) => b.every(p => p.x - p.r >= x0 && p.x + p.r <= x1 && p.y - p.r >= y0 && p.y + p.r <= y1), [a, d, e, f, g] = r.map(x => x.b), move = [d[6].x - a[6].x, d[6].y - a[6].y], say = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, +v.toFixed(1)]))
  ok(names[0], near(a[0].r * 2, 208, 3) && gap(a) >= -3 && a[1].x >= 794 && a[5].x >= 890 && a[6].x >= 346 && a[6].x <= 392, say({ b0宽: a[0].r * 2, 最近的一对还差: gap(a), b1: a[1].x, b5: a[5].x }))
  ok(names[1], near(move[0], 287.5, 24) && near(move[1], -18.75, 24) && gap(d) >= -6 && inside(d, [156, 1124], [76, 724]) && Math.hypot(r[1].edge[0] - d[3].x, r[1].edge[1] - d[3].y) <= 4 && Math.hypot(r[1].edge[2] - d[6].x, r[1].edge[3] - d[6].y) <= 4, say({ b6走了: move[0], 最近的一对还差: gap(d) }))
  ok(names[2], e[3].x >= 560, say({ b3: e[3].x }))
  ok(names[3], near(f[5].r * 2, 176, 3) && near(f[0].r * 2, 88, 3) && gap(f) >= -2 && inside(f, [158, 1122], [78, 722]) && r[3].hit === 'b5' && f.every((p, i) => Math.hypot(p.x - g[i].x, p.y - g[i].y) < 2), say({ 最近的一对还差: gap(f) }))
}
