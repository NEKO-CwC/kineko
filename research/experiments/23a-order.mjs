// 实验 23 甲：随机一万个版面，打断着来，拿每一格的 y(t) 当真相，查协调的规矩守没守住；再和三种常见的排法比后果。
// 纯 Node，假时钟，不接 Runner，不开浏览器。node 23a-order.mjs [版面数=10000] [几个进程=核数]
//
// 查的一方另写一套：事件前从轨迹上取眼下的位置和速度，按同样的弹簧往后推，得到“没听到新消息会怎么走”（ref）。
// 听到以后，实际和 ref 的差只能是 (新终点 − 旧终点) × S(t − 出发时刻)，S(s) = 1 − (1 + Ks)e^(−Ks)。
// 所以出发时刻从轨迹上反解出来，再拿它把整条走法预言一遍：处处对得上，才说明只响应了一次、响应的是新的、是从眼下接着走的。
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fork } from 'node:child_process'
import { createHash } from 'node:crypto'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { at as source } from '../kernel/源.mjs'

const here = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(here, '../datasets/23a-order.json')
const K = .014, EPS = { x: .02, y: .02, a: 1e-3 }, VEL = { x: 2e-3, y: 2e-3, a: 1e-5 }, HEAD = 50, CAP = 160, TT = .1, TINY = 1e-6 // TT：出发时刻差这么多毫秒以内算同时
const S = s => s <= 0 ? 0 : 1 - (1 + K * s) * Math.exp(-K * s), inv = r => { let lo = 0, hi = 3000; for (let i = 0; i < 44; i++) { const m = (lo + hi) / 2; S(m) < r ? lo = m : hi = m } return (lo + hi) / 2 }
const mid = r => [r.x + r.w / 2, r.y + r.h / 2], near = ([x, y], r) => Math.hypot(Math.max(r.x - x, 0, x - r.x - r.w), Math.max(r.y - y, 0, y - r.y - r.h))
const over = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
const touch = (a, b, slack = 0) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > slack && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > slack
const close = (a, b) => ['x', 'y', 'w', 'h'].every(k => Math.abs(a[k] - b[k]) < .5)

// ---- 一个随机的版面和一串事件。同一个种子永远一样 ----
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
function world(seed) {
  const r = rng(seed * 7919 + 1), R = (a, b) => a + r() * (b - a), I = (a, b) => Math.floor(R(a, b + 1)), P = p => r() < p
  const view = P(.6) ? { x: 0, y: 0, w: 1280, h: 800 } : { x: 0, y: 0, w: 390, h: 844 }, W = view.w, H = view.h, small = Math.min(W, H), states = I(2, 4), items = [] // 第 0 种样子是什么都没打开
  const put = (w, h, off) => ({ x: R(0, Math.max(0, W - w)), y: off ? R(H, 2 * H) : R(0, Math.max(0, H - h)), w, h })
  const add = (role, w, h, stay, gone, off) => { const home = put(w, h, off), at = [P(.92) ? home : null]; for (let s = 1; s < states; s++) at.push(P(stay) ? home : P(gone) ? null : put(w, h, off)); items.push({ id: role[0] + items.length, role, at }) }
  if (P(.5)) { const w = R(.25, .5) * small; add('anchor', w, w, .5, .2) }
  const n = I(1, 3), covers = Array.from({ length: n }, () => P(.65)), total = covers.filter(Boolean).length; let c = 0
  for (const cover of covers) { const w = R(.3, .75) * W, h = R(.35, .95) * H; if (!cover) { add('primary', w, h, .5, .3); continue } const at = [null], mine = c++; for (let s = 1; s < states; s++) at.push((s - 1) % total === mine ? put(w, h) : null); items.push({ id: 'p' + items.length, role: 'primary', over: true, at }) }
  for (let i = I(3, 20); i--;) add('secondary', R(.08, .3) * W, R(.03, .15) * H, .65, .4, P(.08))
  for (let i = I(0, 8); i--;) add('control', R(32, 120), R(32, 48), .75, .4)
  if (P(.5)) items.push({ id: 'b' + items.length, role: 'backdrop', at: Array(states).fill(view) })
  const small2 = items.filter(i => i.role === 'secondary' || i.role === 'control'); for (let g = P(.6) ? I(1, 3) : 0; g--;) for (let m = I(2, 5); m--;) small2[I(0, small2.length - 1)].group = 'g' + g
  for (let i = items.length - 1; i > 0; i--) { const j = I(0, i); [items[i], items[j]] = [items[j], items[i]] } // 列表里的次序和角色、位置都无关
  const events = [], past = []; let t = 100, cur = 0
  for (let k = I(2, 6), i = 0; i < k; i++) {
    const others = Array.from({ length: states }, (_, s) => s).filter(s => s && s !== cur), kind = cur === 0 ? '打开' : ['返回', '关掉', ...(others.length ? ['换一个打开'] : [])][I(0, others.length ? 2 : 1)]
    const prev = cur; if (kind === '返回') cur = past.pop() ?? 0; else { if (kind === '打开' || kind === '换一个打开') { past.push(cur); cur = others[I(0, others.length - 1)] } else { cur = 0; past.length = 0 } }
    const seen = items.filter(x => x.role !== 'backdrop' && x.at[prev]); events.push({ t, kind, state: cur, tap: seen.length && !P(.15) ? (l => [...l.splice(I(0, l.length - 1)), ...l])(seen.map(x => x.id)) : [] }); t += R(20, 700)
  }
  return { seed, view, items, events }
}

