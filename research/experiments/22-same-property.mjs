// 实验 22：基准、叠加、倍乘、夹住争同一个属性，中途随机打断、换规则，上屏的每一张画面对不对；主线程堵住时一组散不散，恢复时跳不跳。
//   node 22-same-property.mjs            全部跑完（底噪、五个条件各 10 个种子、两种对照各 4 个），断点续跑：跑过的不再跑
//   node 22-same-property.mjs --seeds 20  每个条件 20 个种子
//   node 22-same-property.mjs --check 400  只在 Node 里拿内核和标准答案对，不开浏览器
//   node 22-same-property.mjs --analyse  不录，用录好的重新算
// 判法：三个白圆各占一行。A、B 是一组，各有一条被几条规则争的 x；C 在同一组，x 是引擎时间的一条直线，从画面里量出 C 就知道这一张画的是引擎的哪一刻；V 记着到这一张为止生效了几件事。
// 录下每一张上屏的画面，量圆心，和 22-oracle.mjs（不 import 内核、按定义独立写的）在那一刻的答案比。外面套 scale(2)，误差按屏幕上的 CSS 像素算。
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { Oracle, Clock, STEP } from './22-oracle.mjs'
import { Engine } from '../kernel/model.js' // 只给 --check 用，标准答案不碰它
import { cycle, func } from '../kernel/motion.js'
import { compile } from '../kernel/compile.js'

const HERE = path.dirname(fileURLToPath(import.meta.url)), KERNEL = path.join(HERE, '../kernel'), DATA = path.join(HERE, '../datasets')
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]?.startsWith('--') || process.argv[i + 1] === undefined ? true : +process.argv[i + 1] || process.argv[i + 1] }
const FILES = ['motion.js', 'model.js', 'compile.js', 'run.js', 'idle.js', 'coordinate.js'], SRC = Object.fromEntries(FILES.map(f => [f, fs.readFileSync(path.join(KERNEL, f))])), sha = f => crypto.createHash('sha256').update(SRC[f]).digest('hex') // 内核开头读一次，跑到一半有人改也不会混进来
const KSHA = crypto.createHash('sha256').update(FILES.slice(0, 4).map(sha).join('')).digest('hex').slice(0, 12) // 这个实验用到的四个文件合起来的指纹
const PARTS = path.join(HERE, '../../benchmarks/runs/22-' + (arg('kernel') || KSHA)) // 每个种子一份，按内核的指纹分开放；内核改了就从头录

