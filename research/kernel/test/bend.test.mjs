// 改终点另起一条：主线程堵多久，上屏都不跳；账最后和画面一致。外加总循环、拿走、东西多时这三处
import test from 'node:test'
import assert from 'node:assert/strict'
import { K, cycle, glide } from '../motion.js'
import { compile, ease } from '../compile.js'
import { fakeNode, page, played } from './page.mjs'
import { rng, world } from './tools.mjs'

const near = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} 和 ${b} 差 ${Math.abs(a - b)}，容许 ${tol}`)
const sum = (e, t, f) => [0, 1].map(i => (e.node[f]('translate', t)[i] ?? 0) + (e.node[f]('transform', t)[i] ?? 0) + (e.inner?.[f]('translate', t)[i] ?? 0))
const lit = (e, css, t) => (e.inner ?? e.node).screen(css, t)[0]
// 两层盒子的元素。gaps：每次交到合成线程的那一刻，交之前和交之后画面差多少
function boxes(P, two = true, key = 'e') {
  const e = P.E.element(key), a = fakeNode(), b = two ? fakeNode() : null; P.nodes.push(a, ...(b ? [b] : [])); e.attach(a, b)
  const w = { e, gaps: [], at: t => sum(e, t, 'screen'), size: t => lit(e, 'scale', t), prev: null }
  return w
}
// 新的一截头一帧就画出走了一格的样子（lead），那一格是有意的，量跳的时候减掉
const head = (n, css, t, old) => { const a = n?.sent?.anims.filter(a => css in a.frames).at(-1); if (!a || old.has(a) || !(a.opts.delay < 0)) return [0, 0]; const from = a.frames[css][0].match(/-?\d+(\.\d+)?(e-?\d+)?/g).map(Number); return played(a, css, t).map((x, i) => x - from[i]) }
const watch = (P, ws) => { P.sent = t => { for (const w of ws) if (w.e.node?.sent) w.prev = { t, p: w.at(t), s: w.size(t), old: new Set([w.e.node, w.e.inner].flatMap(n => n?.sent?.anims ?? [])) } }; const frame = P.frame; P.frame = () => { frame(); for (const w of ws) if (w.prev) { const { t, p, s, old } = w.prev, { node, inner } = w.e, h = [head(node, 'translate', t, old), head(node, 'transform', t, old), head(inner, 'translate', t, old)], q = w.at(t).map((x, i) => x - h.reduce((a, l) => a + (l[i] ?? 0), 0)), z = w.size(t) === undefined ? undefined : w.size(t) - head(inner ?? node, 'scale', t, old)[0]; w.gaps.push({ t, pos: Math.hypot(p[0] - q[0], p[1] - q[1]), size: Math.abs((s ?? 1) - (z ?? 1)) }); w.prev = null } } }

test('另起一条：随便改终点、随便堵，交到合成线程的那一刻画面不跳，最后停在终点', () => {
  const r = rng(71); let worst = 0, bends = 0
  for (let n = 0; n < 250; n++) page({}, P => {
    P.lag = r.pick([0, 4, 12]); const w = boxes(P), a = P.E.begin(), [x, y] = ['x', 'y'].map(k => w.e.cell(k)); watch(P, [w]); a.to(x, 0, { from: r.in(-200, 200) }).to(y, 0, { from: 0 }); P.run(50); let to = [0, 0]
    for (let i = 0; i < 7; i++) { to = [r.in(-900, 900), r.flip(.5) ? r.in(-500, 500) : to[1]]; if (r.flip(.3)) P.block(r.in(1, 15)); P.E.batch(() => { a.to(x, to[0]).to(y, to[1]) }); if (r.flip(.6)) P.block(r.in(5, 260)); P.run(r.in(50, 700)); bends += w.e.engine.runner.report().some(g => g.kinds.includes('step')) }
    for (const g of w.gaps) worst = Math.max(worst, g.pos); P.run(200); for (let i = 0; i < 20; i++) { P.frame(); const p = w.at(P.now); near(p[0], x.y(P.now), .4, '账和画面 x'); near(p[1], y.y(P.now), .4, '账和画面 y') }
    P.run(2000); const p = w.at(P.now); near(p[0], to[0], .05); near(p[1], to[1], .05); assert.equal(P.R.raf, 0); assert.equal(P.R.pending.size, 0); assert.equal(w.e.node.anims.length + w.e.inner.anims.length, 0, '动画都拿掉了')
  })
  assert.ok(worst < .4, '最多跳了 ' + worst); assert.ok(bends > 1000, '另起了 ' + bends)
})
test('改得比浏览器回话还快：两层都占着就先欠着，听到了再走。不猜，所以不跳', () => {
  const r = rng(73); let worst = 0, owed = 0
  for (let n = 0; n < 250; n++) page({}, P => {
    P.lag = r.pick([0, 8, 16]); const w = boxes(P), a = P.E.begin(), x = w.e.cell('x'); w.e.node.slow = w.e.inner.slow = r.pick([1, 2, 4]); watch(P, [w]); a.to(x, 0); P.run(50); let to = 0
    for (let i = 0; i < 14; i++) { to = r.in(-600, 600); a.to(x, to); if (r.flip(.2)) P.block(r.in(5, 60)); owed += [...P.R.pending].some(s => s.steps.some(p => !p.anim)); for (let k = r.int(1, 3); k--;) P.frame() }
    P.run(300); for (let i = 0; i < 10; i++) { P.frame(); near(w.at(P.now)[0], x.y(P.now), .4, '账和画面') } for (const g of w.gaps) worst = Math.max(worst, g.pos); P.run(2500); near(w.at(P.now)[0], to, .05); assert.equal(P.R.raf, 0); assert.equal(P.R.pending.size, 0)
  })
  assert.ok(worst < .4, '最多跳了 ' + worst); assert.ok(owed > 200, '欠过 ' + owed)
})
test('一批改动里钟自己也在走（线程被挂起一下）：还算同一刻，不会对不上账、退回去猜起点', () => {
  const r = rng(76); let worst = 0, guess = 0
  for (let n = 0; n < 250; n++) page({}, P => {
    P.lag = r.pick([0, 16, 33]); const w = boxes(P), a = P.E.begin(), [x, y] = ['x', 'y'].map(k => w.e.cell(k)); w.e.node.slow = w.e.inner.slow = r.pick([2, 3, 4]); watch(P, [w]); a.to(x, 0).to(y, 0); P.run(50); const slip = r.pick([0, .1]); P.slip = () => r.flip(.02) ? r.in(.5, 6) : slip
    for (let i = 0; i < 8; i++) { P.E.batch(() => a.to(x, r.in(-600, 600)).to(y, r.in(-400, 400))); if (r.flip(.3)) P.block(r.in(1, 40)); for (let k = r.int(0, 3); k--;) P.frame() }
    P.run(300); for (const g of w.gaps) worst = Math.max(worst, g.pos); guess += P.E.log.filter(l => l.guess).length
  })
  assert.equal(guess, 0, '猜了几次'); assert.ok(worst < 1, '最多跳了 ' + worst)
})
// 甩一下和换规律的写明了起点，交晚一格就补一格的路，这里不查跳；要查的是没有拿猜的起点去算
test('起点还没听到就要整条重编（整个平移、甩一下、换规律、挂上转个不停的）：那一截留着接着放，不猜', () => {
  for (const [name, f, tol] of [['平移', ({ P, a, x, y, r }) => { const d = [r.in(-80, 80), r.in(-80, 80)]; P.E.batch(() => [x, y].forEach((c, i) => { const { b, w } = P.E.state(c); a.to(c, c.top.to + d[i], { from: b + d[i], v: w }) })); return d }, .4], ['甩一下', ({ a, x, r }) => a.to(x, r.in(-600, 600), { v: 1 }), Infinity], ['换规律', ({ a, x, r }) => a.to(x, r.in(-600, 600), { law: glide }), Infinity], ['转个不停', ({ host, x, v, on }) => { if (!on.rule) on.rule = host.rule({ on: x, op: 'add', inputs: [v], fn: b => 20 * b }) }, 8]]) {
    const r = rng(77); let worst = 0, unsure = 0, guess = 0
    for (let n = 0; n < 150; n++) page({}, P => {
      P.lag = r.pick([0, 16, 33]); const w = boxes(P), a = P.E.begin(), host = P.E.begin(), v = P.E.value('v'), [x, y] = ['x', 'y'].map(k => w.e.cell(k)), on = {}; host.feed(v, cycle(500, p => Math.sin(2 * Math.PI * p)), { change: 'now' }); w.e.node.slow = w.e.inner.slow = r.pick([2, 3]); watch(P, [w]); a.to(x, 0).to(y, 0); P.run(50)
      for (let i = 0; i < 6; i++) { P.E.batch(() => a.to(x, r.in(-600, 600)).to(y, r.in(-400, 400))); for (let k = r.int(1, 3); k--;) P.frame(); unsure += [...P.R.pending].some(s => s.steps.some(p => p.seen && !p.sure)); const d = f({ P, a, host, x, y, v, r, on }); if (r.flip(.3)) P.block(r.in(1, 50)); const n0 = w.gaps.length; P.frame(); for (const g of w.gaps.slice(n0)) worst = Math.max(worst, Math.abs(g.pos - (Array.isArray(d) ? Math.hypot(...d) : 0))); for (let k = r.int(0, 2); k--;) P.frame() }
      P.run(400); guess += P.E.log.filter(l => l.guess).length; for (let i = 0; i < 10; i++) { P.frame(); near(w.at(P.now)[0], x.y(P.now), .6, name + '：账和画面') } if (!on.rule) { P.run(2500); near(w.at(P.now)[0], x.y(P.now), .05); assert.equal(P.R.raf, 0); assert.equal(P.R.pending.size, 0); assert.equal(w.e.node.anims.length + w.e.inner.anims.length, 0, name + '：动画都拿掉了') } else { P.run(6000); for (let i = 0; i < 10; i++) { P.frame(); near(w.at(P.now)[0], x.y(P.now), .6, name + '：过了几次续期还对得上') } }
    })
    assert.equal(guess, 0, name + '：猜了几次'); assert.ok(worst < tol, `${name}：最多跳了 ${worst}`); assert.ok(unsure > 100, `${name}：没听到就改的有 ${unsure}`)
  }
})
test('对照：只有一层盒子时，同样堵一下就会跳。这条测试看得见跳', () => page({}, P => {
  const w = boxes(P, false), a = P.E.begin(); watch(P, [w]); a.to(w.e.cell('x'), 0); P.run(50); a.to(w.e.cell('x'), 600); P.run(100); a.to(w.e.cell('x'), -300); P.block(80); P.run(100); assert.ok(Math.max(...w.gaps.map(g => g.pos)) > 100)
}))
test('一帧里连着改几次，中间一次都没画出来：合成一条，从静止出发，不带上白过的时间', () => page({}, P => {
  const w = boxes(P), a = P.E.begin(), x = w.e.cell('x'), s = w.e.cell('scale'); watch(P, [w]); a.to(x, 0).to(s, 1); P.run(50)
  a.to(x, 600).to(s, 2); P.block(120); a.to(x, 500).to(s, 3); P.block(90); P.frame(); assert.equal(w.e.node.anims.length + w.e.inner.anims.length, 2, '位置一条，大小一条'); near(w.at(P.now)[0], 500 * ease(P.STEP), .1); near(w.size(P.now), 1 + 2 * ease(P.STEP), .001)
  P.run(100); near((w.size(P.now) - 1) / 2, w.at(P.now)[0] / 500, .003, '大小和位置走到同一处'); for (const g of w.gaps) { assert.ok(g.pos < .3); assert.ok(g.size < .003) } P.run(3000); near(w.at(P.now)[0], 500, .05); near(w.size(P.now), 3, .001)
}))
test('交出去的头一帧就看得见动：从静止出发、半路改终点都是，账也按这个记', () => page({}, P => {
  const w = boxes(P), a = P.E.begin(), x = w.e.cell('x'); a.to(x, 0); P.run(50); a.to(x, 600); P.block(9); P.frame(); near(w.at(P.now)[0], 600 * ease(P.STEP), .3); P.run(100); const t0 = P.E.log.find(l => l.step).t0
  a.to(x, -300); P.block(120); P.frame(); near(w.at(P.now)[0], 600 * ease(P.now - t0) - 900 * ease(P.STEP), .4); P.run(40); for (let i = 0; i < 20; i++) { P.frame(); near(w.at(P.now)[0], x.y(P.now), .3, '账和画面') }
}))
test('从静止被甩出去（带着速度起步、终点没变）：头一帧也看得见，走完回到原处，账和画面一致', () => page({}, P => {
  const w = boxes(P), a = P.E.begin(), s = w.e.cell('scale'); a.to(s, 1); P.run(50); a.to(s, 1, { v: -.06 * K * Math.E }); P.frame(); const first = 1 - w.size(P.now); assert.ok(first > .025, '头一帧只缩了 ' + first); let deep = 1
  for (let i = 0; i < 20; i++) { P.frame(); deep = Math.min(deep, w.size(P.now)); near(w.size(P.now), s.y(P.now), .001) } near(deep, .94, .002); P.run(2000); near(w.size(P.now), 1, .001)
}))
test('头一次动就堵住：也从静止出发，不丢开头', () => page({}, P => {
  const w = boxes(P), a = P.E.begin(), [x, s] = ['x', 'scale'].map(n => w.e.cell(n)); watch(P, [w]); P.frame(); a.to(x, 600).to(s, 2); P.block(150); P.run(60); assert.ok(w.gaps.every(g => g.pos < .1 && g.size < .001)); near(w.at(P.now)[0] / 600, w.size(P.now) - 1, .002); assert.ok(w.at(P.now)[0] < 200); P.run(2000); near(w.at(P.now)[0], 600, .05)
}))
test('大小和透明度半路改终点：三格以内交上去都不跳，拐弯比位置晚三格', () => {
  const r = rng(72); let worst = 0
  for (let n = 0; n < 120; n++) page({}, P => {
    const w = boxes(P), a = P.E.begin(), s = w.e.cell('scale'); watch(P, [w]); a.to(s, 1); P.run(50); let to = 1
    for (let i = 0; i < 5; i++) { to = r.in(.5, 3); a.to(s, to); if (r.flip(.6)) P.block(r.in(1, 30)); P.run(r.in(60, 500)) } for (const g of w.gaps) worst = Math.max(worst, g.size); P.run(2500); near(w.size(P.now), to, .001)
  })
  assert.ok(worst < .004, '最多跳了 ' + worst)
})
test('半路改大小，头一段几时开始浏览器还没说：先欠着，听到了再换。不猜，所以不跳', () => {
  const r = rng(74); let worst = 0, owed = 0
  for (let n = 0; n < 250; n++) page({}, P => {
    P.lag = r.pick([0, 8, 16]); const w = boxes(P), a = P.E.begin(), s = w.e.cell('scale'); w.e.node.slow = w.e.inner.slow = r.pick([1, 2, 4]); watch(P, [w]); a.to(s, 1); P.run(50); let to = 1
    for (let i = 0; i < 12; i++) { to = r.in(.5, 3); a.to(s, to); if (r.flip(.2)) P.block(r.in(5, 30)); owed += [...P.R.pending].some(s => s.owe); for (let k = r.int(1, 4); k--;) P.frame() }
    P.run(300); for (let i = 0; i < 10; i++) { P.frame(); near(w.size(P.now), s.y(P.now), .002, '账和画面') } for (const g of w.gaps) worst = Math.max(worst, g.size); P.run(2500); near(w.size(P.now), to, .001); assert.equal(P.R.raf, 0); assert.equal(P.R.pending.size, 0)
  })
  assert.ok(worst < .004, '最多跳了 ' + worst); assert.ok(owed > 100, '欠过 ' + owed)
})
test('点的时候已经在路上的那一帧，画的是比此刻早的时刻：换上去的也照原来的画，不画快一截', () => {
  for (const [name, css, k, f, two] of [['大小改终点', 'scale', 400, (a, c) => a.to(c, .5)], ['位置两层都占着，并一条', 'translate', 1, (a, c) => a.to(c, -500), true], ['挂着转个不停的，改大小', 'scale', 400, (a, c) => a.to(c, .5), false, true], ['转个不停的到期再续', 'scale', 400, null, false, true]]) page({ lease: 400 }, P => {
    const w = boxes(P), a = P.E.begin(), host = P.E.begin(), v = P.E.value('v'), c = w.e.cell(css === 'scale' ? 'scale' : 'x'), at = t => css === 'scale' ? w.size(t) : w.at(t)[0]; host.feed(v, cycle(500, p => Math.sin(2 * Math.PI * p)), { change: 'now' }); if (name.includes('转个不停')) host.rule({ on: c, op: 'mul', inputs: [v], fn: b => 1 + .05 * b, change: 'now' })
    a.to(c, 1); P.run(50); a.to(c, 3 * (css === 'scale' ? 1 : 300)); P.run(two ? 60 : 90); if (two) { a.to(c, 200); P.run(60) } P.block(11); const early = [2, 6, 11].map(d => P.now - d), was = early.map(at), n = w.e.inner.anims.length
    if (f) f(a, c); else { const seen = w.e.inner.anims[0]; for (let i = 0; i < 40 && w.e.inner.anims[0] === seen; i++) { P.now += 5; const t = P.now; early.splice(0, 3, t - 2, t - 6, t - 11); was.splice(0, 3, ...early.map(at)); P.frame() } assert.notEqual(w.e.inner.anims[0], seen, '没续') }
    for (const q of P.nodes) q.send(P.now); early.forEach((t, i) => near(at(t) * k, (was[i] - (two ? 700 * ease(P.STEP + t - P.now) : 0)) * k, 1, `${name}，早 ${P.now - t} 毫秒`)); // 新的一截头一帧走了一格（lead），是有意的
    assert.ok(Math.abs(at(P.now) - at(P.now - 11)) * k > 3, name + '：当时没在动，看不出来')
  })
})
test('飞着的时候整个平移（写明起点，带着原来的速度）：已经在路上的那一帧也跟着移，接得上', () => {
  for (const [name, css, by, two] of [['一条在放', 'translate', 150, false], ['两条叠着', 'translate', 150, true], ['大小', 'scale', .5, false]]) page({}, P => {
    const w = boxes(P), a = P.E.begin(), c = w.e.cell(css === 'scale' ? 'scale' : 'x'), k = css === 'scale' ? 400 : 1, at = t => css === 'scale' ? w.size(t) : w.at(t)[0]; a.to(c, css === 'scale' ? 1 : 0); P.run(50); a.to(c, css === 'scale' ? 3 : 600); P.run(90); if (two) { a.to(c, -200); P.run(60) } P.block(11)
    const early = [2, 6, 11].map(d => P.now - d), was = early.map(at), { b, w: v } = P.E.state(c); assert.ok(Math.abs(v) * k * 10 > 3, name + '：当时没在动，看不出来'); a.to(c, c.top.to + by, { from: b + by, v }); for (const q of P.nodes) q.send(P.now); early.forEach((t, i) => near(at(t) * k, (was[i] + by) * k, 1, `${name}，早 ${P.now - t} 毫秒`))
  })
})
test('朝同一处再说一遍：半路上、约好了转弯还没转、已经停了，都什么也不动', () => page({}, P => {
  const w = boxes(P), a = P.E.begin(), x = w.e.cell('x'), s = w.e.cell('scale'), all = () => [...w.e.node.anims, ...w.e.inner.anims]; a.to(x, 0).to(s, 1); P.run(50); a.to(x, 600).to(s, 2)
  const again = (msg, X, S) => { const was = all(), y = [x.y(P.now + 100), s.y(P.now + 100)]; a.to(x, X).to(s, S); assert.deepEqual(all(), was, msg); near(x.y(P.now + 100), y[0], 1e-9, msg); near(s.y(P.now + 100), y[1], 1e-9, msg) }
  P.run(100); again('半路上', 600, 2); a.to(x, 100).to(s, 1.5); P.run(20); again('约好了转弯', 100, 1.5); P.run(400); again('快停了', 100, 1.5); P.run(2000); again('停了', 100, 1.5); assert.equal(all().length, 0); const one = boxes(P, false, 'one'), o = one.e.cell('x'); a.to(o, 0); P.run(50); a.to(o, 600); P.run(100); const was = one.e.node.anims[0]; a.to(o, 600); assert.equal(one.e.node.anims[0], was, '只有一层盒子的，也不重编'); P.run(2000); // 说几遍都不花钱
  near(w.at(P.now)[0], 100, .05); near(w.size(P.now), 1.5, .001)
}))
test('半路上一格一改大小：约好的转弯一次接一次，不会改得越勤越不动；哪一次交晚了也不跳', () => {
  for (const block of [0, 20, 40]) page({}, P => {
    const w = boxes(P), a = P.E.begin(), s = w.e.cell('scale'), x = w.e.cell('x'); watch(P, [w]); a.to(s, 1).to(x, 0); P.run(50); a.to(s, 2).to(x, 100); P.run(120)
    const past = []; for (let i = 0; i < 30; i++) { a.to(s, 2 + i / 10).to(x, 100 + i * 10); if (i % 7 === 3) P.block(block); P.frame(); past.push([P.now, w.at(P.now)[0]]) } const [t0, x0] = past.findLast(([t]) => t <= P.now - 48 - P.STEP), [t1, x1] = past.find(([t]) => t > P.now - 48 - P.STEP); near((w.size(P.now) - 1) * 100, x0 + (x1 - x0) * (P.now - 48 - P.STEP - t0) / (t1 - t0), 4, '比位置晚三格，加上等那一帧交出去的一格，不是站着不动'); for (const g of w.gaps) assert.ok(g.size < .003, '跳了 ' + g.size); P.run(2500); near(w.size(P.now), 4.9, .002)
  })
})
test('state 的 b、w 是没算规则的基准：拿它们接着走，画面不跳；拿画面上的数，规则就算了两遍', () => page({}, P => {
  const w = boxes(P), a = P.E.begin(), host = P.E.begin(), x = w.e.cell('x'), z = P.E.value('zoom', { initial: 40 }); host.rule({ on: x, op: 'add', inputs: [z], fn: q => q, change: 'now' }); watch(P, [w]); a.to(x, 0, { from: 0 }); P.run(50); a.to(x, 600); P.run(150)
  const { y, v, b, w: vel } = P.E.state(x); near(y, b + 40, 1e-9); near(v, vel, 1e-3); P.E.batch(() => a.to(x, b, { v: vel })); near(x.y(P.now), y, 1e-9); P.run(2000); near(w.at(P.now)[0], y, .05, '停在站住的地方'); for (const g of w.gaps) assert.ok(g.pos < 1, '跳了 ' + g.pos)
}))
test('只有“只换了终点”才另起：换了规律、延迟出发、挂上转个不停的，都整条重编，账和画面还是一致', () => {
  for (const [name, f, kind] of [['照常', (a, x) => a.to(x, -200), 'step'], ['换了规律', (a, x) => a.to(x, -200, { law: glide }), 'once'], ['延迟出发', (a, x) => a.to(x, -200, { delay: 80 }), 'once'], ['甩出去', (a, x) => a.to(x, -200, { v: 3 }), 'once'], ['转个不停', (a, x, host, v) => host.rule({ on: x, op: 'add', inputs: [v], fn: b => 20 * b }), 'lease'], ['终点没变', (a, x) => a.to(x, 600), 'step']])
    page({}, P => {
      const w = boxes(P), a = P.E.begin(), host = P.E.begin(), x = w.e.cell('x'), v = P.E.value('v'); host.feed(v, cycle(500, p => Math.sin(2 * Math.PI * p)), { change: 'now' }); watch(P, [w]); a.to(x, 0); P.run(50); a.to(x, 600); P.run(120); f(a, x, host, v); if (name === '延迟出发') P.frame(); assert.equal(P.R.report().find(g => g.group.endsWith('translate')).kinds[0], kind, name)
      for (let i = 0; i < 60; i++) { P.frame(); if (i > 2) near(w.at(P.now)[0], x.y(P.now), .4, name) } if (['step', 'lease'].includes(kind) || name === '延迟出发') for (const g of w.gaps) assert.ok(g.pos < 1, `${name} 跳了 ${g.pos}`)
    })
})
test('放在“整场变暗”下面也对：乘着一个停稳的数，照样另起，账补得准', () => page({}, P => {
  P.lag = 9; const w = boxes(P), a = P.E.begin(), x = w.e.cell('x'), z = P.E.value('zoom', { initial: .5 }); a.rule({ on: x, op: 'mul', inputs: [z], fn: q => q, change: 'now' }); watch(P, [w]); a.to(x, 0); P.run(50); a.to(x, 800); P.block(70); P.run(120); a.to(x, 100); assert.equal(P.R.report().find(g => g.group.endsWith('translate')).kinds[0], 'step'); P.block(70)
  for (let i = 0; i < 40; i++) { P.frame(); if (i > 1) near(w.at(P.now)[0], x.y(P.now), .3) } P.run(2000); near(w.at(P.now)[0], 50, .05)
}))
test('大小和横向大小一起变：相乘的不套标准曲线，账和画面一致', () => {
  const { E, at } = world(), a = E.begin(), e = E.element('e'), [s, sx] = ['scale', 'scaleX'].map(n => e.cell(n)); at(0); E.batch(() => a.to(s, 2).to(sx, 2)); const p = compile([s, sx], 0); assert.equal(p.kind, 'once'); assert.equal(compile([s], 0).kind, 'curve')
  const mid = f => { let i = 1; while (p.frames[i][0] < f) i++; const [o, A] = p.frames[i - 1], [q, B] = p.frames[i], k = (f - o) / (q - o), v = ([u, w]) => u * w; return v(A) + (v(B) - v(A)) * k }; for (const f of [.05, .15, .3, .5]) near(mid(f), s.y(f * p.duration) * sx.y(f * p.duration), .003)
})

// ---- 总循环：一处抛错，别的照走 ----
const quiet = f => { const old = [console.error, globalThis.reportError]; const seen = []; console.error = e => seen.push(e); globalThis.reportError = undefined; try { f(seen) } finally { [console.error, globalThis.reportError] = old } }
test('写的时候、读现场值的时候、规则里抛错：只停那一样，报一次，别的走到终点，循环照样会睡', () => quiet(seen => page({ mode: 'loop' }, P => {
  const { E } = P, a = E.begin(), host = E.begin(), bad = E.element('bad').attach(fakeNode()), ok = E.element('ok').attach(fakeNode()), odd = E.element('odd').attach(fakeNode()), mic = E.value('mic'), v = E.value('v'); let n = 0, fixed = false
  E.prop('hue', { eps: .1, write: (node, x) => { if (x > 30 && !fixed) throw new Error('写坏了'); node.style.setProperty('hue', x) } }); host.feed(mic, { read: () => { if (++n > 5) throw new Error('麦克风没了'); return n }, wake: () => () => {} }, { change: 'now' }); host.rule({ on: odd.cell('x'), op: 'add', inputs: [mic], fn: q => q }); host.rule({ on: E.element('rule').attach(fakeNode()).cell('x'), op: 'add', inputs: [v], fn: q => { if (q > .5) throw new Error('规则坏了'); return q } })
  a.to(bad.cell('hue'), 300).to(ok.cell('x'), 500).to(odd.cell('x'), 100).to(v, 1); P.run(3000)
  near(ok.node.shown('translate', P.now)[0], 500, .1); near(odd.node.shown('translate', P.now)[0], 105, .1, '停在最后读到的数'); assert.deepEqual(seen.map(e => e.message).sort(), ['写坏了', '规则坏了', '麦克风没了'].sort()); assert.equal(P.R.raf, 0)
  a.to(ok.cell('x'), 0); P.run(2000); near(ok.node.shown('translate', P.now)[0], 0, .1, '出过错以后还能动'); fixed = true; a.to(bad.cell('hue'), 10); P.run(2000); near(bad.node.shown('hue')[0], 10, .2, '改好了就接着走')
})))
test('使用者挂的每帧回调抛错：下一帧照来', () => page({ mode: 'loop' }, P => {
  const e = P.E.element('e').attach(fakeNode()); let n = 0; P.R.onframe = () => { if (++n === 3) throw new Error('回调坏了') }; P.E.begin().to(e.cell('x'), 300); let threw = 0; for (let i = 0; i < 120; i++) try { P.frame() } catch { threw++ } assert.equal(threw, 1); near(e.node.shown('translate', P.now)[0], 300, .1); assert.equal(P.R.raf, 0)
}))

// ---- 拿走、删掉：停在眼下，不会亮回来 ----
for (const mode of ['comp', 'loop']) test(`半路拿走节点、删掉元素：样式停在那一刻的画面上（${mode}）`, () => page({ mode }, P => {
  for (const how of ['detach', 'release']) for (const two of [false, true]) {
    const w = boxes(P, two, how + two), { e } = w, a = P.E.begin(), node = e.node, inner = e.inner; a.to(e.cell('opacity'), 1, { from: 1 }).to(e.cell('x'), 0, { from: 0 }); P.run(50); a.to(e.cell('opacity'), 0).to(e.cell('x'), 400); P.run(150); a.to(e.cell('x'), 100); P.run(60); const was = [sum(e, P.now, 'shown')[0], (inner ?? node).shown('opacity', P.now)[0]]; e[how]()
    const at = [node, inner].filter(Boolean).reduce((x, n) => x + (n.shown('translate', P.now)[0] ?? 0) + (n.shown('transform', P.now)[0] ?? 0), 0), dim = (inner ?? node).shown('opacity', P.now)[0]; assert.ok(was[1] < .7 && was[1] > .02); const slack = mode === 'loop' ? 8 : .3; near(at, was[0], slack, how); near(dim, was[1], mode === 'loop' ? .05 : .01, how); assert.equal(node.anims.length + (inner?.anims.length ?? 0), 0)
  }
  P.run(3000); assert.equal(P.R.raf, 0)
}))
test('拿走再挂上别的盒子：接着原来的走，画面不断', () => page({}, P => {
  const w = boxes(P), { e } = w, a = P.E.begin(), x = e.cell('x'); a.to(x, 0); P.run(50); a.to(x, 500); P.run(150); const y = x.y(P.now), n = [fakeNode(), fakeNode()]; e.detach(); e.attach(...n); near(sum(e, P.now, 'shown')[0], y, .3); P.run(3000); near(sum(e, P.now, 'shown')[0], 500, .05); assert.equal(n[0].anims.length + n[1].anims.length, 0)
  a.to(x, 0); P.run(100); const m = [fakeNode(), fakeNode()], z = x.y(P.now); e.attach(...m); near(sum(e, P.now, 'shown')[0], z, .3, '不先拿走、直接换'); assert.equal(n[0].anims.length + n[1].anims.length, 0); P.run(3000); near(sum(e, P.now, 'shown')[0], 0, .05)
}))

// ---- 东西多：只把带头的和刚点的交给浏览器 ----
test('一下子两百样：带头的和刚点的进合成线程，其余在循环里走完，不造动画；转个不停的过几帧还是交出去', () => page({}, P => {
  const { E, R } = P, a = E.begin(), host = E.begin(), beat = E.value('beat'); let made = 0; host.feed(beat, cycle(500, p => Math.sin(2 * Math.PI * p)), { change: 'now' }); const list = Array.from({ length: 200 }, (_, i) => { const n = fakeNode(), f = n.animate; n.animate = (...q) => { made++; return f(...q) }; return E.element('c' + i).attach(n) }); for (const e of list.slice(190)) host.rule({ on: e.cell('x'), op: 'add', inputs: [beat], fn: b => b, change: 'now' })
  P.run(100); made = 0; R.leads = new Set(['c0', 'c7']); E.batch(() => { for (const e of list) a.to(e.cell('x'), 300) }); assert.equal(made, 2); assert.deepEqual(list.filter(e => e.cell('x').path === 'comp').map(e => e.key), ['c0', 'c7']); P.run(200); assert.ok(made <= 12, '造了 ' + made); assert.equal(list[195].cell('x').path, 'comp'); assert.equal(list[50].cell('x').path, 'loop')
  E.batch(() => { for (const e of list) a.to(e.cell('x'), -300) }); P.run(3000); for (const e of list.slice(0, 190)) near(e.node.shown('translate', P.now)[0], -300, .1); assert.equal(R.raf, 0); made = 0; a.to(list[50].cell('x'), 0); assert.equal(made, 1, '之后单独动一张，照样交给浏览器')
}))
test('走完循环的那张有两层盒子：下一次单独动，照样另起一条，堵着也不跳', () => page({ instant: 1 }, P => {
  const ws = ['a', 'b', 'c'].map(k => boxes(P, true, k)), a = P.E.begin(); watch(P, ws); P.E.batch(() => { for (const w of ws) a.to(w.e.cell('x'), 0, { from: 5 }) }); P.run(100); P.E.batch(() => { for (const w of ws) a.to(w.e.cell('x'), 200) }); assert.equal(ws[1].e.cell('x').path, 'loop'); P.run(2000); a.to(ws[1].e.cell('x'), 700); assert.equal(P.R.report().filter(g => g.kinds.includes('step')).length, 1); P.block(150); P.run(300); assert.ok(Math.max(...ws[1].gaps.slice(-15).map(g => g.pos)) < .3)
}))
test('同组的第二个元素在主线程长时间阻塞后起步，两者都能到达终点', () => {
  for (const ms of [100, 900, 1000, 1010, 1300, 3000]) page({}, P => {
    const a = P.E.begin()
    const pair = ['one', 'two'].map(name => {
      const outer = fakeNode(), inner = fakeNode()
      P.nodes.push(outer, inner)
      return P.E.element(name, { group: 'pair' }).attach(outer, inner)
    })
    a.to(pair[0].cell('x'), 300)
    P.block(ms)
    a.to(pair[1].cell('x'), 50)
    assert.ok(![...P.R.groups.values()].some(g => g.broken), '阻塞了 ' + ms + ' 毫秒')
    P.run(2500)
    pair.forEach((e, i) => near(sum(e, P.now, 'screen')[0], i ? 50 : 300, .02))
    assert.equal(P.R.pending.size, 0)
    assert.ok(P.nodes.every(n => !n.anims.length))
  })
})
