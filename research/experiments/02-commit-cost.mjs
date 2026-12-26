// 点下去那一下要付多少：C 先动起来再补内容、A 装动画、B 读写交错和缓存的位置
// 跑：node research/experiments/02-commit-cost.mjs [C C逐帧 A A堵 B B准]（不写就全跑；只重跑一部分时，别的部分的数留着）
// 加“试”＝不排队、不存；加“重算”＝不开浏览器量，拿上一次录下的原始数据重新算
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { lab, sleep, median } from '../../benchmarks/src/lab.mjs'
import { load, analyse } from '../../benchmarks/src/analyse.mjs'
import { BASE, record } from '../../benchmarks/src/trace.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(HERE, '../datasets/02-commit-cost.json'), RUNS = path.join(HERE, '../../benchmarks/runs')
const args = process.argv.slice(2), DRY = args.includes('试'), AGAIN = args.includes('重算'), want = args.filter(a => !['试', '重算'].includes(a))
const PARTS = {}, later = [] // 先把要占实验台的全量完，解析放到最后，免得占着轮次算账
const SHOT = [...BASE, 'disabled-by-default-devtools.screenshot'], REPS = DRY ? 2 : 5
const save = (part, rows) => { const old = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : []; if (!DRY) fs.writeFileSync(OUT, '[\n' + [...old.filter(r => r.part !== part), ...rows.map(r => ({ part, ...r }))].map(r => JSON.stringify(r)).join(',\n') + '\n]\n'); console.log('\n== ' + part); for (const r of rows) console.log(JSON.stringify(r)) }
const r2 = v => v == null || !isFinite(v) ? null : Math.round(v * 100) / 100, med = l => r2(median(l))
const stat = (l, k) => { const s = l.filter(x => x != null).sort((a, b) => a - b); return s.length ? { [k]: r2(median(s)), [k + '_min']: r2(s[0]), [k + '_max']: r2(s.at(-1)) } : { [k]: null } }
// 一批量完就关，让给下一组
async function bench(list) {
  if (AGAIN) return list.map(([n]) => { const name = (DRY ? '试' : '') + n, dir = path.join(RUNS, fs.readdirSync(RUNS).filter(d => d.endsWith('-' + name)).sort().at(-1)), r = { ...JSON.parse(fs.readFileSync(dir + '/result.json', 'utf8')), ...analyse(load(dir + '/trace.json.gz')) }; return { ...r, dir, of: n => r.段.filter(s => s.名 === n) } })
  const L = await lab({ alone: !DRY }), t = Date.now(), out = []; try { for (const [name, spec] of list) out.push(await (spec.shots ? film(L, DRY ? '试' + name : name, spec) : L.run(DRY ? '试' + name : name, { settle: 300, warm: DRY ? 1 : 6, reps: REPS, ...spec }))) } finally { await L.close() }
  console.log(list.map(l => l[0]).join('、'), '占了', ((Date.now() - t) / 1000).toFixed(1), '秒', ...out.flatMap(r => r.页面报错)); return out
}

// 要逐帧画面时自己录：Tracing.start 得从页面那条会话发，浏览器才给 Screenshot；lab.run 走的是浏览器会话，一张也没有
async function film(L, name, { html, each, reps = 3 }) {
  const page = await L.browser.newPage(), errors = []; page.on('pageerror', e => errors.push(String(e))); await page.setContent(html, { waitUntil: 'load' }); await sleep(300)
  const dir = path.join(RUNS, new Date(Date.now() + 288e5).toISOString().slice(0, 19).replace('T', '-').replace(/:/g, '') + '-' + name); fs.mkdirSync(dir, { recursive: true })
  const step = n => page.evaluate(n => { performance.mark('go:' + n) }, n)
  for (let i = DRY ? -1 : -6; i < 0; i++) await each(page, () => {}, i)
  await record({ target: () => page }, dir + '/trace.json.gz', async () => { await sleep(300); for (let i = 0; i < reps; i++) await each(page, step, i); await step('完'); await sleep(100) }, { categories: SHOT }); await page.close()
  const out = { 名: name, 页面报错: errors, ...analyse(load(dir + '/trace.json.gz')) }; fs.writeFileSync(dir + '/result.json', JSON.stringify(out)); return { ...out, dir, of: n => out.段.filter(s => s.名 === n) }
}

