// README 第二节第 1 到 4 条，和第一节里的占用、动作、一批、元素
import test from 'node:test'
import assert from 'node:assert/strict'
import { cycle, func, hold } from '../motion.js'
import { K, after, push, rng, world } from './tools.mjs'

const near = (a, b, tol, msg = '') => assert.ok(Math.abs(a - b) <= tol, `${msg} ${a} 和 ${b} 差 ${Math.abs(a - b)}，容许 ${tol}`)
const px = { eps: .02 }
// 几条往前走的规则：加、乘都是时间的函数，读的是值
function dress(E, host, cell, r, { clamp = false } = {}) {
  const list = []
  for (let i = r.int(0, 2); i--;) { const v = E.value('a' + cell.id + i), p = r.in(300, 900), A = r.in(-20, 20); host.feed(v, cycle(p, q => Math.sin(2 * Math.PI * q)), { change: 'now' }); list.push(host.rule({ on: cell, op: 'add', inputs: [v], fn: x => A * x, change: 'now' })) }
  for (let i = r.int(0, 2); i--;) { const v = E.value('m' + cell.id + i), p = r.in(300, 900), A = r.in(.02, .4); host.feed(v, cycle(p, q => Math.cos(2 * Math.PI * q)), { change: 'now' }); list.push(host.rule({ on: cell, op: 'mul', inputs: [v], fn: x => 1 + A * x, change: 'now' })) }
  if (clamp) list.push(host.rule({ on: cell, op: 'clamp', fn: () => clamp, change: 'now' }))
  return list
}