// ---- 把一个版面放一遍。接法和 23-stage/stage.js 一样：基准记页面上的位置，整场的挪动是加上去的一项 ----
function play(w, lib, how, watch, o = {}) {
  let now = 0; const E = new lib.Engine({ now: () => now }), act = E.begin({ name: '整页' }), push = E.value('push', { eps: .02 }), dim = E.value('dim')
  const all = w.items.map((i, n) => {
    const el = E.element(i.id, { role: i.role, group: i.group }), e = { ...i, x: el.cell('x'), y: el.cell('y'), a: el.cell('opacity'), b: el.cell('brightness'), n }, r = i.at[0] ?? { x: 0, y: 0 }
    E.batch(() => { for (const [c, v] of [[e.x, r.x], [e.y, r.y], [e.a, i.at[0] ? 1 : 0]]) act.to(c, v, { from: v }) })
    e.scene = !i.over; e.shift = e.scene && i.role !== 'backdrop'; const own = o.ownScene && e.scene ? { push: E.value('push' + n, { eps: .02 }), dim: E.value('dim' + n) } : { push, dim }; e.own = own
    if (e.shift) act.rule({ on: e.x, op: 'add', inputs: [own.push], fn: p => p }); if (e.scene) act.rule({ on: e.b, op: 'mul', inputs: [own.dim], fn: d => 1 - .35 * d })
    e.size = i.at.find(Boolean) ?? { w: 1, h: 1 }; return e
  })
  const box = (e, x, y) => ({ x, y, w: e.size.w, h: e.size.h }); let last = null
  for (let k = 0; k < w.events.length; k++) {
    const ev = { ...w.events[k] }, t = now = ev.t, next = w.events[k + 1]?.t ?? Infinity
    const items = all.map(e => { const seen = e.a.y(t) > .01, going = lib.moving([e.x, e.y, e.a], t), to = e.at[ev.state] ?? null; let from = seen ? box(e, e.x.base.at(t), e.y.base.at(t)) : null; if (from && to && !going && close(from, to)) from = to; return { id: e.id, role: e.role, group: o.noGroup ? undefined : e.group, over: e.over, from, to, moving: seen && going } })
    ev.trigger = ev.tap.find(id => items.find(i => i.id === id).from) ?? null; const plan = how({ items, trigger: ev.trigger, view: w.view }); if (o.noGive) plan.give = {}
    const lead = items.find(i => i.id === plan.leader), eye = lead && mid(lead.from ?? lead.to), goal = {}, want = new Map()
    items.forEach((i, n) => {
      const e = all[n], give = plan.give[i.id], g = goal[i.id] = []
      if (!i.from && !i.to) { const x = e.x.base.at(t), y = e.y.base.at(t); g.push([e.x, x, {}], [e.y, y, {}], [e.a, 0, {}]); want.set(e, { x, y, a: 0, i }); return }
      const place = i.to ?? e.place ?? i.from, off = i.to ? [give?.x ?? 0, give?.y ?? 0] : [0, 0], show = i.to && !give?.hide ? 1 : 0, c = mid(i.from ?? i.to), d = eye ? Math.hypot(eye[0] - c[0], eye[1] - c[1]) : 0, s = d < 1 ? 0 : Math.min(24, d) / d, nudge = eye ? [(eye[0] - c[0]) * s, (eye[1] - c[1]) * s] : [0, 0]
      const T = [place.x + off[0] + (show ? 0 : nudge[0]), place.y + off[1] + (show ? 0 : nudge[1])], start = i.from ? null : show ? [T[0] + nudge[0], T[1] + nudge[1]] : T
      g.push([e.x, T[0], start ? { from: start[0] } : {}], [e.y, T[1], start ? { from: start[1] } : {}], [e.a, show, {}]); if (i.to) e.place = { ...i.to, x: i.to.x + off[0], y: i.to.y + off[1] }; want.set(e, { x: T[0], y: T[1], a: show, start, i, give })
    })
    const ctx = { k, t, next, ev, plan, items, all, want, push, dim, view: w.view, w, box, last, E }; watch.before?.(ctx)
    E.batch(() => { for (const e of o.ownScene ? all.filter(e => e.scene) : [{ own: { push, dim }, n: 0 }]) { const delay = o.ownScene ? e.n * 4 : 0; act.to(e.own.push, plan.scene.x, { delay }); act.to(e.own.dim, plan.scene.dim, { delay }) } lib.perform(E, act, plan, goal) })
    watch.after?.(ctx); last = ctx
  }
}