// 40 个点的弹簧（阻尼比 0.8），页面和核对用同一条
const W = 10, Z = .8, Q = Math.sqrt(1 - Z * Z), pts = Array.from({ length: 40 }, (_, i) => i === 39 ? 1 : +(1 - Math.exp(-Z * W * i / 39) * (Math.cos(W * Q * i / 39) + Z / Q * Math.sin(W * Q * i / 39))).toFixed(4))
const SPRING = `linear(${pts.join(',')})`, curve = u => { if (u <= 0) return 0; if (u >= 1) return 1; const x = u * 39, i = Math.floor(x); return pts[i] + (pts[i + 1] - pts[i]) * (x - i) }
const BUSY = `const busy = ms => { const t = performance.now(); while (performance.now() - t < ms); }, after = f => requestAnimationFrame(() => { const c = new MessageChannel(); c.port1.onmessage = f; c.port2.postMessage(0) });`

// 从原始事件里取：点击那个任务、它之后第一个带提交的任务，各花在哪
const KIND = {}; for (const [k, v] of Object.entries({ script: 'FunctionCall EvaluateScript EventDispatch TimerFire FireAnimationFrame RunMicrotasks v8.run v8.callFunction v8.compile HandlePostMessage', gc: 'MajorGC MinorGC V8.GCFinalizeMC V8.GCScavenger BlinkGC.AtomicPhase', style: 'UpdateLayoutTree RecalculateStyles', layout: 'Layout', hit: 'HitTest', prepaint: 'PrePaint', paint: 'Paint', layerize: 'Layerize UpdateLayerTree', commit: 'Commit' })) for (const n of v.split(' ')) KIND[n] = k
function dig(r) {
  const ev = load(r.dir + '/trace.json.gz'), marks = ev.filter(e => e.cat?.includes('user_timing') && 'IiR'.includes(e.ph)), go = marks.filter(e => e.name.startsWith('go:')), { pid, tid } = go[0], zero = go[0].ts
  const tasks = []; let cur
  for (const e of ev.filter(e => e.ph === 'X' && e.pid === pid && e.tid === tid).sort((a, b) => a.ts - b.ts || (b.dur ?? 0) - (a.dur ?? 0))) if (cur && e.ts < cur.end) cur.kids.push(e); else tasks.push(cur = { ts: e.ts, end: e.ts + (e.dur ?? 0), kids: [e] })
  // 一个任务里每一刻算在最里层认得出的那一类上，再按时间窗裁
  const cut = (task, a, z) => { const o = {}, st = []; let t = task.ts; const put = (k, x, y) => { const d = Math.min(y, z) - Math.max(x, a); if (d > 0) o[k] = (o[k] ?? 0) + d / 1000 }
    const adv = to => { while (st.length && st.at(-1).end <= to) { const n = st.pop(); put(n.k, t, n.end); t = Math.max(t, n.end) } if (st.length) put(st.at(-1).k, t, to); t = Math.max(t, to) }
    for (const e of task.kids) { adv(e.ts); const p = st.at(-1); st.push({ end: Math.min(e.ts + (e.dur ?? 0), p?.end ?? Infinity), k: KIND[e.name] ?? p?.k ?? 'other' }) } adv(1e18); return o }
  const add = l => { const o = {}; for (const m of l) for (const k in m) o[k] = (o[k] ?? 0) + m[k]; return o }, sum = o => Object.values(o).reduce((a, b) => a + b, 0)
  const failed = [...new Set(ev.filter(e => e.name === 'Animation' && e.args?.data?.compositeFailed != null).map(e => e.args.data.compositeFailed))]
  // click ＝ 事件处理函数里（含被它逼出来的样式和排版）；frame ＝ 处理函数结束到第一次提交结束之间主线程干的活（两截常在同一个任务里，所以按处理函数的终点切）
  const clicks = go.filter(m => !/热身|静|完/.test(m.name)).map(m => {
    const i = tasks.findIndex(t => t.end >= m.ts), c = tasks[i], h = c.kids.filter(e => e.name === 'FunctionCall' && e.ts <= m.ts && e.ts + e.dur >= m.ts).at(-1), he = h ? h.ts + h.dur : c.end, end = go[go.indexOf(m) + 1]?.ts ?? Infinity
    const j = tasks.findIndex((t, q) => q >= i && t.kids.some(e => e.name === 'Commit' && e.ts >= he)), ce = j < 0 ? he : Math.max(...tasks[j].kids.filter(e => e.name === 'Commit').map(e => e.ts + e.dur)), n = k => c.kids.filter(e => e.name === k && e.ts >= m.ts && e.ts < he).length
    const fs = add(tasks.slice(i, j + 1).map(t => cut(t, he, ce)))
    return { name: m.name.slice(3), ts: m.ts, end, click: (he - m.ts) / 1000, cs: cut(c, m.ts, he), layouts: n('Layout'), styles: n('UpdateLayoutTree'), frame: sum(fs), fs, committed: (ce - m.ts) / 1000, later: tasks.slice(j + 1).filter(t => t.ts < end).map(t => (t.end - t.ts) / 1000) }
  })
  return { ev, zero, marks, clicks, failed, shots: ev.filter(e => e.name === 'Screenshot').map(e => ({ ts: e.ts, data: e.args.snapshot })) }
}
// 每张画面里洋红色那一块的左右上下（换成页面像素），在另一个不计时的浏览器页里解码
async function boxes(shots) {
  const L = await lab({ alone: false }); try { const page = await L.browser.newPage(); await page.setContent('<canvas>'); const out = []
    for (let i = 0; i < shots.length; i += 40) out.push(...await page.evaluate(async l => { const o = []; for (const b of l) { const im = await createImageBitmap(await (await fetch('data:image/jpeg;base64,' + b)).blob()), c = new OffscreenCanvas(im.width, im.height), g = c.getContext('2d'); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, im.width, im.height).data; let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1
      for (let y = 0; y < im.height; y++) for (let x = 0; x < im.width; x++) { const k = (y * im.width + x) * 4; if (d[k] > 140 && d[k] - d[k + 1] > 90 && d[k] - d[k + 2] > 50) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y } } const s = 1280 / im.width; o.push(x1 < 0 ? { w: null } : { x: x0 * s, w: (x1 - x0 + 1) * s, y: y0 * s, h: (y1 - y0 + 1) * s }) } return o }, shots.slice(i, i + 40).map(s => s.data)))
    return out } finally { await L.close() }
}