test('1 打断：随机终点、随机时刻、叠着加和乘，位置和速度都接得上', () => {
  const r = rng(1)
  for (let n = 0; n < 400; n++) {
    const { E, at } = world(), host = E.begin(), a = E.begin(), x = E.value('x', px); dress(E, host, x, r); let t = 0
    for (let i = 0; i < 8; i++) {
      t += r.in(.01, 400); at(t); const y = x.y(t), v = after(s => x.y(s), t); a.to(x, r.in(-1500, 1500))
      near(x.y(t), y, 1e-6, '位置'); near(after(s => x.y(s), t), v, 1e-3 * (1 + Math.abs(v)), '速度')
    }
  }
})
test('1 打断：基准照弹簧的解析解走（另一份推算对照）', () => {
  const r = rng(2)
  for (let n = 0; n < 200; n++) {
    const { E, at } = world(), a = E.begin(), x = E.value('x', px); let t = 0, s = { x: 0, v: 0 }, to = 0
    for (let i = 0; i < 10; i++) { const dt = r.in(1, 300); s = push(s, to, dt); t += dt; at(t); near(x.y(t), s.x, 1e-6); to = r.in(-900, 900); a.to(x, to) }
  }
})
test('1 延迟出发：到点以前照原来的走，到点那一刻位置和速度接得上', () => {
  const r = rng(3)
  for (let n = 0; n < 300; n++) {
    const { E, at } = world(), a = E.begin(), x = E.value('x', px), ref = world(), b = ref.E.begin(), z = ref.E.value('x', px)
    a.to(x, 700); b.to(z, 700); const t = r.in(5, 500), d = r.in(5, 200); at(t); a.to(x, r.in(-500, 500), { delay: d })
    for (let i = 0; i < 10; i++) { const s = t + d * i / 10; near(x.y(s), z.y(s), 1e-9) }
    near(x.y(t + d + 1e-6), z.y(t + d), 1e-4); near(after(s => x.y(s), t + d), after(s => z.y(s), t + d), 1e-3 * (1 + Math.abs(after(s => z.y(s), t + d))))
  }
})
test('1 还没出发的那次作废：只听最新的', () => {
  const { E, at } = world(), a = E.begin(), x = E.value('x', px)
  a.to(x, 100); at(50); a.to(x, 9999, { delay: 100 }); at(100); const y = x.y(100); a.to(x, 200, { delay: 80 })
  near(x.y(100), y, 1e-9); assert.ok(x.y(179) < 101, '到点以前还朝 100 走'); near(x.y(3000), 200, .02)
})
test('1 夹子边上被打断：从刚碰到边的地方、速度 0 出发，画面不变，反悔马上见效', () => {
  const r = rng(4)
  for (let n = 0; n < 300; n++) {
    const { E, at } = world(), host = E.begin(), a = E.begin(), x = E.value('x', px), A = r.in(-30, 30), M = r.pick([r.in(.4, 2), -r.in(.4, 2)]), lo = r.in(-200, -50), hi = r.in(50, 200)
    host.rule({ on: x, op: 'add', fn: () => A }); host.rule({ on: x, op: 'mul', fn: () => M }); host.rule({ on: x, op: 'clamp', fn: () => [lo, hi] })
    at(2000); a.to(x, r.pick([-1, 1]) * r.in(3000, 9000)); at(4000); const y = x.y(4000), edge = r.flip() ? 0 : r.in(5, 150); assert.ok(y === lo || y === hi, '该贴着边')
    a.to(x, 0, { delay: edge }); near(x.y(4000), y, 1e-9); near(x.y(4000 + edge), y, 1e-6)
    const b0 = y / M - A, s = push({ x: b0, v: 0 }, 0, 60), want = Math.min(Math.max((s.x + A) * M, lo), hi); near(x.y(4060 + edge), want, 1e-6, '60 毫秒以后')
  }
})
test('1 夹子边上：等着出发的时候夹子变了，按新夹子从边上出发，出发那一刻不跳', () => {
  const { E, at } = world(), host = E.begin(), a = E.begin(), x = E.value('x', px); const c = host.rule({ on: x, op: 'clamp', fn: () => [0, 100] })
  at(1000); a.to(x, 5000); at(2000); a.to(x, 0, { delay: 120 }); at(2050); E.batch(() => { c.drop(); host.rule({ on: x, op: 'clamp', fn: () => [0, 200] }) })
  near(x.y(2050), 100, 1e-6); near(x.y(2120 - 1e-6), x.y(2120 + 1e-6), 1e-3, '出发那一刻')
})
test('1 夹子边上、挂着现场的规则、延迟出发：等的时候现场的值一直在变，出发那一刻不跳', () => {
  const r = rng(12); let edge = 0
  for (let n = 0; n < 300; n++) {
    const { E, at } = world(), host = E.begin(), a = E.begin(), v = E.value('v'), x = E.value('x', px); let level = 0; host.feed(v, { read: () => level }, { change: 'now' }); host.rule({ on: x, op: 'add', inputs: [v], fn: q => 40 * q, change: 'now' }); host.rule({ on: x, op: 'mul', inputs: [v], fn: q => 1 + .3 * q, change: 'now' }); host.rule({ on: x, op: 'clamp', fn: () => [-100, 100], change: 'now' })
    a.to(x, r.in(300, 900)); let t = 0; const go = r.in(150, 400), d = r.in(20, 200); let sent = false
    for (; t < 800; t += 16.7) { at(t); level = r.in(-1, 1); E.sample(t, false); if (!sent && t >= go) { sent = true; a.to(x, r.in(-80, 80), { delay: d }) } const b = x.base; if (sent && b.make && b.t0 > t && b.t0 <= t + 16.7) { if (Math.abs(x.y(b.t0 - 1e-6)) === 100) edge++; near(x.y(b.t0 - 1e-6), x.y(b.t0 + 1e-6), 1e-3, '出发那一刻') } }
  }
  assert.ok(edge > 100)
})
test('1 停稳以后：画面在 (终点 + A) × M，再夹', () => {
  const { E, at } = world(), host = E.begin(), a = E.begin(), x = E.value('x', px)
  host.rule({ on: x, op: 'add', fn: () => 10 }); host.rule({ on: x, op: 'mul', fn: () => 2 }); a.to(x, 30); near(x.y(5000), 80, .05); host.rule({ on: x, op: 'clamp', fn: () => [0, 50] }); near(x.y(9000), 50, .05)
})

