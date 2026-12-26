// 实验 24：规则放在哪里跑。同一套规则，全部自己算（loop）、人工指定每组放哪（manual）、引擎自动定（auto），各花多少；自动的比不比人工的差
//
// 一条命令从头跑到出数，没人看着也行；断了就再跑同一条，做完的不重做：
//   node research/experiments/24-where-to-run.mjs          正式量，约 20 分钟；写进 datasets/24-where-to-run.json（一行一个条件）和 .reps.json（一行一遍）
//   … 看      只看做到哪一步    … 算      不开浏览器，用存下的原始结果重新出数    … 试      小样：每样一遍，不进 datasets
// 内核在开跑时抄一份，按六个文件的 sha256 存一个目录（benchmarks/runs/24-…）：内核改了就是另一份，不会混着量。
//
// 次序（规则都先写死在这里，量完不改）：
//   1 cost   造 N 条动画、循环里 N 样东西，各要多少 → 定 auto 的两个数：
//            instant ＝ 点下去全部现造，到第一次提交的主线程合计不超过 4 毫秒的最大条数（4 毫秒是实验 02 定的）
//            budget  ＝ 每帧搬的活连同它带出来的样式和提交，合计不超过 4 毫秒 → 4 ÷（每条的主线程合计 ÷ 每条造的时间），取到 0.5
//   2 pick   人工怎么排。30 个：照 01 到 07 的结论逐组写死，算得出的点下去全交合成线程，现场的留循环（manual-all）。
//            300 个：一下造 600 条太重，人会利用先后本来就错开这一点，带头的先交，其余赶在各自出发以前分批交（manual-batch）。两种都量，
//            挑点下去 100 毫秒内最长一块短的；要是它第一张新画面晚了半格以上，就用另一种。打开那一段留在循环里（manual-loop）堵住就停，不算照着结论排，只作参考
//   3 time   三种走法交替，不录画面，量主线程    4 film   三种走法交替，录画面，量第一张有变化的、走到一半堵 200 毫秒
//   5 ref    没挑中的两种人工排法，和内核现在的默认值，各几遍作参考
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { execFileSync, spawn } from 'node:child_process'
import { lab, sleep, median } from '../../benchmarks/src/lab.mjs'
import { load, analyse } from '../../benchmarks/src/analyse.mjs'
import { BASE, GPU, record } from '../../benchmarks/src/trace.mjs'
import { judge } from '../../benchmarks/src/compare.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url)), KERNEL = path.join(HERE, '../kernel'), FILES = ['motion.js', 'model.js', 'compile.js', 'run.js', 'idle.js', 'coordinate.js']
const args = process.argv.slice(2), DRY = args.includes('试'), LOOK = args.includes('看'), CALC = args.includes('算')
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'), shas = Object.fromEntries(FILES.map(f => [f, sha(path.join(KERNEL, f))])), version = crypto.createHash('sha256').update(FILES.map(f => shas[f]).join('\n')).digest('hex').slice(0, 8)
const STATE = path.join(HERE, '../../benchmarks/runs', '24-' + (process.env.VERSION ?? version) + (DRY ? '-试' : '')), SNAP = path.join(STATE, 'kernel'), at = f => path.join(STATE, f), has = f => fs.existsSync(at(f)), read = f => JSON.parse(fs.readFileSync(at(f), 'utf8')), put = (f, x) => { fs.writeFileSync(at(f) + '.tmp', JSON.stringify(x)); fs.renameSync(at(f) + '.tmp', at(f)) } // 先写旁边再换名：断在半路也不会留下半份
const say = (...a) => console.log(new Date().toTimeString().slice(0, 8), ...a), r2 = x => x == null || !isFinite(x) ? null : Math.round(x * 100) / 100
const GAP = 1000 / 60, HOLD = 200, DEFAULT = { instant: 48, budget: 2 }, CAP = 4
const power = () => { try { return /AC Power/.test(execFileSync('/usr/bin/pmset', ['-g', 'batt']).toString()) ? 'ac' : 'battery' } catch { return 'unknown' } }