// ---- 逐条查 ----
const RULES = { leader: '带头的最先', now: '该马上动的马上动', order: '近的不比远的晚', cap: '最晚不超过上限', group: '一组同时', scene: '全场的反应步调一致', position: '打断处位置接得上', velocity: '打断处速度接得上', once: '只响应新的一次，走法和预言一致', stale: '没有一样还朝作废的终点走', settled: '到点全部停在终点', covered: '停下后次要内容不压在下面', turn: '一起掉头时先出发的在前面' }
const GRID = [0, 10, 25, 49, 75, 100, 130, 158, 175, 210, 260, 320, 400, 520, 700, 1000]
function checker(out) {
  const hit = (rule, ok, ctx, what) => { const r = out.rules[rule]; r.judged++; if (!ok) { r.bad++; r.layouts.add(ctx.w.seed); if (r.examples.length < 3) r.examples.push({ seed: ctx.w.seed, event: ctx.k, ...what }) } }
  const own = (e, k, t, push) => k === 'x' ? e.x.y(t) - (e.shift ? (e.own.push ?? push).y(t) : 0) : e[k].y(t)
  const speed = (c, t, side) => { const h = .002 * side; return (4 * c.y(t + h) - 3 * c.y(t) - c.y(t + 2 * h)) / (2 * h) }
  return {
    before(ctx) {
      const { t, all, push } = ctx, h = .01
      for (const e of all) {
        e.tr ??= { x: { aim: e.x.y(t) }, y: { aim: e.y.y(t) }, a: { aim: e.a.y(t) } }; e.was = {}
        for (const k of ['x', 'y', 'a']) { const s = e.tr[k]; if (s.next && s.next.td <= t) s.aim = s.next.T; const p = own(e, k, t, push), q = own(e, k, t - h, push), A = s.aim, d = p - A, c = (d - (q - A) * Math.exp(-K * h)) / h; s.ref = { A, d, c, t0: t }; s.go = Math.abs(d) > EPS[k] ? 2 : Math.abs(d) > TINY || Math.abs(c) > 1e-7 ? 1 : 0; e.was[k] = { p, y: e[k].y(t), v: speed(e[k], t, -1) } } // go：2 在动，1 只剩一点点拿不准，0 停着
        e.was.seen = e.was.a.y > .01; e.go = e.was.seen ? Math.max(e.tr.x.go, e.tr.y.go, e.tr.a.go) : 0
      }
    },
    after(ctx) {
      const { t, all, want, push, plan, ev, view, next } = ctx, trouble = (rule, ok, what) => hit(rule, ok, ctx, what); out.events++; if (all.some(e => e.go === 2)) out.interrupted++
      // 一、每一格：接得上吗；从轨迹反解出发时刻；整条走法和预言比
      for (const e of all) {
        const g = want.get(e); e.dep = null; const deps = [];
        if (e.was.seen) for (const k of ['x', 'y', 'a']) { const jump = Math.abs(e[k].y(t) - e.was[k].y), dv = Math.abs(speed(e[k], t, 1) - e.was[k].v); trouble('position', jump <= EPS[k], { id: e.id, prop: k, jump }); trouble('velocity', dv <= VEL[k], { id: e.id, prop: k, dv }) }
        for (const k of ['x', 'y', 'a']) {
          const s = e.tr[k], T = g[k]; if (g.start && k !== 'a') s.ref = { A: g.start[k === 'x' ? 0 : 1], d: 0, c: 0, t0: t }
          const { A, d, c } = s.ref, ref = τ => A + (d + c * τ) * Math.exp(-K * τ), dT = T - A, at = τ => own(e, k, t + τ, push); let td = null
          if (Math.abs(dT) > TINY) { const m = 420, r = (at(m) - ref(m)) / dT; td = r > 1e-12 && r < 1 ? m - inv(r) : r >= 1 ? 0 : Infinity; if (Math.abs(td) < 1e-4) td = 0; if (Math.abs(dT) > EPS[k] / 2) deps.push(td) }
          let worst = 0, when = 0; const look = τ => { const want = ref(τ) + (td === null || td === Infinity ? 0 : dT * S(τ - td)), err = Math.abs(at(τ) - want); if (err > worst) { worst = err; when = τ } }
          if (td === null && s.go === 0) { look(1); look(200); look(1000) } else { for (const τ of GRID) look(τ); if (td > .5 && td < Infinity) { look(td - .5); look(td + .5) } }
          trouble('once', worst <= EPS[k] && td !== Infinity, { id: e.id, prop: k, worst, after_ms: when, departed_ms: td }); s.next = { td: td === null || td === Infinity ? t : t + td, T }
          const need = Math.abs(d) + Math.abs(c), end = CAP + (() => { let q = 72; const D = Math.abs(dT) + Math.abs(d), C = K * D + Math.abs(c) + K * Math.abs(d); while ((D + C * q) * Math.exp(-K * q) > EPS[k] / 2) q += 8; return q })() + (need ? 0 : 0)
          if (deps.length || s.go) trouble('settled', Math.abs(at(end) - T) <= EPS[k], { id: e.id, prop: k, off: at(end) - T, after_ms: end })
        }
        if (deps.length) { e.dep = Math.min(...deps); trouble('group', Math.max(...deps) - e.dep <= TT, { id: e.id, own_properties_apart_ms: Math.max(...deps) - e.dep }) }
      }
      // 二、谁该带头、谁该马上动，由查的一方自己判，不看安排里写的
      const I = new Map(ctx.items.map(i => [i.id, i])); for (const e of all) if (e.go === 1) e.go = I.get(e.id).moving ? 2 : 0 // 只剩一点点的，算不算在动按内核说的
      const claims = ctx.items.filter(i => i.over && i.to), sx = plan.scene.x, changed = e => { const i = I.get(e.id); return !i.from !== !i.to || (i.from && !close(i.from, i.to)) || e.go === 2 }
      const yields = e => { const i = I.get(e.id); return !!i.to && (e.role === 'secondary' || e.role === 'control') && claims.some(c => touch(c.to, { ...i.to, x: i.to.x + sx })) }
      const nearest = l => l.length ? l.reduce((a, b) => near(mid(view), I.get(a.id).from ?? I.get(a.id).to) <= near(mid(view), I.get(b.id).from ?? I.get(b.id).to) ? a : b) : null, shown = all.filter(e => e.role !== 'backdrop' && (I.get(e.id).from || I.get(e.id).to))
      const pressed = shown.find(e => e.id === ev.trigger), leader = nearest(shown.filter(e => e.role === 'anchor' && changed(e))) ?? pressed ?? nearest(shown.filter(e => e.role === 'primary' && changed(e))) ?? nearest(shown.filter(e => changed(e) || yields(e)))
      const movers = shown.filter(e => e.dep !== null && (changed(e) || yields(e))), team = e => e.group ?? '#' + e.id, teams = new Map(); for (const e of movers) (teams.get(team(e)) ?? teams.set(team(e), []).get(team(e))).push(e)
      if (leader) {
        const hot = new Set([leader, pressed].filter(Boolean).map(team)); for (const e of shown) if (yields(e) || e.go === 2) hot.add(team(e))
        if (leader.dep !== null) trouble('leader', leader.dep <= TT && movers.every(e => leader.dep <= e.dep + TT), { leader: leader.id, departed_ms: leader.dep })
        for (const e of movers) if (hot.has(team(e))) trouble('now', e.dep <= TT, { id: e.id, departed_ms: e.dep }); else if (e.go === 0) e.waits = true
        const o = mid(I.get(leader.id).from ?? I.get(leader.id).to), wave = [...teams].filter(([k, l]) => !hot.has(k) && l.every(e => e.go === 0) && l.some(e => [I.get(e.id).from, I.get(e.id).to].some(r => r && touch(r, view)))).map(([, l]) => ({ l, d: Math.min(...l.map(e => near(o, I.get(e.id).from ?? I.get(e.id).to))), dep: Math.min(...l.map(e => e.dep)) })).sort((a, b) => a.d - b.d)
        let late = -1, who = null; for (const g of wave) { trouble('order', g.dep >= late - TT, { nearer: who, nearer_ms: late, farther: g.l[0].id, farther_ms: g.dep }); if (g.dep > late) { late = g.dep; who = g.l[0].id } } out.waves += wave.length
      } else out.unsure++
      for (const e of movers) { trouble('cap', e.dep <= CAP + TT, { id: e.id, departed_ms: e.dep }); if (e.go === 2) trouble('stale', e.dep <= TT, { id: e.id, departed_ms: e.dep }) }
      for (const l of teams.values()) if (l.length > 1) trouble('group', Math.max(...l.map(e => e.dep)) - Math.min(...l.map(e => e.dep)) <= TT, { ids: l.map(e => e.id), departed_ms: l.map(e => e.dep) })
      // 三、读同一个值的几样，每一刻都一样
      const readers = all.filter(e => e.scene); for (const τ of [0, 20, 60, 120, 240, 500]) { const l = readers.map(e => e.b.y(t + τ)); trouble('scene', Math.max(...l) - Math.min(...l) <= 1e-9, { after_ms: τ, apart: Math.max(...l) - Math.min(...l) }) }
      // 四、停下来以后，还看得见的次要内容有没有压在盖上来的下面（整场的挪动算在内）
      if (claims.length) { const far = t + 2200, at = e => ctx.box(e, e.x.y(far), e.y.y(far)), cover = claims.map(c => at(all.find(e => e.id === c.id))); for (const e of all) if (e.role === 'secondary' && e.a.y(far) > .01) trouble('covered', !cover.some(c => touch(c, at(e), .05)), { id: e.id }); else if (e.role === 'control' && e.a.y(far) > .01 && !plan.give[e.id]?.above) trouble('covered', !cover.some(c => touch(c, at(e), .05)), { id: e.id }) }
      // 五、上一次从停着出发、这一次原路退回的几样：先出发的一直走在前面
      const back = []; for (const e of all) for (const k of ['x', 'y']) { const s = e.tr[k]; if (s.leg && s.leg.n === ctx.k - 1 && s.go === 2 && e.was.seen && s.ref.A === s.leg.T && Math.abs(want.get(e)[k] - s.leg.P) < TINY) back.push({ e, k, ...s.leg }) }
      if (back.length > 1) { back.sort((a, b) => a.td - b.td); for (const τ of [0, 15, 40, 80, 150, 300]) { let u0 = Infinity, first = null; for (const b of back) { const u = (own(b.e, b.k, t + τ, push) - b.P) / (b.T - b.P); trouble('turn', u <= u0 + 1e-7, { ahead: first, passed_by: b.e.id, after_ms: τ, by: u - u0 }); if (u < u0) { u0 = u; first = b.e.id } } } }
      for (const e of all) for (const k of ['x', 'y']) { const s = e.tr[k], T = want.get(e)[k]; s.leg = T !== undefined && s.go === 0 && e.was.seen && e.dep !== null && Math.abs(T - s.ref.A) > 1 ? { n: ctx.k, P: s.ref.A, T, td: s.next.td } : null }
      // 六、只数不判：一组让位时位置散不散
      const g = new Map(); for (const e of all) if (e.group && yields(e)) (g.get(e.group) ?? g.set(e.group, []).get(e.group)).push(JSON.stringify(plan.give[e.id])); for (const l of g.values()) if (l.length > 1) { out.groupGive++; if (new Set(l).size > 1) out.groupTorn++ }
      // 安排里写的和轨迹上量到的，是不是同一个数
      for (const e of movers) if (plan.delay[e.id] !== undefined) out.planGap = Math.max(out.planGap, Math.abs(plan.delay[e.id] - e.dep))
    },
  }
}