// ---- 场景：一串数据，内核和标准答案各自照着做 ----
const rnd = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
export const CONDS = {
  1: { key: 'computable', live: false }, 2: { key: 'computable, blocked 200 ms', live: false, block: true },
  3: { key: 'live', live: true }, 4: { key: 'live, blocked 200 ms', live: true, block: true }, 5: { key: 'hand-over', live: false, hop: true, runner: { instant: 0 } },
}
const MENU = [
  { op: 'add', inputs: ['beat'], fn: 'b => 20 * b' }, { op: 'add', inputs: ['sway'], fn: 's => 30 * s' }, { op: 'add', inputs: ['beat', 'sway'], fn: '(b, s) => 24 * b * s' }, { op: 'add', inputs: ['open'], fn: 'o => 40 - 60 * o' },
  { op: 'mul', inputs: ['sway'], fn: 's => 1 + .15 * s' }, { op: 'mul', inputs: ['beat'], fn: 'b => 1 - .08 * b * b' }, { op: 'mul', inputs: ['open'], fn: 'o => .7 + .4 * o' },
  { op: 'clamp', inputs: ['sway'], fn: 's => [120 + 40 * s, 420 + 40 * s]' }, { op: 'clamp', inputs: [], fn: '() => [100, 380]' },
]
const MENU_LIVE = [{ op: 'add', inputs: ['level'], fn: 'v => 30 * (v - .5)' }, { op: 'mul', inputs: ['level'], fn: 'v => 1 + .1 * (v - .5)' }]
export function scene(c, seed) {
  const C = CONDS[c], r = rnd(seed * 7919 + 101), pick = l => l[Math.floor(r() * l.length)], num = (a, b) => Math.round(a + r() * (b - a)), who = () => pick([['A'], ['B'], ['A', 'B'], ['A', 'B']])
  const second = C.live ? { inputs: ['level'], A: 'v => 40 * (v - .5)', B: 'v => -26 * (v - .5)' } : { inputs: ['sway'], A: 'v => 26 * v', B: 'v => -18 * v' }
  const cells = {
    beat: { period: 500, time: '(t, o) => Math.cos(2 * Math.PI * (t - o) / 500)' }, sway: { period: 2000, time: '(t, o) => Math.sin(2 * Math.PI * (t - o) / 2000)' }, open: { initial: 0 },
    ...(C.live || C.hop ? { level: { live: true } } : {}), A: { initial: num(60, 200) }, B: { initial: num(240, 420) }, C: { time: '(t, o) => 20 + .2 * (t - o)' },
  }
  const rules = [
    { id: 'A1', on: 'A', op: 'add', inputs: ['beat'], fn: 'b => 12 * b' }, { id: 'A2', on: 'A', op: 'add', inputs: second.inputs, fn: second.A }, { id: 'A3', on: 'A', op: 'mul', inputs: ['open'], fn: 'o => 1 + .25 * o' }, { id: 'A4', on: 'A', op: 'clamp', inputs: [], fn: '() => [30, 500]' },
    { id: 'B1', on: 'B', op: 'add', inputs: ['beat'], fn: 'b => -18 * b * b' }, { id: 'B2', on: 'B', op: 'add', inputs: second.inputs, fn: second.B }, { id: 'B3', on: 'B', op: 'mul', inputs: ['open'], fn: 'o => 1 - .3 * o' }, { id: 'B4', on: 'B', op: 'clamp', inputs: ['open'], fn: 'o => [20 + 40 * o, 540]' },
  ]
  // 每个种子都有：换终点、延迟换终点、加一条规则再撤、换成乘 0 再换回；其余从表里抽。先后随机，成对的保持先挂后撤
  const kinds = ['to', 'later', 'rule', 'drop', 'zero', 'back', ...(C.hop ? ['live', 'dead'] : [])]
  while (kinds.length < 8 && r() < .75) kinds.push(pick(['to', 'later', 'open', 'to'])); if (kinds.length <= 8 && r() < .6) kinds.push('grab', 'free')
  for (let i = kinds.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]] }
  for (const [a, b] of [['rule', 'drop'], ['zero', 'back'], ['live', 'dead'], ['grab', 'free']]) { const i = kinds.indexOf(a), j = kinds.indexOf(b); if (i > j && j >= 0) [kinds[i], kinds[j]] = [b, a] }
  let times; do { times = kinds.map(() => num(200, 2200)).sort((a, b) => a - b) } while (times.some((t, i) => i && t - times[i - 1] < 20))
  let open = 0; const extra = pick(C.live ? [...MENU, ...MENU_LIVE] : MENU), on = pick(['A', 'B']), zero = pick(['A', 'B']), hop = pick(['A', 'B']), grab = pick(['A', 'B'])
  const ops = { to: () => who().map(cell => ({ do: 'to', cell, to: num(40, 480) })), later: () => who().map(cell => ({ do: 'to', cell, to: num(40, 480), delay: pick([60, 120, 200]) })), open: () => [{ do: 'to', cell: 'open', to: open = 1 - open }],
    rule: () => [{ do: 'rule', id: 'extra', on, ...extra }], drop: () => [{ do: 'drop', id: 'extra', on }], zero: () => [{ do: 'rule', id: 'zero', on: zero, op: 'mul', inputs: [], fn: '() => 0' }], back: () => [{ do: 'drop', id: 'zero', on: zero }],
    live: () => [{ do: 'rule', id: 'live', on: hop, ...MENU_LIVE[0] }], dead: () => [{ do: 'drop', id: 'live', on: hop }], grab: () => [{ do: 'to', cell: grab, to: num(40, 480), action: 'grab', prio: 1 }], free: () => [{ do: 'end', action: 'grab' }] }
  const events = kinds.map((k, i) => ({ at: times[i], kind: k, ops: ops[k]() }))
  // 堵在一次换终点之后 60 毫秒：正在快走的时候
  let block = null; if (C.block) { const l = events.filter(e => e.kind === 'to' || e.kind === 'later' || e.kind === 'grab'), e = l.reduce((a, b) => Math.abs(b.at - 1000) < Math.abs(a.at - 1000) ? b : a); block = Math.min(e.at + 60 + (e.ops[0].delay ?? 0), 1900) }
  return { name: `${c}-${seed}`, cond: +c, seed, cells, rules, events, block, runner: C.runner ?? {}, dur: 2500 }
}