// ── C：点一张已是图层的卡片，放大成整页；2500 个元素的内容什么时候补 ──
const DUR = 300, C = { all: '一次全做完再动', slice: '先动，再分 10 片补', lump: '先动，再一整块补', lump60: '先动，再一整块补，外加 60 ms 脚本', bare: '只动，不补（底线）', lead: '只动，起步先走一格', js: '对照：脚本逐帧驱动，一整块补' }
const pageC = `<!doctype html><style>body{margin:0;background:#fff;font:14px/1.5 system-ui;overflow:hidden}.g{position:absolute;width:260px;height:180px;border-radius:16px;background:#dfe5ec}
#card{position:absolute;left:80px;top:420px;width:260px;height:180px;border-radius:12px;background:#e6005c;will-change:transform;z-index:2;transform-origin:0 0}
#page{position:absolute;left:60px;top:40px;width:1160px;height:720px;overflow:hidden;opacity:0;z-index:5;will-change:opacity;box-sizing:border-box;padding:40px}.s{display:none}.s.on{display:block}
.r{position:relative;padding:8px 8px 8px 70px;margin-bottom:8px;border-radius:10px;background:#fff;box-shadow:0 1px 4px #0003}.r i{position:absolute;left:8px;top:8px;width:48px;height:48px;border-radius:12px;background:#9fb3c8}.r b{display:block}.r em{margin-left:8px;color:#567}</style>
${[80, 360, 640, 920].flatMap(x => [220, 420, 620].map(y => x === 80 && y === 420 ? '' : `<div class=g style="left:${x}px;top:${y}px"></div>`)).join('')}<div id=card></div>
<div id=page>${Array.from({ length: 10 }, (_, s) => `<div class=s>${Array.from({ length: 50 }, (_, i) => `<div class=r><i></i><b>第 ${s * 50 + i} 条标题</b><span>一段说明文字，长短不一${'，再多写几个字'.repeat(i % 7 + 1)}。</span><em>标签 ${i}</em></div>`).join('')}</div>`).join('')}</div>
<script>${BUSY}
const S = [...document.querySelectorAll('.s')], card = document.getElementById('card'), page = document.getElementById('page'); let mode, label = '', dead = 0
const P = ${JSON.stringify(pts)}, cv = u => { if (u >= 1) return 1; const x = u * 39, i = Math.floor(x); return P[i] + (P[i + 1] - P[i]) * (x - i) }
const grow = () => card.animate([{ transform: 'translate(0px,0px) scale(1)' }, { transform: 'translate(-20px,-380px) scale(' + 1160 / 260 + ',4)' }], { duration: ${DUR}, easing: '${SPRING}', fill: 'forwards' })
const fade = () => page.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, fill: 'forwards' }), show = () => { for (const s of S) s.classList.add('on'); page.offsetHeight }
function arm(m, l) { mode = m; label = l; dead++; document.getAnimations().forEach(a => a.cancel()); card.style.transform = ''; for (const s of S) s.classList.remove('on') }
addEventListener('click', function go() { performance.mark('go:' + label); const me = dead
  if (mode === 'all') { show(); grow(); fade(); return }
  if (mode === 'js') { let t0; requestAnimationFrame(function f(t) { if (me !== dead) return; t0 ??= t; const p = cv((t - t0) / ${DUR}); card.style.transform = 'translate(' + -20 * p + 'px,' + -380 * p + 'px) scale(' + (1 + p * 900 / 260) + ',' + (1 + 3 * p) + ')'; if (t - t0 < ${DUR}) requestAnimationFrame(f) }) } else { const a = grow(); if (mode === 'lead') a.currentTime = 1000 / 60 }
  if (mode === 'slice') { let i = 0; requestAnimationFrame(() => requestAnimationFrame(function f() { if (me !== dead) return; S[i++].classList.add('on'); if (i < S.length) requestAnimationFrame(f); else fade() })) }
  else if (mode !== 'bare' && mode !== 'lead') after(() => { performance.mark('补'); if (mode === 'lump60') busy(60); show(); fade(); performance.mark('补完') }) })</script>`