test('2 拿结果当新基准：打断 n 次后 b 是 Mⁿb₀ + A·M(Mⁿ − 1)/(M − 1)，内核里不会', () => {
  const r = rng(5)
  for (let n = 0; n < 200; n++) {
    const A = r.in(-20, 20), M = r.pick([r.in(.5, .98), r.in(1.02, 1.6)]), b0 = r.in(-300, 300), N = r.int(1, 12)
    let b = b0; for (let i = 0; i < N; i++) { const y = (b + A) * M; const jump = (y + A) * M; b = y; near((b + A) * M, jump, 1e-9 * (1 + Math.abs(jump))) } // 错的做法：把画面写回基准
    const want = M ** N * b0 + A * M * (M ** N - 1) / (M - 1); near(b, want, 1e-8 * (1 + Math.abs(want)))
    const { E, at } = world(), host = E.begin(), a = E.begin(), x = E.value('x', { eps: .02, initial: b0 }); host.rule({ on: x, op: 'add', fn: () => A, change: 'now' }); host.rule({ on: x, op: 'mul', fn: () => M, change: 'now' })
    for (let i = 1; i <= N; i++) { at(i); a.to(x, b0) } near(x.base.at(N), b0, 1e-9); near(x.y(N), (b0 + A) * M, 1e-9)
  }
})