// ---- 在页面里跑的（内核那边） ----
const BUILD = `
const make = s => new Function('return ' + s)()
function build(E, spec, at, { cycle, func }, read) {
  const host = E.begin({ name: 'host' }), rules = {}, cell = n => 'ABC'.includes(n) ? E.element(n, { group: 'pair' }).cell('x') : E.value(n); let grab = null
  E.batch(() => {
    for (const [n, c] of Object.entries(spec.cells)) {
      if (c.live) host.feed(cell(n), { read }, { change: 'now' })
      else if (c.time) { const f = make(c.time); host.feed(cell(n), c.period ? cycle(c.period, p => f(at + p * c.period, at), at) : func(t => f(t, at)), { change: 'now' }) }
      else host.to(cell(n), c.initial, { from: c.initial })
    }
    for (const r of spec.rules) rules[r.id] = host.rule({ on: cell(r.on), op: r.op, inputs: r.inputs.map(cell), fn: make(r.fn), change: 'now' })
  })
  const apply = ops => E.batch(() => { for (const o of ops) {
    if (o.do === 'to') (o.action ? grab ??= E.begin({ name: o.action, prio: o.prio }) : host).to(cell(o.cell), o.to, { delay: o.delay ?? 0 })
    if (o.do === 'rule') rules[o.id] = host.rule({ on: cell(o.on), op: o.op, inputs: o.inputs.map(cell), fn: make(o.fn) })
    if (o.do === 'drop') { rules[o.id].drop(); delete rules[o.id] }
    if (o.do === 'end') { grab?.end('free'); grab = null }
  } })
  return { host, cell, apply }
}`
const PAGE = `<!doctype html><meta charset=utf-8><title>22</title>
<style>html,body{margin:0;background:#000;overflow:hidden}#box{position:absolute;left:0;top:0;width:640px;height:400px;transform:scale(2);transform-origin:0 0}
.c{position:absolute;left:0;width:60px;height:60px;border-radius:50%;background:#fff;will-change:translate}#A{top:20px}#B{top:120px}#C{top:220px}#V{top:320px}</style><div id=box></div>
<script type=module>
import { Engine } from './kernel/model.js'
import { cycle, func } from './kernel/motion.js'
import { Runner } from './kernel/run.js'
${BUILD}
const box = document.querySelector('#box'), fresh = () => { box.innerHTML = '<div class=c id=A></div><div class=c id=B></div><div class=c id=C></div><div class=c id=V></div>'; return n => box.querySelector('#' + n) }
const level = () => { const t = performance.now(); return .5 + .22 * Math.sin(t / 83) + .14 * Math.sin(t / 37 + 1) + .12 * (Math.random() - .5) } // 现场的数：像音量，下一帧是多少事先不知道
const busy = ms => { const a = performance.now(); performance.mark('go:堵'); while (performance.now() - a < ms); return [a, performance.now()] }
window.go = spec => new Promise(done => {
  const $ = fresh(), log = []; let frozen = null, last = null
  const E = new Engine({ now: () => frozen ?? performance.now() }), R = new Runner(E, spec.runner) // 一件事从头到尾用同一个时刻，好记进账里
  const at = frozen = performance.now(); performance.mark('go:起 ' + spec.name)
  const K = build(E, spec, at, { cycle, func }, () => { const x = level(); log.push(['r', x]); return x })
  for (const n of 'ABC') E.element(n).attach($(n)); frozen = null
  const group = () => [...R.groups.values()][0], lv = spec.cells.level ? E.value('level') : null
  R.onframe = (t, tau) => log.push(['f', t, tau, lv ? lv.y(tau) : null, group()?.path])
  spec.events.forEach((ev, i) => setTimeout(() => { const t = frozen = performance.now(), before = group().path; K.apply(ev.ops); $('V').style.translate = 40 * (i + 1) + 'px'; log.push(['e', i, t, R.lag(t), before, group().path]); frozen = null }, ev.at))
  if (spec.block) setTimeout(() => log.push(['b', ...busy(200)]), spec.block)
  setTimeout(() => { const out = { at, log, why: [...new Set(E.log.filter(x => x.to).map(x => (x.from ?? '') + '>' + x.to))], stalls: R.stalls, alone: group().slots.size }; K.host.end(); for (const n of 'ABC') E.element(n).release(); done(out) }, spec.dur)
})
// 对照。不用内核，写最短的。mode：readback 打断时把画面上的结果读回来当新基准；split 甲在合成线程、乙在循环
window.bad = (spec, mode) => new Promise(done => {
  const $ = fresh(), log = [], K = .014, at = performance.now(); performance.mark('go:起 ' + spec.name)
  const spring = (x, v, to, t0) => t => { const s = Math.max(0, t - t0), d = x - to, c = v + K * d; return [to + (d + c * s) * Math.exp(-K * s), (c - K * (d + c * s)) * Math.exp(-K * s)] }
  const beat = t => Math.cos(2 * Math.PI * (t - at) / 500), sway = t => Math.sin(2 * Math.PI * (t - at) / 2000), cut = (x, a, b) => Math.min(Math.max(x, a), b)
  const base = { A: () => [spec.cells.A.initial, 0], B: () => [spec.cells.B.initial, 0] }
  const y = { A: t => cut((base.A(t)[0] + 12 * beat(t) + 26 * sway(t)) * 1.15, 30, 500), B: t => cut((base.B(t)[0] - 18 * beat(t) ** 2 - 18 * sway(t)) * .85, 20, 540), C: t => 20 + .2 * (t - at) }
  const anims = {}, comp = (n, t0) => { const f = []; for (let i = 0; i <= 250; i++) f.push(y[n](t0 + i * 8).toFixed(3) + 'px 0px'); const a = $(n).animate({ translate: f }, { duration: 2000, easing: 'linear', fill: 'both' }); a.startTime = t0; anims[n]?.cancel(); anims[n] = a }
  const loop = mode === 'split' ? ['B'] : ['A', 'B', 'C'], over = mode === 'split' ? ['A', 'C'] : []; let raf
  const frame = t => { for (const n of loop) $(n).style.translate = y[n](t).toFixed(3) + 'px 0px'; log.push(['f', t, t, null, 'loop']); raf = requestAnimationFrame(frame) }; raf = requestAnimationFrame(frame); for (const n of over) comp(n, at)
  const list = spec.events.filter(e => e.kind === 'to'); list.forEach((ev, i) => setTimeout(() => {
    const t = performance.now(); for (const o of ev.ops) { const [x, v] = base[o.cell](t), shown = mode === 'readback' ? parseFloat(getComputedStyle($(o.cell)).translate) : x; base[o.cell] = spring(shown, v, o.to, t) }
    for (const n of over) comp(n, t); $('V').style.translate = 40 * (i + 1) + 'px'; log.push(['e', i, t, 0, 'loop', 'loop'])
  }, ev.at))
  if (spec.block) setTimeout(() => log.push(['b', ...busy(200)]), spec.block)
  setTimeout(() => { cancelAnimationFrame(raf); for (const n in anims) anims[n].cancel(); done({ at, log, why: [], stalls: [] }) }, spec.dur)
})
// 底噪：圆停在已知的位置上
window.still = async list => { const $ = fresh(), next = () => new Promise(r => requestAnimationFrame(r)); performance.mark('go:起 still'); for (let i = 0; i < list.length; i++) { list[i].forEach((x, k) => { $('ABC'[k]).style.translate = x + 'px 0px' }); $('V').style.translate = 40 * (i % 14) + 'px'; await next(); await next(); await next() } }
window.ready = true
</script>`