const eachC = (modes, wait) => async (page, step, i) => { for (const m of modes) { await page.evaluate((m, l) => arm(m, l), m, (i < 0 ? '热身 ' : '') + m); await sleep(50); await page.mouse.click(200, 500); await sleep(i < 0 ? 110 : wait); await step('静') } }
PARTS['C'] = async () => {
  const modes = ['all', 'slice', 'lump', 'lump60'], [r] = await bench([['02C', { html: pageC, each: eachC(modes, DUR + 40) }]])
  later.push(() => { const d = dig(r); save('C', modes.map(m => { const c = d.clicks.filter(c => c.name === m), s = r.of(m); return { how: C[m], ...stat(c.map(x => x.click), 'click_task_ms'), ...stat(c.map(x => x.frame), 'frame_task_ms'), ...stat(c.map(x => x.committed), 'to_commit_ms'), ...stat(s.map(x => x.到第一帧), 'first_frame_ms'), ...stat(c.map(x => Math.max(0, ...x.later)), 'longest_later_task_ms'), later_tasks_over_8ms: median(c.map(x => x.later.filter(v => v > 8).length)), frames: s.reduce((a, x) => a + x.帧.共, 0), frames_ok: s.reduce((a, x) => a + x.帧.好, 0), frames_compositor_only: s.reduce((a, x) => a + x.帧.缺主线程, 0), frames_dropped: s.reduce((a, x) => a + x.帧.丢, 0), dropped_why: JSON.stringify(s.reduce((o, x) => { for (const [k, v] of Object.entries(x.帧.谁)) o[k] = (o[k] ?? 0) + v; return o }, {})), neighbours: r.同时还有几个在量 ?? 0 } })) })
}
PARTS['C逐帧'] = async () => {
  const modes = ['all', 'slice', 'lump', 'lump60', 'bare', 'lead', 'js'], [r] = await bench([['02C逐帧', { html: pageC, shots: true, reps: DRY ? 1 : 3, each: eachC(modes, 240) }]])
  later.push(async () => { const d = dig(r), bx = await boxes(d.shots), all = d.shots.map((s, i) => ({ ts: s.ts, ...bx[i] })).filter(s => s.w)
  save('C-frames', modes.map(m => { const l = d.clicks.filter(c => c.name === m).map(c => { const s = all.filter(s => s.ts >= c.ts && s.ts < c.end), a = s.findIndex(x => x.w > 268); if (a < 0) return null
      const mv = s.slice(a).filter(x => x.ts - s[a].ts < DUR * 600).map(x => ({ ms: (x.ts - s[a].ts) / 1000, p: (x.w - 260) / 900 })) // 前 60% 的时间里走完几乎全程，只看这一段
      const inv = p => { let u = 0; while (u < 1 && curve(u) < p) u += .001; return u * DUR }, lag = mv.filter(x => x.p < .95).map(x => x.ms - inv(x.p)), ch = mv.filter((x, i) => !i || Math.abs(x.p - mv[i - 1].p) > .002), run = ch.slice(0, ch.findIndex(x => x.p > .95) + 1)
      return { first: (s[a].ts - c.ts) / 1000, n: run.length, gap: Math.max(...run.slice(1).map((x, i) => x.ms - run[i].ms)), jitter: Math.max(...lag) - Math.min(...lag), trail: ch.map(x => Math.round(x.p * 100)).join(' ') } }).filter(Boolean)
    return { how: C[m], reps: l.length, ...stat(r.of(m).map(x => x.到第一帧), 'first_frame_ms'), ...stat(l.map(x => x.first), 'first_changed_picture_ms'), distinct_positions: median(l.map(x => x.n)), ...stat(l.map(x => x.gap), 'longest_still_ms'), ...stat(l.map(x => x.jitter), 'off_curve_ms'), progress_pct_each_frame: l[0]?.trail } })) })
}