// ---- 四种排法比后果 ----
const METHODS = { together: '全部同时', list30: '按列表次序，每个隔 30 毫秒', wave_all: '波，在动的也等', kineko: '现在这版' }
const hows = ({ coordinate }) => ({
  kineko: coordinate,
  together: q => { const p = coordinate(q); for (const id in p.delay) p.delay[id] = 0; return p },
  list30: q => { const p = coordinate(q); let n = 0; for (const i of q.items) if (i.id in p.delay) p.delay[i.id] = 30 * n++; return p },
  wave_all: q => { // 我们的第一版：除了带头的那一组，别的都等波，在动的、要让位的也等
    const p = coordinate(q), L = q.items.find(i => i.id === p.leader); if (!L) return p
    const at = i => i.from ?? i.to, team = i => i.group ?? '#' + i.id, o = mid(at(L)), d = new Map(), l = q.items.filter(i => i.id in p.delay && at(i)); for (const i of l) d.set(team(i), Math.min(d.get(team(i)) ?? Infinity, near(o, at(i))))
    const far = Math.max(0, ...[...d].filter(([k]) => k !== team(L)).map(([, x]) => x)), v = Math.max(6, far / (CAP - HEAD)); for (const i of l) p.delay[i.id] = team(i) === team(L) ? 0 : HEAD + d.get(team(i)) / v; return p
  },
})
function meter(out) {
  const own = (e, k, t, push) => k === 'x' ? e.x.y(t) - (e.shift ? push.y(t) : 0) : e[k].y(t)
  return {
    before({ all, t, push }) { for (const e of all) { e.aim ??= [e.x.y(t), e.y.y(t)]; if (e.nextAim && e.nextAim.td <= t) e.aim = e.nextAim.T; e.p0 = [own(e, 'x', t, push), own(e, 'y', t, push)]; e.seen = e.a.y(t) > .01 } },
    after(ctx) {
      const { t, next, all, want, plan, push, ev, w } = ctx, end = Math.min(next, t + 1800), last = next === Infinity
      const first = []; for (const e of all) {
        const g = want.get(e); if (!g.i.from && !g.i.to) { e.aim = e.nextAim = null; continue }
        const td = plan.delay[e.id] ?? 0, T = [g.x, g.y]; if (g.start) { e.aim = g.start; e.p0 = g.start } e.aim ??= e.p0
        if (Math.hypot(T[0] - e.aim[0], T[1] - e.aim[1]) > 1 || g.a !== (e.seen ? 1 : 0)) first.push(td)
        // 反悔：还在路上，新终点在反方向。又往作废的终点靠近了多久、多远（惯性也算在内）
        if (e.seen && Math.hypot(e.p0[0] - e.aim[0], e.p0[1] - e.aim[1]) > 1 && (T[0] - e.p0[0]) * (e.aim[0] - e.p0[0]) + (T[1] - e.p0[1]) * (e.aim[1] - e.p0[1]) < 0) { const D = Math.hypot(e.p0[0] - e.aim[0], e.p0[1] - e.aim[1]); let best = 0, when = 0; for (let τ = 2; t + τ < end; τ += 2) { const g = D - Math.hypot(own(e, 'x', t + τ, push) - e.aim[0], own(e, 'y', t + τ, push) - e.aim[1]); if (g > best) { best = g; when = τ } else if (g < best - 1) break } out.stale_ms.push(when); out.stale_px.push(best); out.unheard_ms.push(Math.min(td, end - t)) }
        e.nextAim = { td: t + td, T }
      }
      if (plan.scene.dim !== (ctx.last?.plan.scene.dim ?? 0)) first.push(0); if (first.length) { out.first_ms.push(Math.min(...first)); out.last_ms.push(Math.max(...first)) }
      // 盖住的面积 × 时间：两样都看得见才算，按各自的不透明度折；浮在上面的控件不算
      const covers = all.filter(e => e.over), small = all.filter(e => (e.role === 'secondary' || e.role === 'control') && !plan.give[e.id]?.above); let area = 0, whole = 0, step = 8
      if (covers.length) { for (let τ = t + step / 2; τ < end; τ += step) for (const c of covers) { const ca = c.a.y(τ); if (ca < .01) continue; const cb = ctx.box(c, c.x.y(τ), c.y.y(τ)); for (const e of small) { const a = e.a.y(τ); if (a < .01) continue; const o = over(cb, ctx.box(e, e.x.y(τ), e.y.y(τ))); if (o) { area += o * ca * a * step; whole += o / (e.size.w * e.size.h) * ca * a * step } } } if (covers.some(c => c.at[ev.state] || ctx.last?.ev && c.at[ctx.last.ev.state])) { out.covered_px2_ms.push(area); out.covered_item_ms.push(whole) } }
      // 最后一次以后，多久全部停稳（半个像素、百分之一不透明度以内）
      if (last) { const off = τ => all.some(e => { const g = want.get(e); return (g.i.from || g.a) && (Math.abs(own(e, 'x', τ, push) - g.x) > .5 || Math.abs(own(e, 'y', τ, push) - g.y) > .5 || Math.abs(e.a.y(τ) - g.a) > .01) }); let τ = Math.max(0, ...Object.values(plan.delay)) + 1200; while (τ > 0 && !off(t + τ)) τ -= 4; out.settle_ms.push(Math.max(0, τ + 4)) }
    },
  }
}
// 加一样、减一样：别的东西出发的时刻变多少。出发时刻用安排里的数，它和轨迹上量到的一致，上面核过
function neighbours(w, how, out) {
  const r = rng(w.seed * 104729 + 7), ev = { ...w.events[0], trigger: w.events[0].tap[0] ?? null }, items = w.items.map(i => ({ id: i.id, role: i.role, group: i.group, over: i.over, from: i.at[0], to: i.at[ev.state], moving: false })), q = l => how({ items: l, trigger: ev.trigger, view: w.view }).delay, base = q(items), W = w.view.w, H = w.view.h
  const extra = { id: 'extra', role: 'secondary', from: null, to: { x: r() * W * .8, y: r() * H * .9, w: W * .15, h: H * .08 }, moving: false }, n = Math.floor(r() * (items.length + 1)), more = q([...items.slice(0, n), extra, ...items.slice(n)]), movers = items.filter(i => i.id in base && i.id !== ev.trigger), gone = movers[Math.floor(r() * movers.length)], less = gone ? q(items.filter(i => i !== gone)) : base
  for (const [name, other] of [['add', more], ['drop', less]]) for (const id in base) if (id in other && id !== gone?.id) out['neighbour_' + name + '_ms'].push(Math.abs(other[id] - base[id]))
}

