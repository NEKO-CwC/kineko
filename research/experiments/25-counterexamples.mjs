// 实验 25：给论文第 4 到 6 节的论断找反例。对着真的内核跑，纯 Node，假时钟，几秒跑完。
// 跑法：node research/experiments/25-counterexamples.mjs。每条打印量到的数；哪条不再复现，前面打 ✗，退出码 1。
import { cycle, func, common } from '../kernel/motion.js'
import { compile } from '../kernel/compile.js'
import { coordinate, perform, moving, hits } from '../kernel/coordinate.js'
import { world, rng, after, before } from '../kernel/test/tools.mjs'
import { page, fakeNode } from '../kernel/test/page.mjs'

const f1 = x => +x.toFixed(1), f2 = x => +x.toFixed(2), f3 = x => +x.toFixed(3); let bad = 0
const item = (id, verdict, claim, f) => { let r; try { r = f() } catch (e) { r = [false, '脚本出错：' + e.stack] } if (!r[0]) bad++; console.log(`${r[0] ? '✓' : '✗'} ${id} ${verdict}｜${claim}\n     ${r[1]}`) }
const scan = (from, to, step, f) => { let best = -Infinity; for (let t = from; t <= to; t += step) best = Math.max(best, f(t)); return best }
const first = (from, to, test) => { for (let t = from; t <= to; t++) if (test(t)) return t - from; return Infinity }
const quiet = f => { try { f(); return null } catch (e) { return e.message } }

