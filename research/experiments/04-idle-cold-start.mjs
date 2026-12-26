// 04 静息多久会让第一下变慢；静息时空转保温、还是提前干活，哪个有用；页面有生以来第一下慢在哪
// 重跑：node research/experiments/04-idle-cold-start.mjs [--budget=秒，从占到实验台算起] [--plan=first,idle,busy,bare,traced,power,idle-headed,first-headed]；只重算汇总：--summary
// 每一遍存一行到 datasets/04-idle-cold-start.reps.json（只往后加；要从头量就先把它挪走。handler 不是 min 的是早先的写法，处理函数里记时间的代码太多，不进汇总），中位数、最小、最大汇总到 datasets/04-idle-cold-start.json
import fs from 'node:fs'
import { spawn } from 'node:child_process'
import { lab, sleep, median } from '../../benchmarks/src/lab.mjs'
import { load } from '../../benchmarks/src/analyse.mjs'

const ARG = Object.fromEntries(process.argv.slice(2).map(a => a.replace(/^--/, '').split('='))), BUDGET = +(ARG.budget ?? 600) * 1000, FAST = +(ARG.fast ?? 1), ALONE = ARG.alone !== '0'
const file = n => new URL('../datasets/' + n, import.meta.url), OUT = file('04-idle-cold-start.json'), REPS = file('04-idle-cold-start.reps.json')
let T0 = 0; const seat = async headed => { const L = await lab({ headless: !headed, alone: ALONE }); T0 ||= Date.now(); return L } // 时间从占到实验台算起

const item = i => `<div class="item"><b>第 ${i + 1} 项</b>静息之后的第一下，点开一页要排的字 ${i * 37 % 91}</div>`
const sheet = `<div class="sheet">${Array.from({ length: 30 }, (_, i) => item(i)).join('')}</div>`
const html = `<!doctype html><meta charset="utf8"><style>
*{box-sizing:border-box} html,body{margin:0;height:100%;overflow:hidden;background:#f4f4f6;font:14px/1.4 -apple-system,sans-serif}
.scene{position:absolute;inset:0;overflow:hidden;will-change:transform,opacity;pointer-events:none}
.sheet{position:absolute;inset:0;display:none;will-change:transform;padding:24px;background:linear-gradient(160deg,#fff,#dfe7ff 60%,#ffe9dc)}
.sheet.on{display:grid;grid-template-columns:repeat(6,194px);gap:12px;align-content:start}
.item{border-radius:10px;background:#fff;box-shadow:0 4px 14px rgba(0,0,0,.12);padding:10px;min-height:96px} .item b{display:block;font-size:16px}
#mini{inset:auto 0 0 auto;width:160px;height:100px;opacity:.01}
#keep{position:absolute;left:0;top:0;width:1px;height:1px;background:#000}
</style><h1>首页</h1><div class="scene" id="big">${sheet}</div><div class="scene" id="mini">${sheet}</div><div id="keep"></div><script>
const KF = [{ transform: 'translateY(24px)', opacity: .2 }, { transform: 'none', opacity: 1 }], OPT = { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'both' }
function openPage(root) { const s = root.firstElementChild; s.classList.add('on'); root.anims = [...s.children].slice(-12).map(el => el.animate(KF, OPT)) }
function prepare(root) { root.style.opacity = .001; openPage(root); for (const a of root.anims) a.pause() } // 就放在原位，透明到看不见，图块照样会画好
function show(root) { root.style.opacity = 1; for (const a of root.anims) a.play() }
function reset(root) { for (const a of root.anims ?? []) a.cancel(); root.anims = []; root.firstElementChild.classList.remove('on'); root.style.opacity = root === big ? 1 : .01 }
let next = '', mode = 'a', probe = true, beat = 0, warm = null, sink = 1; const seen = []
keep.addEventListener('spin', () => { let x = sink; for (let i = 0; i < 300000; i++) x = Math.imul(x, 48271) + 1 | 0; sink = x }) // 约 0.3 毫秒的定量活，只反映处理器此刻多快
const spin = () => keep.dispatchEvent(new Event('spin')) // 派给元素，trace 里才有带微秒的 EventDispatch
// 处理函数里只留一个记号和被测的活：静息之后，连记时间的那几行都会各慢一两毫秒，写多了量到的就是自己
addEventListener('mousedown', () => { performance.mark('go:点|' + next); if (probe) spin(); mode === 'd' ? show(big) : openPage(big) })
new PerformanceObserver(l => { for (const e of l.getEntries()) if (e.name === 'mousedown') seen.push(e) }).observe({ type: 'event', durationThreshold: 16, buffered: true }) // 浏览器自己报的“按下到画面出来”，8 毫秒一档，16 以下不报
const report = n => { const m = performance.getEntriesByName('go:点|' + n).at(-1)?.startTime, x = seen.find(x => x.startTime <= m && m <= x.startTime + x.duration); return { pressed: m != null, event_ms: x?.duration ?? null, input_delay_ms: x ? +(x.processingStart - x.startTime).toFixed(1) : null, handler_ms: x ? +(x.processingEnd - x.processingStart).toFixed(1) : null } }
function stop() { clearInterval(beat); warm?.cancel(); warm = null; reset(big) }
function idle(m, name) {
  performance.mark('go:静|' + name); mode = m; next = name
  if (m === 'b') warm = keep.animate([{ transform: 'none' }, { transform: 'translateX(100px)' }], { duration: 1000, iterations: Infinity, direction: 'alternate' })
  if (m === 'c') beat = setInterval(() => { const z = performance.now() + 1; while (performance.now() < z); }, 200)
  if (m === 'd') prepare(big)
}
const twoFrames = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
async function dryRun(n) { const t = performance.now(); for (let i = 0; i < n; i++) { openPage(mini); await twoFrames(); reset(mini); await twoFrames() } return performance.now() - t } // 空跑：同一段代码，走在藏着的小场景上
</script>`