// ---- 故意弄坏：每一种都要被查出来 ----
const swap = (s, a, b) => { if (!s.includes(a)) throw new Error('内核里找不到要弄坏的这一句：' + a); return s.replace(a, b) }
const BREAK = {
  list_order: { zh: '延迟按列表次序给', how: c => q => { const p = c(q), ids = Object.keys(p.delay).filter(id => p.delay[id] > 0), l = ids.map(id => p.delay[id]).sort((a, b) => a - b); q.items.filter(i => ids.includes(i.id)).forEach((i, n) => { p.delay[i.id] = l[n] }); return p } },
  keep_pending: { zh: '打断时不作废旧的', model: s => swap(s, 'let prev = old.prev ? (t < old.t0 ? old.prev : old.next) : old', 'let prev = old') },
  no_cap: { zh: '去掉上限', how: c => q => c({ ...q, manners: { cap: 1e9 } }) },
  torn_group: { zh: '一组各走各的', o: { noGroup: true } },
  result_as_base: { zh: '拿画面上的结果当新基准', model: s => swap(s, 'let x = prev.at(at), w = v ?? prev.vel(at)', 'let x = from === undefined ? (prev.at(at) + c.A(at)) * c.M(at) : prev.at(at), w = v ?? prev.vel(at)') },
  lose_speed: { zh: '打断时速度清零', model: s => swap(s, 'let x = prev.at(at), w = v ?? prev.vel(at)', 'let x = prev.at(at), w = v ?? 0') },
  leader_waits: { zh: '带头的也等 50 毫秒', how: c => q => { const p = c(q); if (p.leader in p.delay) p.delay[p.leader] = HEAD; return p } },
  moving_waits: { zh: '在动的也等波', how: (c, l) => hows(l).wave_all },
  own_scene: { zh: '全场的反应各自起步', o: { ownScene: true } },
  no_give: { zh: '不让位', o: { noGive: true } },
}
const load = async (dir = path.dirname(source('model'))) => ({ ...await import(pathToFileURL(path.join(dir, 'model.js'))), ...await import(pathToFileURL(path.join(dir, 'coordinate.js'))) })
async function broken(b) { if (!b.model) return load(); const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'k23-')); for (const f of ['motion.js', 'coordinate.js']) fs.copyFileSync(source(f), path.join(dir, f)); fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}'); fs.writeFileSync(path.join(dir, 'model.js'), b.model(fs.readFileSync(source('model'), 'utf8'))); const l = await load(dir); fs.rmSync(dir, { recursive: true }); return l }
const blank = () => ({ events: 0, interrupted: 0, unsure: 0, waves: 0, groupGive: 0, groupTorn: 0, planGap: 0, rules: Object.fromEntries(Object.keys(RULES).map(k => [k, { judged: 0, bad: 0, layouts: new Set(), examples: [] }])) })
const METERS = ['covered_px2_ms', 'covered_item_ms', 'stale_ms', 'stale_px', 'unheard_ms', 'settle_ms', 'first_ms', 'last_ms', 'neighbour_add_ms', 'neighbour_drop_ms']

