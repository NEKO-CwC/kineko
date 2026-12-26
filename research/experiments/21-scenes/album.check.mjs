export const title = '翻到一半的硬页相册，能点到哪张照片', title_en = 'A rigid album page held half turned, and which photo a click reaches', by = 'GPT-6.3 Astra'
export const awkward = '内核没有三维的转，靠自己加一个属性写 rotateY；这一样只能进循环'
const names = ['1 停在 30 度', '2 停在 60 度', '3 60 度时各点最上面是谁', '4 正面点了三下', '5 经过 90 度', '6 停在 120 度', '7 120 度时各点最上面是谁', '8 背面点了三下', '9 翻到底']
const EN = [
  'At 700 ms the leaf rests at 30 degrees. The bounding box of B: left 640, right 972.6, top 160, bottom 640.',
  'At 1300 ms the leaf rests at 60 degrees. B: left 640, right 864.9, top 118.8, bottom 681.2. The photo on B: left 762.0, right 827.3.',
  'At 1350 ms the topmost element that receives a click: (670,150) the desk, (830,150) the paper of B, (790,400) the photo on B, (850,400) the paper of B, (900,400) the photo on D.',
  'At 1800 ms the selection events counted on the photos A, B, C, D are [0,1,0,1].',
  'At 2300 ms the leaf passes 90 degrees: the projected width is 0 to 25 px (about two frames allowed); topmost at (400,400) is the photo on A, at (880,400) the photo on D.',
  'At 2800 ms the leaf rests at 120 degrees. C: left 415.1, right 640, top 118.8, bottom 681.2. The photo on C: left 452.7, right 518.0.',
  'At 2850 ms topmost: (380,400) the photo on A, (430,400) the paper of C, (490,400) the photo on C, (610,150) the desk, (450,150) the paper of C.',
  'At 3300 ms the selection events counted on A, B, C, D are [1,1,1,1].',
  'At 4300 ms C is at (320,200), 320 by 400; topmost at (400,400) is the photo on C, at (880,400) the photo on D.']
export const given = Object.fromEntries(names.map((n, i) => [n, EN[i] + (/left|320 by/.test(EN[i]) ? ' Tolerance 2 px.' : '')]))
const box = s => { const r = q => { const b = document.querySelector(q).getBoundingClientRect(); return [b.left, b.right, b.top, b.bottom] }; return { B: r('#B'), C: r('#C'), pB: r('#pB'), pC: r('#pC') } }
const top = l => `s => ${JSON.stringify(l)}.map(([x, y]) => document.elementFromPoint(x, y)?.id)`, counts = s => Object.values(s.picked)
export default async ({ page, clock, ok }) => {
  const c = await clock(), reads = Promise.all([[700, box], [1300, box], [1350, top([[670, 150], [830, 150], [790, 400], [850, 400], [900, 400]])], [1800, counts], [2300, box], [2300, top([[400, 400], [880, 400]])], [2800, box], [2850, top([[380, 400], [430, 400], [490, 400], [610, 150], [450, 150]])], [3300, counts], [4300, box], [4300, top([[400, 400], [880, 400]])]].map(([ms, f]) => c.read(ms, f)))
  const drag = async (t1, t2, x1, x2) => { await c.at(t1 - 20); await page.mouse.move(x1, 752); await c.at(t1); await page.mouse.down(); await c.slide(t1, t2, [x1, 752], [x2, 752]); await page.mouse.up() }, click = async (ms, x) => { await c.at(ms); await page.mouse.click(x, 400) }
  await drag(200, 600, 280, 400); await drag(800, 1200, 400, 520); await click(1400, 900); await click(1550, 850); await click(1700, 790)
  await drag(1900, 2700, 520, 760); await click(2900, 380); await click(3050, 430); await click(3200, 490); await drag(3400, 4200, 760, 1000)
  const r = await reads, near = (a, b, tol = 2) => a.every((x, i) => Math.abs(x - b[i]) <= tol), n = a => a.map(x => +x.toFixed(1)), same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
  ok(names[0], near(r[0].B, [640, 972.6, 160, 640]), n(r[0].B)); ok(names[1], near(r[1].B, [640, 864.9, 118.8, 681.2]) && near(r[1].pB.slice(0, 2), [762, 827.3]), n([...r[1].B, ...r[1].pB]))
  ok(names[2], same(r[2], ['desk', 'B', 'pB', 'B', 'pD']), r[2]); ok(names[3], same(r[3], [0, 1, 0, 1]), r[3])
  const w = r[4].B[1] - r[4].B[0]; ok(names[4], w >= 0 && w <= 25 && same(r[5], ['pA', 'pD']), { 宽: +w.toFixed(1), 点到: r[5] })
  ok(names[5], near(r[6].C, [415.1, 640, 118.8, 681.2]) && near(r[6].pC.slice(0, 2), [452.7, 518]), n([...r[6].C, ...r[6].pC])); ok(names[6], same(r[7], ['pA', 'C', 'pC', 'desk', 'C']), r[7])
  ok(names[7], same(r[8], [1, 1, 1, 1]), r[8]); ok(names[8], near(r[9].C, [320, 640, 200, 600]) && same(r[10], ['pC', 'pD']), { C: n(r[9].C), 点到: r[10] })
}