const shuffle = l => l.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1])
const read = () => fs.existsSync(REPS) ? JSON.parse(fs.readFileSync(REPS, 'utf8')) : [], write = l => fs.writeFileSync(REPS, '[\n' + l.map(x => JSON.stringify(x)).join(',\n') + '\n]')
let fresh = []; const save = () => { write([...read(), ...fresh]); fresh = [] }

function monitor() { // macmon 每 100 毫秒一行，时间戳是墙钟
  const p = spawn('macmon', ['pipe', '-i', '100'], { stdio: ['ignore', 'pipe', 'ignore'] }), s = []; let buf = ''
  p.stdout.on('data', d => { buf += d; const l = buf.split('\n'); buf = l.pop(); for (const x of l) try { const j = JSON.parse(x); s.push({ t: Date.parse(j.timestamp), pcpu_freq_mhz: j.pcpu_freq_mhz, pcpu_active_ratio: j.pcpu_active_ratio, ecpu_freq_mhz: j.ecpu_freq_mhz, gpu_freq_mhz: j.gpu_freq_mhz, gpu_active_ratio: j.gpu_active_ratio, cpu_w: j.cpu_power, gpu_w: j.gpu_power, all_w: j.all_power, temp_c: j.temp?.cpu_temp_avg }) } catch {} })
  return { s, stop: () => p.kill() }
}
const mean = (l, k) => l.length ? l.reduce((s, x) => s + x[k], 0) / l.length : null
const click = async (page, name, m, wait, gap) => { // 收拾干净 → 静息 → 按下
  await page.mouse.up().catch(() => {}); await page.evaluate(async () => { stop(); await twoFrames() }) // 第一遍还没按下过，松开会报错
  await page.evaluate((m, n) => idle(m, n), m, name); const from = Date.now(); await wait()
  const wall = Date.now(); await page.mouse.down(); await sleep(120); await page.evaluate(n => { performance.mark('go:后|' + n) }, name); await sleep(gap - 120); return { from, wall, ...await page.evaluate(n => report(n), name) }
}