// ---- Node 里先对：内核的 cell.y(t) 和提前编的关键帧，跟标准答案差多少 ----
async function check(n) {
  const build = new Function(BUILD + '\nreturn build')(), motion = { cycle, func }, out = []
  for (const c of [1, 3, 5]) {
    const errs = [], comps = []; let worst = [0], cworst = [0]
    for (let seed = 1; seed <= n; seed++) {
      const spec = scene(c, 1000 + seed), r = rnd(seed), at = 5000 + r() * 1000; let now = at, x = .5; const E = new Engine({ now: () => now }), K = build(E, spec, at, motion, () => x), O = new Oracle(spec, at, { level: x }), A = K.cell('A'), B = K.cell('B')
      const walk = until => { // 每 16.67 毫秒一次画面，画面之间随机抽时刻比
        for (; next < until; next += STEP) { now = next; if (spec.cells.level) { x = .5 + .3 * (r() - .5) + .2 * Math.sin(now / 80); E.sample(now, false); O.read('level', x, now) } const t = Math.min(next + r() * STEP, until); compare(t) } }
      const compare = t => { const o = O.now(t); for (const [k, cell] of [['A', A], ['B', B]]) { const d = cell.y(t) - o[k]; errs.push(Math.abs(d)); if (Math.abs(d) > Math.abs(worst[0])) worst = [d, spec.name, k, +(t - at).toFixed(1), spec.events.filter(e => at + e.at <= t).at(-1)?.kind] } }
      const comp = t0 => { if (A.live || B.live) return; for (const [k, cell] of [['A', A], ['B', B]]) { const p = compile([cell], t0); if (p.kind === 'still' || p.kind === 'curve') continue; const l = p.frames; for (let i = 0; i < 24; i++) { const t = t0 + r() * Math.min(500, p.duration), q = (t - p.start) / p.duration, j = Math.max(1, l.findIndex(f => f[0] >= q)), [a, u] = l[j - 1], [b, v] = l[j], got = u[0] + (v[0] - u[0]) * (q - a) / (b - a), d = got - O.at(O.versions.length - 1, t)[k]; comps.push(Math.abs(d)); if (Math.abs(d) > Math.abs(cworst[0])) cworst = [d, spec.name, k, +(t - at).toFixed(1)] } } }
      let next = at; for (const ev of spec.events) { walk(at + ev.at); now = at + ev.at; K.apply(ev.ops); O.event(ev.ops, now); compare(now); comp(now) } walk(at + spec.dur)
    }
    errs.sort((a, b) => a - b); comps.sort((a, b) => a - b); const q = (l, p) => l.length ? +l[Math.min(l.length - 1, Math.floor(l.length * p))].toFixed(4) : null, over = errs.filter(x => x > .01).length
    const row = { part: 'node', condition: c, scenes: n, points: errs.length, kernel_vs_oracle_median_px: q(errs, .5), kernel_vs_oracle_p99_px: q(errs, .99), kernel_vs_oracle_max_px: q(errs, 1), points_over_hundredth_px: over, keyframes_points: comps.length, keyframes_vs_oracle_p99_px: q(comps, .99), keyframes_vs_oracle_max_px: q(comps, 1) }; out.push(row); console.log(JSON.stringify(row), '最差', worst.join(' '), '｜关键帧', cworst.join(' '))
  }
  return out
}

