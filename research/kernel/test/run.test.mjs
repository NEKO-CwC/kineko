// README 第二节第 6 条：停一起停；换路；睡
import test from 'node:test'
import assert from 'node:assert/strict'
import { cycle } from '../motion.js'
import { fakeNode, page } from './page.mjs'
import { after, push, rng } from './tools.mjs'

const near = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} 和 ${b} 差 ${Math.abs(a - b)}，容许 ${tol}`)
const x = (e, P) => e.node.shown('translate', P.now)[0]
// 两样读同一个值，一组；画面上 b 永远是 2a
function pair(P) { const { E } = P, open = E.value('open', { eps: .001 }), [a, b] = ['a', 'b'].map(k => E.element(k, { group: 'g' }).attach(fakeNode())), host = E.begin(), act = E.begin(); E.batch(() => { host.rule({ on: a.cell('x'), op: 'add', inputs: [open], fn: p => 100 * p, change: 'now' }); host.rule({ on: b.cell('x'), op: 'add', inputs: [open], fn: p => 200 * p, change: 'now' }) }); P.look = () => ({ a: x(a, P), b: x(b, P) }); return { open, act } }

for (const stale of [false, true]) for (const [name, stall] of [['两帧之间', P => P.block(200)], ['事件处理里', (P, w) => { P.block(5); w.act.to(w.open, 1.5); P.block(200) }], ['停完马上来事件', (P, w) => { P.block(200); w.act.to(w.open, 1.5); P.block(3) }], ['停、来事件、又停', (P, w) => { P.block(200); w.act.to(w.open, 1.5); P.block(200) }], ['停 380 毫秒', P => P.block(380)]])
  test(`6 停一起停（${name}${stale ? '，老时间戳' : ''}）：第一帧只走一步，之后追上，两样的关系不变，停稳就睡`, () => page({ mode: 'loop' }, P => {
    P.stale = stale; const w = pair(P); w.act.to(w.open, 1); P.run(120); const n = P.seen.length; stall(P, w); P.run(1500); const s = P.seen
    for (const q of s) near(q.b, 2 * q.a, .003, '关系'); near(s[n].τ - s[n - 1].τ, P.STEP, name === '停完马上来事件' ? P.STEP * 1.5 : stale ? P.STEP + .01 : 5.01, '第一帧') // 事件里已经认出停顿的，到下一帧之间钟照走，所以多一点
    for (let i = n; i < s.length; i++) { assert.ok(s[i].τ >= s[i - 1].τ, '钟倒着走'); assert.ok(s[i].τ - s[i - 1].τ < P.STEP * 3.3, '一帧走了 ' + (s[i].τ - s[i - 1].τ)) }
    near(s.at(-1).a, 100 * w.open.y(1e6), .1); assert.ok(P.R.stalls.length >= 1); assert.equal(P.R.raf, 0)
  }))
test('6 停一起停：连着停两次，每次都只走一步；停 900 毫秒也不跳', () => page({ mode: 'loop' }, P => {
  const w = pair(P); w.act.to(w.open, 1); P.run(100); for (const ms of [200, 200]) { const n = P.seen.length; P.block(ms); P.frame(); near(P.seen[n].τ - P.seen[n - 1].τ, P.STEP, .01) }
  P.run(1500); w.act.to(w.open, 0); P.run(100); const n = P.seen.length; P.block(900); P.run(2000); for (let i = n; i < P.seen.length; i++) assert.ok(Math.abs(P.seen[i].a - P.seen[i - 1].a) < 22, '跳了 ' + (P.seen[i].a - P.seen[i - 1].a)); near(P.seen.at(-1).a, 0, .1); near(P.seen.at(-1).b, 0, .2)
}))
test('换路：合成线程和循环来回换，画面和账一直对得上', () => {
  const r = rng(31); const paths = new Set()
  for (let n = 0; n < 40; n++) page({ instant: r.pick([0, 48]) }, P => {
    const { E } = P, e = E.element('e').attach(fakeNode()), c = e.cell('x'), host = E.begin(), a = E.begin(), beat = E.value('beat'), vol = E.value('vol'); host.feed(beat, cycle(500, p => Math.cos(2 * Math.PI * p)), { change: 'now' }); host.feed(vol, { read: () => 3 }, { change: 'now' }); host.rule({ on: c, op: 'mul', inputs: [beat], fn: b => 1 + .1 * b, change: 'now' })
    const check = m => { paths.add(c.path); near(x(e, P), c.y(P.now), .25, m + ' ' + c.path) }
    for (let i = 0; i < 6; i++) { a.to(c, r.in(-400, 400)); check('打断'); for (let k = r.int(2, 30); k--;) { P.frame(); check('走着') } const q = host.rule({ on: c, op: 'add', inputs: [vol], fn: v => v }); assert.equal(c.path, 'loop'); check('挂现场的'); for (let k = r.int(2, 30); k--;) { P.frame(); check('现场') } q.drop(); check('撤掉') }
  }); assert.deepEqual([...paths].sort(), ['comp', 'loop'])
})
test('换路：组里有一样现场的，整组进循环；撤走或拿走它，整组交出去', () => page({}, P => {
  const { E } = P, [a, b, c] = ['a', 'b', 'c'].map(k => E.element(k, { group: 'g' }).attach(fakeNode())), host = E.begin(), act = E.begin(), vol = E.value('vol'), paths = () => [a, b].map(e => e.cell('x').path).join(); E.prop('hue', { eps: .1, write: (n, v) => n.style.setProperty('hue', v) }); host.feed(vol, { read: () => 1 })
  act.to(a.cell('x'), 500); act.to(b.cell('x'), 500); assert.equal(paths(), 'comp,comp'); const r = host.rule({ on: b.cell('x'), op: 'add', inputs: [vol], fn: v => v }); assert.equal(paths(), 'loop,loop'); r.drop(); assert.equal(paths(), 'comp,comp'); act.to(c.cell('hue'), 90); assert.equal(paths(), 'loop,loop'); P.run(50); c.detach(); assert.equal(paths(), 'comp,comp'); P.run(3000); near(x(a, P), 500, .02); assert.equal(P.R.raf, 0)
}))
test('睡：现场的值带 wake 时能睡能醒，不带就一直守着；睡着时变了的数不会让画面跳', () => page({}, P => {
  const { E, R } = P, e = E.element('e').attach(fakeNode()), host = E.begin(), vol = E.value('vol'); let level = 1, cb = null, off = 0; host.feed(vol, { read: () => level, wake: f => { cb = f; return () => { off++ } } }); host.rule({ on: e.cell('x'), op: 'add', inputs: [vol], fn: v => 10 * v })
  P.run(2000); assert.equal(R.raf, 0, '该睡了'); near(x(e, P), 10, .02); level = 4; cb(); assert.notEqual(R.raf, 0, '叫醒'); P.run(100); near(x(e, P), 40, .02); P.run(2000); assert.equal(R.raf, 0); host.feed(vol, 2); assert.equal(off, 1); P.run(2000); assert.equal(R.raf, 0); host.feed(vol, { read: () => level }); P.run(3000); assert.notEqual(R.raf, 0)
}))
test('睡着时现场的值变了，这时挂一条读它的规则：不拿旧数算，下一帧不跳', () => page({}, P => {
  const { E } = P, host = E.begin(), o = E.element('o').attach(fakeNode()), v = E.value('v'); let n = 0; host.feed(v, { read: () => n }); E.begin().to(o.cell('x'), 100); P.run(3000); assert.equal(P.R.raf, 0); n = 30; host.rule({ on: o.cell('x'), op: 'add', inputs: [v], fn: q => 10 * q }); let was = x(o, P); near(was, 100, .02); for (let i = 0; i < 40; i++) { P.frame(); const y = x(o, P); assert.ok(Math.abs(y - was) < 34, '跳了 ' + (y - was)); was = y }
}))
// 停 200 毫秒，钟还在追，这一批里有的才进循环：和一直在循环里的同一刻生效，不站住等钟
for (const kind of ['从合成线程收回来', '经过一个值', '延迟出发', '新出现、只能一帧帧写']) test(`6 钟还在追的时候进循环（${kind}）：从眼下的位置和速度马上接着走`, () => page({}, P => {
  const { E, R } = P, host = E.begin(), a = E.begin(), vol = E.value('vol'), open = E.value('open', { eps: .001 }), z = E.element('z').attach(fakeNode()), e = E.element('e').attach(fakeNode()), c = e.cell('x'); E.prop('hue', { eps: .001, write: (n, v) => n.style.setProperty('hue', v) }); host.feed(vol, { read: () => 1 }); host.rule({ on: z.cell('x'), op: 'add', inputs: [vol], fn: () => 0 }); a.to(z.cell('x'), 500)
  const live = () => host.rule({ on: c, op: 'add', inputs: [vol], fn: () => 0 }); if (kind === '经过一个值') { host.rule({ on: c, op: 'add', inputs: [open], fn: p => 500 * p }); a.to(open, 1) } else if (!kind.startsWith('新')) a.to(c, 500)
  P.run(100); P.block(200); const y = kind.startsWith('新') ? 0 : c.y(P.now), v = kind.startsWith('新') ? 0 : after(s => c.y(s), P.now), delay = kind === '延迟出发' ? 80 : 0; let n = null
  E.batch(() => { if (kind.startsWith('新')) { n = E.element('n').attach(fakeNode()); a.to(n.cell('hue'), 300, { from: 0 }) } else { live(); if (kind === '经过一个值') a.to(open, 0); else a.to(c, 0, { delay }) } a.to(z.cell('x'), 0) })
  const shown = () => n ? n.node.shown('hue')[0] : x(e, P), t0 = P.now - R.lag(P.now); assert.ok(R.lag(P.now) > 100); near(shown(), y, .05, '那一刻'); assert.equal((n ? n.cell('hue') : c).path, 'loop')
  for (let i = 0; i < 40; i++) { P.frame(); const q = R.tau - t0, mid = push({ x: y, v }, 500, Math.min(q, delay)), want = push(delay ? mid : { x: y, v }, n ? 300 : 0, Math.max(0, q - delay)); near(shown(), want.x, .1, '第 ' + i + ' 帧') }
}))
test('6 钟还在追的时候随便改：改的那一刻画面不跳，之后一帧一帧也不跳', () => {
  const r = rng(51)
  for (let n = 0; n < 150; n++) page({ instant: r.pick([0, 2, 48]) }, P => {
    const { E } = P, host = E.begin(), a = E.begin(), vol = E.value('vol'), open = E.value('open', { eps: .001 }), list = Array.from({ length: 5 }, (_, i) => E.element('e' + i, { group: i < 2 ? 'g' : null }).attach(fakeNode())); host.feed(vol, { read: () => 1 }, { change: 'now' }); host.rule({ on: list[0].cell('x'), op: 'add', inputs: [vol], fn: q => q }); for (const e of list.slice(0, 4)) host.rule({ on: e.cell('x'), op: 'add', inputs: [open], fn: p => 100 * p }); const seen = () => list.map(e => x(e, P) ?? 0)
    for (let k = 0; k < 6; k++) { P.run(r.in(20, 300)); if (r.flip(.7)) P.block(r.in(60, 350)); const lagging = list.map(e => e.cell('x').path === 'loop'); const w = seen(); E.batch(() => { for (let j = r.int(1, 4); j--;) r.pick([() => a.to(open, r.in(0, 2)), () => a.to(r.pick(list).cell('x'), r.in(-300, 300), { delay: r.pick([0, 60]) }), () => host.rule({ on: r.pick(list).cell('x'), op: 'add', inputs: [vol], fn: () => 5 })])() }); let was = seen(); was.forEach((q, i) => { if (!lagging[i]) near(q, w[i], .3, '改的那一刻，第 ' + i + ' 样') }); for (let f = 0; f < 8; f++) { P.frame(); const q = seen(); q.forEach((z, i) => assert.ok(Math.abs(z - was[i]) < 170, `第 ${i} 样一帧跳了 ${z - was[i]}`)); was = q } }
  })
})
test('睡：音量仍逐帧读取时，滚动值独立休息、唤醒和退订', () => page({}, P => {
  const { E, R } = P, act = E.begin(), volume = E.value('volume'), scroll = E.value('scroll')
  const icon = E.element('icon').attach(fakeNode()), bar = E.element('bar').attach(fakeNode())
  let loud = 0, reads = 0, pos = 20, resume, off = 0
  act.feed(volume, { read: () => ++loud })
  act.rule({ on: icon.cell('x'), op: 'add', inputs: [volume], fn: x => x })
  act.feed(scroll, {
    read: () => { reads++; return pos },
    wake: f => { resume = f; return () => { off++ } }
  })
  act.rule({ on: bar.cell('x'), op: 'add', inputs: [scroll], fn: x => x })
  P.run(1500)
  const count = reads, frames = loud
  P.run(800)
  assert.ok(loud > frames && R.raf, '音量应该一直在读')
  assert.equal(reads, count, '另一项还在动，拖着静止的值一起读')
  for (pos of [50, 90]) {
    resume()
    P.run(600)
    near(x(bar, P), pos, .02)
    const quiet = reads
    P.run(500)
    assert.equal(reads, quiet)
  }
  act.feed(scroll, 0)
  assert.equal(off, 1)
}))