async function measure(L, { question, plan, probe = true, warmups = 5, settle = 300, dry = 0, gap = 360, label }, headed) {
  const walls = {}
  const r = await L.run('04-' + question + (headed ? '-有头' : ''), {
    html, reps: plan.length, warm: warmups, settle,
    setup: async page => { await page.mouse.move(640, 400); await page.evaluate(p => { probe = p; if (p) for (let i = 0; i < 300; i++) spin() }, probe); if (dry) await page.evaluate(n => dryRun(n), dry) },
    each: async (page, _, i) => { const c = i < 0 ? { mode: i % 2 ? 'a' : 'd', idle: .05 } : plan[i], name = (i < 0 ? '热身' : '') + i; walls[name] = await click(page, name, c.mode, () => sleep(c.idle * 1000 * FAST), gap) }, // 热身五遍，两条路都走到
  })
  return { question, plan, label, warmups, headed, r, walls }
}

// 从按下到第一帧出屏，主线程、显卡进程各忙了多久；显卡进程的后台线程编译着色器花了多久（DawnPlatformImpl::RunWorkerTask）
function toFrame(ev, mark, first) {
  if (!mark || first == null) return {}
  const a = mark.ts, z = a + first * 1000, lane = {}; for (const e of ev) if (e.ph === 'M' && e.name === 'thread_name') lane[e.pid + ':' + e.tid] = e.args.name
  const busy = f => { let sum = 0, end = a; for (const e of ev) if (e.ph === 'X' && e.ts < z && e.ts + (e.dur ?? 0) > end && f(e, lane[e.pid + ':' + e.tid])) { const t = Math.min(z, e.ts + e.dur); sum += t - Math.max(e.ts, end); end = t } return +(sum / 1000).toFixed(2) } // ev 按时间排好了
  return { to_frame_main_ms: busy((e, l) => l === 'CrRendererMain' && e.pid === mark.pid), to_frame_raster_ms: busy(e => e.name === 'RasterTask' && e.pid === mark.pid), to_frame_gpu_main_ms: busy((e, l) => l === 'CrGpuMain'), to_frame_shader_ms: busy(e => e.name === 'DawnPlatformImpl::RunWorkerTask') }
}