// ---- 页面 ----
const html = `<!doctype html><meta charset=utf8><style>
html,body{margin:0;background:#000;height:100%;overflow:hidden}
.b{position:absolute;width:26px;height:26px;border-radius:6px;background:#141414;will-change:translate,scale,rotate,opacity}
.w{width:64px;height:64px;border-radius:50%;z-index:1}
</style><div id=stage></div><script type=module>
import { Engine } from '/kernel/model.js'
import { cycle } from '/kernel/motion.js'
import { Runner } from '/kernel/run.js'
import { coordinate, perform } from '/kernel/coordinate.js'
const stage = document.getElementById('stage'), view = { x: 0, y: 0, w: innerWidth, h: innerHeight }, raf = () => new Promise(r => requestAnimationFrame(r)), wait = ms => new Promise(r => setTimeout(r, ms))
// 造动画花了多少：在浏览器的接口外面包一层计时，内核不动
const made = { n: 0, ms: 0 }, animate = Element.prototype.animate, start = Object.getOwnPropertyDescriptor(Animation.prototype, 'startTime')
Element.prototype.animate = function (...a) { const t = performance.now(), x = animate.apply(this, a); made.ms += performance.now() - t; made.n++; return x }
Object.defineProperty(Animation.prototype, 'startTime', { ...start, set(v) { const t = performance.now(); start.set.call(this, v); made.ms += performance.now() - t } })
let S = null
const kill = () => { if (!S) return; cancelAnimationFrame(S.R.raf); S.R.raf = 1; S.dead = true; for (const s of S.R.slots.values()) { clearTimeout(s.timer); s.anim?.cancel() } stage.replaceChildren(); S = null }
// 一场：n 个方块。每个都跟节拍缩放（提前算得出），三成再跟一个现场的值转（算不出），点下去每个走一段、变亮一次，先后由 coordinate 定
window.build = async (mode, n, opts = {}, block = false) => {
  kill(); const cols = Math.max(1, Math.round(Math.sqrt(n * .9))), rows = Math.ceil(n / cols), E = new Engine(), R = new Runner(E, { mode: mode === 'loop' ? 'loop' : mode.startsWith('auto') ? 'auto' : 'comp', ...opts })
  const host = E.begin({ name: '全局' }), beat = E.value('beat'), vol = E.value('volume'), items = [], goal = {}, els = [], eyes = [0, Math.floor(rows / 2) * cols + Math.floor(cols / 2), n - 1]
  host.feed(beat, cycle(500, p => Math.cos(2 * Math.PI * p))); host.feed(vol, { read: t => .5 + .35 * Math.sin(t / 90) + .15 * Math.sin(t / 23) })
  for (let i = 0; i < n; i++) {
    const c = i % cols, r = Math.floor(i / cols), eye = eyes.indexOf(i), w = eye < 0 ? 26 : 64, x = 20 + c * 640 / cols, y = 20 + r * 690 / rows, node = document.createElement('div')
    node.className = eye < 0 ? 'b' : 'b w'; node.style.left = x + 'px'; node.style.top = y + 'px'; if (eye >= 0) node.style.background = ['#f00', '#0f0', '#00f'][eye]; stage.append(node)
    const e = E.element('t' + i, { role: i ? 'secondary' : 'anchor' }).attach(node), dx = 300 + c * 220 / cols, dy = (r - rows / 2) * 40 / rows
    els.push(e); items.push({ id: e.key, role: e.role, from: { x, y, w, h: w }, to: { x: x + dx, y: y + dy, w, h: w } }); goal[e.key] = [[e.cell('x'), dx], [e.cell('y'), dy], [e.cell('opacity'), 1]]
  }
  S = { mode, n, E, R, items, goal, els, eyes, block, opening: [] }
  for (const e of els) { S.opening.push(R.slot(e.cell('x')).group, R.slot(e.cell('opacity')).group); if (mode.startsWith('manual')) { for (const k of ['x', 'opacity', 'scale']) R.slot(e.cell(k)).group.mode = 'comp' } }
  E.batch(() => els.forEach((e, i) => { host.rule({ on: e.cell('scale'), op: 'mul', inputs: [beat], fn: b => 1 + .04 * b, purpose: 'decor', change: 'now' }); if (i % 10 < 3) { if (mode.startsWith('manual')) R.slot(e.cell('rotate')).group.mode = 'loop'; host.rule({ on: e.cell('rotate'), op: 'add', inputs: [vol], fn: v => 30 * v, change: 'now' }) } host.to(e.cell('opacity'), .45, { from: .45 }) }))
  const t = performance.now(); do await raf(); while (R.queue.size && performance.now() - t < 3000); await wait(Math.max(60, 150 - (performance.now() - t))); return R.queue.size
}
const half = (delays, K = .014) => { let lo = 0, hi = 2000; while (hi - lo > .5) { const m = (lo + hi) / 2, p = delays.reduce((s, d) => { const q = Math.max(0, m - d); return s + 1 - (1 + K * q) * Math.exp(-K * q) }, 0) / delays.length; p < .5 ? lo = m : hi = m } return hi }
const onComp = s => s.opening.filter(g => g.path === 'comp').length
addEventListener('click', () => {
  const s = S; if (!s || s.t0) return; performance.mark('go:点 ' + s.mode); const t = s.t0 = performance.now(), { E, R, mode } = s; made.n = made.ms = 0
  const plan = coordinate({ items: s.items, view }), later = s.els.filter(e => plan.delay[e.key] > 0).sort((a, b) => plan.delay[a.key] - plan.delay[b.key])
  // 人工的三种排法：manual-all 点下去全造好；manual-batch 带头的先造，其余按出发先后每帧造 40 个元素，都赶在出发以前；manual-loop 打开这一段留在循环里，只有节拍在合成线程
  if (mode === 'manual-loop') for (const g of s.opening) g.mode = 'loop'
  if (mode === 'manual-batch') { for (const e of later) for (const k of ['x', 'opacity']) R.slot(e.cell(k)).group.mode = 'loop'; let i = 0; const more = () => { if (s.dead) return; for (const e of later.slice(i, i += 40)) for (const k of ['x', 'opacity']) { const g = R.slot(e.cell(k)).group; g.mode = 'comp'; R.plan(g, E.now()) } if (i < later.length) requestAnimationFrame(more) }; if (later.length) requestAnimationFrame(more) }
  perform(E, E.begin({ name: '打开' }), plan, s.goal); s.plan = plan; s.handler = performance.now() - t
  s.half = half(Object.values(plan.delay)); if (s.block) setTimeout(() => { if (s.dead) return; s.ready = onComp(s); performance.mark('go:堵'); const a = performance.now(); while (performance.now() - a < ${HOLD}); performance.mark('go:放'); s.held = [a - t, performance.now() - t] }, s.half - (performance.now() - t))
})
window.report = () => { const s = S, moves = s.E.log.filter(l => l.group && l.t >= s.t0 && l.to === 'comp'), out = { mode: s.mode, n: s.n, handler: s.handler, made: { ...made }, half: s.half, held: s.held, ready: s.ready ?? null, opening: s.opening.length, comp: onComp(s), handover: moves.length ? moves.at(-1).t - s.t0 : null, stalls: s.R.stalls.filter(x => x.at >= s.t0).map(x => x.ms), t0: s.t0,
  eyes: s.eyes.map(i => { const [, , ] = s.goal[s.items[i].id], it = s.items[i]; return { home: it.from.x + it.from.w / 2, go: it.to.x - it.from.x, delay: s.plan.delay[it.id] } }), delays: [Math.min(...Object.values(s.plan.delay)), Math.max(...Object.values(s.plan.delay))] }; kill(); return out }
window.up = crossOriginIsolated
</script>`