console.log('—— 第 4 节：模型 ——')
item('M1', '推翻', '默认的换规则：残差接住位置和速度', () => {
  const run = t0 => { const { E, at } = world(), a = E.begin(), b = E.begin(), beat = E.value('beat', { initial: -1 }), x = E.value('x', { eps: .02 }); a.feed(beat, cycle(500, p => p < .5 ? -1 : 1)); b.rule({ on: x, op: 'add', inputs: [beat], fn: v => 10 * v }); at(t0); b.end(); return scan(t0, t0 + 400, 5, t => Math.abs(x.y(t))) }
  const r = rng(1), n = 4000; let hit = 0; for (let i = 0; i < n; i++) if (run(3000 + 500 * r()) > 100) hit++
  const { E, at } = world(), h = E.begin(), s = E.begin(), phase = E.value('phase'); h.feed(phase, cycle(500)); at(2499.9); s.feed(phase, cycle(468.75, p => p, 100)); const low = -scan(2500, 2900, 1, t => -phase.y(t))
  return [run(3249.9) > 1000 && low < -50, `±10 px 的方波规则，在它跳之前 0.1 ms 撤掉：画面冲到 ${f1(run(3249.9))} px；随机时刻撤 ${n} 次，${hit} 次冲过 100 px。节拍的相位换来源（论文自己的例子），赶在归零前 0.1 ms：相位掉到 ${f1(low)}（本该在 0 到 1 之间）`]
})
item('M2', '推翻', '一道一直在的、标了 immediate 的夹子，画面一帧都不会出去', () => {
  let worst = 0, when = 0; for (let s = 10; s < 300; s += 2) { const { E, at } = world(), a = E.begin(), b = E.begin(), x = E.value('x', { eps: .02 }); a.rule({ on: x, op: 'clamp', fn: () => [0, 100], change: 'now' }); b.rule({ on: x, op: 'add', fn: () => -60 }); at(2000); a.to(x, 1000); at(2000 + s); b.end(); const m = scan(2000 + s, 2600 + s, 1, t => x.y(t)) - 100; if (m > worst) { worst = m; when = s } }
  return [worst > 20, `夹在 0 到 100，从头到尾没动过它；途中撤掉另一条 −60 的规则（默认 blend）：画面冲出边界 ${f1(worst)} px（出发后 ${when} ms 撤）。换之前、换之后规则算出来的数都没超过 100`]
})
item('M3', '加条件', '残差不越积越大', () => {
  const w = 2 * Math.PI / 100, K = .014, make = () => { const { E, at } = world(), a = E.begin(), sh = E.value('shake'), x = E.value('x', { eps: .02 }); a.feed(sh, cycle(100, p => 10 * Math.sin(2 * Math.PI * p))); return { E, at, a, sh, x, on: () => { const b = E.begin(); b.rule({ on: x, op: 'add', inputs: [sh], fn: v => v }); return b } } }
  const once = d => { const m = make(), b = m.on(); m.at(1000 + d); b.end(); return scan(1000 + d, 1600, 1, t => Math.abs(m.x.y(t))) }
  const m = make(), ph = Math.atan2(2 * K * w, K * K - w * w); let b = null, peak = 0, n = 0; for (let t = 1000; t < 3000; t++) { m.at(t); const want = Math.sin(w * t + ph) > 0; if (want && !b) { b = m.on(); n++ } else if (!want && b) { b.end(); b = null; n++ } peak = Math.max(peak, Math.abs(m.x.y(t))) }
  return [once(1) > 12 && peak > 20, `10 px、每秒 10 次的抖动：过零点后 1 ms 撤一次，残差先从 0.6 长到 ${f1(once(1))} px；正好在过零点撤，一点不记（${f1(once(0))} px，速度当场断掉）；踩着点开关 ${n} 次，画面到 ${f1(peak)} px`]
})
item('M4', '加条件', '夹子边上反悔马上见效（内核避开 windup）', () => {
  const op = clamp => { const { E, at } = world(), a = E.begin(), o = E.element('o').cell('opacity'); a.rule({ on: o, op: 'add', fn: () => .5 }); if (clamp) a.rule({ on: o, op: 'clamp', fn: () => [0, 1] }); at(1000); a.to(o, 0); return first(1000, 2000, t => o.y(t) < .99) }
  const deep = own => { const { E, at } = world(), a = E.begin(), p = E.value('open'), x = E.element('e').cell('x'); if (!own) a.rule({ on: x, op: 'add', inputs: [p], fn: v => 500 * v }); a.rule({ on: x, op: 'clamp', fn: () => [0, 100] }); own ? a.to(x, 500) : a.to(p, 1); at(1500); own ? a.to(x, 0) : a.to(p, 0); return first(1500, 2500, t => x.y(t) < 99) }
  return [op(false) > 80 && deep(false) > 150, `值域 D 当边：反悔后 ${op(false)} ms 才动（同样的边写成夹子：${op(true)} ms）；夹子在下游、打断的是上游的值：${deep(false)} ms 才动（打断的就是这一格：${deep(true)} ms）`]
})
item('M5', '加条件', '新基准从旧基准的位置和速度出发；延迟出发以前照旧的走', () => {
  const { E, at } = world(), a = E.begin(), x = E.value('x', { eps: .02 }); for (let t = 0; t <= 200; t += 10) { at(t); a.feed(x, t) } a.to(x, 1000); const v = after(t => x.y(t), 200)
  const w = world(), b = w.E.begin(), y = w.E.value('y', { eps: .02 }); let now = 0; b.feed(y, { read: () => now }); now = 200; w.at(200); b.to(y, 0, { delay: 160 }); const held = y.y(300)
  const u = world(), h = u.E.begin(), c = u.E.begin(), z = u.E.value('z', { eps: .02 }); h.feed(z, { read: () => 0 }); c.to(z, 100); u.at(2000); c.end('', { delay: 100 }); const early = z.y(2080)
  return [v < .1 && held === 200 && early < 90, `手指 1 px/ms 拖着，松手不给 v：速度从 1 断到 ${f2(v)}；现场的来源换成延迟 160 ms 出发的终点，100 ms 时停在 ${held}（旧的走法在 300）；露出来的下一个占用是现场的，delay 不起作用：说好等 100 ms，80 ms 时已从 100 走到 ${f1(early)}`]
})
item('M6', '加条件', 'prop:interrupt 的速度那半：C 和 D 的自变量不在边上，速度就连续', () => {
  const { E, at } = world(), a = E.begin(), x = E.value('x', { eps: .02 }), lo = E.value('lo'), hi = E.value('hi', { initial: 200 }); a.feed(lo, func(t => t)); a.feed(hi, func(t => 200 - t)); a.rule({ on: x, op: 'clamp', inputs: [lo, hi], fn: (l, h) => [l, h] }); at(100); const p = before(t => x.y(t), 100), u = x.base.at(100); a.to(x, -50); const q = after(t => x.y(t), 100)
  return [p > .9 && q < -.9, `窗口缩到比东西还窄，上下两条边在 100 撞上；自变量 ${f1(u)} 离边很远，速度从 ${f2(p)} 变成 ${f2(q)} px/ms`]
})
item('M7', '推翻', '读同一个数的东西，什么时候加入都散不开（Reactions of the whole page）', () => {
  const { E, at } = world(), a = E.begin(), s = E.value('scene'), [p, q] = ['p', 'q'].map(k => E.element(k).cell('x')), tie = c => a.rule({ on: c, op: 'add', inputs: [s], fn: v => 40 * v }); tie(p); a.to(s, 1); at(2000); tie(q); const d = t => Math.abs(p.y(t) - q.y(t))
  return [d(2000) > 39, `整场已经挪了 40 px，另一样这时挂上同一条规则（默认 blend）：差 ${f1(d(2000))} px，100 ms 后 ${f1(d(2100))} px，${first(2000, 4000, t => d(t) < .4)} ms 后才小于 0.4 px。和 prop:change 直接冲突`]
})
item('M8', '推翻', '一批里有一条失败，一条都不生效', () => {
  const { E } = world(), a = E.begin(), [x, y] = ['x', 'y'].map(k => E.value(k)); E.batch(() => { a.to(x, 1); quiet(() => E.batch(() => { a.to(y, 1); throw new Error('坏了') })) }); const inner = y.claims.length > 1
  const late = page({}, P => { const a = P.E.begin(), n = [fakeNode(), fakeNode()], e = n.map((n, i) => P.E.element('e' + i).attach(n)), p = P.E.value('p'); const err = quiet(() => P.E.batch(() => { a.to(p, 1); a.rule({ on: e[0].cell('x'), op: 'add', inputs: [p], fn: v => { if (v > .5) throw new Error('坏了'); return 100 * v } }); a.to(e[1].cell('x'), 100) })); quiet(() => P.run(1000)); return { err, model: e[1].cell('x').y(P.now), shown: n[1].anims.length ? '有动画' : n[1].style.translate ?? '从没写过' } })
  const wake = page({}, P => { const src = { v: 0, subs: new Set(), read: () => src.v, wake: f => (src.subs.add(f), () => src.subs.delete(f)), set(v) { src.v = v; for (const f of [...src.subs]) f() } }, h = P.E.begin(), a = P.E.begin(), n = fakeNode(), x = P.E.element('e').attach(n).cell('x'), v = P.E.value('v'), y = P.E.value('y'); h.feed(v, src); h.rule({ on: x, op: 'add', inputs: [v], fn: v => v }); P.run(1000); src.set(50); P.run(1000); const ok = n.shown('translate', P.now)[0]; quiet(() => P.E.batch(() => { a.to(v, 5); a.rule({ on: y, op: 'add', fn: () => { throw new Error('坏了') } }) })); src.set(80); P.run(2000); return { ok, got: n.shown('translate', P.now)[0] } })
  return [inner && late.err && late.model > 99 && wake.got !== 80, `里层一批失败、错被外层接住：里层的前半条照样生效（${inner}）。规则要到以后才抛错：batch 抛了“${late.err}”，账上却已生效（另一样账上在 ${f1(late.model)}，页面${late.shown}）。失败的一批碰过现场来源：退回以后来源的叫醒断了，来源给 80，画面停在 ${wake.got}`]
})
item('M9', '推翻', '动作结束，它的东西一起撤走', () => {
  let box = { k: 1 }; const { E, at } = world(), a = E.begin({ name: '面板' }), x = E.value('x'), v = E.value('v', { initial: 1 }); a.to(x, 100); a.rule({ on: x, op: 'mul', inputs: [v], fn: v => box.k * v }); at(1000); box = null; const err = quiet(() => a.end())
  const w = world(), b = w.E.begin(), y = w.E.value('y'), p = w.E.value('p'); b.rule({ on: y, op: 'add', inputs: [p], fn: v => Math.sqrt(.5 - v) }); b.to(p, 1); w.at(400); b.end(); const nan = y.y(60000)
  const dead = page({ mode: 'loop' }, P => { const a = P.E.begin(), n = [fakeNode(), fakeNode()], e = n.map((n, i) => P.E.element('e' + i).attach(n)), p = P.E.value('p'); a.rule({ on: e[0].cell('x'), op: 'add', inputs: [p], fn: v => { if (v > .5) throw new Error('坏了'); return v } }); a.to(p, 1); quiet(() => P.run(1000)); a.to(e[1].cell('x'), 500); quiet(() => P.run(2000)); return { shown: n[1].shown('translate', P.now)[0], model: e[1].cell('x').y(P.now) } })
  return [a.alive && !!err && Number.isNaN(nan) && dead.shown < 499, `规则函数读到没了的东西、会抛错：end() 自己抛“${err}”，动作还活着（${a.alive}），再也结束不了。规则算出过一次 NaN，正好那时结束：一分钟后这一格还是 ${nan}。循环里抛一次错：整页的循环再也不醒，别的元素账上 ${f1(dead.model)}，画面停在 ${f1(dead.shown)}`]
})
item('M10', '加条件', 'release 以后元素的一生就结束了；绕圈登记时就拦住', () => {
  const z = page({}, P => { const a = P.E.begin(), n = fakeNode(), e = P.E.element('card').attach(n); a.to(e.cell('x'), 50); P.run(1500); e.release(); e.attach(n); a.to(e.cell('x'), 300); const e2 = P.E.element('card').attach(n); a.to(e2.cell('x'), -100); return { two: e2 !== e, anims: n.anims.length, note: P.E.log.some(l => l.dropped) } })
  const flips = page({}, P => { const h = P.E.begin(), n = fakeNode(), disc = P.E.element('disc').attach(n).cell('opacity'), dim = P.E.value('dim'); h.rule({ on: disc, op: 'mul', inputs: [dim], fn: d => 1 - d }); h.feed(dim, { read: () => disc.y(P.now) > .5 ? 1 : 0 }); let last = null, c = 0; for (let i = 0; i < 60; i++) { P.frame(); const s = n.shown('opacity', P.now)[0]; if (last !== null && s !== last) c++; last = s } return c })
  return [z.two && z.anims === 2 && !z.note && flips > 30, `release 之后旧的还能 attach、还能动，也不留记录；同一个 key 又建了新的，一个节点上 ${z.anims} 条动画在抢 translate。圈从现场来源里绕（来源去读画面）：查不到，60 帧里闪了 ${flips} 次`]
})