// 每一遍整理成一行
function collect({ question, plan, label, warmups, headed, r, walls }, power) {
  const ev = load(r.dir + '/trace.json.gz'), spins = ev.filter(e => e.name === 'EventDispatch' && e.args?.data?.type === 'spin').map(e => [e.ts, e.dur]), marks = Object.fromEntries(ev.filter(e => e.name.startsWith('go:点|') && 'IiR'.includes(e.ph)).map(e => [e.name.slice(5), e]))
  plan.forEach((c, i) => {
    const s = r.of('点|' + i)[0], q = r.of('静|' + i)[0], w = walls[i], base = { question, order: i, headed, condition: label ?? c.mode, idle_s: c.idle, nth: question === 'idle' ? null : i + 1, warmups, dir: r.dir.split('/').at(-1) }
    if (!s || !w?.pressed) return fresh.push({ ...base, error: '没有记号', page_errors: r.页面报错 })
    const at = power.filter(x => x.t >= w.wall + 10 && x.t - 100 <= w.wall + 60), rest = power.filter(x => x.t - 100 >= w.from + Math.min(500, c.idle * 200) && x.t <= w.wall), before = power.filter(x => x.t <= w.wall).at(-1)
    const sp = spins.find(x => x[0] >= marks[i].ts - 200 && x[0] < marks[i].ts + 30000), k = s.分类
    fresh.push({
      ...base, at: new Date(w.wall).toISOString(), first_frame_ms: s.到第一帧, ...toFrame(ev, marks[i], s.到第一帧), handler: 'min', event_ms: w.event_ms, input_delay_ms: w.input_delay_ms, handler_ms: w.handler_ms, longest_task_ms: s.最长[0]?.长 ?? 0, main_ms: s.主线程, script_ms: k.脚本 ?? 0, style_ms: k.样式 ?? 0, layout_ms: k.排版 ?? 0, prepaint_ms: k.预绘 ?? 0, paint_ms: k.绘制 ?? 0, layerize_ms: k.分层 ?? 0, commit_ms: k.提交 ?? 0,
      compositor_ms: s.合成线程, raster_ms: s.光栅化, raster_tiles: s.次数.图块[0], viz_ms: s.出图, gpu_process_ms: s.GPU进程, gpu_wait_ms: s.等显卡, frames_good: s.帧.好, frames_bad: s.帧.丢 + s.帧.缺主线程, who: s.帧.谁, spin_ms: sp ? sp[1] / 1000 : null,
      pcpu_freq_mhz: mean(at, 'pcpu_freq_mhz'), ecpu_freq_mhz: mean(at, 'ecpu_freq_mhz'), gpu_freq_mhz: mean(at, 'gpu_freq_mhz'), gpu_active_ratio: mean(at, 'gpu_active_ratio'), temp_c: mean(at, 'temp_c'), before_pcpu_freq_mhz: before?.pcpu_freq_mhz ?? null, before_gpu_freq_mhz: before?.gpu_freq_mhz ?? null,
      idle_ms: q?.长 ?? null, idle_frames: q ? q.帧.好 + q.帧.缺主线程 : null, idle_main_ms: q?.主线程 ?? null, idle_raster_tiles: q?.次数.图块[0] ?? null, idle_gpu_process_ms: q?.GPU进程 ?? null, idle_samples: rest.length, idle_cpu_w: mean(rest, 'cpu_w'), idle_gpu_w: mean(rest, 'gpu_w'), idle_all_w: mean(rest, 'all_w'), idle_pcpu_active_ratio: mean(rest, 'pcpu_active_ratio'), idle_gpu_active_ratio: mean(rest, 'gpu_active_ratio'),
      window: r.环境.窗口.join('x'), browser: r.环境.浏览器, lost: r.丢数据, page_errors: r.页面报错.length,
    })
  })
}

// 问题三：每一遍都是新开的浏览器、新的配置目录，代码、字形、着色器都没热过。先在藏着的小场景上空跑 0、1、10 遍，静息 0.8 秒再点。不录制，只用页面自己计的时间。
// gpu_warm：在刚量完的那个浏览器里再开一个新页面，显卡进程热了、页面还是新的。then_10s：空跑 10 遍后等到别人都点完（10 秒以上）才点，看热了的会不会变冷
async function firstSession(headed, dries = [0, 1, 10], late = true, again = true) {
  const hold = await seat(headed), mon = monitor(), order = shuffle(dries), more = await Promise.all(order.map(() => lab({ headless: !headed, alone: false })))
  const open = async (L, dry) => { const page = await L.browser.newPage(); await page.setContent(html, { waitUntil: 'load' }); await page.mouse.move(640, 400); const prep = await page.evaluate(n => { probe = false; return dryRun(n) }, dry); return { page, prep, t: Date.now() } }
  const go = async ({ page, prep, t }, condition, idle) => {
    const idles = []
    const walls = []; for (let i = 0; i < 3; i++) walls.push((await click(page, String(i), 'a', async () => { await sleep(i ? 100 : Math.max(200, idle * 1000 * FAST - (Date.now() - t))); idles.push(i ? 100 : Date.now() - t) }, i ? 330 : condition === 'dry_0' ? 1000 : 450)).wall)
    const got = (await page.evaluate(() => [0, 1, 2].map(n => report(n)))).map((w, i) => ({ ...w, wall: walls[i] })) // 最后一起取：第一帧来得晚的，那时才报上来
    got.forEach((w, i) => { const at = mon.s.filter(x => x.t >= w.wall + 10 && x.t - 100 <= w.wall + 60); fresh.push({ question: 'first_click', headed, traced: false, condition, idle_s: idle, nth: i + 1, idle_ms: idles[i], dry_run_ms: +prep.toFixed(1), at: new Date(w.wall).toISOString(), handler: 'min', event_ms: w.event_ms, input_delay_ms: w.input_delay_ms, handler_ms: w.handler_ms, pcpu_freq_mhz: mean(at, 'pcpu_freq_mhz'), temp_c: mean(at, 'temp_c') }) })
    await page.close()
  }
  try {
    const last = late ? await open(hold, 10) : null
    for (let i = 0; i < order.length; i++) { await go(await open(more[i], order[i]), 'dry_' + order[i], .8); if (!order[i] && again) await go(await open(more[i], 0), 'dry_0_gpu_warm', .8) }
    if (last) await go(last, 'dry_10_then_10s', 10)
  } finally { mon.stop(); await Promise.all(more.map(L => L.close())); await hold.close() }
  save()
}