// ---- 录 ----
const server = http.createServer((q, r) => { const f = q.url.startsWith('/kernel/') ? path.join(SNAP, path.basename(q.url)) : null; if (f && !fs.existsSync(f)) { r.statusCode = 404; return r.end() } r.setHeader('content-type', f ? 'text/javascript' : 'text/html'); r.setHeader('Cross-Origin-Opener-Policy', 'same-origin'); r.setHeader('Cross-Origin-Embedder-Policy', 'require-corp'); r.setHeader('cache-control', 'no-store'); r.end(f ? fs.readFileSync(f) : html) }) // 这两个头让页面的钟准到 5 微秒，不然是 100
const busy = async () => { const a = os.cpus(); await sleep(1000); const b = os.cpus(); return b.reduce((s, c, i) => { const d = k => c.times[k] - a[i].times[k], all = Object.keys(c.times).reduce((x, k) => x + d(k), 0); return s + (all ? 1 - d('idle') / all : 0) }, 0) } // 整机眼下占着几个核
const rotate = (l, k) => l.map((_, i) => l[(i + k) % l.length])
async function open() {
  const L = await lab(); let load = await busy(); for (let i = 0; i < 20 && load > 2; i++) load = await busy() // 机器没闲下来先等等，最多 20 秒
  const page = await L.browser.newPage(), errors = []; page.on('pageerror', e => errors.push(String(e.stack ?? e).slice(0, 300))); page.on('console', m => m.type() === 'error' && errors.push(m.text().slice(0, 300)))
  await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: 'load' }); await page.waitForFunction(() => 'up' in window); await sleep(200)
  const env = { ...await page.evaluate(() => ({ isolated: up, viewport: [innerWidth, innerHeight, devicePixelRatio], chrome: navigator.userAgent.match(/Chrome\/[\d.]+/)?.[0] })), power: power(), arch: L.arch, busy_cores_before: r2(load), date: new Date().toISOString() }
  return { L, page, errors, env }
}
const once = async (page, [mode, opts], n, tail, block = false) => { await page.evaluate((m, n, o, b) => build(m, n, o, b), mode, n, opts, block); await sleep(Math.random() * GAP); await page.mouse.click(4, 4); await sleep(tail); return page.evaluate(() => report()) }
const clean = async page => { const c = await page.createCDPSession(); await c.send('HeapProfiler.collectGarbage'); await c.detach() }
const marksOf = (ev, name) => ev.filter(e => e.name.startsWith('go:' + name) && e.cat.includes('user_timing') && 'IiR'.includes(e.ph))