item('M11', '加条件', '跟手的贡献不许延迟（Purpose）', () => {
  const lag = two => { const { E, at } = world(), a = E.begin(), b = two ? E.begin() : a, x = E.value('x', { eps: .02 }); let t = 0; for (let i = 0; t < 1500; i++, t += 16) { at(t); (i % 2 ? b : a).feed(x, t) } return t - 16 - x.y(t - 16) }
  return [lag(true) > 50 && Math.abs(lag(false)) < 1, `两个同级的动作轮着喂同一格（两根手指拖一个把手），手指 1 px/ms：画面落后 ${f1(lag(true))} px，一直追不上；一个动作喂，落后 ${f1(lag(false))} px。每换一次手都记一笔残差`]
})

item('M12', '加条件', 'prop:change：M′ ≠ 0 时，像是 C′ 和 D 都允许的区间', () => {
  const { E, at } = world(), a = E.begin(), x = E.value('x', { eps: .02 }); a.rule({ on: x, op: 'clamp', fn: () => [0, 100], change: 'now' }); a.rule({ on: x, op: 'clamp', fn: () => [150, 200], change: 'now' }); const got = [-500, 50, 175, 900].map(v => x.C(v, 0))
  return [got.every(v => v === 150), `两道夹子 [0, 100]、[150, 200] 不相交：基准取 −500、50、175、900，都得 ${[...new Set(got)]}。像是一个点，而且第一道夹子一直被违反，内核不报`]
})