// 同一件事录制一遍，只为看清时间花在哪
async function tracedSession(headed, dries = [0, 1]) {
  const hold = await seat(headed), mon = monitor(), order = shuffle(dries), more = await Promise.all(order.map(() => lab({ headless: !headed, alone: false }))), done = [], plan = [.3, .1, .1].map(idle => ({ mode: 'a', idle }))
  try { for (let i = 0; i < order.length; i++) for (const label of order[i] ? ['dry_' + order[i]] : ['dry_0', 'dry_0_gpu_warm']) done.push(await measure(more[i], { question: 'first_click_traced', probe: false, warmups: 0, gap: 330, dry: order[i], label, plan }, headed)) } finally { mon.stop(); await Promise.all(more.map(L => L.close())); await hold.close() }
  for (const m of done) collect(m, mon.s)
  save()
}

// 问题三拆开看：不录制，一段固定的计算在新页面里第一次跑要多久。ruler 是早就编译好的小活，只反映处理器此刻多快
const bare = `<!doctype html><meta charset="utf8"><h1>固定的活</h1><script>
let sink = 1
function ruler() { let x = sink; const t = performance.now(); for (let i = 0; i < 2000000; i++) x = Math.imul(x, 48271) + 1 | 0; sink = x; return performance.now() - t }
function ease(t, k) { return 1 - Math.pow(1 - t, k) }
function step(o, t) { o.x = o.from + (o.to - o.from) * ease(t, o.k); o.v = o.x - o.last; o.last = o.x; return o.v }
function work(n) { const t = performance.now(), l = []; for (let i = 0; i < 200; i++) l.push({ from: i, to: i * 3, k: 2 + i % 3, x: 0, v: 0, last: 0 }); let s = 0; for (let f = 0; f < n; f++) for (let i = 0; i < 200; i++) s += step(l[i], (f % 60) / 60); sink += s % 7 | 0; return performance.now() - t }
function prep(times, n) { for (let i = 0; i < 60; i++) ruler(); const best = Math.min(...Array.from({ length: 10 }, ruler)), t = performance.now(); for (let i = 0; i < times; i++) work(n); return { ruler_best_ms: best, prep_ms: performance.now() - t } }
function test(n) { const ruler_before_ms = ruler(), runs = Array.from({ length: 8 }, () => work(n)); return { ruler_before_ms, runs, ruler_after_ms: ruler() } }
</script>`
const BARE = { dry_0: [0, 1], tiny_1: [1, 1 / 1500], dry_1: [1, 1], dry_10: [10, 1], dry_10_then_10s: [10, 1] } // [空跑几遍, 每遍多大]；tiny 只够把代码编译成字节码，不够热
async function bareSession(each = 3, N = 1500) {
  const L = await seat(false), names = (ARG.bare?.split(',') ?? ['dry_0', 'dry_1', 'dry_10', 'dry_10_then_10s']).flatMap(n => Array(each).fill(n))
  const start = async name => { const page = await L.browser.newPage(); await page.setContent(bare, { waitUntil: 'load' }); return { name, page, p: await page.evaluate((k, n) => prep(k, n), BARE[name][0], Math.round(N * BARE[name][1])), t: Date.now() } }
  const finish = async ({ name, page, p, t }) => {
    const idle = Date.now() - t, { runs, ...r } = await page.evaluate(n => test(n), N)
    fresh.push({ question: 'fixed_work', headed: false, condition: name, idle_s: /10s/.test(name) ? 10 : .5, idle_ms: idle, at: new Date().toISOString(), traced: false, dry_runs: BARE[name][0], dry_scale: BARE[name][1], frames_per_run: N, ...p, ...r, ...Object.fromEntries(runs.map((v, i) => [`work_${i + 1}_ms`, v])) }); await page.close()
  }
  try {
    const long = []; for (const n of names.filter(n => /10s/.test(n))) long.push(await start(n))
    for (const n of shuffle(names.filter(n => !/10s/.test(n)))) { const x = await start(n); await sleep(500 * FAST); await finish(x) }
    for (const x of long) { await sleep(Math.max(300, 10000 * FAST - (Date.now() - x.t))); await finish(x) }
  } finally { await L.close() }
  save()
}