// 不录画面：每一遍切成几段。主线程按最外层的任务算，和 analyse 的主线程合计是同一个数
async function timing(id, { modes, n, rounds, warm = 5, tail = 1500 }) {
  const { L, page, errors, env } = await open(), file = at(id + '.trace.json.gz'), logs = []
  try {
    for (let i = 0; i < warm; i++) for (const m of rotate(modes, i)) await once(page, m, n, 260)
    await clean(page); const { lost } = await record(L.browser, file, async () => { await sleep(300); for (let i = 0; i < rounds; i++) for (const m of rotate(modes, i + (+id.split('-').at(-1) || 0))) logs.push(await once(page, m, n, tail + 40)) }, { categories: [...BASE, ...GPU] })
    const ev = load(file), clicks = marksOf(ev, '点 '), one = clicks[0], tasks = []; let end = 0
    for (const e of ev) if (e.ph === 'X' && e.pid === one.pid && e.tid === one.tid && e.ts >= end) { tasks.push([e.ts, e.ts + (e.dur ?? 0)]); end = e.ts + (e.dur ?? 0) }
    const over = (a, z) => tasks.reduce((s, [x, y]) => s + Math.max(0, Math.min(y, z) - Math.max(x, a)), 0) / 1000, commits = ev.filter(e => e.name === 'Commit' && e.ph === 'X' && e.pid === one.pid)
    const fake = clicks.flatMap(c => [[100, '百'], [200, '走'], [800, '稳'], [tail, '止']].filter(([d]) => d <= tail).map(([d, k]) => ({ ...c, name: 'go:' + k, ts: c.ts + d * 1000 }))), a = analyse([...ev, ...fake].sort((x, y) => x.ts - y.ts)), segs = a.段.filter(s => s.名.startsWith('点 ')), runs = a.段.filter(s => s.名 === '走')
    const rows = clicks.map((c, i) => { const l = logs[i], s = segs[i], z = commits.find(e => e.ts > c.ts), in1 = tasks.filter(([x, y]) => y > c.ts && x < c.ts + 1e5), fr = a.帧.filter(f => f.t >= s.t && f.t < s.t + tail), some = k => fr.filter(f => f.状态 === k).length
      if (c.name.slice(5) !== l.mode) throw new Error('记号和记录对不上：' + c.name + ' / ' + l.mode)
      return { n, mode: l.mode, session: id, first_new_frame_ms: s.到第一帧, longest_task_ms: r2(Math.max(...in1.map(([x, y]) => y - x)) / 1000), main_to_commit_ms: r2(z && over(c.ts, z.ts + (z.dur ?? 0))), main_100_ms: r2(over(c.ts, c.ts + 1e5)), main_100_check_ms: s.主线程, script_100_ms: s.分类.脚本 ?? 0, style_100_ms: s.分类.样式 ?? 0, commit_100_ms: s.分类.提交 ?? 0,
        frame_main_ms: tail >= 800 ? r2(over(c.ts + 2e5, c.ts + 8e5) / 36) : r2(over(c.ts + 2e5, c.ts + tail * 1000) / ((tail - 200) / GAP)), main_1500_ms: tail >= 1500 ? r2(over(c.ts, c.ts + 15e5)) : null, handler_ms: r2(l.handler), created: l.made.n, create_ms: r2(l.made.ms), handover_ms: r2(l.handover), ...Object.fromEntries([['脚本', 'script'], ['样式', 'style'], ['预绘', 'prepaint'], ['分层', 'layerize'], ['提交', 'commit'], ['其他', 'other']].map(([k, e]) => [`frame_${e}_ms`, r2((runs[i].分类[k] ?? 0) / (runs[i].长 / GAP))])), frame_styled_elements: runs[i].次数.样式[2], comp_at_end: l.comp, opening_groups: l.opening, stalls: l.stalls.length, frames_full: some('好'), frames_compositor_only: some('缺主线程'), frames_dropped: some('丢') } })
    return { id, kind: 'timing', env, lost, errors, rows }
  } finally { await L.close() }
}