test('3 换规则 now：立刻满足新规则，跳的大小正好是 |y − F′|', () => {
  const r = rng(6)
  for (let n = 0; n < 200; n++) {
    const { E, at } = world(), host = E.begin(), a = E.begin(), x = E.value('x', px); dress(E, host, x, r); a.to(x, 500); const t = r.in(5, 400); at(t); const c = r.in(5, 50); if (r.flip()) host.rule({ on: x, op: 'add', fn: () => c }); at(t + 3)
    const y = x.y(t + 3), k = r.in(-60, 60); host.rule({ on: x, op: 'add', fn: () => k, change: 'now' }); near(x.y(t + 3), x.F(t + 3), 1e-9, '立刻满足'); near(Math.abs(x.y(t + 3) - y), Math.abs(y - x.F(t + 3)), 1e-9)
  }
})
test('3 换规则 blend：画面连续、速度也接得上；残差退完以后满足新规则', () => {
  const r = rng(7)
  for (let n = 0; n < 300; n++) {
    const { E, at } = world(), host = E.begin(), a = E.begin(), x = E.value('x', px), rules = dress(E, host, x, r); a.to(x, r.in(-800, 800)); let t = 0
    for (let i = 0; i < 6; i++) {
      t += r.in(1, 300); at(t); const y = x.y(t), v = after(s => x.y(s), t), k = r.in(-60, 60), m = r.in(.5, 1.5)
      if (rules.length && r.flip()) rules.splice(r.int(0, rules.length - 1), 1)[0].drop('blend'); else rules.push(host.rule(r.flip() ? { on: x, op: 'add', fn: () => k } : { on: x, op: 'mul', fn: () => m }))
      near(x.y(t), y, x.eps, '位置'); if (x.residual?.t0 === t) near(after(s => x.y(s), t), v, 2e-3 * (1 + Math.abs(v)), '速度')
    }
    near(x.y(t + 4000), x.F(t + 4000), x.eps, '退完')
  }
})
test('3 连着换很多次：残差一直只有一笔，不越积越大', () => {
  const r = rng(8), { E, at } = world(), host = E.begin(), x = E.value('x', px); let rule = null, t = 0
  for (let i = 0; i < 500; i++) { t += r.in(1, 40); at(t); const k = r.in(-50, 50); E.batch(() => { rule?.drop(); rule = host.rule({ on: x, op: 'add', fn: () => k }) }); assert.equal(x.rules.length, 1); assert.ok(Math.abs(x.y(t)) < 200, '画面 ' + x.y(t)); assert.ok(!x.residual || Math.abs(x.residual.at(t)) < 250) }
})
test('3 乘 0：换成乘 0 以后 F′ 恒为 0，now 跳到 0，blend 连续地退到 0', () => {
  for (const change of ['now', 'blend']) { const { E, at } = world(), host = E.begin(), a = E.begin(), x = E.value('x', px); a.to(x, 300); at(200); const y = x.y(200); host.rule({ on: x, op: 'mul', fn: () => 0, change }); assert.equal(x.F(200), 0); near(x.y(200), change === 'now' ? 0 : y, 1e-9); a.to(x, 900); near(x.y(200), change === 'now' ? 0 : y, 1e-9); near(x.y(3000), 0, .02) }
})
test('3 现场的规则撤掉、挂上、换成乘 0：不会顿住', () => {
  for (const kind of ['drop', 'zero', 'hang']) {
    const { E, at } = world(), host = E.begin(), a = E.begin(), v = E.value('v'), x = E.value('x', px); host.feed(v, { read: () => 1 }, { change: 'now' }); const add = () => host.rule({ on: x, op: 'add', inputs: [v], fn: z => 5 * z }), rule = kind === 'hang' ? null : add(); at(1000); a.to(x, 400); at(1070); const y = x.y(1070), s = after(q => x.y(q), 1070)
    if (kind === 'drop') rule.drop(); else if (kind === 'hang') add(); else host.rule({ on: x, op: 'mul', fn: () => 0 })
    near(x.y(1070), y, 1e-6, kind); near(after(q => x.y(q), 1070), s, .01, kind + ' 速度')
  }
})
test('3 接着做两批：第二批量到的速度不受第一批影响', () => {
  const { E, at } = world(), a = E.begin(), x = E.value('x', px); a.to(x, 1000); at(80); const v = after(q => x.y(q), 80); a.to(x, 900); at(80.05); a.rule({ on: x, op: 'add', fn: () => 20 }); near(after(q => x.y(q), 80.05), v, .02)
})
test('3 同一批里规则和终点谁写在前面，结果一样', () => {
  const run = flip => { const { E, at } = world(), a = E.begin(), x = E.value('x', px); a.to(x, 1000); at(150); const one = () => a.rule({ on: x, op: 'clamp', fn: () => [0, 300] }), two = () => a.to(x, 0); E.batch(() => flip ? (two(), one()) : (one(), two())); return [160, 200, 300, 500].map(t => x.y(t)) }
  run(false).forEach((y, i) => near(y, run(true)[i], 1e-9))
})

test('4 绕圈：随机图和独立写的判圈对照，报出整条路', () => {
  const r = rng(9); let bad = 0
  for (let n = 0; n < 400; n++) {
    const { E } = world(), host = E.begin(), N = r.int(2, 8), c = Array.from({ length: N }, (_, i) => E.value('c' + i)), edges = Array.from({ length: N }, () => new Set())
    const reach = (from, to, seen = new Set()) => from === to || [...edges[from]].some(k => !seen.has(k) && (seen.add(k), reach(k, to, seen))) // edges[i]：i 读谁
    const step = () => { const on = r.int(0, N - 1), ins = [...new Set(Array.from({ length: r.int(1, 3) }, () => r.int(0, N - 1)))], loop = ins.some(i => reach(i, on)); let err = null
      try { host.rule({ on: c[on], op: 'add', inputs: ins.map(i => c[i]), fn: () => 0 }) } catch (e) { err = e }
      assert.equal(!!err, loop, '第 ' + n + ' 张图'); if (loop) { bad++; const path = err.message.replace('绕圈了：', '').split(' → '); assert.equal(path[0], path.at(-1)); assert.equal(path[0], c[on].label); path.slice(1, -1).forEach((p, i) => assert.ok(edges[+p.slice(1)].has(+path[i].slice(1)), p + ' 该读 ' + path[i])); assert.ok(ins.includes(+path.at(-2).slice(1))) } else for (const i of ins) edges[on].add(i) }
    if (r.flip()) for (let i = 0; i < 12; i++) step(); else E.batch(() => { for (let i = 0; i < 12; i++) step() }) // 同一批里先后登记的也查得到
    for (const x of c) assert.ok(Number.isFinite(x.y(5)))
  }
  assert.ok(bad > 100)
})
test('4 同一批里先撤掉再反着挂，不算绕圈', () => {
  const { E } = world(), h = E.begin(), a = E.value('a'), b = E.value('b'), r = h.rule({ on: a, op: 'add', inputs: [b], fn: x => x }); E.batch(() => { r.drop(); h.rule({ on: b, op: 'add', inputs: [a], fn: x => x }) }); assert.equal(a.rules.length, 0); assert.equal(b.rules.length, 1)
})

