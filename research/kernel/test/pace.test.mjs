// 放慢几倍：走法、先后、打断都照样，只是慢；正动着的时候换快慢，画面不跳。
// flat：节点是别人的，只有一层，位置和大小一样，半路改终点晚三格再转
import test from 'node:test'
import assert from 'node:assert/strict'
import { cycle } from '../motion.js'
import { ease } from '../compile.js'
import { fakeNode, page, played } from './page.mjs'
import { rng } from './tools.mjs'

const near = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} 和 ${b} 差 ${Math.abs(a - b)}，容许 ${tol}`)
const STEP = 1000 / 60
function thing(P, key, { flat = false, group = null } = {}) {
  const e = P.E.element(key, { flat, group }), a = fakeNode(), b = flat ? null : fakeNode(); P.nodes.push(a, ...(b ? [b] : [])); e.attach(a, b)
  const at = (t, f = 'screen') => [0, 1].map(i => (a[f]('translate', t)[i] ?? 0) + (flat ? 0 : (a[f]('transform', t)[i] ?? 0) + (b[f]('translate', t)[i] ?? 0))), size = (t, f = 'screen') => (b ?? a)[f]('scale', t)[0] ?? 1
  return { e, at, size, nodes: [a, ...(b ? [b] : [])] }
}
// 每次交到合成线程，交之前和交之后画面差多少。新起的一截头一帧画出走了一格，那一格是有意的，减掉
function watch(P, ws) {
  const lead = (w, css, t, old) => { let x = [0, 0]; for (const n of w.nodes) for (const k of css) { const a = n.sent?.anims.filter(a => k in a.frames).at(-1); if (!a || old.has(a) || !(a.opts.delay < 0)) continue; const from = a.frames[k][0].match(/-?\d+(\.\d+)?(e-?\d+)?/g).map(Number); x = x.map((v, i) => v + (played(a, k, t)[i] ?? 0) - (from[i] ?? 0)) } return x }
  P.sent = t => { for (const w of ws) if (w.nodes[0].sent) w.was = { t, p: w.at(t), s: w.size(t), old: new Set(w.nodes.flatMap(n => n.sent.anims)) } }; const frame = P.frame
  P.frame = () => { frame(); for (const w of ws) if (w.was) { const { t, p, s, old } = w.was, l = lead(w, ['translate', 'transform'], t, old), q = w.at(t); w.pos = Math.max(w.pos ?? 0, Math.hypot(p[0] - q[0] + l[0], p[1] - q[1] + l[1])); w.big = Math.max(w.big ?? 0, Math.abs(s - w.size(t) + lead(w, ['scale'], t, old)[0])); w.was = null } }
}

test('放慢 5 倍：从静止出发，走的是同一条曲线，慢 5 倍；停稳了动画都拿掉', () => page({}, P => {
  P.E.slow(5); const w = thing(P, 'e'), x = w.e.cell('x'); P.E.begin().to(x, 500); P.run(100); const a = w.nodes.flatMap(n => n.anims)[0]; assert.equal(a.playbackRate, 1 / 5)
  for (let i = 0; i < 90; i++) { P.frame(); near(w.at(P.now)[0], 500 * ease((P.now - a.startTime + STEP) / 5), .3, '第 ' + i + ' 帧'); near(w.at(P.now)[0], x.y(P.E.now()), .4, '账和画面') }
  P.run(5000); near(w.at(P.now)[0], 500, .05); assert.equal(w.nodes.flatMap(n => n.anims).length, 0); assert.equal(P.R.raf, 0)
}))
test('快慢随便换、终点随便改、主线程随便堵：画面不跳，账和画面一致，停在终点', () => {
  const r = rng(91); let pos = 0
  for (let n = 0; n < 200; n++) page({}, P => {
    P.lag = r.pick([0, 4, 12]); const w = thing(P, 'e'), a = P.E.begin(), [x, y] = ['x', 'y'].map(k => w.e.cell(k)); watch(P, [w]); a.to(x, 0, { from: r.in(-200, 200) }).to(y, 0, { from: 0 }); P.run(50); let to = [0, 0]
    for (let i = 0; i < 8; i++) { if (r.flip(.5)) P.E.slow(r.pick([1, 1, 5, 2, 10])); if (r.flip(.7)) { to = [r.in(-900, 900), r.in(-500, 500)]; P.E.batch(() => { a.to(x, to[0]).to(y, to[1]) }) } if (r.flip(.5)) P.block(r.in(5, 260)); P.run(r.in(50, 900)) }
    pos = Math.max(pos, w.pos); P.run(200); for (let i = 0; i < 10; i++) { P.frame(); near(w.at(P.now)[0], x.y(P.E.now()), .4, '账和画面 x'); near(w.at(P.now)[1], y.y(P.E.now()), .4, '账和画面 y') }
    P.E.slow(1); P.run(2500); near(w.at(P.now)[0], to[0], .05); near(w.at(P.now)[1], to[1], .05); assert.equal(P.R.raf, 0); assert.equal(P.R.pending.size, 0)
  }); assert.ok(pos < .4, '最多跳了 ' + pos)
})
test('放慢的时候，循环里的也慢，周期也慢；换快慢那一刻不跳', () => page({ mode: 'loop' }, P => {
  const w = thing(P, 'e'), { E } = P, x = w.e.cell('x'), y = w.e.cell('y'), a = E.begin(), beat = E.value('beat'), shown = () => w.at(P.now, 'shown'); a.feed(beat, cycle(500, p => Math.cos(2 * Math.PI * p)), { change: 'now' }); a.rule({ on: y, op: 'add', inputs: [beat], fn: b => 20 * b, change: 'now' }); a.to(x, 600); P.run(100)
  let was = shown(), t = P.now; E.slow(5); for (let i = 0; i < 60; i++) { P.frame(); const p = shown(); assert.ok(Math.abs(p[0] - was[0]) < 600 * .0052 * (P.now - t) / 5 + .1, '一帧走了 ' + (p[0] - was[0])); assert.ok(Math.abs(p[1] - was[1]) < 20 * 2 * Math.PI / 500 * (P.now - t) / 5 + .1, '拍子走了 ' + (p[1] - was[1])); near(p[0], x.y(E.now()), .05); was = p; t = P.now }
  E.slow(1); P.run(2000); near(shown()[0], 600, .05)
}))
test('只有一层的：从静止出发，和有两层的同一格起步，走得一样远', () => page({}, P => {
  P.lag = 6; const a = thing(P, 'a'), b = thing(P, 'b', { flat: true }), act = P.E.begin(); P.E.batch(() => { for (const w of [a, b]) act.to(w.e.cell('x'), 0, { from: 0 }).to(w.e.cell('y'), 0, { from: 0 }).to(w.e.cell('scale'), 1, { from: 1 }) }); P.run(60)
  P.E.batch(() => { for (const w of [a, b]) act.to(w.e.cell('x'), 400).to(w.e.cell('y'), 90).to(w.e.cell('scale'), 2) }); for (let i = 0; i < 40; i++) { P.frame(); const [p, q] = [a.at(P.now), b.at(P.now)]; near(p[0], q[0], .02); near(p[1], q[1], .02); near(q[0] / 400, b.size(P.now) - 1, 1e-3, '位置和大小走到同一成') } P.run(1500); assert.equal(b.nodes[0].anims.length, 0); near(b.at(P.now, 'shown')[0], 400, .01); near(b.at(P.now, 'shown')[1], 90, .01)
}))
test('只有一层的：半路改终点，三格以内上屏不跳；位置和大小一起转', () => {
  const r = rng(93); let pos = 0, big = 0
  for (let n = 0; n < 200; n++) page({}, P => {
    P.lag = r.pick([0, 4, 12]); const w = thing(P, 'e', { flat: true, group: 'g' }), a = P.E.begin(), c = ['x', 'y', 'scale'].map(k => w.e.cell(k)); if (r.flip(.4)) P.E.slow(5); watch(P, [w]); P.E.batch(() => { a.to(c[0], 0, { from: 0 }).to(c[1], 0, { from: 0 }).to(c[2], 1, { from: 1 }) }); P.run(50); let u = 0
    for (let i = 0; i < 8; i++) { u = r.pick([0, 1, 1, .4]); P.E.batch(() => { a.to(c[0], 700 * u).to(c[1], -300 * u).to(c[2], 1 + 1.5 * u) }); if (r.flip(.3)) P.block(r.in(1, 14)); P.run(r.in(20, 500)); const p = w.at(P.now); near(p[0] / 700, p[1] / -300, 2e-3); near(p[0] / 700, (w.size(P.now) - 1) / 1.5, 2e-3, '位置和大小') }
    pos = Math.max(pos, w.pos); big = Math.max(big, w.big); P.E.slow(1); P.run(2500); near(w.at(P.now)[0], 700 * u, .05); near(w.size(P.now), 1 + 1.5 * u, 1e-3); assert.equal(w.nodes[0].anims.length, 0); assert.equal(P.R.pending.size, 0)
  }); assert.ok(pos < .5, '位置最多跳了 ' + pos); assert.ok(big < 2e-3, '大小最多跳了 ' + big)
})
// 量出来的终点常差零点几像素，画面本来就这样走，不用换动画；账上却多约了一次转弯。约了两次，浏览器才说起点，补的账得补到眼下走着的那一段上
test('只有一层的：起点还没听到，终点接连挪了一点点，听到以后账和画面照样一致；这时真改终点也不跳', () => {
  const r = rng(94); let worst = 0, nested = 0
  for (let n = 0; n < 200; n++) page({}, P => {
    P.lag = r.pick([0, 8, 16]); const w = thing(P, 'e', { flat: true, group: 'g' }), a = P.E.begin(), x = w.e.cell('x'); w.nodes[0].slow = r.pick([2, 3, 4]); watch(P, [w]); a.to(x, 0, { from: 0 }); P.run(50); let to = r.in(300, 900); a.to(x, to); P.frame()
    for (let i = r.int(2, 4); i--;) { P.block(r.in(1, 6)); a.to(x, to += r.in(-.05, .05)); nested += !!x.base.prev?.prev } if (r.flip(.5)) P.frame()
    for (let i = 0; i < 4; i++) P.frame(); if (!P.R.pending.size) near(w.at(P.now)[0], x.y(P.E.now()), .4, '听到以后，账和画面')
    a.to(x, to = r.in(-600, 200)); P.run(400); worst = Math.max(worst, w.pos); near(w.at(P.now)[0], x.y(P.E.now()), .4, '账和画面'); P.run(2500); near(w.at(P.now)[0], to, .05); assert.equal(P.R.pending.size, 0)
  }); assert.ok(nested > 100, '约了两次的有 ' + nested); assert.ok(worst < .5, '最多跳了 ' + worst)
})