// 录画面：三个看得见的圆（最先造的、中间的、最后造的）分在红绿蓝三个颜色里，各算各的重心
async function film(id, { modes, n, takes, rounds, warm = 5, tail = 760 }) {
  const { L, page, errors, env } = await open(), reps = []
  try {
    for (let i = 0; i < warm; i++) for (const m of rotate(modes, i)) await once(page, m, n, 300, i > 2)
    const eye = await L.browser.newPage(); await eye.setContent('<canvas>')
    for (let k = 0; k < takes; k++) {
      await page.bringToFront(); await clean(page); const file = at(id + '.film.json.gz'), logs = [] // 一份最多存 450 张截图，7.5 秒，所以分几份录
      await record({ target: () => page }, file, async () => { await sleep(200); for (let i = 0; i < rounds; i++) for (const m of rotate(modes, i + k * rounds + (+id.split('-').at(-1) || 0))) logs.push(await once(page, m, n, tail, true)) }, { categories: [...BASE, 'disabled-by-default-devtools.screenshot'] })
      const ev = load(file), clicks = marksOf(ev, '点 '), o = clicks[0].ts - clicks[0].args.data.startTime * 1000, shots = ev.filter(e => e.name === 'Screenshot').sort((a, b) => a.ts - b.ts), a = analyse(ev), hold = a.段.filter(s => s.名 === '堵')
      const pos = await eye.evaluate(async list => { const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }), out = []
        for (const s of list) { const b = await createImageBitmap(new Blob([Uint8Array.from(atob(s), x => x.charCodeAt(0))], { type: 'image/jpeg' })); if (c.width !== b.width || c.height !== b.height) { c.width = b.width; c.height = b.height } g.drawImage(b, 0, 0); const d = g.getImageData(0, 0, b.width, b.height).data, w = [0, 0, 0], x = [0, 0, 0]
          for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) { const v = d[i + k] - Math.max(d[i + (k + 1) % 3], d[i + (k + 2) % 3]) - 24; if (v > 0) { w[k] += v; x[k] += v * ((i / 4) % b.width + .5) } }
          out.push([b.width, ...w.flatMap((v, k) => v ? [x[k] / v * 1280 / b.width, v] : [null, 0])]) } return out }, shots.map(s => s.args.snapshot))
      clicks.forEach((c, i) => { const l = logs[i], z = (clicks[i + 1]?.ts ?? Infinity); if (c.name.slice(5) !== l.mode) throw new Error('记号和记录对不上')
        const f = hold[i]?.帧; reps.push({ ...l, take: k, click: (c.ts - o) / 1000, hold_refreshes: f?.共, hold_full: f?.好, hold_comp_only: f?.缺主线程, hold_dropped: f?.丢, keys: ['ts', 'shown', 'seq', 'red_x', 'red_w', 'green_x', 'green_w', 'blue_x', 'blue_w'], frames: shots.map((s, j) => [s, pos[j]]).filter(([s]) => s.ts > c.ts - 12e4 && s.ts < Math.min(z - 12e4, c.ts + tail * 1000)).map(([s, p]) => [r2((s.ts - c.ts) / 1000), r2((s.args.expected_display_time - c.ts) / 1000), s.args.frame_sequence, ...p.slice(1).map(r2)]) }) })
      fs.rmSync(file, { force: true })
    }
    return { id, kind: 'film', n, env, errors, reps }
  } finally { await L.close() }
}

