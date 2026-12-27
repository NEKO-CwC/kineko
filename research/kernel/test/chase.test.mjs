// 从静止出发、一开始就带着速度：去追一样已经在走的东西（卡片展开时，晚一两帧才分出来的块追那扇窗）。
// 只有一层的（flat）照样交给浏览器定几时开始：写明起点的话，那一帧交晚多久，画面就跳多远
import test from 'node:test'
import assert from 'node:assert/strict'
import { K, spring } from '../motion.js'
import { ease } from '../compile.js'
import { fakeNode, page } from './page.mjs'
import { rng } from './tools.mjs'

const near = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} 和 ${b} 差 ${Math.abs(a - b)}，容许 ${tol}`), STEP = 1000 / 60, FAST = K / Math.E * STEP * 1.35 // 起步带着一半的快慢，一格最多走全程的几成
function thing(P, key, opts = { flat: true, group: 'g' }) { const e = P.E.element(key, opts), a = fakeNode(); P.nodes.push(a); e.attach(a); return { e, node: a, x: (t, f = 'screen') => a[f]('translate', t)[0] ?? 0, size: (t, f = 'screen') => a[f]('scale', t) } }

test('交晚多久都从原处起步：头一帧只走一格，不跳；往后和“带着这个速度的弹簧”是同一条线', () => {
  for (const r of [.02, .1, .25, .5]) for (const late of [0, 9, 30, 80, 250]) page({}, P => {
    const w = thing(P, 'e'), a = P.E.begin(), x = w.e.cell('x'); a.to(x, 40, { from: 40 }); P.run(50); a.to(x, 740, { v: 700 * r * K }); assert.equal(P.R.report().find(g => g.group === 'g:g').kinds[0], 'step'); P.block(late); P.frame()
    const line = spring({ from: 40, v: 700 * r * K, to: 740, t0: P.now - STEP }), name = `带 ${r}，晚 ${late}`; for (let i = 0; i < 60; i++) { near(w.x(P.now), line.at(P.now), .4, name + ` 第 ${i} 帧`); P.frame() } P.run(1500); near(w.x(P.now, 'shown'), 740, .05); assert.equal(w.node.anims.length, 0); assert.equal(P.R.pending.size, 0)
  })
})
test('同一组的位置、大小、横竖两向一起走：走到同一成，交晚了也不散', () => page({}, P => {
  const w = thing(P, 'e'), z = thing(P, 'z'), a = P.E.begin(), c = k => w.e.cell(k), r = .3 * K, go = [[c('x'), 0, 600], [c('y'), 0, -200], [z.e.cell('scaleX'), 1, 3], [z.e.cell('scaleY'), 1, .4]]; P.E.batch(() => { for (const [k, from] of go) a.to(k, from, { from }) }); P.run(50)
  P.E.batch(() => { for (const [k, from, to] of go) a.to(k, to, { v: (to - from) * r }) }); P.block(70); P.frame(); for (let i = 0; i < 40; i++) { const u = w.x(P.now) / 600, [sx, sy] = z.size(P.now); near((sx - 1) / 2, u, 2e-3, '横向'); near((1 - sy) / .6, u, 2e-3, '竖向'); near(w.node.screen('translate', P.now)[1] / -200, u, 2e-3); P.frame() } assert.deepEqual([...new Set(P.R.report().filter(g => g.group === 'g:g').flatMap(g => g.kinds))], ['step'])
}))
test('追到一半改主意、再堵、再改：不跳，账和画面一致，停在终点', () => {
  const r = rng(95); let jump = 0
  for (let n = 0; n < 250; n++) page({}, P => {
    P.lag = r.pick([0, 4, 12]); const w = thing(P, 'e'), a = P.E.begin(), x = w.e.cell('x'); w.node.slow = r.pick([1, 2, 3]); if (r.flip(.3)) P.E.slow(5); a.to(x, 0, { from: 0 }); P.run(50); let to = 700; a.to(x, to, { v: 700 * r.in(.01, .5) * K }); if (r.flip(.5)) P.block(r.in(1, 200)); P.frame()
    const step = () => { const p = w.x(P.now), t = P.now; P.frame(); jump = Math.max(jump, Math.abs(w.x(P.now) - p) - 1100 * FAST * (P.now - t) / STEP) }
    for (let i = 0; i < 5; i++) { for (let k = r.int(0, 12); k--;) step(); a.to(x, to = r.pick([0, 700, 350])); if (r.flip(.4)) P.block(r.in(1, 60)); step() } for (let i = 0; i < 12; i++) step(); near(w.x(P.now), x.y(P.E.now()), .6, '账和画面'); P.E.slow(1); P.run(2500); near(w.x(P.now, 'shown'), to, .05); assert.equal(w.node.anims.length, 0); assert.equal(P.R.pending.size, 0)
  }); assert.ok(jump < 1, '一格里多走了 ' + jump)
})
test('有两层盒子的、快得过了头的、往反方向甩的：照旧写明起点', () => {
  for (const [name, opts, v] of [['两层', {}, 700 * .3 * K], ['太快', { flat: true }, 700 * .8 * K], ['反着甩', { flat: true }, -700 * .3 * K]]) page({}, P => {
    const e = P.E.element('e', opts), n = fakeNode(), m = opts.flat ? null : fakeNode(); P.nodes.push(n, ...(m ? [m] : [])); e.attach(n, m); const a = P.E.begin(), x = e.cell('x'); a.to(x, 0, { from: 0 }); P.run(50); a.to(x, 700, { v }); const l = [...n.anims, ...(m?.anims ?? [])]; assert.equal(l.length, 1, name); assert.notEqual(l[0].startTime, null, name + '：没写起点'); P.run(2500); near(n.shown('translate', P.now)[0], 700, .05)
  })
})
