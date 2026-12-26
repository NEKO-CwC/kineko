// 运动规律可以换：默认的和第 2 版一位不差；glide 加速度也接得上；自己写的接得进来
import test from 'node:test'
import assert from 'node:assert/strict'
import * as M from '../motion.js'
import * as model from '../model.js'
import { compile } from '../compile.js'
import { fakeNode, page } from './page.mjs'
import { rng, world } from './tools.mjs'
const { accel, glide, spring } = M, px = { eps: .02 }
const near = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} 和 ${b} 差 ${Math.abs(a - b)}，容许 ${tol}`)

// 随便折腾一串：占用、延迟、松手速度、从哪起步、加乘夹、撤规则、结束动作。把每一步前后的数全记下来
function play({ Engine }, { cycle }, seed) {
  const r = rng(seed), clock = { t: 0 }, E = new Engine({ now: () => clock.t }), host = E.begin(), cells = [E.value('x', px), E.value('y', px), E.value('z', { eps: .02, domain: [0, 900] })], beat = E.value('b'), out = [], acts = [host], rules = []
  host.feed(beat, cycle(480, p => Math.sin(2 * Math.PI * p)), { change: 'now' })
  for (let i = 0; i < 40; i++) {
    clock.t += r.in(.5, 220); const c = r.pick(cells), a = r.pick(acts), n = r.int(0, 9)
    if (n < 5) a.to(c, r.in(-900, 900), { ...(r.flip(.3) ? { delay: r.in(1, 160) } : {}), ...(r.flip(.15) ? { from: r.in(-300, 300) } : {}), ...(r.flip(.15) ? { v: r.in(-3, 3) } : {}) })
    else if (n < 7) { const A = r.in(.05, .4), op = r.pick(['add', 'mul', 'clamp']); rules.push(host.rule({ on: c, op, inputs: [beat], change: r.pick(['now', 'blend']), fn: op === 'add' ? b => 40 * A * b : op === 'mul' ? b => 1 + A * b : b => [-400 - b, 400 + b] })) }
    else if (n < 8) rules.pop()?.drop()
    else if (acts.length < 5) acts.push(E.begin({ prio: r.int(0, 2) })); else acts.pop().end('', { delay: r.pick([0, 60]) })
    for (const q of cells) for (const s of [0, 3, 40, 300]) out.push(q.y(clock.t + s), q.rest)
  }
  return out
}
// 只有一处有意不同（第 4 版）：朝同一处再说一遍，不再重新起步。走的是同一条线，位置一样，只有估出来的停稳时刻差几毫秒
test('默认的规律：300 串随机改动，每个数都和第 2 版一位不差；朝同一处再说一遍的除外，那里位置一样', async t => {
  let old; try { old = [await import('../../kernel-v2/model.js'), await import('../../kernel-v2/motion.js')] } catch { return t.skip('没有第 2 版的存档') }
  let odd = 0; for (let s = 1; s <= 300; s++) { const a = play(model, M, s), b = play(...old, s); assert.equal(a.length, b.length); let off = 0; a.forEach((x, i) => { if (Object.is(x, b[i])) return; off = 1; near(x, b[i], i % 2 ? 8 : 1e-9, `种子 ${s} 第 ${i} 个`) }); odd += off }
  assert.ok(odd <= 1, '不同的有 ' + odd)
})
test('glide：随便打断，位置、速度、加速度都接得上，停在终点；默认的弹簧加速度会跳 K²ΔT', () => {
  const r = rng(5)
  for (let n = 0; n < 300; n++) for (const law of [glide, spring]) {
    const { E, at } = world(), a = E.begin(), x = E.value('x', px); let t = 0, to = 0
    for (let i = 0; i < 8; i++) {
      t += r.in(1, 300); at(t); const b = x.base, was = [b.at(t), b.vel(t), accel(b, t)], old = to; to = r.in(-1200, 1200); a.to(x, to, { law }); const c = x.base
      near(c.at(t), was[0], 1e-6, '位置'); near(c.vel(t), was[1], 1e-6, '速度'); if (law === glide) near(c.acc(t), was[2], 1e-7, '加速度'); else if (i) near(c.acc(t) - was[2], M.K ** 2 * (to - old), 1e-7, '跳多少')
      const s = t + r.in(1, 400); near(c.vel(s), (c.at(s + .01) - c.at(s - .01)) / .02, 1e-4, 'vel 是 at 的变化率'); near(c.acc(s), (c.vel(s + .01) - c.vel(s - .01)) / .02, 1e-5, 'acc 是 vel 的变化率')
    }
    near(x.y(x.rest), to, .02, '停在终点')
  }
})
test('设在哪：这一次 > 这一格 > 整个引擎；露出下面那个时用它自己的', () => {
  const law = c => c.base.law ?? spring, { E, at } = world({ law: glide }), a = E.begin(), b = E.begin(), x = E.value('x', px), y = E.value('y', { ...px, law: spring })
  a.to(x, 100).to(y, 100); assert.equal(law(x), glide); assert.equal(law(y), spring); at(50); b.to(x, 300, { law: spring }).to(y, 300, { law: glide }); assert.equal(law(x), spring); assert.equal(law(y), glide); at(90); b.end(); assert.equal(law(x), glide); assert.equal(law(y), spring)
})
test('自己写的规律：只还 at、vel、rest 也行，打断、延迟、编关键帧都照常', () => {
  const even = ({ from, to, t0 }) => ({ at: t => from + (to - from) * Math.min(1, Math.max(0, (t - t0) / 300)), vel: t => t > t0 && t < t0 + 300 ? (to - from) / 300 : 0, rest: t0 + 300 })
  const { E, at } = world(), a = E.begin(), x = E.element('e').cell('x'); a.to(x, 300, { law: even, delay: 100 }); near(x.y(100), 0, 1e-9); near(x.y(250), 150, 1e-9); assert.equal(x.rest, 400); const p = compile([x], 0); assert.equal(p.kind, 'once'); near(p.duration, 400, 1e-9); at(250); a.to(x, 0, { law: glide }); near(x.y(250), 150, 1e-9); near(x.base.vel(250), 1, 1e-9)
})
test('glide 编成关键帧：和现算的差不过 0.12 像素；不会错用标准曲线', () => {
  const r = rng(9)
  for (let n = 0; n < 60; n++) {
    const { E, at } = world(), a = E.begin(), x = E.element('e').cell('x'); let t = 0; a.to(x, r.in(-1500, 1500), { law: glide }); if (n % 3) { t = r.in(20, 400); at(t); a.to(x, r.in(-1500, 1500), { law: glide }) }
    const p = compile([x], t); assert.notEqual(p.kind, 'curve'); const f = p.frames; for (let i = 1; i < f.length; i++) for (const q of [.2, .5, .8]) near(f[i - 1][1][0] + (f[i][1][0] - f[i - 1][1][0]) * q, x.y(p.start + p.duration * (f[i - 1][0] + (f[i][0] - f[i - 1][0]) * q)), .12)
  }
})
test('glide 走到一半页面堵 200 毫秒：恢复的第一帧只走一步，之后停在终点', () => page({ mode: 'loop' }, P => {
  const e = P.E.element('e').attach(fakeNode()), a = P.E.begin(); P.look = () => ({ x: e.node.shown('translate', P.now)[0] }); a.to(e.cell('x'), 800, { law: glide }); P.run(130); const n = P.seen.length; P.block(200); P.run(1500)
  near(P.seen[n].τ - P.seen[n - 1].τ, P.STEP, .01); near(P.seen.at(-1).x, 800, .1); assert.equal(P.R.raf, 0)
}))
test('跟手：手指每毫秒走 1 像素。直接喂一点不落后；拿弹簧追，默认落后约 2/K，glide 更多', () => {
  const lag = how => { const { E, at } = world(), a = E.begin(), x = E.value('x', px); for (let t = 0; t <= 2000; t += 1000 / 60) { at(t); how(a, x, t) } const t = 2000 - 2000 % (1000 / 60); return t - x.y(t) }
  near(lag((a, x, t) => a.feed(x, t)), 0, 1e-9); const s = lag((a, x, t) => a.to(x, t)), g = lag((a, x, t) => a.to(x, t, { law: glide })); near(s, 2 / M.K, 12); assert.ok(g > s, `glide 落后 ${g}，spring 落后 ${s}`); console.log(`# 落后：弹簧 ${s.toFixed(0)} 像素，glide ${g.toFixed(0)} 像素`)
})