// ---- 先后 ----
const COST = DRY ? [10, 150] : [5, 10, 20, 30, 60, 120, 300], NS = [30, 300], MAN = ['manual-all', 'manual-batch', 'manual-loop']
const params = () => has('params.json') ? read('params.json') : null, autos = () => { const p = params(); return ['auto', { instant: p.instant, budget: p.budget }] }, man = n => [params().manual[n], {}]
const plan = [
  ...COST.map(n => [`cost-${n}`, () => timing(`cost-${n}`, { modes: [['manual-all', {}], ['loop', {}]], n, rounds: DRY ? 2 : 6, warm: DRY ? 2 : 5, tail: 520 })]),
  ...(DRY ? [0] : [0, 1, 2]).map(k => [`pick-300-${k}`, () => timing(`pick-300-${k}`, { modes: MAN.map(m => [m, {}]), n: 300, rounds: DRY ? 1 : 2, warm: DRY ? 2 : 5 })]),
  ['params', () => decide()],
  ...(DRY ? [0] : [0, 1, 2, 3, 4, 5]).flatMap(k => NS.map(n => [`time-${n}-${k}`, () => timing(`time-${n}-${k}`, { modes: [['loop', {}], man(n), autos()], n, rounds: DRY ? 1 : 2, warm: DRY ? 2 : 5 })])),
  ...(DRY ? [0] : [0, 1, 2]).flatMap(k => NS.map(n => [`film-${n}-${k}`, () => film(`film-${n}-${k}`, { modes: [['loop', {}], man(n), autos()], n, takes: DRY ? 1 : 4, rounds: 1, warm: DRY ? 2 : 5 })])),
  ...(DRY ? [] : [0, 1, 2]).flatMap(k => NS.map(n => [`ref-${n}-${k}`, () => timing(`ref-${n}-${k}`, { modes: [...MAN.filter(m => m !== params().manual[n]).map(m => [m, {}]), ['auto-default', DEFAULT]], n, rounds: 2 })])),
]
const med = (rows, k) => median(rows.map(r => r[k])), fit = pts => { const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length, my = pts.reduce((s, p) => s + p[1], 0) / pts.length; return pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0) }
// 定两个数、挑人工的排法：只看 cost 和 pick，正式量之前做一次，存下来就不再改
function decide() {
  const cost = COST.map(n => { const rows = read(`cost-${n}.json`).rows, c = rows.filter(r => r.mode === 'manual-all'), l = rows.filter(r => r.mode === 'loop'); return { n, animations: med(c, 'created'), to_commit: med(c, 'main_to_commit_ms'), create: med(c, 'create_ms'), loop_to_commit: med(l, 'main_to_commit_ms'), loop_frame: med(l, 'frame_main_ms') } })
  let instant = cost[0].animations; for (let i = 0; i < cost.length; i++) { const a = cost[i - 1], b = cost[i]; if (b.to_commit <= CAP) instant = b.animations; else { if (a && a.to_commit <= CAP) instant = Math.floor(a.animations + (CAP - a.to_commit) / (b.to_commit - a.to_commit) * (b.animations - a.animations)); break } }
  const ratio = fit(cost.map(c => [c.animations, c.to_commit])) / fit(cost.map(c => [c.animations, c.create])), budget = Math.max(.5, Math.round(CAP / ratio * 2) / 2)
  const rows = plan.filter(([id]) => id.startsWith('pick-300-')).flatMap(([id]) => read(id + '.json').rows), tried = MAN.map(m => { const r = rows.filter(x => x.mode === m); return { m, reps: r.length, first: med(r, 'first_new_frame_ms'), longest: med(r, 'longest_task_ms'), main_1500: med(r, 'main_1500_ms') } }), [all, batch] = tried
  const [light, other] = all.longest <= batch.longest ? [all, batch] : [batch, all], manual = { 30: 'manual-all', 300: light.first > other.first + GAP / 2 ? other.m : light.m }
  return { id: 'params', kind: 'params', instant, budget, ratio: r2(ratio), manual, tried, cost }
}

