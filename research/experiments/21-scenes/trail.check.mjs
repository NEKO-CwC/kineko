export const title = '送货车掉头后，身后的三个点', title_en = 'A delivery van and three trail points at fixed distances back along its route', by = 'GPT-6.3 Astra', sourceFunctions = 1
export const awkward = '内核不存走过的路，历史由应用记，规则函数去查；匀速走没有现成的，要自己写时间函数'
const EN = [
  'At 1500 ms, vehicle A: P100 and P200 at (440,220) and (340,220), P300 opacity 0. Vehicle B: P100 at (300,300), the other two at opacity 0.',
  'At 2900 ms, both vehicles at (540,400), all three points visible. A: P100 (540,300), P200 (520,220), P300 (420,220). B: P100 (440,400), P200 (340,400), P300 (300,340).',
  'At 3600 ms, both vehicles at (540,480). A: (540,380), (540,280), (500,220). B: (520,400), (420,400), (320,400).',
  'At 4300 ms and again at 5100 ms, both reads give A: (540,460), (540,360), (540,260). B: (540,460), (500,400), (400,400).',
  'At 6500 ms, after turning round, both at (540,440); both P100 at (540,540), both P200 at (540,480); P300 at (540,380) for A and (520,400) for B.',
  'At 7900 ms the two agree again: vehicle at (700,440), P100, P200, P300 at (600,440), (540,480), (540,540).']
const TAIL = ' Read as centres of the bounding boxes; tolerance 1 px per axis at rest, 6 px in motion, 0.01 in opacity.'
const names = ['1 甲乙各走完第一段', '2 拐过路口，尾点沿原路拐弯', '3 行驶途中', '4 停车期间不动', '5 掉头以后', '6 两组重新一致']
export const given = Object.fromEntries(names.map((n, i) => [n, EN[i] + TAIL]))
const see = s => Object.fromEntries([['A', s.a], ['B', s.b]].map(([k, v]) => [k, Object.fromEntries(Object.entries(v.dots).map(([n, e]) => { const r = e.node.getBoundingClientRect(); return [n, [r.x + r.width / 2, r.y + r.height / 2, +getComputedStyle(e.node).opacity]] }))]))
export default async ({ run, clock, ok }) => {
  const c = await clock(), A = [[540, 220], [540, 400], [540, 560], [540, 440], [700, 440]], B = [[300, 400], ...A.slice(1)], when = [200, 1600, 3000, 5200, 6600]
  const reads = Promise.all([1500, 2900, 3600, 4300, 5100, 6500, 7900].map(ms => c.read(ms, see)))
  await run((zero, A, B, when) => { when.forEach((ms, i) => setTimeout(() => { s.a.go(...A[i]); s.b.go(...B[i]) }, zero + ms - performance.now())) }, c.zero, A, B, when)
  const r = await reads, judge = (got, want, tol) => { const bad = []; for (const k in want) for (const n in want[k]) { const g = got[k][n], w = want[k][n]; if (w === 0 ? !(g[2] <= 0.01) : !(Math.abs(g[0] - w[0]) <= tol && Math.abs(g[1] - w[1]) <= tol && g[2] >= 0.99)) bad.push(`${k} ${n} ${g.map(x => +x.toFixed(1))}`) } return bad }
  const T = (car, a, b) => ({ A: { car, P100: a[0], P200: a[1], P300: a[2] }, B: { car, P100: b[0], P200: b[1], P300: b[2] } }), say = (i, bad) => ok(names[i], !bad.length, bad.join('；'))
  say(0, judge(r[0], { A: { P100: [440, 220], P200: [340, 220], P300: 0 }, B: { P100: [300, 300], P200: 0, P300: 0 } }, 1))
  say(1, judge(r[1], T([540, 400], [[540, 300], [520, 220], [420, 220]], [[440, 400], [340, 400], [300, 340]]), 1))
  say(2, judge(r[2], T([540, 480], [[540, 380], [540, 280], [500, 220]], [[520, 400], [420, 400], [320, 400]]), 6))
  const w4 = T([540, 560], [[540, 460], [540, 360], [540, 260]], [[540, 460], [500, 400], [400, 400]]); say(3, [...judge(r[3], w4, 1), ...judge(r[4], w4, 1)])
  say(4, judge(r[5], T([540, 440], [[540, 540], [540, 480], [540, 380]], [[540, 540], [540, 480], [520, 400]]), 1))
  const w6 = [[600, 440], [540, 480], [540, 540]]; say(5, judge(r[6], T([700, 440], w6, w6), 1))
}