console.log('—— 第 5 节：协调 ——')
const view = { x: 0, y: 0, w: 1200, h: 800 }, R = (x, y, w = 100, h = 60) => ({ x, y, w, h })
item('C1', '推翻', '换一套协调函数，“反悔”的那几句照样成立，因为是内核的性质（Replacing the policy）', () => {
  const { E, at } = world(), a = E.begin(), x = E.value('x', { eps: .02 }); a.to(x, 300); at(80); const s = x.y(80); a.to(x, 0, { delay: 160 }); const far = scan(80, 600, 1, t => x.y(t))
  const w = world(), b = w.E.begin(), y = w.E.value('y', { eps: .02 }); b.to(y, 300); w.at(80); b.to(y, 0); const now = scan(80, 600, 1, t => y.y(t))
  return [far - s > 100, `函数给在动的东西 160 ms 延迟（输入输出都合规矩）：反悔时在 ${f1(s)} px，还朝作废的终点跑到 ${f1(far)} px；马上掉头的只到 ${f1(now)} px。这是我们这套函数的性质，不是内核的`]
})
item('C2', '加条件', '改动以后没有一样还朝作废的终点走', () => {
  const { E, at } = world(), a = E.begin(), L = E.value('L', { eps: .02 }), S = E.value('S', { eps: .02 }), it = (l, s) => [{ id: 'L', role: 'control', ...l }, { id: 'S', role: 'secondary', ...s }]
  const p1 = coordinate({ items: it({ from: R(0, 0), to: R(100, 0) }, { from: R(700, 400), to: R(900, 400) }), trigger: 'L', view }); perform(E, a, p1, { L: [[L, 100]], S: [[S, 200]] }); at(40)
  const p2 = coordinate({ items: it({ from: R(100, 0), to: R(0, 0), moving: moving([L], 40) }, { from: R(700, 400), to: R(700, 400), moving: moving([S], 40) }), trigger: 'L', view }), goal = { L: [[L, 0]], S: [[S, 0]] }; perform(E, a, p2, Object.fromEntries(Object.entries(goal).filter(([k]) => k in p2.delay)))
  return [S.y(3000) > 199, `S 要等 ${f1(p1.delay.S)} ms，40 ms 时反悔。只把函数点到名的写进终点（S 还没动，前后位置一样，没点到名）：S 照样到点出发，停在 ${f1(S.y(3000))} px，本该在 0`]
})
item('C3', '加条件', '最晚 c 以后，全部都在往新终点去', () => {
  const run = gap => { const { E, at } = world(), a = E.begin(), L = E.value('L', { eps: .02 }), S = E.value('S', { eps: .02 }); let t = 0, moved = 0, lead = 0, i = 0; for (; t < 2000; t += gap, i++) { at(t); const to = [100, 200, 300][i % 3], items = [{ id: 'L', role: 'control', from: R(0, 0), to: R(to, 0), moving: moving([L], t) }, { id: 'S', role: 'secondary', from: R(300, 300), to: R(300 + to, 300), moving: moving([S], t) }]; perform(E, a, coordinate({ items, trigger: 'L', view }), { L: [[L, to]], S: [[S, to]] }); for (let u = t; u < t + gap; u += 5) { moved = Math.max(moved, S.y(u)); lead = Math.max(lead, L.y(u)) } } return { moved, lead, n: i } }
  const fast = run(33), slow = run(100); return [fast.moved === 0 && fast.lead > 50, `按住方向键，每 33 ms 换一次终点，换 ${fast.n} 次、2 秒：带头的走到 ${f1(fast.lead)} px，等波的那样一直是 ${f1(fast.moved)} px，松手才动。凡是间隔小于 h = 50 ms，等的一样都动不了；每 100 ms 换一次，这一样（等 ${f1(coordinate({ items: [{ id: 'L', role: 'control', from: R(0, 0), to: R(9, 0) }, { id: 'S', role: 'secondary', from: R(300, 300), to: R(400, 300) }], trigger: 'L', view }).delay.S)} ms）走到 ${f1(slow.moved)} px`]
})
item('C4', '推翻', 'prop:order（iv）一组的同时出发', () => {
  const p = coordinate({ items: [{ id: 'btn', role: 'control', from: R(0, 0), to: R(0, 0) }, { id: 'card', role: 'secondary', group: 'g', from: R(500, 300), to: R(600, 300) }, { id: 'shade', role: 'backdrop', group: 'g', from: R(490, 290), to: R(590, 290) }], trigger: 'btn', view })
  return [p.delay.card > 0 && p.delay.shade === undefined, `组里有一样是背景（卡片和它的底）：卡片等 ${f1(p.delay.card)} ms，底没有排到，perform 让它 0 ms 就走`]
})
item('C5', '推翻', '主视觉的位置或去留要变才由它带头，否则是被点的', () => {
  const go = moving => coordinate({ items: [{ id: 'disc', role: 'anchor', from: R(1000, 600), to: R(1000, 600), moving }, { id: 'btn', role: 'control', from: R(0, 0), to: R(0, 0) }, { id: 'list', role: 'primary', from: R(100, 100), to: R(200, 100) }], trigger: 'btn', view }), p = go(true)
  return [p.leader === 'disc', `主视觉这次不变，只是上一次还没停稳：带头的是 ${p.leader}，不是被点的 btn；按钮旁边的列表等 ${f1(p.delay.list)} ms，主视觉停稳了再点就只等 ${f1(go(false).delay.list)} ms`]
})
item('C6', '加条件', '小场面里，加减别的东西不改变一样东西的延迟', () => {
  const base = [{ id: 'P', role: 'primary', from: R(700, 370), to: R(720, 370) }, { id: 'S', role: 'secondary', from: R(900, 370), to: R(920, 370) }], a = coordinate({ items: base, view }).delay.S, b = coordinate({ items: [...base, { id: 'Q', role: 'primary', from: R(300, 370, 250), to: R(310, 370, 250) }], view })
  return [a !== b.delay.S, `没有主视觉、没有被点的：再加一样离中心更近的主要内容，带头的换成 ${b.leader}，S 从等 ${f1(a)} ms 变成 ${f1(b.delay.S)} ms`]
})
item('C7', '推翻', '让位的不会压在别的东西上', () => {
  const items = [{ id: 'panel', role: 'primary', over: true, to: { x: 200, y: 0, w: 800, h: 800 } }, { id: 'btn', role: 'control', from: R(580, 380, 40, 40), to: R(580, 380, 40, 40) }, { id: 'left', role: 'secondary', from: R(0, 0, 190, 800), to: R(0, 0, 190, 800) }, { id: 'right', role: 'secondary', from: R(1010, 0, 190, 800), to: R(1010, 0, 190, 800) }], p = coordinate({ items, view }), g = p.give.btn, n = { x: 580 + g.x, y: 380 + g.y, w: 40, h: 40 }, on = items.slice(2).filter(i => hits(i.to, n)).map(i => i.id)
  return [on.length > 0, `没有空位时，控件挪 (${g.x}, ${g.y})，正好压在 ${on} 上；代码里控件有第二次机会，不看别的东西，正文没写`]
})
item('C8', '加条件', '没有一样会超过另一样（prop:overtake 后面那句）', () => {
  const { E, at } = world(), a = E.begin(), A = E.value('A', { eps: .02 }), B = E.value('B', { initial: 40, eps: .02 }); a.to(A, 300); a.to(B, 340, { delay: 160 }); at(200); const ahead = A.y(200) - B.y(200); a.to(A, 0); a.to(B, 40); return [ahead > 0, `说的是走了几成，不是屏幕上的位置：A 从 0、B 从 40 出发，都走 300 px，B 晚 160 ms；200 ms 时 A 已在 B 前面 ${f1(ahead)} px，掉头后再被 B 超回来`]
})