// ---- 出数 ----
function calc() {
  const done = plan.map(([id]) => id).filter(id => id !== 'params' && has(id + '.json')).map(id => read(id + '.json')), p = params(), out = [], reps = [], tag = id => id.split('-')[0], stat = (rows, k, o = {}) => { const l = rows.map(r => r[k]).filter(x => x != null && isFinite(x)); return l.length ? { [k]: r2(median(l)), [k.replace(/(_ms|_px)?$/, '_min$1')]: r2(Math.min(...l)), [k.replace(/(_ms|_px)?$/, '_max$1')]: r2(Math.max(...l)) } : {} }
  const T = done.filter(d => d.kind === 'timing').flatMap(d => d.rows.map(r => ({ part: tag(d.id), ...r }))), F = done.filter(d => d.kind === 'film').flatMap(d => d.reps.map(r => ({ part: 'film', session: d.id, ...seen(r) }))); reps.push(...T, ...F)
  const env = done[0]?.env ?? {}; out.push({ part: 'env', date: done.at(-1)?.env.date, chrome: env.chrome, viewport: env.viewport?.join('x'), headless: true, power: [...new Set(done.map(d => d.env.power))].join('+'), timer_isolated: env.isolated, kernel: read('meta.json').shas, sessions_done: done.length, sessions_planned: plan.length - 1, busy_cores_before_max: Math.max(...done.map(d => d.env.busy_cores_before)), page_errors: done.reduce((s, d) => s + d.errors.length, 0) })
  if (p) out.push({ part: 'params', cap_ms: CAP, instant: p.instant, budget_ms: p.budget, main_per_create_ratio: p.ratio, manual_30: p.manual[30], manual_300: p.manual[300], kernel_default_instant: DEFAULT.instant, kernel_default_budget_ms: DEFAULT.budget })
  const TK = ['first_new_frame_ms', 'longest_task_ms', 'main_to_commit_ms', 'main_100_ms', 'frame_main_ms', 'frame_script_ms', 'frame_style_ms', 'frame_prepaint_ms', 'frame_layerize_ms', 'frame_commit_ms', 'frame_other_ms', 'frame_styled_elements', 'main_1500_ms', 'handler_ms', 'create_ms', 'created', 'handover_ms', 'frames_dropped'], FK = ['first_changed_frame_ms', 'hold_new_frames_first', 'hold_new_frames_middle', 'hold_new_frames_last', 'hold_comp_share', 'max_err_px', 'resume_step_px', 'normal_step_px', 'missed_px']
  const group = (rows, K) => { const by = new Map(); for (const r of rows) { const k = [r.part, r.n, r.mode].join('|'); by.set(k, [...(by.get(k) ?? []), r]) } for (const l of by.values()) out.push({ part: l[0].part, n: l[0].n, mode: l[0].mode, reps: l.length, ...Object.assign({}, ...K.map(k => stat(l, k))) }) }; group(T, TK); group(F, FK)
  // 自动比人工：每一项各判一次。sign：越小越好是 1，越大越好是 -1
  for (const n of NS) { const get = (rows, m, k) => rows.filter(r => r.n === n && (m === 'auto' ? r.mode === 'auto' : r.mode.startsWith('manual'))).map(r => r[k]).filter(x => x != null && isFinite(x)); const t = T.filter(r => r.part === 'time')
    for (const [rows, k, sign] of [[F, 'first_changed_frame_ms', 1], [t, 'first_new_frame_ms', 1], [t, 'longest_task_ms', 1], [t, 'main_100_ms', 1], [t, 'frame_main_ms', 1], [t, 'create_ms', 1], [t, 'main_1500_ms', 1], [F, 'hold_new_frames_first', -1], [F, 'hold_new_frames_middle', -1], [F, 'hold_new_frames_last', -1], [F, 'max_err_px', 1], [F, 'resume_step_px', 1]]) { const a = get(rows, 'manual', k), b = get(rows, 'auto', k); if (!a.length || !b.length) continue; const j = judge(a, b), worse = sign > 0 ? '变大' : '变小', better = sign > 0 ? '变小' : '变大'; out.push({ part: 'verdict', n, item: k, manual: r2(j.前), auto: r2(j.后), diff: r2(j.差), ci_low: r2(j.区间?.[0]), ci_high: r2(j.区间?.[1]), p: j.p == null ? null : +j.p.toPrecision(2), edge: r2(j.界线), verdict: { [worse]: 'worse', [better]: 'better', 没变: 'same', 分不出来: 'undecided', 遍数不够: 'too_few' }[j.判] }) } }
  return { out, reps }
}
// 一遍录像 → 几个数。帧用的动画时刻：堵住以前的画面，位置反推出时刻，和帧序号对上，整遍都按序号换算
function seen(r) {
  const K = .014, go = (e, t) => { const q = Math.max(0, t - e.delay); return e.home + e.go * (1 - (1 + K * q) * Math.exp(-K * q)) }, f = r.frames.map(([ts, shown, seq, rx, , gx, , bx]) => ({ ts, shown, seq, x: [rx, gx, bx] })).filter(a => a.x.every(x => x != null)), [h0, h1] = r.held ?? [Infinity, Infinity]
  const still = f.filter(a => a.shown < 0), x0 = still.length ? median(still.map(a => a.x[0])) : r.eyes[0].home, first = f.find(a => a.shown > 0 && Math.abs(a.x[0] - x0) >= .5), off = r.eyes.map((e, k) => { const s = median(still.map(a => a.x[k])); return s == null ? 0 : s - e.home }) // 每个圆的重心和它该在的地方差一点（截图缩小过），先扣掉
  const inv = (e, x) => { let lo = 0, hi = 1500; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; go(e, m) < x ? lo = m : hi = m } return lo }, S = r.eyes.map((e, k) => median(f.filter(a => a.shown > e.delay + 40 && a.shown < Math.min(h0, e.delay + 220)).map(a => inv(e, a.x[k] - off[k]) - a.seq * GAP))) // 堵住以前
  const s = median(S), held = f.filter(a => a.shown > h0 && a.shown <= h1 + 2), after = f.filter(a => a.shown > h1 - 1 && a.shown < h1 + 120), news = k => { let n = 0; for (const a of held) { const b = f[f.indexOf(a) - 1]; if (b && Math.abs(a.x[k] - b.x[k]) >= .3) n++ } return n }
  const err = s == null ? [] : f.filter(a => a.shown > 20).flatMap(a => r.eyes.map((e, k) => a.x[k] - off[k] - go(e, s + a.seq * GAP))), steps = k => after.map(a => { const b = f[f.indexOf(a) - 1]; return b ? Math.abs(a.x[k] - b.x[k]) / Math.max(1, a.seq - b.seq) : 0 }), last = held.at(-1) ?? f.findLast?.(a => a.shown <= h0)
  const freeze = last && s != null ? r.eyes.map((e, k) => { const t = inv(e, last.x[k] - off[k]); return [Math.abs(go(e, t + GAP) - go(e, t)), Math.abs(go(e, s + (after[0]?.seq ?? last.seq + 1) * GAP) - (last.x[k] - off[k]))] }) : []
  return { n: r.n, mode: r.mode, first_changed_frame_ms: first ? first.shown : null, first_changed_ts_ms: first ? first.ts : null, half_ms: r2(r.half), hold_start_ms: r2(h0), hold_comp_share: r.ready == null ? null : r2(r.ready / r.opening), hold_refreshes: r.hold_refreshes, hold_full: r.hold_full, hold_comp_only: r.hold_comp_only, hold_dropped: r.hold_dropped, hold_new_frames_first: news(0), hold_new_frames_middle: news(1), hold_new_frames_last: news(2),
    max_err_px: err.length ? r2(Math.max(...err.map(Math.abs))) : null, resume_step_px: after.length ? r2(Math.max(...[0, 1, 2].flatMap(steps))) : null, normal_step_px: freeze.length ? r2(Math.max(...freeze.map(x => x[0]))) : null, missed_px: freeze.length ? r2(Math.max(...freeze.map(x => x[1]))) : null, handover_ms: r2(r.handover), frames: f.length }
}
const lines = rows => '[\n' + rows.map(r => JSON.stringify(r)).join(',\n') + '\n]\n'
function finish() {
  const { out, reps } = calc(), dir = DRY ? STATE : path.join(HERE, '../datasets'); fs.writeFileSync(path.join(dir, '24-where-to-run.json'), lines(out)); fs.writeFileSync(path.join(dir, '24-where-to-run.reps.json'), lines(reps))
  const show = (r, k) => r[k] == null ? '—' : `${r[k]} (${r[k.replace(/(_ms|_px)?$/, '_min$1')]}–${r[k.replace(/(_ms|_px)?$/, '_max$1')]})`
  for (const r of out.filter(r => r.reps)) console.log([r.part, r.n, r.mode, '×' + r.reps, ...(r.part === 'film' ? ['第一张变', show(r, 'first_changed_frame_ms'), '堵时新画面', r.hold_new_frames_first, r.hold_new_frames_middle, r.hold_new_frames_last, '交了', r.hold_comp_share, '差像素', show(r, 'max_err_px'), '恢复那格走', show(r, 'resume_step_px'), '平常', r.normal_step_px, '落下', r.missed_px] : ['第一帧', show(r, 'first_new_frame_ms'), '最长', show(r, 'longest_task_ms'), '到提交', r.main_to_commit_ms, '百毫秒', show(r, 'main_100_ms'), '每帧', show(r, 'frame_main_ms'), '合计', show(r, 'main_1500_ms'), '造', r.created + '条', r.create_ms, '交完', r.handover_ms])].join('  '))
  for (const r of out.filter(r => r.part === 'verdict')) console.log('自动比人工', r.n, r.item, r.manual, '→', r.auto, r.verdict, 'p', r.p); console.log(JSON.stringify(out.filter(r => r.part === 'params' || r.part === 'env')))
}

