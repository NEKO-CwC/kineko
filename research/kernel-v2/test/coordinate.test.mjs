// README 第四节：带头、马上动的、等波传到的、让位、全场、反悔
import test from 'node:test'
import assert from 'node:assert/strict'
import { MANNERS as M, coordinate, hits, moving, perform } from '../coordinate.js'
import { K, rng, world } from './tools.mjs'

const view = { x: 0, y: 0, w: 1280, h: 800 }, box = (x, y, w = 100, h = 60) => ({ x, y, w, h }), go = (i, dx = 0, dy = 300) => ({ ...i, to: { ...i.from, x: i.from.x + dx, y: i.from.y + dy } })
const mid = r => [r.x + r.w / 2, r.y + r.h / 2], dist = ([x, y], r) => Math.hypot(Math.max(r.x - x, 0, x - r.x - r.w), Math.max(r.y - y, 0, y - r.y - r.h))
const moved = (r, d) => ({ ...r, x: r.x + d.x, y: r.y + (d.y ?? 0) })
function page(r, { over = r.flip() } = {}) {
  const items = [], rect = () => box(r.in(-200, 1300), r.in(-100, 780), r.in(20, 300), r.in(20, 200))
  if (r.flip()) items.push({ id: 'hero', role: 'anchor', from: r.flip(.8) ? rect() : null, to: r.flip(.8) ? rect() : null })
  if (over) for (let i = r.int(1, 2); i--;) items.push({ id: 'panel' + i, role: 'primary', over: true, from: r.flip(.3) ? rect() : null, to: box(r.in(0, 700), r.in(0, 300), r.in(200, 580), r.in(200, 500)) })
  for (let i = r.int(0, 12); i--;) { const from = r.flip(.9) ? rect() : null; items.push({ id: 'i' + i, role: r.pick(['primary', 'secondary', 'secondary', 'control', 'backdrop']), group: r.flip(.3) ? 'g' + r.int(0, 2) : undefined, from, to: r.flip(.4) ? from : r.flip(.8) ? rect() : null, moving: r.flip(.15) }) }
  return { items, trigger: r.flip(.7) && items.length ? r.pick(items).id : null, view }
}