// 停在哪、走到哪，几个时刻各记一笔，用来认“走法真的变了没有”
function trace(w, lib, how, o) { const l = []; play(w, lib, how, { after({ t, all }) { for (const τ of [1, 30, 90, 150, 200, 300, 600, 1500]) for (const e of all) { const a = e.a.y(t + τ); l.push(a, e.b.y(t + τ), a > .02 ? e.x.y(t + τ) / 20 : 0, a > .02 ? e.y.y(t + τ) / 20 : 0) } } }, o); return l }
const differs = (a, b) => a.some((x, i) => Math.abs(x - b[i]) > .01) // 位置差 0.2 像素，不透明度差百分之一

// ---- 分给几个进程 ----
if (process.send) process.on('message', async ({ from, to, bad }) => {
  const lib = await load(), check = blank(), how = hows(lib), compare = {}, breaks = {}
  for (let s = from; s < to; s++) play(world(s), lib, lib.coordinate, checker(check))
  for (const m in METHODS) { const o = compare[m] = Object.fromEntries(METERS.map(k => [k, []])); for (let s = from; s < to; s++) { const w = world(s); play(w, lib, how[m], meter(o)); neighbours(w, how[m], o) } for (const k in o) o[k] = o[k].map(x => +x.toFixed(3)) }
  for (const [name, b] of Object.entries(BREAK)) { const l = await broken(b), out = blank(), h = b.how ? b.how(l.coordinate, l) : l.coordinate, real = []; for (let s = from; s < Math.min(to, from + bad); s++) { const w = world(s); play(w, l, h, checker(out), b.o); if (differs(trace(w, l, h, b.o), trace(w, lib, lib.coordinate))) real.push(s) } breaks[name] = { ...pack(out), real } }
  process.send({ check: pack(check), compare, breaks }, () => process.exit(0))
})
else if (process.argv[2] === '看') { // 只看一个版面：node 23a-order.mjs 看 <种子> [弄坏的名字]
  const seed = +process.argv[3], b = BREAK[process.argv[4]] ?? {}, l = await broken(b), out = blank(), w = world(seed); play(w, l, b.how ? b.how(l.coordinate, l) : l.coordinate, checker(out), b.o)
  for (const [k, r] of Object.entries(out.rules)) if (r.bad) console.log(RULES[k], r.bad, JSON.stringify(r.examples)); if (process.env.EVENT) play(w, l, b.how ? b.how(l.coordinate, l) : l.coordinate, { after(c) { if (c.k === +process.env.EVENT) console.log(JSON.stringify({ t: c.t, ev: c.ev, leader: c.plan.leader, scene: c.plan.scene, items: c.items.filter(i => !process.env.ID || process.env.ID.split(',').includes(i.id)).map(i => ({ ...i, delay: c.plan.delay[i.id], give: c.plan.give[i.id], aim: Object.fromEntries(['x', 'y', 'a'].map(k => [k, c.all.find(e => e.id === i.id)[k].base.rest - c.t])) })) }, null, 1)) } }, b.o)
} else {
  const N = +(process.argv[2] ?? 10000), P = Math.min(+(process.argv[3] ?? os.cpus().length), N), bad = Math.ceil(1000 / P), t0 = Date.now()
  const parts = await Promise.all(Array.from({ length: P }, (_, i) => new Promise((ok, no) => { const c = fork(fileURLToPath(import.meta.url), { serialization: 'advanced' }); let got; c.on('message', m => { got = m }); c.on('exit', code => got ? ok(got) : no(new Error('有一份没跑完，退出码 ' + code))); c.send({ from: Math.floor(N * i / P), to: Math.floor(N * (i + 1) / P), bad }) })))
  const join = l => l.reduce((a, b) => { for (const k of ['events', 'interrupted', 'unsure', 'waves', 'groupGive', 'groupTorn']) a[k] += b[k]; a.planGap = Math.max(a.planGap, b.planGap); for (const r in RULES) { a.rules[r].judged += b.rules[r].judged; a.rules[r].bad += b.rules[r].bad; a.rules[r].layouts = [...a.rules[r].layouts, ...b.rules[r].layouts]; a.rules[r].examples = [...a.rules[r].examples, ...b.rules[r].examples].slice(0, 3) } return a })
  const check = join(parts.map(p => p.check)), at = (l, q) => l.length ? l[Math.min(l.length - 1, Math.floor(l.length * q))] : null, r2 = x => x === null ? null : +x.toFixed(2)
  const sha = createHash('sha256').update(['motion.js', 'model.js', 'compile.js', 'run.js', 'idle.js', 'coordinate.js'].map(f => fs.readFileSync(source(f), 'utf8')).join('')).digest('hex')
  const rows = [{ part: 'meta', date: new Date().toISOString(), node: process.version, cpu: os.cpus()[0].model, kernel_sha256: sha, layouts: N, events: check.events, events_interrupting_motion: check.interrupted, events_not_judged_for_order: check.unsure, waiting_teams_ordered: check.waves, plan_vs_trajectory_max_ms: +check.planGap.toFixed(4), group_gave_way: check.groupGive, group_scattered: check.groupTorn, took_s: null }]
  for (const [k, r] of Object.entries(check.rules)) rows.push({ part: 'check', rule: k, rule_zh: RULES[k], judged: r.judged, violations: r.bad, layouts_with_violation: r.layouts.length, examples: r.examples })
  for (const [k, b] of Object.entries(BREAK)) { const j = join(parts.map(p => p.breaks[k])), by = Object.entries(j.rules).filter(([, r]) => r.bad), real = parts.flatMap(p => p.breaks[k].real), got = new Set(by.flatMap(([, r]) => r.layouts)); rows.push({ part: 'break', kind: k, kind_zh: b.zh, layouts: Math.min(N, bad * P), layouts_changed: real.length, layouts_caught: got.size, changed_and_caught: real.filter(s => got.has(s)).length, changed_but_missed: real.filter(s => !got.has(s)).slice(0, 5), caught_by: Object.fromEntries(by.map(([n, r]) => [n, r.layouts.length])) }) }
  for (const m in METHODS) for (const k of METERS) { const l = Float64Array.from(parts.flatMap(p => p.compare[m][k])).sort(); rows.push({ part: 'compare', method: m, method_zh: METHODS[m], metric: k, n: l.length, mean: r2(l.reduce((a, b) => a + b, 0) / l.length), median: r2(at(l, .5)), p95: r2(at(l, .95)), max: r2(at(l, 1)), nonzero_share: +(l.filter(x => x > .01).length / l.length).toFixed(4) }) }
  rows[0].took_s = +((Date.now() - t0) / 1000).toFixed(1); fs.writeFileSync(process.env.OUT ?? OUT, JSON.stringify(rows, null, 1))
  console.log(JSON.stringify(rows[0])); for (const r of rows) if (r.part === 'check') console.log(r.rule_zh.padEnd(20, '　'), '判了', r.judged, '违反', r.violations, r.violations ? '版面 ' + r.layouts_with_violation + ' ' + JSON.stringify(r.examples) : '')
  for (const r of rows) if (r.part === 'break') console.log('弄坏：' + r.kind_zh, `走法真的变了 ${r.layouts_changed}/${r.layouts}，其中查出来 ${r.changed_and_caught}`, r.changed_but_missed.length ? '漏的 ' + r.changed_but_missed : '', JSON.stringify(r.caught_by))
  for (const k of METERS) console.log(k.padEnd(20), rows.filter(r => r.metric === k).map(r => `${r.method} 均${r.mean} 中${r.median} 95%${r.p95} 大${r.max} 非零${r.nonzero_share}`).join(' | '))
}
function pack(o) { for (const r of Object.values(o.rules)) r.layouts = [...r.layouts]; return o }
