// README 第二节第 5 条：编得出来的
import test from 'node:test'
import assert from 'node:assert/strict'
import { compile, samples } from '../compile.js'
import { cycle } from '../motion.js'
import { rng, world } from './tools.mjs'

const line = (list, t) => { let i = 1; while (i < list.length - 1 && list[i][0] < t) i++; const [a, A] = list[i - 1], [b, B] = list[i]; return b === a ? B[0] : A[0] + (B[0] - A[0]) * (t - a) / (b - a) }
test('5 采样直线连起来，和真值差不超过 eps × 5（容一成）；延迟出发的那一刻也算在内', () => {
  const r = rng(41); let worst = 0, cut = 0 // cut：带夹子的单算，碰边的那一下是折点
  for (let n = 0; n < 600; n++) {
    const { E, at } = world(), h = E.begin(), a = E.begin(), x = E.value('x', { eps: .02 }), v = E.value('v'); h.feed(v, cycle(r.in(300, 1200), p => Math.sin(2 * Math.PI * p)), { change: 'now' }); const k = r.in(-30, 30), m = r.in(0, .3)
    if (r.flip()) h.rule({ on: x, op: 'add', inputs: [v], fn: q => k * q, change: 'now' }); if (r.flip()) h.rule({ on: x, op: 'mul', inputs: [v], fn: q => 1 + m * q, change: 'now' }); const clamp = r.flip(.3); if (clamp) h.rule({ on: x, op: 'clamp', fn: () => [-200, 200], change: 'now' })
    a.to(x, r.in(-900, 900)); const t = r.in(20, 400); at(t); a.to(x, r.in(-900, 900), { delay: r.pick([0, r.in(5, 200)]) }); const list = samples([x], t, t + 1200)
    for (let s = t; s <= t + 1200; s += .7) { const d = Math.abs(line(list, s) - x.y(s)); if (clamp) cut = Math.max(cut, d); else worst = Math.max(worst, d) }
  }
  if (process.env.SHOW) console.log({ worst, cut }); assert.ok(worst <= .02 * 5 * 1.1, '最多差 ' + worst); assert.ok(cut <= .35, '带夹子的最多差 ' + cut)
})
test('5 几种编法各在什么时候出现；带延迟的整段编成一条；现场的编不出来', () => {
  const { E, at } = world(), h = E.begin(), a = E.begin(), x = E.value('x', { eps: .02 }), v = E.value('v'), kind = () => compile([x], 0).kind; assert.equal(kind(), 'still'); a.to(x, 100); assert.equal(kind(), 'curve'); a.to(x, 100, { delay: 80 }); assert.ok(['once', 'curve'].includes(kind()))
  const y = E.value('y', { eps: .02 }); a.to(y, 50, { delay: 80 }); const c = compile([y], 0); assert.equal(c.kind, 'curve'); assert.equal(c.start, 80); h.rule({ on: y, op: 'add', fn: () => 1, change: 'now' }); assert.equal(compile([y], 0).kind, 'once'); h.feed(v, cycle(500, p => p), { change: 'now' }); h.rule({ on: y, op: 'add', inputs: [v], fn: q => q, change: 'now' }); assert.equal(compile([y], 0).kind, 'lease'); assert.equal(compile([y], 5000).kind, 'loop'); assert.equal(compile([y], 5000).duration, 500)
  at(3000); a.to(x, -40); assert.equal(compile([x], 3000).kind, 'curve', '第二次起步也走快路')
})

// 差一点点也不行：大于 1，浏览器当场报错，总循环跟着停；小于 1，浏览器会在末尾补一帧原来的样子，停下时闪一下
// 钟要从页面刚打开算起：时间的数一大，差的那一点就被舍掉，抓不到
test('5 关键帧的时间点：头一个正好是 0，最后一个正好是 1，中间不乱序', () => {
  const r = rng(77); let sampled = 0, off = 0, bad = ''
  for (let n = 0; n < 3000; n++) {
    const { E, at } = world(), a = E.begin(), x = E.value('x', { eps: .02 }), t0 = r.in(0, 1500); at(t0); a.to(x, r.in(50, 900), { from: 0, v: r.in(.5, 3) }); const p = compile([x], t0 + r.in(0, 500)), l = p.frames?.map(f => f[0]); if (p.kind !== 'once') continue
    sampled++; if (l[0] !== 0 || l.at(-1) !== 1 || l.some((o, i) => i && o < l[i - 1])) { off++; bad ||= `${l[0]} … ${l.at(-1)}` }
  }
  assert.ok(sampled > 1000, '走到采样这条路的只有 ' + sampled); assert.equal(off, 0, `${sampled} 条里 ${off} 条不对，比如 ${bad}`)
})