// ---- 录 ----
async function serve() {
  const s = http.createServer((q, a) => { const m = q.url.match(/^\/kernel\/(\w+\.js)$/); a.setHeader('cache-control', 'no-store'); if (m && FILES.includes(m[1])) { a.setHeader('content-type', 'text/javascript'); a.end(SRC[m[1]]) } else if (q.url === '/') { a.setHeader('content-type', 'text/html'); a.end(PAGE) } else { a.statusCode = 404; a.end() } })
  await new Promise(r => s.listen(0, '127.0.0.1', r)); return { url: `http://127.0.0.1:${s.address().port}/`, close: () => s.close() }
}
// 每张画面四行，各量一个圆心（图上的像素）。圆是白的，只看亮度；窗口取圆心左右各半径加 5
const MEASURE = async l => { const out = [], c = new OffscreenCanvas(500, 312), g = c.getContext('2d', { willReadFrequently: true })
  for (const b of l) { const im = await createImageBitmap(await (await fetch('data:image/jpeg;base64,' + b)).blob()), W = im.width, H = im.height; g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, W, H).data, k = W / 1280, row = [W]
    for (let i = 0; i < 4; i++) { const y0 = Math.max(0, Math.round((40 + 200 * i) * k) - 4), y1 = Math.min(H, Math.round((160 + 200 * i) * k) + 4), col = new Float64Array(W); for (let y = y0; y < y1; y++) for (let x = 0; x < W; x++) col[x] += d[(y * W + x) * 4 + 1]
      let n = 0, s = 0; for (let x = 0; x < W; x++) { const w = Math.max(0, col[x] - 400); n += w; s += w * (x + .5) } const m = s / n, r = 60 * k + 5; n = s = 0; for (let x = Math.max(0, Math.floor(m - r)); x < Math.min(W, Math.ceil(m + r)); x++) { n += col[x]; s += col[x] * (x + .5) } row.push(n > 2e4 ? s / n : null) }
    out.push(row) } return out }
async function session(name, jobs) { // jobs：{ spec, mode? }，一次两个：一次录制最多给 450 张画面
  const { lab, sleep } = await import('../../benchmarks/src/lab.mjs'), { record } = await import('../../benchmarks/src/trace.mjs'), { load } = await import('../../benchmarks/src/analyse.mjs')
  const S = await serve(), L = await lab(), t0 = Date.now(), errors = [], res = []
  try {
    const page = await L.browser.newPage(); page.on('pageerror', e => errors.push(String(e.stack ?? e).slice(0, 400))); await page.goto(S.url, { waitUntil: 'load' }); await page.waitForFunction('window.ready'); await sleep(200)
    const go = j => j.still ? page.evaluate(l => still(l), j.still) : page.evaluate((s, m) => m ? bad(s, m) : go(s), j.spec, j.mode ?? null)
    for (let i = 0; i < 5; i++) { const j = jobs[i % jobs.length]; await go(j.still ? { still: j.still.slice(0, 8) } : { ...j, spec: { ...j.spec, name: '热身', block: null, dur: 800, events: j.spec.events.map(e => ({ ...e, at: e.at * .32 })) } }) } // 热身：同样的场景压短，在开录之前
    const gc = await page.createCDPSession(); await gc.send('HeapProfiler.collectGarbage'); await gc.detach()
    const file = path.join(PARTS, name + '.trace.gz'); fs.mkdirSync(PARTS, { recursive: true })
    const { lost } = await record({ target: () => page }, file, async () => { await sleep(1000); for (const j of jobs) { res.push(await go(j)); await sleep(100) } }, { categories: ['blink.user_timing', 'disabled-by-default-devtools.screenshot'] })
    const env = await page.evaluate(() => ({ window: [innerWidth, innerHeight, devicePixelRatio], browser: navigator.userAgent.match(/Chrome\/[\d.]+/)?.[0] })); await page.close()
    const ev = load(file), marks = ev.filter(e => e.name.startsWith('go:起') && 'IiR'.includes(e.ph)), shots = ev.filter(e => e.name === 'Screenshot').sort((a, b) => a.ts - b.ts), p2 = await L.browser.newPage(); await p2.setContent('<canvas>'); const rows = []
    for (let i = 0; i < shots.length; i += 60) rows.push(...await p2.evaluate(MEASURE, shots.slice(i, i + 60).map(s => s.args.snapshot)))
    if (!process.env.KEEP) fs.rmSync(file, { force: true })
    if (errors.length) throw new Error('页面报错 ' + errors[0]); if (lost || marks.length !== jobs.length || shots.length < 100) throw new Error(`录得不全：丢 ${lost}，记号 ${marks.length}/${jobs.length}，画面 ${shots.length}`) // 不存，留给下一次重录
    jobs.forEach((j, i) => { const a = marks[i].ts, z = marks[i + 1]?.ts ?? Infinity, mine = shots.map((s, k) => [(s.ts - a) / 1000, ...rows[k]]).filter((_, k) => shots[k].ts >= a && shots[k].ts < z); fs.writeFileSync(path.join(PARTS, (j.key ?? j.spec.name) + '.json'), JSON.stringify({ key: j.key ?? j.spec.name, mode: j.mode ?? null, spec: j.spec ?? null, still: j.still ?? null, ...res[i], shots: mine, errors, lost, env, kernel: Object.fromEntries(FILES.map(f => [f, sha(f)])), date: new Date().toString().slice(0, 33) })) })
  } finally { await L.close(); S.close() }
  console.log(new Date().toTimeString().slice(0, 8), name, '占机器', ((Date.now() - t0) / 1000).toFixed(1), '秒', errors.length ? '页面报错 ' + errors[0] : '')
}