if (LOOK || CALC) { if (!has('meta.json')) { console.log('还没开始：' + path.basename(STATE)); process.exit(0) } const left = plan.filter(([id]) => !has(id + '.json')).map(([id]) => id); console.log(path.basename(STATE), '做完', plan.length - left.length, '/', plan.length, left.length ? '还差 ' + left.join(' ') : ''); if (CALC) finish(); process.exit(0) }
fs.mkdirSync(SNAP, { recursive: true }); if (!has('meta.json')) { for (const f of FILES) fs.copyFileSync(path.join(KERNEL, f), path.join(SNAP, f)); put('meta.json', { shas, started: new Date().toISOString() }) }
if (process.platform === 'darwin') spawn('/usr/bin/caffeinate', ['-is', '-w', String(process.pid)], { stdio: 'ignore', detached: true }).unref() // 量的时候别让机器睡着
await new Promise(r => server.listen(0, '127.0.0.1', r)); say('内核', Object.values(shas).map(s => s.slice(0, 8)).join(' '), '存在', path.basename(STATE))
let failed = 0
for (const [id, run] of plan) {
  if (has(id + '.json')) continue
  if (id !== 'params' && power() !== (has('power.json') ? read('power.json') : (put('power.json', power()), power()))) { say('电源换了，不混着量，停在', id); failed++; break }
  for (let k = 0; ; k++) { const t = Date.now(); try { const out = await run(); if (out.errors?.length) say(id, '页面报错', out.errors[0]); put(id + '.json', out); say(id, '好了，', ((Date.now() - t) / 1000).toFixed(0), '秒', out.kind === 'params' ? JSON.stringify(out) : ''); break } catch (e) { say(id, '第', k + 1, '次没成：', String(e.stack ?? e).slice(0, 400)); if (k >= 2) { failed++; break } await sleep(5000) } }
  if (id === 'params' && !has('params.json')) break
}
server.close(); say(failed ? '有没做成的，再跑一次同一条命令就接着来' : '全部做完'); finish(); process.exit(failed ? 1 : 0)