// ── A：N 个已是图层的元素，点击时各开始一条动画，四种装法 ──
const HOW = { 1: '现造', 2: '造好暂停，点了 play', 3: '造好，点了换关键帧再 play', 4: '一条不造，只改父层 transform', 5: '对照：动 margin-left（主线程动画）' }
const pageA = (n, ms) => `<!doctype html><style>body{margin:0;background:#f4f4f4;font:14px/1.4 system-ui;overflow:hidden}#p{position:absolute;inset:0;will-change:transform}
.c{position:absolute;width:200px;height:200px;border-radius:16px;background:#dde3ea;will-change:transform;padding:12px;box-sizing:border-box}.c:first-child{background:#e6005c;color:#e6005c;z-index:9}</style>
<div id=p>${Array.from({ length: n }, (_, i) => `<div class=c style="left:${(i % 12) * 70}px;top:${Math.floor(i / 12) * 52}px"><b>卡片 ${i}</b><br>一段说明文字，两三行，和真的卡片差不多长。</div>`).join('')}</div>
<script>${BUSY}
const cs = [...document.querySelectorAll('.c')], p = document.getElementById('p'), E = '${SPRING}', opt = { duration: ${ms}, easing: E }; let mode, pre = [], label = '', block = 0
const kf = i => [{ transform: 'translate(0px,0px) scale(1)', opacity: 1 }, { transform: 'translate(' + ((i * 37) % 300 + 240) + 'px,' + ((i * 53) % 150 + 60) + 'px) scale(1.2)', opacity: .9 }]
function arm(m, l, b) { mode = m; label = l; block = b; document.getAnimations().forEach(a => a.cancel()); pre = []; p.style.transition = 'none'; p.style.transform = 'none'; p.offsetWidth; if (m === 4) p.style.transition = 'transform ${ms}ms ' + E; if (m === 2 || m === 3) { const t = performance.now(); pre = cs.map((c, i) => { const a = c.animate(kf(i), opt); a.pause(); return a }); performance.measure('造', { start: t }) } }
addEventListener('click', function go() { performance.mark('go:' + label)
  if (mode === 1) for (let i = 0; i < cs.length; i++) cs[i].animate(kf(i), opt)
  else if (mode === 2) for (const a of pre) a.play()
  else if (mode === 3) for (let i = 0; i < pre.length; i++) { pre[i].effect.setKeyframes(kf(i + 1)); pre[i].play() }
  else if (mode === 4) p.style.transform = 'translate(240px,120px)'
  else for (const c of cs) c.animate([{ marginLeft: '0px' }, { marginLeft: '300px' }], opt)
  const stop = () => { performance.mark('堵'); busy(200); performance.mark('堵完') }
  if (block === 1) after(stop); if (block === 2) stop() })</script>`