// 问题一和二：一个浏览器里，静息长短和静息时干什么，热身 5 遍以后打乱顺序各一遍。静息 4 秒的 a 两个问题共用
// 每次开录后的第一遍不算：录制头几秒里会有一次约 200 毫秒的停顿（样式、排版、预绘全都慢几十倍），六次录制次次都有，和静息时干什么无关
async function idleSession(headed, plan = shuffle([...[.05, 1, 10].map(idle => ({ mode: 'a', idle })), ...['a', 'b', 'd'].map(mode => ({ mode, idle: 4 }))])) {
  const L = await seat(headed), mon = monitor(); let m
  try { m = await measure(L, { question: 'idle', plan: [{ mode: 'a', idle: 4 }, ...plan] }, headed) } finally { mon.stop(); await L.close() }
  collect(m, mon.s); save()
}

// 静息的耗电单独量：不录制，四种静息来回交替，每种 6 秒，取每 100 毫秒一个数的中位数，别的程序偶尔冒一下不算进来
async function powerSession(rounds = 3) {
  const L = await seat(false), mon = monitor()
  try {
    const page = await L.browser.newPage(); await page.setContent(html, { waitUntil: 'load' }); await page.evaluate(() => { probe = false }); await sleep(500)
    for (let r = 0; r < rounds; r++) for (const m of shuffle(['a', 'b', 'c', 'd'])) {
      await page.evaluate(async () => { stop(); await twoFrames() }); await page.evaluate(m => idle(m, 'p'), m); const from = Date.now() + 1000; await sleep(6000); const l = mon.s.filter(x => x.t - 100 >= from && x.t <= Date.now()), mid = k => median(l.map(x => x[k]))
      fresh.push({ question: 'idle_power', headed: false, condition: m, idle_s: 6, handler: 'min', at: new Date().toISOString(), idle_samples: l.length, idle_all_w: mid('all_w'), idle_cpu_w: mid('cpu_w'), idle_gpu_w: mid('gpu_w'), mean_all_w: mean(l, 'all_w'), idle_pcpu_active_ratio: mid('pcpu_active_ratio'), idle_gpu_active_ratio: mid('gpu_active_ratio') })
    }
  } finally { mon.stop(); await L.close() }
  save()
}