test('四.1 带头：主视觉要变就是它；否则被点的；否则离中心最近的主要内容；再没有，离中心最近的', () => {
  const hero = { id: 'h', role: 'anchor', from: box(0, 0) }, a = { id: 'a', role: 'primary', from: box(600, 380) }, b = { id: 'b', role: 'primary', from: box(100, 100) }, c = { id: 'c', role: 'secondary', from: box(620, 300) }, still = i => ({ ...i, to: i.from })
  assert.equal(coordinate({ items: [go(b), go(hero), go(a)], trigger: 'a', view }).leader, 'h'); assert.equal(coordinate({ items: [go(b), still(hero), go(a)], trigger: 'b', view }).leader, 'b')
  assert.equal(coordinate({ items: [{ ...hero, to: null }, go(a)], trigger: 'a', view }).leader, 'h', '主视觉要走也算'); assert.equal(coordinate({ items: [go(c), go(b), go(a)], view }).leader, 'a'); assert.equal(coordinate({ items: [go({ ...c, id: 'far', from: box(0, 0) }), go(c)], view }).leader, 'c')
  assert.equal(coordinate({ items: [still(b), go(a)], trigger: 'b', view }).leader, 'b', '被点的自己不动也能带头')
})
test('四.1 没有带头的、空的输入、什么都不动：不报错', () => {
  for (const items of [[], [{ id: 'a', role: 'primary', from: null, to: null }], [{ id: 'a', role: 'secondary', from: box(0, 0), to: box(0, 0) }], [{ id: 'b', role: 'backdrop', from: box(0, 0), to: box(9, 9) }]]) { const p = coordinate({ items, view, trigger: 'nobody' }); assert.equal(p.leader, null); assert.deepEqual(p.delay, {}); assert.deepEqual(p.give, {}); assert.deepEqual(p.scene, { delay: 0, dim: 0, x: 0 }) }
  const { E } = world(), a = E.begin(); perform(E, a, coordinate({ items: [], view }), {}); assert.equal(E.log.length, 0)
})
test('四.2、四.3 随机版面：马上动的是 0，其余按距离依次出发，不早于 h、不晚于 c，一组同时，屏幕外的不压波', () => {
  const r = rng(21)
  for (let n = 0; n < 10000; n++) {
    const p = page(r), manners = r.flip(.2) ? { head: r.pick([0, 30, 80]), cap: r.pick([80, 160, 300]), speed: r.in(1, 10) } : {}, m = { ...M, ...manners }, plan = coordinate({ ...p, manners }), by = new Map(p.items.map(i => [i.id, i]))
    for (const [id, d] of Object.entries(plan.delay)) { assert.ok(Number.isFinite(d) && d >= 0 && d <= m.cap, id + ' ' + d); assert.ok(d === 0 || d >= Math.min(m.head, m.cap)) }
    if (!plan.leader) { assert.deepEqual(plan.delay, {}); continue }
    const team = i => i.group ?? '#' + i.id, lead = by.get(plan.leader), o = mid(lead.from ?? lead.to), list = Object.keys(plan.delay).map(id => by.get(id)); assert.equal(plan.delay[plan.leader], 0)
    for (const i of list) { if (i.moving || i.id === p.trigger || plan.give[i.id]) assert.equal(plan.delay[i.id], 0, '该马上动 ' + i.id); assert.notEqual(i.role === 'backdrop' && i !== lead, true) }
    const groups = new Map(); for (const i of list) { const g = groups.get(team(i)) ?? { d: Infinity, at: plan.delay[i.id] }; if (i.from ?? i.to) g.d = Math.min(g.d, dist(o, i.from ?? i.to)); assert.equal(plan.delay[i.id], g.at, '一组同时'); groups.set(team(i), g) }
    const rest = [...groups.values()].filter(g => g.at > 0).sort((a, b) => a.d - b.d); for (let i = 1; i < rest.length; i++) assert.ok(rest[i].at >= rest[i - 1].at - 1e-9, '越远越晚')
  }
  const items = [go({ id: 'a', role: 'primary', from: box(600, 370) }), go({ id: 'b', role: 'secondary', from: box(900, 370) })], one = coordinate({ items, view }), two = coordinate({ items: [...items, go({ id: 'far', role: 'secondary', from: box(9000, 370) })], view }); assert.equal(one.delay.b, two.delay.b); assert.equal(two.delay.far, M.cap)
  const same = coordinate({ items: [items[0], items[1]], view, manners: { head: 80, cap: 80 } }); assert.equal(same.delay.b, 80)
})
test('四.4 让位：四种结果，把整场的挪动算进去', () => {
  const panel = { id: 'p', role: 'primary', over: true, from: null, to: box(500, 0, 500, 800) }, item = (id, role, x, y, w = 200, h = 80) => ({ id, role, from: box(x, y, w, h), to: box(x, y, w, h) })
  const p = coordinate({ items: [panel, item('a', 'secondary', 940, 100), item('b', 'secondary', 1005, 300), item('ok', 'secondary', 100, 100)], view, trigger: 'p' }); assert.equal(p.scene.x, -25); for (const [id, x] of [['a', 940], ['b', 1005]]) assert.equal(x + p.scene.x + p.give[id].x, 1016, id + ' 停在面板右边 16'); assert.equal(p.give.ok, undefined)
  const wide = { ...panel, to: box(0, 0, 1280, 700) }, q = coordinate({ items: [wide, item('s', 'secondary', 300, 300, 200, 90), item('c', 'control', 300, 500, 200, 90), item('low', 'control', 300, 600, 200, 60)], view }); assert.deepEqual(q.give.s, { hide: true }); assert.deepEqual(q.give.c, { above: true }); assert.equal(q.give.low.x, 0); assert.equal(q.give.low.y, 116)
  const one = coordinate({ items: [{ ...panel, to: box(0, 0, 1280, 700) }, item('s', 'secondary', 300, 600, 200, 60), item('c', 'control', 320, 600, 200, 60)], view }); assert.ok(one.give.c.y > 0, '控件先挑'); assert.ok(one.give.s.hide || !hits(moved(box(300, 600, 200, 60), one.give.s), moved(box(320, 600, 200, 60), one.give.c)))
})
test('四.4 随机版面：停下以后，看得见的次要内容不压在盖上来的下面；让位的都在画面里、互相不压', () => {
  const r = rng(22); let n = 0
  for (let k = 0; k < 20000; k++) {
    const p = page(r, { over: true }), plan = coordinate(p), blocks = p.items.filter(i => i.over).map(i => i.to), put = []
    for (const i of p.items) { if (!i.to || i.over || !['secondary', 'control'].includes(i.role)) continue; const g = plan.give[i.id], end = moved(i.to, { x: plan.scene.x + (g?.x ?? 0), y: g?.y ?? 0 }), under = blocks.some(b => hits(b, end)); n++
      if (g?.hide) { assert.equal(i.role, 'secondary'); continue } if (g?.above) { assert.equal(i.role, 'control'); continue }
      assert.ok(!under, '压在下面 ' + i.id); if (g) { assert.ok(end.x >= 0 && end.y >= 0 && end.x + end.w <= view.w + 1e-9 && end.y + end.h <= view.h + 1e-9, '出了画面'); for (const q of put) assert.ok(!hits(q, end), '让到一起去了'); put.push(end) } }
  }
  assert.ok(n > 50000)
})
test('四.5 全场：盖上来的走了就回到 0；往离开它的那边挪', () => { const at = to => coordinate({ items: [{ id: 'p', role: 'primary', over: true, from: null, to }], view }).scene; assert.deepEqual(at(box(880, 0, 400, 800)), { delay: 0, dim: 1, x: -20 }); assert.equal(at(box(0, 0, 400, 800)).x, 20); assert.equal(at(null).dim, 0); assert.equal(at(null).x, 0) })
test('四.6 反悔：没有一样还朝作废的终点走；在动的一起掉头，先出发的始终在前面', () => {
  const r = rng(23)
  for (let n = 0; n < 300; n++) {
    const { E, at } = world(), a = E.begin(), items = Array.from({ length: r.int(3, 10) }, (_, i) => ({ id: 'i' + i, role: r.pick(['primary', 'secondary']), from: box(r.in(0, 1100), r.in(0, 700)) })), cell = Object.fromEntries(items.map(i => [i.id, E.value(i.id, { eps: .002 })])), D = r.in(100, 900)
    let t = 0, to = 1, plan, late = {}; const act = () => { plan = coordinate({ items: items.map(i => ({ ...i, to: { ...i.from, x: i.from.x + 1 }, moving: moving([cell[i.id]], t) })), trigger: 'i0', view }); perform(E, a, plan, Object.fromEntries(items.map(i => [i.id, [[cell[i.id], to * D]]]))); for (const i of items) late[i.id] = t + plan.delay[i.id] }
    act(); const first = { ...plan.delay }, order = items.map(i => i.id).sort((x, y) => first[x] - first[y])
    for (let k = 0; k < 5; k++) {
      t += r.in(161, 500); at(t); const move = order.filter(id => moving([cell[id]], t)); to = 1 - to; act(); if (move.length < order.length) break // 有的已经停了，次序从这里起重新算
      for (const id of order) assert.equal(plan.delay[id], 0, '在动的马上掉头')
      for (let s = t; s < t + 700; s += 23) for (let i = 1; i < order.length; i++) { const x = cell[order[i - 1]].y(s), y = cell[order[i]].y(s); assert.ok(x >= y - 1e-9, `${s} 先出发的 ${x} 落到后出发的 ${y} 后面`) }
    }
    for (const i of items) { assert.ok(late[i.id] <= t + M.cap + 1e-9); const y = cell[i.id].y(t + M.cap + 1500); assert.ok(Math.abs(y - to * D) < .01, '最后都到新终点') }
  }
})
test('四.6 这条规矩本身：位置和“速度 + K × 位置”都随出发的先后单调', () => { let p = -1, w = -1; for (let q = 0; q <= 1000; q += 1) { const x = 1 - (1 + K * q) * Math.exp(-K * q), v = K * K * q * Math.exp(-K * q) + K * x; assert.ok(x >= p && v >= w - 1e-15); assert.ok(Math.abs(v - K * (1 - Math.exp(-K * q))) < 1e-12); p = x; w = v } })