test('占用：先比 prio 再比后来；盖住、露出、撤走', () => {
  const { E, at } = world(), a = E.begin({ name: 'a' }), b = E.begin({ name: 'b' }), c = E.begin({ name: 'c', prio: 1 }), x = E.value('x', px)
  a.to(x, 10); b.to(x, 20); near(x.y(4000), 20, .02); at(1); a.to(x, 11); near(x.y(4000), 11, .02); c.to(x, 30); at(2); b.to(x, 21); near(x.y(4000), 30, .02)
  at(3000); const y = x.y(3000); c.end(); near(x.y(3000), y, 1e-9); near(x.y(7000), 21, .02); at(7000); b.end(); near(x.y(11000), 11, .02); at(11000); a.end(); near(x.y(15000), 0, .02); assert.equal(x.claims.length, 1)
})
test('占用：没抢到的那个写了 from，也不许动上面那个的残差', () => {
  const { E, at } = world(), up = E.begin({ prio: 1 }), low = E.begin(), x = E.value('x', px); up.to(x, 100); at(500); up.rule({ on: x, op: 'add', fn: () => 40 }); at(520); const y = x.y(520); low.to(x, 5, { from: 0 }); near(x.y(520), y, 1e-9)
})
test('值换来源：现场、时间的函数、数、终点，互相换都接得上', () => {
  const r = rng(10)
  for (let n = 0; n < 200; n++) {
    const { E, at } = world(), a = E.begin(), b = E.begin(), v = E.value('v'); let t = 0
    for (let i = 0; i < 10; i++) {
      t += r.in(1, 400); at(t); const y = v.y(t), w = r.pick([a, b]), q = r.in(-5, 5)
      r.pick([() => w.feed(v, { read: () => q }), () => w.feed(v, cycle(r.in(200, 900), p => q * p)), () => w.feed(v, func(s => q * Math.sin(s / 200))), () => w.feed(v, q, { change: 'blend' }), () => w.to(v, q), () => w.to(v, q, { delay: 50 })])()
      assert.ok(Number.isFinite(v.y(t + 77)), '不是数'); near(v.y(t), y, 1e-3, '第 ' + i + ' 次'); assert.equal(E.sources.has(v), !!v.source)
    }
    at(t += 100); const y = v.y(t); a.end(); b.end(); near(v.y(t), y, 2e-3); near(v.y(t + 5000), 0, 1e-3); assert.equal(E.sources.size, 0)
  }
})
test('跟手：同一个动作接着给数，画面跟着手指，不落后；松手带着速度走', () => {
  const { E, at } = world(), a = E.begin(), open = E.value('open', px), x = E.value('x', px); a.rule({ on: x, op: 'add', inputs: [open], fn: p => 2 * p })
  for (let t = 0; t <= 800; t += 8) { at(t); a.feed(open, t * .5) } near(open.y(800), 400, .02); near(x.y(800), 800, .02)
  a.to(open, 1000, { v: .5 }); near(open.y(800), 400, .02); near(after(s => open.y(s), 800), .5, 1e-3); near(after(s => x.y(s), 800), 1, 2e-3)
})
test('from：从指定的地方起步，出发以前停在那里', () => {
  const { E, at } = world(), a = E.begin(), x = E.value('x', px); at(10); a.to(x, 100, { from: 40, delay: 50 }); near(x.y(10), 40, 1e-9); near(x.y(59), 40, 1e-9); near(x.y(4000), 100, .02); at(300); const y = x.y(300), b = E.begin(); b.to(x, 0); at(400); b.end(); near(x.y(400), x.base.at(400), 1e-9); near(x.y(4000), 100, .02); assert.ok(y > 40)
})