function summary() {
  const every = read(), first = new Set(every.filter((x, i) => x.question === 'idle' && every.findIndex(y => y.dir === x.dir) === i)), all = every.filter(x => !x.error && !first.has(x) && (x.handler === 'min' || x.question === 'fixed_work')), groups = new Map(), rows = [], r2 = v => v == null || Number.isNaN(v) ? null : +v.toFixed(3)
  for (const x of all) { const k = [x.question, x.headed, x.condition, x.idle_s, x.nth].join('|'); groups.has(k) ? groups.get(k).push(x) : groups.set(k, [x]) }
  for (const l of groups.values()) {
    const { question, headed, condition, idle_s, nth = null } = l[0], row = { question, headed, condition, idle_s, nth, n: l.length }
    const wide = k => { const v = l.map(x => x[k]).filter(x => x != null), u = k.match(/_[a-z]+$/)[0], b = k.slice(0, -u.length); row[k] = r2(median(v)); row[b + '_min' + u] = v.length ? r2(Math.min(...v)) : null; row[b + '_max' + u] = v.length ? r2(Math.max(...v)) : null }
    const mid = ks => { for (const k of ks) row[k] = r2(median(l.map(x => x[k]))) }
    if (question === 'fixed_work') { ['work_1_ms', 'work_2_ms', 'work_8_ms', 'ruler_before_ms'].forEach(wide); mid(['work_3_ms', 'work_4_ms', 'ruler_best_ms', 'ruler_after_ms', 'prep_ms', 'idle_ms']) }
    else if (question === 'idle_power') { ['idle_all_w', 'idle_cpu_w', 'idle_gpu_w'].forEach(wide); mid(['mean_all_w', 'idle_pcpu_active_ratio', 'idle_gpu_active_ratio']) }
    else if (question === 'first_click') { ['event_ms', 'handler_ms'].forEach(wide); mid(['input_delay_ms', 'dry_run_ms', 'idle_ms', 'pcpu_freq_mhz', 'temp_c']); row.event_under_16_n = l.filter(x => x.event_ms == null).length }
    else {
      ['first_frame_ms', 'longest_task_ms', 'main_ms', 'gpu_process_ms', 'spin_ms', 'idle_all_w'].forEach(wide)
      mid(['to_frame_main_ms', 'to_frame_raster_ms', 'to_frame_gpu_main_ms', 'to_frame_shader_ms', 'input_delay_ms', 'event_ms', 'handler_ms', 'script_ms', 'style_ms', 'layout_ms', 'prepaint_ms', 'paint_ms', 'layerize_ms', 'commit_ms', 'compositor_ms', 'raster_ms', 'raster_tiles', 'viz_ms', 'gpu_wait_ms', 'frames_bad', 'pcpu_freq_mhz', 'ecpu_freq_mhz', 'gpu_freq_mhz', 'gpu_active_ratio', 'temp_c', 'before_pcpu_freq_mhz', 'before_gpu_freq_mhz', 'idle_ms', 'idle_frames', 'idle_main_ms', 'idle_raster_tiles', 'idle_gpu_process_ms', 'idle_cpu_w', 'idle_gpu_w', 'idle_pcpu_active_ratio', 'idle_gpu_active_ratio'])
      row.viewport = l[0].window; row.browser = l[0].browser
    }
    rows.push({ ...row, machine: 'MacBook Air M4, battery' })
  }
  const order = ['idle', 'idle_power', 'first_click', 'first_click_traced', 'fixed_work']; rows.sort((a, b) => order.indexOf(a.question) - order.indexOf(b.question) || a.headed - b.headed || a.condition.localeCompare(b.condition) || (a.nth ?? 0) - (b.nth ?? 0) || a.idle_s - b.idle_s)
  fs.writeFileSync(OUT, '[\n' + rows.map(x => JSON.stringify(x)).join(',\n') + '\n]')
  const f = (x, b, u = '_ms', d = 1) => x[b + u] == null ? '—' : `${+x[b + u].toFixed(d)}(${+x[b + '_min' + u].toFixed(d)}–${+x[b + '_max' + u].toFixed(d)})`
  for (const x of rows) console.log(x.question === 'fixed_work' ? `算 ${x.condition} n${x.n} 第1次 ${f(x, 'work_1')} 第2 ${f(x, 'work_2')} 第3 ${x.work_3_ms} 第8 ${f(x, 'work_8')} 尺子 最快${x.ruler_best_ms} 此刻${f(x, 'ruler_before')} 之后${x.ruler_after_ms} 预跑${x.prep_ms} 静息${x.idle_ms}`
    : x.question === 'idle_power' ? `电 ${x.condition} n${x.n} 合计 ${f(x, 'idle_all', '_w', 3)} cpu ${f(x, 'idle_cpu', '_w', 3)} gpu ${f(x, 'idle_gpu', '_w', 4)} 平均 ${x.mean_all_w}`
    : x.question === 'first_click' ? `点 ${x.headed ? '有头' : '无头'} ${x.condition} 第${x.nth} n${x.n} 按下到出画面 ${f(x, 'event')}（${x.event_under_16_n} 遍不到16） 处理函数 ${f(x, 'handler')} 输入 ${x.input_delay_ms} 空跑花 ${x.dry_run_ms} 静息 ${x.idle_ms} ${x.temp_c | 0}度`
    : `${x.question} ${x.headed ? '有头' : '无头'} ${x.condition} ${x.idle_s}s 第${x.nth} n${x.n} 首帧 ${f(x, 'first_frame')} 主 ${x.to_frame_main_ms} 显 ${x.to_frame_gpu_main_ms} 着色 ${x.to_frame_shader_ms} 输入 ${x.input_delay_ms} 最长 ${f(x, 'longest_task')} 主线程 ${f(x, 'main')} [脚${x.script_ms} 样${x.style_ms} 排${x.layout_ms} 预${x.prepaint_ms} 绘${x.paint_ms} 交${x.commit_ms}] 栅 ${x.raster_ms}/${x.raster_tiles}块 GPU进程 ${f(x, 'gpu_process')} 尺 ${f(x, 'spin', '_ms', 2)} P核 前${x.before_pcpu_freq_mhz | 0} 时${x.pcpu_freq_mhz | 0} 显卡 ${x.gpu_freq_mhz | 0} ${x.temp_c | 0}度 静息W ${f(x, 'idle_all', '_w', 3)} cpu${x.idle_cpu_w} gpu${x.idle_gpu_w} 帧${x.idle_frames} 主${x.idle_main_ms} 块${x.idle_raster_tiles}`)
}

if (!('summary' in ARG)) {
  const kinds = { first: i => firstSession(false, [0, 1, 10], true, i % 2 === 0), traced: () => tracedSession(false), bare: () => bareSession(), idle: () => idleSession(false), busy: () => idleSession(false, shuffle(['a', 'b', 'c', 'd', 'a', 'b', 'c', 'd'].map(mode => ({ mode, idle: 4 })))), power: () => powerSession(), 'idle-headed': () => idleSession(true), 'first-headed': () => firstSession(true, [0, 1], false) }
  const jobs = (ARG.plan ?? 'first,first,first,first,idle,idle,bare,traced,idle,idle,busy,busy,power').split(',').map((k, i) => [k, () => kinds[k](i)])
  for (const [name, job] of jobs) {
    if (T0 && Date.now() - T0 > BUDGET) { console.log('到时间，没做：', name); continue }
    const t = Date.now(); try { await job() } catch (e) { console.log(name, '失败', e.stack?.slice(0, 500)); save() } console.log(new Date().toTimeString().slice(0, 8), name, `${((Date.now() - t) / 1000).toFixed(1)} 秒，占台子共 ${((Date.now() - T0) / 1000).toFixed(0)} 秒`)
  }
}
summary(); process.exit(0)