console.log('—— 第 6 节：执行 ——')
item('X1', '推翻', '共用一个钟，什么关系都保得住（prop:clock 后面那句 “preserves all of them”）', () => {
  const run = ms => page({ mode: 'loop' }, P => { const h = P.E.begin(), n = fakeNode(), e = P.E.element('dot').attach(n), th = P.E.value('th'); h.feed(th, cycle(2000)); P.E.batch(() => { h.rule({ on: e.cell('x'), op: 'add', inputs: [th], fn: v => 100 * Math.cos(2 * Math.PI * v), change: 'now' }); h.rule({ on: e.cell('y'), op: 'add', inputs: [th], fn: v => 100 * Math.sin(2 * Math.PI * v), change: 'now' }) }); P.run(1000); P.block(ms); let low = 100; for (let i = 0; i < 40; i++) { P.frame(); low = Math.min(low, Math.hypot(...n.shown('translate', P.now))) } return low })
  const s = run(200), l = run(1000); return [s > 99.5 && l < 90, `在半径 100 的圆上转：停 200 ms，半径一直是 ${f1(s)}；停 1000 ms，半径塌到 ${f1(l)}。超过 400 ms 的那段，内核让每一格各自用残差退，正文没写这个上限`]
})
item('X2', '推翻', '主线程上的格子一帧只在同一个时刻算一次', () => {
  const d = page({ mode: 'loop' }, P => { const a = P.E.begin(), n = [fakeNode(), fakeNode()], e = n.map((n, i) => P.E.element('e' + i).attach(n)), v = P.E.value('v'); for (const x of e) a.rule({ on: x.cell('x'), op: 'add', inputs: [v], fn: v => 1000 * v }); a.to(v, 1); P.run(70); P.now += 8; a.to(e[0].cell('y'), 10); return n.map(n => n.shown('translate', P.now)[0]) })
  return [Math.abs(d[0] - d[1]) > 10, `两样读同一个值；这一帧的循环跑完以后、画出来以前（后面的 rAF 回调、ResizeObserver），隔 8 ms 改了其中一样的 y：它的 x 按改的那一刻重写。同一帧里一个在 ${f1(d[0])}，一个在 ${f1(d[1])}，差 ${f1(Math.abs(d[0] - d[1]))} px`]
})
item('X3', '推翻', '准备的好处是省下时间的阶梯函数；3 ms 减到 1 ms 看不出来', () => {
  const T = 6.25, o = 1, m = (R, p) => Math.max(0, Math.ceil((p + R + o) / T - 1e-9) - 1), r = rng(2), N = 200000; let a = 0, b = 0, c = 0; for (let i = 0; i < N; i++) { const p = T * r(); a += m(7, p); b += m(3, p); c += m(1, p) } a /= N; b /= N; c /= N
  return [b - c > .25, `公式当点击总在刷新刚开始时到。点击落在哪都一样可能时，平均晚的刷新数正好是 (R + o)/T，是直线：160 Hz、o = 1 ms，3 减到 1 平均省 ${f2(b - c)} 次刷新（公式说 ${m(3, 0) - m(1, 0)}），7 减到 3 省 ${f2(a - b)} 次（公式说 ${m(7, 0) - m(3, 0)}）`]
})
item('X4', '推翻', '几个周期用它们的公倍数，一段放到底', () => {
  const kind = l => { const { E, at } = world(), a = E.begin(), x = E.value('x', { eps: .02 }); l.forEach((p, i) => { const v = E.value('v' + i); a.feed(v, cycle(p, q => Math.sin(2 * Math.PI * q))); a.rule({ on: x, op: 'add', inputs: [v], fn: v => 5 * v }) }); at(5000); return compile([x], 5000).kind }
  return [kind([100, 2000]) !== kind([2000, 100]), `100 ms 和 2000 ms：先登记 100 的是 ${kind([100, 2000])}，先登记 2000 的是 ${kind([2000, 100])}（程序错：只把前一个往上乘到 16 倍）。每分钟 128 拍加一个 3 秒的呼吸：${kind([468.75, 3000])}，要一直续约`]
})
item('X5', '推翻', '关键帧和真值差不超过 0.1 px；停稳了写一次', () => {
  const run = (g, mode) => page({ mode }, P => { const a = P.E.begin(), n = fakeNode(), x = P.E.element('page').attach(n).cell('x'), p = P.E.value('open'); a.rule({ on: x, op: 'add', inputs: [p], fn: v => -g * (1 - v), change: 'now' }); a.to(p, 1); P.run(10000); return n.shown('translate', P.now)[0] })
  return [Math.abs(run(1920, 'auto')) > .15, `一个 0 到 1 的值推着整页走 1920 px：10 秒以后画面停在 ${f2(run(1920, 'auto'))} px（合成线程）、${f2(run(1920, 'loop'))} px（循环），该是 0，而且永远停在那。几时算停稳看的是上游那个值自己的精度 0.001，乘了 1920`]
})
item('X6', '加条件', '规则写成什么函数都编得出来', () => {
  const ext = page({}, P => { let width = 100; const a = P.E.begin(), n = fakeNode(), x = P.E.element('e').attach(n).cell('x'); a.rule({ on: x, op: 'add', fn: () => width, change: 'now' }); P.run(1500); width = 300; P.run(3000); return [n.shown('translate', P.now)[0], x.y(P.now)] })
  const rand = () => { const { E, at } = world(), a = E.begin(), v = E.value('v'), x = E.value('x', { eps: .02 }), r = rng(3); a.feed(v, cycle(500, q => Math.sin(2 * Math.PI * q))); a.rule({ on: x, op: 'add', inputs: [v], fn: v => 5 * v + r() }); at(5000); const s = performance.now(), n = compile([x], 5000).frames.length; return [n, performance.now() - s] }
  let miss = { ms: 0 }; for (let c = .1; c < .95; c += .005) for (const h of [.01, .02, .03, .04]) { const { E, at } = world(), a = E.begin(), p = E.value('p'), x = E.value('x', { eps: .02 }), f = v => 30 * Math.max(0, 1 - Math.abs(v - c) / h); a.rule({ on: x, op: 'add', inputs: [p], fn: f }); a.to(p, 1); const fr = compile([x], 0), y = t => { const u = t / fr.duration; let i = 1; while (i < fr.frames.length - 1 && fr.frames[i][0] < u) i++; const [a0, A] = fr.frames[i - 1], [b0, B] = fr.frames[i]; return A[0] + (B[0] - A[0]) * (u - a0) / (b0 - a0) }; let ms = 0, err = 0; for (let t = 0; t < 700; t += .5) { const e = Math.abs(x.y(t) - y(t)); err = Math.max(err, e); if (x.y(t) > .1) ms += .5 } if (err > 25 && ms > miss.ms) miss = { ms, err, c, h } }
  const q = rand(); return [ext[0] === 100 && miss.ms > 5, `函数得只看输入，内核查不出来：读了外面的窗口宽，宽从 100 变 300，画面一直是 ${ext[0]}（账上 ${ext[1]}）；带随机数的，半秒一段编出 ${q[0]} 个关键帧、${f1(q[1])} ms。只看输入也会漏：高 30 px、前后 ${miss.ms} ms 的一个尖整个没采到，差 ${f1(miss.err ?? 0)} px`]
})
item('X7', '加条件', '续约断了，元素停在租约的尽头', () => {
  const r = page({}, P => { const a = P.E.begin(), n = fakeNode(), x = P.E.element('e').attach(n).cell('x'), v = P.E.value('v'), w = P.E.value('w'); a.feed(v, cycle(468.75, q => Math.sin(2 * Math.PI * q))); a.feed(w, cycle(3000, q => Math.sin(2 * Math.PI * q))); P.E.batch(() => { a.rule({ on: x, op: 'add', inputs: [v], fn: v => 20 * v, change: 'now' }); a.rule({ on: x, op: 'add', inputs: [w], fn: v => 20 * v, change: 'now' }) }); P.run(5000); let worst = 0; for (let i = 0; i < 12; i++) { P.block(2300); const p = n.shown('translate', P.now)[0]; P.frame(); worst = Math.max(worst, Math.abs(n.shown('translate', P.now)[0] - p)); P.run(400) } return worst })
  return [r > 8, `±20 px 加 ±20 px 的晃动，堵 2.3 秒：先停住，主线程一回来就跳，最多 ${f1(r)} px（循环那条路会慢慢追，这条不会）`]
})
item('X8', '加条件', '一整场在改动的那一刻就交出去，马上堵住也不乱', () => {
  const run = N => page({}, P => { const a = P.E.begin(), n = Array.from({ length: N }, fakeNode), e = n.map((n, i) => P.E.element('e' + i).attach(n)); P.E.batch(() => e.forEach((x, i) => a.to(x.cell('x'), 300, { delay: i }))); const anims = n.reduce((s, n) => s + n.anims.length, 0); P.block(300); return [anims, n[0].shown('translate', P.now)[0]] })
  const a = run(48), b = run(49); return [a[0] === 48 && b[0] === 0, `48 个属性：当场造 ${a[0]} 条动画，堵 300 ms 时第一样已走到 ${f1(a[1])} px；49 个：当场 ${b[0]} 条，全在循环里，堵 300 ms 就全停着（${f1(b[1] || 0)} px）。和 sec:choice 自己写的对不上`]
})
item('X9', '加条件', '一样在主线程、一样在合成线程，页面堵住时会不一样（Reactions of the whole page）', () => {
  const [peak, last] = page({}, P => { const h = P.E.begin(), n = [fakeNode(), fakeNode()], e = n.map((n, i) => P.E.element('e' + i).attach(n).cell('x')), v = P.E.value('v'), mic = P.E.value('mic'); h.feed(v, cycle(2000, p => Math.sin(2 * Math.PI * p))); h.feed(mic, { read: () => 0 }); P.E.batch(() => { for (const x of e) h.rule({ on: x, op: 'add', inputs: [v], fn: v => 100 * v, change: 'now' }); h.rule({ on: e[1], op: 'add', inputs: [mic], fn: v => v }) }); P.run(1000); const d = () => Math.abs(n[0].shown('translate', P.now)[0] - n[1].shown('translate', P.now)[0]), calm = d(); P.block(200); const s = P.now; let peak = 0, last = 0; for (let i = 0; i < 90; i++) { P.frame(); const x = d(); peak = Math.max(peak, x); if (x > calm + 1) last = P.now - s } return [peak, last] })
  return [peak > 20 && last > 200, `读同一个节拍，±100 px：堵 200 ms，主线程回来以后还差着，最多 ${f1(peak)} px，再过 ${f1(last)} ms 才并回 1 px 以内。不只是“堵住的时候”`]
})
console.log('—— 没推翻的，随机试 ——')
item('N1', '没推翻', '打断、换规则、换来源的那一刻，位置接得上（prop:interrupt、eq:residual，默认 blend）', () => {
  const r = rng(11); let n = 0, worst = 0
  for (let k = 0; k < 1500; k++) {
    const { E, at } = world(), h = E.begin(), v = E.value('v'), u = E.value('u'), x = E.element('e').cell('x'), o = E.element('e').cell('opacity'), all = [v, u, x, o]; let live = 0, acts = [], t = 0; const src = { read: () => live }
    h.rule({ on: u, op: 'add', inputs: [v], fn: a => 2 * a }); h.rule({ on: x, op: 'add', inputs: [u], fn: a => 100 * a }); h.rule({ on: x, op: 'clamp', inputs: [v], fn: a => [-50, 80 + 10 * a] }); h.rule({ on: o, op: 'mul', inputs: [v], fn: a => 1 - .5 * a })
    for (let i = 0; i < 8; i++) { t += r.in(5, 300); at(t); E.sample(t, false); const y = all.map(c => c.y(t)); E.batch(() => { const a = E.begin(); acts.push(a); for (let j = r.int(1, 3); j--;) r.pick([() => a.to(x, r.in(-300, 300), { delay: r.flip() ? r.in(0, 160) : 0 }), () => a.to(v, r.in(-1, 2)), () => a.feed(v, r.flip() ? src : cycle(500, p => Math.sin(2 * Math.PI * p))), () => a.rule({ on: x, op: r.pick(['add', 'mul']), inputs: [u], fn: r.flip(.3) ? () => 0 : b => b }), () => a.rule({ on: o, op: 'mul', fn: () => 0 }), () => acts.length > 1 && acts.splice(r.int(0, acts.length - 2), 1)[0].end('', { delay: r.flip() ? 80 : 0 })])() }); all.forEach((c, i) => { n++; worst = Math.max(worst, Math.abs(c.y(t) - y[i]) / c.eps) }); live = r.in(-1, 1) }
  }
  return [worst <= .51, `${n} 次比较，最多差 ${f2(worst)} 个 eps（半个以内是故意不记的）`]
})
item('N2', '没推翻', '贡献都是常数时，来回换（含乘 0 马上换回来），画面不出两头的结果', () => {
  const r = rng(12); let worst = 0; for (let k = 0; k < 1500; k++) { const { E, at } = world(), h = E.begin(), x = E.value('x', { initial: 1, eps: 1e-4 }); let lo = 1, hi = 1, t = 0, on = []; for (let i = 0; i < 20; i++) { t += r.in(1, 120); at(t); if (on.length && r.flip()) on.pop().end(); else { const a = E.begin(), c = r.flip(.4) ? 0 : r.in(-2, 2); a.rule({ on: x, op: r.pick(['add', 'mul']), fn: () => c }); on.push(a) } const F = x.F(t); lo = Math.min(lo, F); hi = Math.max(hi, F); for (let u = t; u < t + 120; u += 10) worst = Math.max(worst, x.y(u) - hi, lo - x.y(u)) } }
  return [worst < 1e-3, `3 万次开关，最多出去 ${f3(worst)}。临界阻尼弹簧的响应处处为正，所以画面是各次结果的加权平均`]
})
item('N3', '没推翻', 'prop:overtake：在动的一起掉头，几成的先后不变；连着掉头多少次也一样', () => {
  const r = rng(13); let pairs = 0, broke = 0; for (let k = 0; k < 400; k++) { const { E, at } = world(), a = E.begin(), rects = Array.from({ length: 6 }, () => R(r.in(0, 1100), r.in(0, 700))), c = rects.map((_, i) => E.value('p' + i, { eps: 1e-5 })); let t = 0, to = 1; for (let n = 0; n < 6; n++, to = 1 - to) { at(t); const mv = c.map(x => moving([x], t)), items = rects.map((q, i) => ({ id: '' + i, role: i ? 'secondary' : 'control', from: q, to: { ...q, x: q.x + 1 }, moving: mv[i] })); perform(E, a, coordinate({ items, trigger: '0', view }), Object.fromEntries(c.map((x, i) => [i, [[x, to]]]))); const s = t, gap = r.in(20, 500), y0 = c.map(x => x.y(s)); t += gap; for (let i = 0; i < 6; i++) for (let j = 0; j < i; j++) if (mv[i] && mv[j]) { pairs++; const d = y0[i] - y0[j]; for (let u = s; u <= t; u += gap / 6) if ((c[i].y(u) - c[j].y(u)) * Math.sign(d) < -1e-7) { broke++; break } } } }
  return [broke === 0 && pairs > 1000, `${pairs} 对，${broke} 对超过。差值本身也是同一条齐次弹簧，所以掉头几次都成立`]
})
item('N4', '没推翻', 'prop:order（i）（ii）（iii）', () => {
  const r = rng(14); let n = 0, broke = 0; for (let k = 0; k < 4000; k++) { const items = Array.from({ length: r.int(2, 14) }, (_, i) => { const q = R(r.in(-600, 1700), r.in(-400, 1100), r.in(10, 400), r.in(10, 300)); return { id: 'i' + i, role: r.pick(['primary', 'secondary', 'control']), from: r.flip(.1) ? null : q, to: { ...q, x: q.x + r.in(-90, 90) } } }), p = coordinate({ items, trigger: r.flip() ? 'i0' : null, view }), L = items.find(i => i.id === p.leader), q = L.from ?? L.to, ox = q.x + q.w / 2, oy = q.y + q.h / 2, dist = i => { const b = i.from ?? i.to; return Math.hypot(Math.max(b.x - ox, 0, ox - b.x - b.w), Math.max(b.y - oy, 0, oy - b.y - b.h)) }, w = items.filter(i => p.delay[i.id] > 0 && [i.from, i.to].some(b => b && hits(b, view))); for (const i of items) { n++; if (p.delay[i.id] < 0 || p.delay[i.id] > 160) broke++ } for (const i of w) for (const j of w) if (dist(i) < dist(j) - 1e-6 && p.delay[i.id] >= p.delay[j.id]) broke++ }
  return [broke === 0, `4000 个版面、${n} 样，违反 ${broke} 次`]
})
item('N5', '没推翻', '谁占这一格、占的走了露出谁；动作结束后迟到的、再占的、再撤的都不算', () => {
  const r = rng(15); let n = 0, broke = 0; for (let k = 0; k < 800; k++) { const { E, at } = world(), x = E.value('x'); let t = 0, seq = 0, mine = [], acts = []; for (let i = 0; i < 12; i++) { t += r.in(1, 200); at(t); const a = acts.length && r.flip(.6) ? r.pick(acts) : (acts.push(E.begin({ prio: r.int(0, 2) })), acts.at(-1)); if (r.flip(.35)) { const late = a.late(() => a.to(x, 999)), kid = a.begin(); a.end(); late(); a.to(x, 999); kid.to(x, 999); a.end(); acts = acts.filter(b => b !== a); mine = mine.filter(c => c.a !== a) } else { const to = r.in(-9, 9); a.to(x, to, { delay: r.flip() ? r.in(0, 160) : 0 }); mine = mine.filter(c => c.a !== a); mine.push({ a, to, seq: ++seq }) } } const top = mine.reduce((p, c) => !p || c.a.prio > p.a.prio || (c.a.prio === p.a.prio && c.seq > p.seq) ? c : p, null); n++; if (Math.abs(x.y(t + 5000) - (top?.to ?? 0)) > 1e-3) broke++ }
  return [broke === 0, `${n} 串随机的占和撤，对不上的 ${broke} 串`]
})
item('N6', '没推翻', '正文里能重算的数', () => {
  const K = .014; let t = 0; while ((1 + K * t) * Math.exp(-K * t) > .01) t += .1; const b = (100 + 10) * 1.2, rate = 1 + K * (200 - 1000 / 60) / Math.E
  return [Math.round(t) === 474 && Math.round(b) === 132, `残差退到百分之一 ${f1(t)} ms；画面 ${f1(b)} px，拿结果当基准后 ${f1((b + 10) * 1.2)} px；停 200 ms 后钟最快 ${f2(rate)} 倍`]
})
console.log(bad ? `\n${bad} 条没复现` : '\n全部复现'); process.exitCode = bad ? 1 : 0