test('动作结束：占的、挂的、喂的、小动作一起撤', () => {
  const { E, at } = world(), host = E.begin(), a = E.begin({ name: 'a' }), kid = a.begin({ name: 'kid' }), x = E.value('x', px), v = E.value('v'), z = E.value('z', px)
  a.to(x, 100); a.feed(v, { read: () => 3 }); a.rule({ on: x, op: 'add', inputs: [v], fn: q => q }); kid.to(z, 50); kid.rule({ on: z, op: 'mul', fn: () => 2 }); at(1000); const y = [x.y(1000), z.y(1000)]; a.end('完')
  near(x.y(1000), y[0], .02); near(z.y(1000), y[1], .02); assert.deepEqual([x.claims.length, x.rules.length, z.claims.length, z.rules.length, E.sources.size, kid.alive, v.out.size], [1, 0, 1, 0, 0, false, 0]); near(x.y(6000), 0, .02); near(z.y(6000), 0, .02)
  assert.deepEqual(E.log.filter(l => l.ended !== undefined).map(l => l.ended), ['kid', 'a']); assert.ok(host.alive)
})
test('动作结束：分先后撤，占用按各自的时刻出发，露出来的是来源也一样', () => {
  const { E, at } = world(), low = E.begin(), a = E.begin(), x = E.value('x', px), v = E.value('v', px); low.feed(v, cycle(1000, p => 30 * Math.sin(2 * Math.PI * p))); a.to(x, 100); a.to(v, 100); at(2000); a.end('', { delay: c => c === x ? 0 : 100 })
  near(v.y(2099), 100, .02); near(v.y(2100 - 1e-6), v.y(2100 + 1e-6), 1e-3); near(v.y(6000), 30 * Math.sin(2 * Math.PI * 0), .05); assert.ok(x.y(2099) < 80)
})
test('late：动作结束以后才来的不生效，留一条记录；没结束的照常', () => {
  const { E } = world(), a = E.begin({ name: 'a' }), x = E.value('x', px), f = a.late(n => { a.to(x, n) }, '内容'); f(5); near(x.y(4000), 5, .02); a.end(); f(99); assert.equal(x.claims.length, 1); assert.ok(E.log.some(l => l.dropped === '迟到的内容' && l.action === 'a'))
  a.to(x, 7); a.rule({ on: x, op: 'add', fn: () => 1 }).drop(); const kid = a.begin({ name: '小' }); kid.to(x, 8); assert.equal(kid.alive, false); assert.equal(x.claims.length + x.rules.length, 1)
})

