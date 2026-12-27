// 约好晚一点才转的，等这一帧要交出去了再写：改完以后主线程堵多久，画面都不跳。大小、透明度、只有一层的位置都是，从静止约好了晚一点走的也是
import test from 'node:test'
import assert from 'node:assert/strict'
import { ease } from '../compile.js'
import { fakeNode, page, played } from './page.mjs'
import { rng } from './tools.mjs'

const near = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} 和 ${b} 差 ${Math.abs(a - b)}，容许 ${tol}`)
const PROPS = { translate: 700, scale: 400, opacity: 100 } // 折成像素。透明度的关键帧本来就准许差 0.005
function thing(P, key, opts) {
  const { flat } = opts, e = P.E.element(key, opts), a = fakeNode(), b = flat ? null : fakeNode(); P.nodes.push(a, ...(b ? [b] : [])); e.attach(a, b); const top = b ?? a
  return { e, nodes: [a, ...(b ? [b] : [])], look: t => ({ translate: (a.screen('translate', t)[0] ?? 0) + (b ? (a.screen('transform', t)[0] ?? 0) + (b.screen('translate', t)[0] ?? 0) : 0), scale: top.screen('scale', t)[0] ?? 1, opacity: top.screen('opacity', t)[0] ?? 1 }) }
}
// 每一次交上去，交之前和交之后差多少。新起的一截头一帧画出走了一格，那一格是有意的，减掉
function watch(P, w) {
  w.gap = 0; P.sent = t => { if (w.nodes[0].sent) w.was = { t, v: w.look(t), old: new Set(w.nodes.flatMap(n => n.sent.anims)) } }; const frame = P.frame
  P.frame = () => { frame(); if (!w.was) return; const { t, v, old } = w.was, now = w.look(t), lead = { translate: 0, scale: 0, opacity: 0 }; w.was = null
    for (const n of w.nodes) for (const a of n.sent.anims) if (!old.has(a) && a.opts.delay < 0) for (const k of ['translate', 'transform', 'scale', 'opacity']) if (k in a.frames) lead[k === 'transform' ? 'translate' : k] += (played(a, k, t)[0] ?? 0) - Number(a.frames[k][0].match(/-?\d+(\.\d+)?(e-?\d+)?/)[0])
    for (const k in PROPS) w.gap = Math.max(w.gap, Math.abs(now[k] - v[k] - lead[k]) * (k === 'translate' ? 1 : PROPS[k])) }
}

for (const flat of [true, false]) test(`半路随便改，改完当场堵 0 到 300 毫秒：${flat ? '只有一层的，位置' : '有两层的'}、大小、透明度都不跳，停在终点`, () => {
  const r = rng(flat ? 101 : 102); let worst = 0
  for (let n = 0; n < 200; n++) page({}, P => {
    P.lag = r.pick([0, 4, 12]); const w = thing(P, 'e', { flat, group: flat ? 'g' : null }), a = P.E.begin(), c = ['x', 'scale', 'opacity'].map(k => w.e.cell(k)); if (r.flip(.3)) P.E.slow(5); watch(P, w); P.E.batch(() => { a.to(c[0], 0, { from: 0 }).to(c[1], 1, { from: 1 }).to(c[2], 1, { from: 1 }) }); P.run(50); let u = 0
    for (let i = 0; i < 8; i++) { u = r.pick([0, 1, .3, .7]); P.E.batch(() => { a.to(c[0], 700 * u).to(c[1], 1 + u).to(c[2], 1 - .8 * u) }); if (r.flip(.6)) P.block(r.in(1, 300)); P.run(r.in(20, 500)); if (flat) { const p = w.look(P.now); near(p.translate / 700, p.scale - 1, 2e-3, '位置和大小') } }
    worst = Math.max(worst, w.gap); P.E.slow(1); P.run(2600); const p = w.look(P.now); near(p.translate, 700 * u, .05); near(p.scale, 1 + u, 1e-3); near(p.opacity, 1 - .8 * u, 2e-3); assert.equal(P.R.raf, 0); assert.equal(P.R.pending.size, 0); assert.equal(P.R.late.size, 0); assert.equal(w.nodes.flatMap(n => n.anims).length, 0)
  }); assert.ok(worst < .8, '最多跳了 ' + worst)
})
// 一层里装着两格（横和竖），先后各改各的：这一次只有改到的那一格要晚三格转，早就转完的不能跟着重约一次，不然它会退回上次转弯以前的地方，再走一遍
for (const [flat, names] of [[true, ['x', 'y']], [false, ['scaleX', 'scaleY']]]) test(`同一层的两格各改各的（${names.join('、')}）：只有这一次改的晚点转，早转完的不退回去`, () => {
  const r = rng(flat ? 104 : 105), zero = flat ? 0 : 1, far = flat ? [700, 400] : [1, 2]; let worst = 0
  for (let n = 0; n < 200; n++) page({}, P => {
    P.lag = r.pick([0, 4, 12]); const w = thing(P, 'e', { flat, group: flat ? 'g' : null }), a = P.E.begin(), c = names.map(k => w.e.cell(k)), u = [0, 0]; watch(P, w); P.E.batch(() => { for (const k of c) a.to(k, zero, { from: zero }) }); P.run(50)
    for (let i = 0; i < 10; i++) { P.E.batch(() => { for (const k of r.pick([[0], [1], [0, 1]])) a.to(c[k], zero + far[k] * (u[k] = r.pick([0, 1, .4]))) }); if (r.flip(.4)) P.block(r.in(1, 200)); P.run(r.in(20, 900)) }
    worst = Math.max(worst, w.gap); P.run(2600); const p = w.look(P.now); near(flat ? p.translate : p.scale, zero + far[0] * u[0], flat ? .05 : 1e-3)
  }); assert.ok(worst < .8, '最多跳了 ' + worst)
})
test('同一帧里先改竖的、又改横的：竖的还欠着，横的上一次早转完了，照眼下的走，不退回去', () => { for (const wait of [80, 200, 420]) for (const block of [0, 100, 180]) page({}, P => {
  const w = thing(P, 'e', { flat: true, group: 'g' }), a = P.E.begin(), [x, y] = ['x', 'y'].map(k => w.e.cell(k)); watch(P, w); P.E.batch(() => { a.to(x, 0, { from: 0 }).to(y, 0, { from: 0 }) }); P.run(50); P.E.batch(() => { a.to(x, 700).to(y, 400) }); P.run(140); P.E.batch(() => { a.to(x, 0).to(y, 0) }); P.run(wait)
  a.to(y, 400); a.to(x, 300); P.block(block); P.run(400); assert.ok(w.gap < .8, `隔 ${wait}、堵 ${block}，跳了 ${w.gap}`); P.run(2000); near(w.look(P.now).translate, 300, .05)
}) })
test('从静止约好晚 50 毫秒走，当场堵 200 毫秒：从头走起，不丢开头；没堵的，照约好的时候走', () => {
  for (const block of [0, 200]) page({}, P => {
    const w = thing(P, 'e', {}), a = P.E.begin(), x = w.e.cell('x'); watch(P, w); a.to(x, 0, { from: 0 }); P.run(50); a.to(x, 600, { delay: 50 }); P.block(block); const t0 = P.now + (block ? 0 : 50)
    for (let i = 0; i < 30; i++) { P.frame(); const p = w.look(P.now).translate; near(p, block ? 600 * ease(P.now - P.E.log.findLast(l => l.step)?.t0 || P.STEP) : 600 * ease(P.now - t0), block ? 8 : .5, `堵 ${block}，第 ${i} 帧`); if (i > 3) near(p, x.y(P.now), .4, '账和画面') }
    near(w.gap, 0, .5, '跳'); P.run(2000); near(w.look(P.now).translate, 600, .05)
  })
})
test('同一组的一起写：有一样的起点还没听到，别的也等它；拐弯的那一刻还是同一刻', () => {
  const r = rng(103)
  for (let n = 0; n < 150; n++) page({}, P => {
    const ws = ['a', 'b', 'c'].map(k => thing(P, k, { flat: true, group: 'g' })), a = P.E.begin(); for (const w of ws) w.nodes[0].slow = 1; P.E.batch(() => { for (const w of ws) a.to(w.e.cell('x'), 0, { from: 0 }) }); P.run(50); let u = 0
    for (let i = 0; i < 6; i++) { u = r.pick([0, 1, .5]); P.E.batch(() => ws.forEach((w, i) => a.to(w.e.cell('x'), 100 * (i + 1) * u))); if (r.flip(.4)) P.block(r.in(1, 200)); for (let k = r.int(1, 12); k--;) { P.frame(); const [p, q, s] = ws.map(w => w.look(P.now).translate); near(q, 2 * p, .3, '第二样'); near(s, 3 * p, .4, '第三样') } }
  })
})
test('写完以后、这一帧交出去以前又堵了三格以上：还是会跳。这条线说明它管到哪里', () => page({}, P => {
  const w = thing(P, 'e', { flat: true }), a = P.E.begin(), x = w.e.cell('x'); watch(P, w); a.to(x, 0, { from: 0 }); P.run(50); a.to(x, 700); P.run(140); a.to(x, 0); const flush = P.R.frame; P.R.frame = ts => { flush(ts); P.block(120) }; const old = P.R.raf; cancelAnimationFrame(old); P.R.raf = requestAnimationFrame(P.R.frame); P.frame(); P.R.frame = flush; P.run(100); assert.ok(w.gap > 20, '该跳的没跳：' + w.gap)
}))
test('标签页藏起来的时候没有帧：不等，当场写', () => { const old = globalThis.document; globalThis.document = { hidden: true }; try { page({}, P => { const w = thing(P, 'e', { flat: true }), a = P.E.begin(), x = w.e.cell('x'); a.to(x, 0, { from: 0 }); P.run(50); a.to(x, 700); P.run(140); a.to(x, 0); assert.equal(P.R.late.size, 0); assert.equal(w.nodes[0].anims.length, 1); P.run(2000); near(w.look(P.now).translate, 0, .05) }) } finally { globalThis.document = old } })