// ---- 算 ----
const read = key => { try { return JSON.parse(fs.readFileSync(path.join(PARTS, key + '.json'))) } catch { return null } }
const cal = { a: 2.56, b: 0 } // 图上的像素 → 屏幕上的 CSS 像素；用停着的圆校
const css = x => x == null ? null : cal.a * x + cal.b, centre = x => 2 * (x + 30) // 圆心在屏幕上的位置：左边 x，半径 30，外面放大两倍
const q = (l, p) => { const s = l.filter(x => x != null && isFinite(x)).sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : null }, med = l => q(l, .5), top = l => q(l, 1), r3 = x => x == null ? null : +x.toFixed(3)

function floor() {
  const d = read('still'); if (!d) return null; const list = d.still, pts = []; let i = 0
  for (const [ts, W, a, b, c, v] of d.shots) { if ([a, b, c, v].some(x => x == null)) continue; const k = Math.round((2.56 * v / 2 - 30) / 40); while (i < list.length && i % 14 !== k) i++; if (i >= list.length) break; for (const [m, x] of [[a, list[i][0]], [b, list[i][1]], [c, list[i][2]]]) pts.push([m, centre(x)]) ; void ts, W }
  const n = pts.length, mx = pts.reduce((s, p) => s + p[0], 0) / n, my = pts.reduce((s, p) => s + p[1], 0) / n; cal.a = pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0); cal.b = my - cal.a * mx
  const e = pts.map(p => Math.abs(css(p[0]) - p[1])); return { part: 'floor', points: n, px_per_image_px: +cal.a.toFixed(5), offset_px: r3(cal.b), noise_median_px: r3(med(e)), noise_p99_px: r3(q(e, .99)), noise_max_px: r3(top(e)) }
}
// 一个种子：每张画面的引擎时刻、误差
function seedOf(d) {
  const { spec, at, log, shots, mode } = d, events = mode ? spec.events.filter(e => e.kind === 'to') : spec.events, hasLevel = !mode && !!spec.cells.level
  const ref = mode ? { ...spec, cells: { beat: spec.cells.beat, sway: spec.cells.sway, A: spec.cells.A, B: spec.cells.B, C: spec.cells.C }, rules: [{ on: 'A', op: 'add', inputs: ['beat'], fn: 'b => 12 * b' }, { on: 'A', op: 'add', inputs: ['sway'], fn: 's => 26 * s' }, { on: 'A', op: 'mul', inputs: [], fn: '() => 1.15' }, { on: 'A', op: 'clamp', inputs: [], fn: '() => [30, 500]' }, { on: 'B', op: 'add', inputs: ['beat'], fn: 'b => -18 * b * b' }, { on: 'B', op: 'add', inputs: ['sway'], fn: 's => -18 * s' }, { on: 'B', op: 'mul', inputs: [], fn: '() => .85' }, { on: 'B', op: 'clamp', inputs: [], fn: '() => [20, 540]' }] } : spec
  const O = new Oracle(ref, at, { level: log.find(l => l[0] === 'r')?.[1] ?? 0 }), clock = new Clock(), frames = [[]], start = [at], clockErr = []; clock.last = clock.tau = at; let pend = null, first = true
  for (const l of log) {
    if (l[0] === 'r') { if (first) first = false; else pend = l[1]; continue }
    if (l[0] === 'f') { const [, t, tau, lv, where] = l, k = hasLevel && spec.cond !== 5 ? clock.tick(t, true) : { tau, stalled: false }; clockErr.push(Math.abs(k.tau - tau)); if (pend != null) O.read('level', pend, tau, k.stalled); pend = null; frames.at(-1).push({ tau, where, ref: O.now(tau) }) }
    if (l[0] === 'e') { const [, i, t, lag, before] = l, tau = before === 'loop' ? t - lag : t, k = hasLevel && spec.cond !== 5 ? clock.tick(t, false) : { tau, stalled: false }; clockErr.push(Math.abs(k.tau - tau)); if (pend != null) O.read('level', pend, tau, k.stalled); pend = null; O.event(events[i].ops, tau); start.push(tau); frames.push([]) }
  }
  // 从画面读：C 给出引擎的时刻，V 给出生效了几件事
  const rows = []; for (const [ts, , a, b, c, v] of shots) { if (ts > spec.dur - 10 || [a, b, c, v].some(x => x == null)) continue; const n = Math.round((css(v) / 2 - 30) / 40), t = at + (css(c) / 2 - 50) / .2; if (t < at - 2 || n < 0 || n > events.length) continue; rows.push({ ts, a: css(a), b: css(b), v: n, read: t }) }
  // 合成线程的刷新格子：C 的读数落在一串等距的时刻上，拟合出相位和间隔
  const free = rows.filter(r => !frames[r.v].some(f => Math.abs(f.tau - r.read) < 1.5)); let phase = 0, step = 16.6666
  if (free.length > 8) { const p = free.map(r => (r.read - free[0].read) % step).map(x => x > step / 2 ? x - step : x < -step / 2 ? x + step : x); phase = free[0].read + med(p); const pts = free.map(r => [Math.round((r.read - phase) / step), r.read]).filter(([k, x]) => Math.abs(phase + k * step - x) < 1.2); if (pts.length > 20) { const n = pts.length, mx = pts.reduce((s, p) => s + p[0], 0) / n, my = pts.reduce((s, p) => s + p[1], 0) / n, s = pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0); step = s; phase = my - s * mx } }
  const out = []; for (const r of rows) {
    const c = frames[r.v].map(f => ({ t: f.tau, ref: f.ref, where: 'loop' })); if (free.length > 8) { const k = Math.round((r.read - phase) / step); for (const g of [k - 1, k, k + 1]) c.push({ t: Math.max(phase + g * step, start[r.v]), where: 'compositor' }) }
    if (!c.length) c.push({ t: r.read, where: 'unmatched' }); c.sort((x, y) => Math.abs(x.t - r.read) - Math.abs(y.t - r.read))
    let best = null; for (const k of c.filter(k => k === c[0] || Math.abs(k.t - r.read) < .3)) { const o = k.ref ?? O.at(r.v, k.t), ea = r.a - centre(o.A), eb = r.b - centre(o.B); if (!best || Math.max(Math.abs(ea), Math.abs(eb)) < Math.max(Math.abs(best.ea), Math.abs(best.eb))) best = { ...k, ea, eb, oa: centre(o.A), ob: centre(o.B) } }
    out.push({ ts: r.ts, t: best.t - at, snap: r.read - best.t, v: r.v, where: best.where, a: r.a, b: r.b, oa: best.oa, ob: best.ob, ea: best.ea, eb: best.eb })
  }
  out.forEach((r, i) => { r.step = i ? r.t - out[i - 1].t : null })
  // 堵住的那一段：t0 起，t1 止（页面的钟，减去起点）。恢复：止以后第一张新画面，走的距离和引擎走一步该走的比
  const bl = log.find(l => l[0] === 'b'), blk = bl ? { from: bl[1] - at, to: bl[2] - at } : null; let rec = null
  if (blk) { const news = out.filter(r => r.step == null || Math.abs(r.step) > 1), i = news.findIndex(r => r.ts > blk.to), k = news[i], p = news[i - 1]
    if (k && p) { const w = O.at(k.v, Math.max(p.t + at + STEP, start[k.v])), was = O.at(p.v, p.t + at); rec = { step_ms: k.step, gap_ms: k.ts - p.ts, a: Math.abs((k.a - p.a) - (centre(w.A) - centre(was.A))), b: Math.abs((k.b - p.b) - (centre(w.B) - centre(was.B))) }; if (k.where === 'loop' && hasLevel) { rec.a = Math.abs(k.ea - p.ea); rec.b = Math.abs(k.eb - p.eb) } rec.catch = Math.max(...news.slice(i, i + 40).map(r => r.step)) }
    blk.shots = news.filter(r => r.ts > blk.from + 17 && r.ts <= blk.to).length }
  return { rows: out, blk, rec, clockErr: top(clockErr), step, O }
}
function analyse() {
  const fl = floor(), sum = [], frames = []; if (fl) sum.push(fl); const keys = fs.existsSync(PARTS) ? fs.readdirSync(PARTS).filter(f => /^(\d|readback|split)-\d+\.json$/.test(f)).map(f => f.slice(0, -5)) : []
  for (const [c, name] of [...Object.entries(CONDS).map(([c, x]) => [c, x.key]), ['readback', 'baseline: result read back as new base'], ['split', 'baseline: pair split across two paths, blocked 200 ms']]) {
    const mine = keys.filter(k => k.startsWith(c + '-')).sort((a, b) => a.split('-')[1] - b.split('-')[1]).map(read); if (!mine.length) continue
    const per = mine.map(d => ({ d, ...seedOf(d) })), all = per.flatMap(p => p.rows), e = all.flatMap(r => [Math.abs(r.ea), Math.abs(r.eb)]), sp = all.map(r => Math.abs(r.ea - r.eb)), rec = per.map(p => p.rec).filter(Boolean)
    for (const p of per) for (const r of p.rows) frames.push({ condition: c, seed: p.d.spec.seed, shown_ms: r3(r.ts), engine_ms: r3(r.t), events: r.v, where: r.where, a_px: r3(r.a), b_px: r3(r.b), a_ref_px: r3(r.oa), b_ref_px: r3(r.ob), a_err_px: r3(r.ea), b_err_px: r3(r.eb), step_ms: r3(r.step), clock_read_minus_used_ms: r3(r.snap), blocked: p.blk ? r.ts > p.blk.from && r.ts <= p.blk.to : false })
    const steps = all.filter(r => r.step != null && Math.abs(r.step) > 1).map(r => r.step), row = { part: 'screen', condition: c, name, seeds: per.length, events: per.reduce((s, p) => s + (p.d.mode ? p.d.spec.events.filter(e => e.kind === 'to').length : p.d.spec.events.length), 0), frames: all.length, frames_loop: all.filter(r => r.where === 'loop').length, frames_compositor: all.filter(r => r.where === 'compositor').length,
      err_median_px: r3(med(e)), err_p99_px: r3(q(e, .99)), err_max_px: r3(top(e)), err_over_half_px: e.filter(x => x >= .5).length, spread_max_px: r3(top(sp)), step_median_ms: r3(med(steps)), step_max_ms: r3(top(steps)), clock_read_error_max_ms: r3(top(all.map(r => Math.abs(r.snap)))), oracle_clock_error_max_ms: r3(top(per.map(p => p.clockErr))),
      ...(rec.length ? { frames_while_blocked_median: med(per.map(p => p.blk?.shots)), recover_step_median_ms: r3(med(rec.map(r => r.step_ms))), recover_step_max_ms: r3(top(rec.map(r => r.step_ms))), catch_up_step_max_ms: r3(top(rec.map(r => r.catch))), recover_jump_max_px: r3(top(rec.flatMap(r => [r.a, r.b]))), recover_jump_over_half: rec.filter(r => Math.max(r.a, r.b) >= .5).length } : {}), page_errors: per.reduce((s, p) => s + p.d.errors.length, 0) }
    sum.push(row); console.log(JSON.stringify(row)); if (process.argv.includes('--worst')) for (const p of per) { const w = p.rows.reduce((a, r) => Math.max(Math.abs(r.ea), Math.abs(r.eb)) > Math.max(Math.abs(a.ea), Math.abs(a.eb)) ? r : a); console.log('  ', p.d.key, '最差', JSON.stringify(Object.fromEntries(Object.entries(w).map(([k, v]) => [k, typeof v === 'number' ? r3(v) : v]))), '那时刚发生', p.d.spec.events[w.v - 1]?.kind, 'rec', JSON.stringify(p.rec)) }
  }
  if (fl) console.log(JSON.stringify(fl)); return { sum, frames }
}