test('一批：同一刻生效；中途抛错，一条都不生效，之后照样能用', () => {
  const r = rng(11), snap = (E, cells, acts) => JSON.stringify([cells.map(c => [c.claims.map(k => [k.seq, k.to]), c.rules.length, c.rules.map(q => [q.on, q.gone]), c.y(500), c.y(900), c.out.size, !!c.source]), acts.map(a => [a.alive, a.rules.size, a.kids.size]), E.sources.size])
  for (let n = 0; n < 300; n++) {
    const { E, at } = world(), acts = [E.begin({ name: 'p' }), E.begin({ name: 'q', prio: 1 })], cells = ['x', 'y', 'z'].map(k => E.value(k, px)), rules = []; acts.push(acts[0].begin({ name: 'kid' }))
    const some = [() => r.pick(acts).to(r.pick(cells), r.in(-9, 9), { delay: r.pick([0, 50]) }), () => r.pick(acts).feed(r.pick(cells), r.pick([3, cycle(300), { read: () => 4 }])), () => { try { rules.push(r.pick(acts).rule({ on: cells[r.int(1, 2)], op: r.pick(['add', 'mul']), inputs: [cells[0]], fn: q => 1 + q / 9 })) } catch {} }, () => rules.length && r.pick(rules).drop(), () => r.pick(acts).end()]
    for (let i = 0; i < 6; i++) { at(i * 40); r.pick(some.slice(0, 4))() } at(400); const was = snap(E, cells, acts), how = r.int(0, 2)
    assert.throws(() => E.batch(() => { for (let i = 0; i < 5; i++) r.pick(some)(); if (how === 0) throw new Error('半路'); if (how === 1) E.begin().rule({ on: cells[2], op: 'add', fn: () => { throw new Error('规则里') } }); else E.begin({ prio: 9 }).feed(cells[2], { read: () => { throw new Error('来源里') } }) }))
    assert.equal(snap(E, cells, acts), was, '第 ' + n + ' 次，方式 ' + how); assert.equal(E.ops, null); for (const a of acts) a.end(); for (const q of cells) assert.deepEqual([q.claims.length, q.rules.length], [1, 0])
  }
})
test('元素：拿走再挂上还是同一个；release 把占用、规则、来源撤干净', () => {
  const { E, at } = world(), a = E.begin(), v = E.value('v'), e = E.element('e'), x = e.cell('x'); a.to(x, 100); at(300); e.attach({}).detach(); assert.equal(E.element('e'), e); assert.ok(x.y(300) > 50)
  a.feed(e.cell('y'), { read: () => 1 }); a.rule({ on: x, op: 'add', inputs: [v], fn: q => q }); e.release(); assert.deepEqual([x.claims.length, x.rules.length, a.rules.size, a.cells.size, E.sources.size, v.out.size, E.elements.size], [1, 0, 0, 0, 0, 0, 0]); assert.notEqual(E.element('e'), e); a.end()
})
test('安静：装饰的规则停掉，画面不跳；再开回来；安静时新挂的装饰也不动', () => {
  const { E, at } = world(), h = E.begin(), x = E.value('x', px); h.rule({ on: x, op: 'add', fn: () => 9, purpose: 'decor', change: 'now' }); h.rule({ on: x, op: 'add', fn: () => 1, change: 'now' }); at(10); E.quiet(true); near(x.y(10), 10, .02); near(x.y(4000), 1, .02); at(4000); h.rule({ on: x, op: 'add', fn: () => 5, purpose: 'decor' }); near(x.y(8000), 1, .02); at(8000); E.quiet(false); near(x.y(8000), 1, .02); near(x.y(12000), 15, .02)
})
test('好几层值连着：改最上面的，每一层画面都接得上，很深也不慢', () => {
  const { E, at } = world(), h = E.begin(), a = E.begin(), c = Array.from({ length: 60 }, (_, i) => E.value('c' + i, px)); for (let i = 2; i < 60; i++) h.rule({ on: c[i], op: 'add', inputs: i > 40 ? [c[i - 1]] : [c[i % 2]], fn: q => q * .9 }); a.to(c[1], 100); at(100); const y = c.map(q => q.y(100)), t = performance.now(); h.rule({ on: c[1], op: 'add', fn: () => 50 }); c.forEach((q, i) => near(q.y(100), y[i], .02)); assert.ok(performance.now() - t < 200)
  const w = world(), g = w.E.begin(), d = Array.from({ length: 24 }, (_, i) => w.E.value('d' + i, px)); for (let i = 2; i < 24; i++) g.rule({ on: d[i], op: 'add', inputs: [d[i - 1]], fn: q => q / 2 }); w.at(5); const s = performance.now(); g.rule({ on: d[1], op: 'add', inputs: [d[0]], fn: q => q }); assert.ok(performance.now() - s < 200)
})