PARTS['A'] = async () => {
  const rows = []
  for (const ns of DRY ? [[10]] : [[1, 10], [40, 120]]) { const got = await bench(ns.map(n => ['02A-' + n, { html: pageA(n, 150), each: async (page, step, i) => { for (const m of [1, 2, 3, 4]) { await page.evaluate((m, l) => arm(m, l, 0), m, (i < 0 ? '热身 ' : '') + m); await sleep(i < 0 ? 30 : 40); await page.mouse.click(1200, 760); await sleep(i < 0 ? 60 : 140); await step('静') } } }]))
    later.push(() => { for (const [q, r] of got.entries()) { const n = ns[q], d = dig(r)
    for (const m of [1, 2, 3, 4]) { const c = d.clicks.filter(c => c.name === '' + m), s = r.of('' + m), both = (k, w = ['cs', 'fs']) => med(c.map(x => w.reduce((a, q) => a + (x[q][k] ?? 0), 0)))
      rows.push({ n, how: HOW[m], ...stat(c.map(x => x.click), 'click_task_ms'), ...stat(c.map(x => x.frame), 'frame_task_ms'), ...stat(c.map(x => x.click + x.frame), 'main_total_ms'), script_ms: both('script'), style_ms: both('style'), prepaint_ms: both('prepaint'), layerize_paint_ms: r2(both('paint') + both('layerize')), commit_ms: both('commit'), other_ms: both('other'), ...(m === 2 && { prebuild_ms: med(r.量.filter(x => x[0] === '造').map(x => x[2])) }), ...stat(s.map(x => x.到第一帧), 'first_frame_ms'), compositor_ms: med(s.map(x => x.合成线程)), compositor_per_frame_ms: med(s.map(x => x.合成线程 / (x.帧.共 || 1))), frames: s.reduce((a, x) => a + x.帧.共, 0), frames_dropped: s.reduce((a, x) => a + x.帧.丢, 0) }) }
    } save('A', rows) }) }
}
PARTS['A堵'] = async () => { // 第一次提交之后立刻堵 200 毫秒：逐帧看洋红卡片还走不走
  const rows = [], cond = [[1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [1, 2]], ns = [40]
  const rs = []; for (const n of ns) rs.push(...await bench([['02A堵-' + n, { html: pageA(n, 500), shots: true, reps: DRY ? 1 : 2, each: async (page, step, i) => { for (const [m, b] of cond) { await page.evaluate((m, l, b) => arm(m, l, b), m, (i < 0 ? '热身 ' : '') + m + '-' + b, i < 0 ? 0 : b); await sleep(i < 0 ? 30 : 50); await page.mouse.click(1200, 760); await sleep(i < 0 ? 70 : 270); await step('静') } } }]]))
  later.push(async () => { for (const [i, r] of rs.entries()) { const d = dig(r), bx = await boxes(d.shots), at = d.marks.filter(m => m.name === '堵'), to = d.marks.filter(m => m.name === '堵完')
    for (const [m, b] of cond) { const l = d.clicks.filter(c => c.name === m + '-' + b).map(c => { const a = at.find(x => x.ts >= c.ts).ts, z = to.find(x => x.ts >= c.ts).ts, f = r.帧.filter(f => f.t * 1000 + d.zero >= a && f.t * 1000 + d.zero < z - 17000), inn = d.shots.map((s, i) => ({ ts: s.ts, ...bx[i] })).filter(s => s.w && s.ts >= a + 17000 && s.ts < z), xs = inn.map(s => s.x)
      return { ms: (z - a) / 1000, ticks: f.length, shown: f.filter(x => x.出屏 != null).length, lost: f.filter(x => x.状态 === '丢').length, pos: new Set(xs.map(x => x.toFixed(0))).size, span: xs.length ? Math.max(...xs) - Math.min(...xs) : 0 } })
      rows.push({ n: ns[i], how: HOW[m], block: b === 1 ? '第一次提交之后堵' : '点击任务里就堵', blocked_ms: med(l.map(x => x.ms)), ticks_in_block: median(l.map(x => x.ticks)), presented_in_block: median(l.map(x => x.shown)), dropped_in_block: median(l.map(x => x.lost)), distinct_positions: median(l.map(x => x.pos)), moved_css_px: med(l.map(x => x.span)), ...stat(r.of(m + '-' + b).map(x => x.到第一帧), 'first_frame_ms') }) } }
  save('A-block', rows) })
}

// ── B：1500 个元素，35 个要量位置并各改一次样式 ──
const pageB = `<!doctype html><style>body{margin:0;font:14px/1.5 system-ui}main{width:80%;margin:0 auto}.row{padding:8px 0;border-bottom:1px solid #ddd}.th{display:block;width:120px;height:60px;border-radius:8px;background:#cfd8e3}h4{margin:4px 0}p{margin:0}</style>
<main id=m><div id=top>开头</div>${Array.from({ length: 300 }, (_, i) => `<section class=row><i class=th></i><h4>第 ${i} 条</h4><p>一段会随着宽度换行的说明文字，长短不一${'，再多写几个字'.repeat(i % 9 + 4)}。</p><span>标签</span></section>`).join('')}</main>
<script>${BUSY}
const T = [...document.querySelectorAll('.th')].filter((_, i) => i % 8 === 0).slice(0, 35), m = document.getElementById('m'); let label = '', mode, kind, C = []
const w = (t, r) => { if (kind === 'H') t.style.height = r.height + 1 + 'px'; else t.style.transform = 'translate(' + (100 - r.left) + 'px,' + (100 - r.top) + 'px)' }
function arm(a, k, l) { mode = a; kind = k; label = l; for (const t of T) { t.style.height = ''; t.style.transform = '' } m.style.paddingTop = ''; C = T.map(t => t.getBoundingClientRect()); C.y = scrollY }
addEventListener('click', function go() { performance.mark('go:' + label)
  if (mode === 1) for (const t of T) w(t, t.getBoundingClientRect())
  else if (mode === 3) { const d = scrollY - C.y; T.forEach((t, i) => w(t, { left: C[i].left, top: C[i].top - d, height: C[i].height })) }
  else { if (mode === 4) m.style.paddingTop = '1px'; const r = T.map(t => t.getBoundingClientRect()); T.forEach((t, i) => w(t, r[i])) } })</script>`
PARTS['B'] = async () => {
  const how = { 1: '①读一个写一个', 2: '②先全读，再全写', 3: '③不读，用存好的', 4: '②坏法：先写了一笔，再全读全写' }, cond = [1, 2, 3, 4].flatMap(a => ['H', 'T'].map(k => [a, k]))
  const [r] = await bench([['02B', { html: pageB, each: async (page, step, i) => { for (const [a, k] of cond) { await page.evaluate((a, k, l) => arm(a, k, l), a, k, (i < 0 ? '热身 ' : '') + a + k); await sleep(i < 0 ? 30 : 50); await page.mouse.click(1200, 700); await sleep(i < 0 ? 50 : 100); await step('静') } } }]])
  later.push(() => { const d = dig(r); save('B', cond.map(([a, k]) => { const c = d.clicks.filter(c => c.name === a + k), s = r.of(a + k); return { how: how[a], write: k === 'H' ? '改高度' : '改 transform', ...stat(c.map(x => x.click), 'click_task_ms'), forced_layouts: median(c.map(x => x.layouts)), forced_styles: median(c.map(x => x.styles)), click_script_ms: med(c.map(x => x.cs.script ?? 0)), click_style_ms: med(c.map(x => x.cs.style ?? 0)), click_layout_ms: med(c.map(x => x.cs.layout ?? 0)), ...stat(c.map(x => x.frame), 'frame_task_ms'), ...stat(c.map(x => x.click + x.frame), 'main_total_ms'), ...stat(s.map(x => x.到第一帧), 'first_frame_ms') } })) })
}

// ── B 准：存好的位置（滚动过就减滚动差）在哪些变化之后还对，哪些信号能发现变了。不量时间，不排队 ──
const pageV = `<!doctype html><style>body{margin:0;font:14px/1.5 system-ui}main{width:80%;margin:0 auto}.row{padding:8px 0;border-bottom:1px solid #ddd}.th{display:block;width:120px;height:60px;background:#cfd8e3}h4{margin:4px 0}p{margin:0}
#box{height:300px;overflow:auto;border:1px solid #aaa}#st{position:sticky;top:0;height:40px;width:200px;background:#fe9}#ab{position:absolute;left:20px;top:600px;width:60px;height:60px;background:#9cf}</style>
<div id=st>吸顶条</div><div id=ab></div><main id=m><div id=top style="height:80px">开头</div>${Array.from({ length: 60 }, (_, i) => `<section class=row id=r${i}><i class=th></i><h4>第 ${i} 条</h4><p>一段会随着宽度换行的说明文字，长短不一${'，再多写几个字'.repeat(i % 9 + 14)}。</p></section>`).join('')}<div id=box><div id=in>${Array.from({ length: 20 }, (_, i) => `<div class=row><i class=th></i>框里第 ${i} 条</div>`).join('')}</div></div><div id=foot style="height:80px">结尾</div></main>
<script>
const $ = s => document.querySelector(s), tick = () => new Promise(f => requestAnimationFrame(() => setTimeout(f, 40))), fired = new Set()
const T = { 列表里的图: [...document.querySelectorAll('section .th')].filter((_, i) => i % 3 === 0), 滚动框里的图: [...document.querySelectorAll('#box .th')], 吸顶条: [$('#st')], 绝对定位块: [$('#ab')] }
const at = () => { const o = {}; for (const k in T) o[k] = T[k].map(t => t.getBoundingClientRect()); o.y = scrollY; o.x = scrollX; return o }
let C, ro, io = []
function watch() { ro?.disconnect(); io.forEach(o => o.disconnect()); C = at(); let quiet = true
  ro = new ResizeObserver(es => { if (!quiet) for (const e of es) fired.add('RO:' + (e.target === document.body ? '整页' : e.target.id === 'box' ? '滚动框' : '目标')) }); ro.observe(document.body); ro.observe($('#box')); for (const k in T) for (const t of T[k]) ro.observe(t)
  io = Object.values(T).flat().map(t => { const r = t.getBoundingClientRect(), g = [r.top, innerWidth - r.right, innerHeight - r.bottom, r.left].map(v => -Math.floor(v) + 'px').join(' '); let n = 0; const o = new IntersectionObserver(() => { if (n++) fired.add('IO') }, { root: document, rootMargin: g, threshold: [0, .5, .98, 1] }); o.observe(t); return o })
  return tick().then(tick).then(() => { quiet = false; fired.clear() }) }
document.addEventListener('scroll', e => fired.add('scroll:' + (e.target === document ? '整页' : '滚动框')), { capture: true, passive: true }); addEventListener('resize', () => fired.add('resize'))
const err = () => { const n = at(), dy = n.y - C.y, dx = n.x - C.x, o = {}; for (const k in T) o[k] = Math.round(Math.max(...T[k].map((_, i) => { const a = C[k][i], b = n[k][i]; return Math.max(Math.abs(b.left - (a.left - dx)), Math.abs(b.top - (a.top - dy)), Math.abs(b.width - a.width), Math.abs(b.height - a.height)) })) * 10) / 10; return o }
const DO = { 什么都不变: [() => {}, () => {}], 整页滚动: [() => scrollTo(0, 700), () => scrollTo(0, 0)], 滚动框滚动: [() => $('#box').scrollTop = 200, () => $('#box').scrollTop = 0], 上面内容变高: [() => $('#top').style.height = '200px', () => $('#top').style.height = '80px'],
  上面变高下面变矮总高不变: [() => { $('#top').style.height = '110px'; $('#foot').style.height = '50px' }, () => { $('#top').style.height = '80px'; $('#foot').style.height = '80px' }], 框里插一行框高不变: [() => { const d = document.createElement('div'); d.id = 'new'; d.textContent = '新的一行'; $('#in').prepend(d) }, () => $('#new').remove()],
  两条换位: [() => $('#r0').before($('#r3')), () => $('#r2').after($('#r3'))], 祖先加了位移: [() => $('#m').style.transform = 'translateY(50px)', () => $('#m').style.transform = ''], 自己改了定位: [() => $('#ab').style.top = '640px', () => $('#ab').style.top = '600px'], 目标自己变大: [() => T.列表里的图[2].style.height = '90px', () => T.列表里的图[2].style.height = ''] }
const go = async k => { await watch(); DO[k][0](); const now = err(); const soon = [...fired]; await tick(); await tick(); const r = { change: k, err_px: now, same_task_signals: soon, signals: [...fired] }; DO[k][1](); await tick(); return r }
</script>`
PARTS['B准'] = async () => {
  const L = await lab({ alone: false }), rows = []; try { const page = await L.browser.newPage(), bad = []; page.on('pageerror', e => bad.push(String(e))); await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 2 }); await page.setContent(pageV); await sleep(300)
    for (const k of await page.evaluate(() => Object.keys(DO))) rows.push(await page.evaluate(k => go(k), k))
    await page.evaluate(() => watch()); await page.setViewport({ width: 1000, height: 800, deviceScaleFactor: 2 }); await sleep(200); rows.push(await page.evaluate(() => ({ change: '窗口 1280 变 1000', err_px: err(), same_task_signals: [], signals: [...fired] }))); if (bad.length) console.log(bad)
  } finally { await L.close() }
  save('B-cache', rows.map(r => { const e = r.err_px, main = Math.max(...Object.values(e)), s = r.signals, seen = s.some(x => !/^IO/.test(x)); return { change: r.change, max_err_px: main, err_list_px: e.列表里的图, err_scrollbox_px: e.滚动框里的图, err_sticky_px: e.吸顶条, err_absolute_px: e.绝对定位块, signals: s.filter(x => x !== 'IO').join(' ') || '没有', caught_by_ro_scroll_resize: seen, caught_by_intersection_observer: s.includes('IO'), known_in_same_task: r.same_task_signals.length > 0, verdict: main < 1 ? '减滚动差后仍准' : seen ? '变了，能发现' : '变了，漏掉' } }))
}

for (const k of want.length ? want : ['A', 'C', 'C逐帧', 'A堵', 'B', 'B准']) await PARTS[k]()
for (const f of later) await f()