// ---- 入口 ----
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (arg('check')) { const rows = await check(+arg('check') === 1 ? 200 : +arg('check')); fs.writeFileSync(path.join(DATA, '22-same-property.node.json'), JSON.stringify(rows.map(r => ({ ...r, kernel: KSHA })), null, 1)); process.exit(0) }
  const save = () => { const { sum, frames } = analyse(), node = (() => { try { return JSON.parse(fs.readFileSync(path.join(DATA, '22-same-property.node.json'))) } catch { return [] } })(), one = fs.existsSync(PARTS) && fs.readdirSync(PARTS).filter(f => f.endsWith('.json')).map(f => read(f.slice(0, -5))).find(d => d?.env), meta = one ? { date: '2026-12-24 PST', machine: 'M4 MacBook Air, plugged in', browser: one.env.browser, headless: true, window: one.env.window.join('x'), kernel: arg('kernel') || KSHA } : {}
    fs.writeFileSync(path.join(DATA, '22-same-property.json'), JSON.stringify([...node, ...sum].map(r => ({ ...r, ...meta, ...(r.part === 'node' ? { kernel: r.kernel } : {}) })), null, 1)); fs.writeFileSync(path.join(DATA, '22-same-property.frames.json'), '[\n' + frames.map(f => JSON.stringify(f)).join(',\n') + '\n]\n') }
  if (!arg('analyse')) {
    const N = +(arg('seeds') || 10), only = arg('only') ? String(arg('only')).split(',') : null, r = rnd(5), jobs = []
    if (!read('still')) jobs.push([{ key: 'still', still: Array.from({ length: 56 }, () => [r() * 560, r() * 560, r() * 560].map(x => +x.toFixed(3))) }])
    const queue = []; for (let s = 1; s <= N; s++) for (const c of [2, 4, 1, 3, 5]) if (!only || only.includes(String(c))) queue.push({ spec: scene(c, s) }); for (let s = 1; s <= Math.min(4, Math.max(2, N)); s++) { if (!only || only.includes('readback')) queue.push({ mode: 'readback', spec: { ...scene(1, 100 + s), name: 'readback-' + s, seed: s } }); if (!only || only.includes('split')) queue.push({ mode: 'split', spec: { ...scene(2, 100 + s), name: 'split-' + s, seed: s } }) }
    const left = queue.filter(j => !read(j.spec.name)); for (let i = 0; i < left.length; i += 2) jobs.push(left.slice(i, i + 2))
    console.log('内核', KSHA, '还要录', jobs.length, '段'); let bad = 0
    for (const j of jobs) { try { await session(j.map(x => x.key ?? x.spec.name).join('+'), j); bad = 0 } catch (e) { console.log('这一段没录成', String(e).slice(0, 200)); if (++bad > 6) break } }
  }
  save(); process.exit(0)
}
