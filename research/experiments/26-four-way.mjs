// 26 四方对比：同一个页面、同一次点击，原生、平常的 React、React 加 Motion、React 加我们，各花多少，花在哪
// 用法：node 26-four-way.mjs <node_modules> <场景,…>      场景：fly hot turn enter move cold film feel block
//       node 26-four-way.mjs <node_modules> look <场景>    不计时，只截图、查报错
// <node_modules> 里要有 react、react-dom、motion、esbuild。每跑一个场景，换掉 datasets/26-four-way.json 里同一场景、同一家、同样个数的行
import fs from 'node:fs'; import http from 'node:http'; import os from 'node:os'; import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { lab, median, sleep } from '../../benchmarks/src/lab.mjs'
import { BASE, record } from '../../benchmarks/src/trace.mjs'
import { load } from '../../benchmarks/src/analyse.mjs'

const here = path.dirname(fileURLToPath(import.meta.url)), [, , NM, list = '', arg] = process.argv, OUT = path.join(here, '../datasets/26-four-way.json')
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), '26-')), { build } = await import(pathToFileURL(path.join(NM, 'esbuild/lib/main.js')))
// 在临时目录里链接过去再打包：上级目录里要是有别人的 .pnp.cjs，esbuild 会照它的清单拦住 react。打完先拆链接，免得清理时碰到真的目录
const links = [[path.join(here, '..'), path.join(tmp, 'research')], [path.join(here, '../../src'), path.join(tmp, 'src')], [path.resolve(NM), path.join(tmp, 'node_modules')]]; for (const [to, at] of links) fs.symlinkSync(to, at)
await build({ entryPoints: [path.join(tmp, 'research/experiments/26-four-way/app.jsx')], absWorkingDir: tmp, preserveSymlinks: true, bundle: true, minify: true, format: 'esm', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, outfile: path.join(tmp, 'app.js'), logLevel: 'error' }).finally(() => { for (const [, at] of links) fs.unlinkSync(at) })
const html = `<!doctype html><meta charset="utf-8"><style>${fs.readFileSync(path.join(here, '26-four-way/style.css'))}</style><div id="root"></div><script type="module" src="/app.js"></script>`
const srv = http.createServer((q, s) => { const js = q.url === '/app.js'; s.setHeader('content-type', js ? 'text/javascript' : 'text/html'); s.end(js ? fs.readFileSync(path.join(tmp, 'app.js')) : html) }).listen(0, '127.0.0.1')
await new Promise(r => srv.once('listening', r)); const url = `http://127.0.0.1:${srv.address().port}/`
const SLOW = +process.env.SLOW || 1, pace = async (page, rate) => { page.pace ??= await page.createCDPSession(); await page.pace.send('Emulation.setCPUThrottlingRate', { rate }) } // SLOW=4：标称放慢 4 倍；在这一页上实测排版慢 3 倍，脚本 1.2 到 3 倍
const setup = (scene, who, n) => async page => { await page.waitForFunction('window.ready'); if (SLOW > 1) await pace(page, SLOW); await page.evaluate((s, w, n) => window.start(s, w, n), scene, who, n); await sleep(500) }
const click = async page => { if (SLOW > 1) await pace(page, SLOW); await page.mouse.click(100, 60) } // 每次点之前再设一遍，免得半路被清掉
const reset = page => page.evaluate(() => window.api.reset())

const FOUR = ['native', 'react', 'motion', 'ours']
const PLAN = {
  fly: { who: [...FOUR, 'ours-slice'], more: ['ours-slice2', 'ours-tr', 'native-own', 'react-own', 'react-tr', 'react-tr-own'], n: [500, 3000], seg: ['点'], each: async (page, step) => { await click(page); await sleep(1000); await step('静'); await reset(page); await sleep(800) } },
  hot: { who: ['native', 'react', 'react-lean', 'motion', 'ours'], n: [0, 5000], seg: ['稳'], each: async (page, step) => { await step('稳'); await sleep(1000); await step('歇'); await sleep(60) } },
  turn: { who: ['native', 'react', 'motion', 'motion-lean', 'ours'], more: ['ours-loop'], n: [1000], seg: Array.from({ length: 8 }, (_, i) => '改' + i), each: async (page, step) => { await click(page); await sleep(1750); await step('静') } },
  enter: { who: FOUR, more: ['ours-loop'], n: [1000], seg: ['点'], each: async (page, step) => { await click(page); await sleep(1000); await step('静'); await reset(page); await sleep(300) } },
  clash: { who: ['control', 'react', 'motion', 'ours-tr', 'ours-fit'], n: [100, 300, 500] },
  move: { who: FOUR, n: [300], seg: ['点'], each: async (page, step) => { await click(page); await sleep(1000); await step('静'); await sleep(100) } },
}
const sum = (o, ks) => ks.reduce((a, k) => a + (o[k] ?? 0), 0), r2 = x => x == null ? null : +x.toFixed(2)
// 一段或几段（打断有 8 段）合成一行
function reduce(r, segs, want = 5) {
  // 页面自己打的记号不带“热身”，开录以后的那一遍热身排在最前面，去掉
  const reps = segs.map(s => r.of(s).slice(-want)), N = Math.min(...reps.map(l => l.length)), per = Array.from({ length: N }, (_, i) => reps.map(l => l[i]))
  const pick = f => per.map(l => l.reduce((a, s) => a + f(s), 0)), most = f => per.map(l => Math.max(...l.map(f))), cls = ks => pick(s => sum(s.分类, ks))
  const V = { main_ms: pick(s => s.主线程), longest_task_ms: most(s => s.最长[0]?.长 ?? s.最长[0]?.ms ?? s.最长[0]?.毫秒 ?? 0), first_frame_ms: per.map(l => l[0].到第一帧), script_ms: cls(['脚本']), style_ms: cls(['样式']), layout_ms: cls(['排版']), paint_ms: cls(['预绘', '绘制', '分层', '提交']), gc_ms: cls(['回收']), other_ms: cls(['其他', '命中']), frames: pick(s => s.帧.共), dropped: pick(s => s.帧.丢) }
  return { reps: N, ...Object.fromEntries(Object.entries(V).map(([k, l]) => [k, r2(median(l))])), main_min_ms: r2(Math.min(...V.main_ms)), main_max_ms: r2(Math.max(...V.main_ms)), longest_max_ms: r2(Math.max(...V.longest_task_ms)) }
}
const heap = async page => { const c = await page.createCDPSession(); await c.send('HeapProfiler.collectGarbage'); await c.send('HeapProfiler.collectGarbage'); const { usedSize } = await c.send('Runtime.getHeapUsage'), d = await c.send('Memory.getDOMCounters'); await c.detach(); return { heap_mb: r2(usedSize / 1048576), nodes: d.nodes, listeners: d.jsEventListeners } }
const key = r => [r.scene, r.who, r.n].join(), save = rows => { const old = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT)) : [], had = new Set(rows.map(key)); fs.writeFileSync(OUT, '[\n' + [...old.filter(r => !had.has(key(r))), ...rows].map(r => JSON.stringify(r)).join(',\n') + '\n]\n') }
const say = r => console.log(Object.entries(r).map(([k, v]) => k === 'scene' ? v : ['who', 'n'].includes(k) ? v : `${k.replace('_ms', '')} ${v}`).join('  '))

// 录画面，逐张找位置：动的那个是洋红的，封面是绿的。封面只数左边四成：圆盘从中间飞向右下，碰不到那里，不然谁的圆盘让开得快，谁就显得齐得早
async function film(L, page, run) {
  const file = path.join(tmp, `film-${Date.now()}.json.gz`); await record({ target: () => page }, file, run, { categories: [...BASE, 'disabled-by-default-devtools.screenshot'] })
  const ev = load(file), shots = ev.filter(e => e.name === 'Screenshot').sort((a, b) => a.ts - b.ts), marks = n => ev.filter(e => e.name === 'go:' + n && 'IiR'.includes(e.ph)).map(e => e.ts); fs.rmSync(file); if (SLOW > 1) await pace(page, 1)
  const seen = await page.evaluate(async l => { const out = [], c = new OffscreenCanvas(1, 1), g = c.getContext('2d', { willReadFrequently: true }); for (const d of l) { const b = await createImageBitmap(await (await fetch('data:image/jpeg;base64,' + d)).blob()); if (c.width !== b.width) { c.width = b.width; c.height = b.height } g.drawImage(b, 0, 0); const p = g.getImageData(0, 0, b.width, b.height).data; let x = 0, y = 0, m = 0, green = 0; for (let i = 0; i < p.length; i += 4) { if (p[i] > 180 && p[i + 1] < 90 && p[i + 2] > 180) { m++; x += (i >> 2) % b.width; y += (i >> 2) / b.width | 0 } else if (p[i] < 110 && p[i + 1] > 150 && p[i + 2] < 110 && (i >> 2) % b.width < b.width * .39) green++ } out.push({ x: x / m * 1280 / b.width, y: y / m * 1280 / b.width, m, green }) } return out }, shots.map(s => s.args.snapshot))
  return { marks, shots: shots.map((s, i) => ({ ts: s.ts, ...seen[i] })) }
}
const far = (p, q) => Math.hypot(p.x - q.x, p.y - q.y), mid = (l, ks) => ({ reps: l.length, ...Object.fromEntries(ks.map(k => [k, r2(median(l.map(t => t[k])))])) })
// 边飞边建：第一次看得见动，动起来以后最长停多久，第一屏几时齐
async function flight(L, who, n) {
  const page = await L.browser.newPage(); await page.goto(url); await setup('fly', who, n)(page); const once = async () => { await click(page); await sleep(1000); await reset(page); await sleep(800) }; for (let i = 0; i < 4; i++) await once()
  const { marks, shots } = await film(L, page, async () => { await sleep(200); for (let i = 0; i < 4; i++) await once() }); await page.close()
  return mid(marks('点').map(t0 => {
    const l = shots.map(s => ({ ...s, t: (s.ts - t0) / 1000 })), before = l.filter(s => s.t < 0).at(-1), a = l.filter(s => s.t >= 0 && s.t < 990), end = a.at(-1), i = a.findIndex(s => far(s, before) > 3); if (!before || i < 0) return null
    let gap = 0, last = a[i]; for (const s of a.slice(i + 1)) { if (far(last, end) < 6) break; if (far(s, last) > .4) { gap = Math.max(gap, s.t - last.t); last = s } }
    return { first_move_ms: a[i].t, first_jump_px: far(a[i], before), longest_stop_ms: gap, first_screen_ms: a.find(s => s.green >= end.green * .95)?.t }
  }).filter(Boolean), ['first_move_ms', 'first_jump_px', 'longest_stop_ms', 'first_screen_ms'])
}
// 只要一次掉头，不要连环：把每 120 毫秒那个定时器扣下，留给我们自己放
const HOLD = () => { const st = window.wait = window.setTimeout.bind(window); window.setTimeout = (f, ms, ...a) => ms === 120 ? (window.next = f, 0) : st(f, ms, ...a) }
// 手感：飞 600 像素，150 毫秒时掉头。每帧读一次它在哪，比掉头前后的速度
async function feel(L, who) {
  const page = await L.browser.newPage(); await page.goto(url); await setup('turn', who, 1)(page); await page.evaluate(HOLD); for (let i = 0; i < 2; i++) { await click(page); await sleep(700); await page.evaluate(() => window.next()); await sleep(900) }
  const takes = []; for (let i = 0; i < 5; i++) { takes.push(await page.evaluate(async () => { const m = document.querySelector('.m'), raf = () => new Promise(r => requestAnimationFrame(r)), x0 = m.getBoundingClientRect().x, l = []; document.querySelector('#go').click(); const t0 = performance.now(); let turn = 0; while (performance.now() - t0 < 420) { const t = await raf(); l.push([t, m.getBoundingClientRect().x - x0]); if (!turn && performance.now() - t0 > 150) { turn = l.length; window.next() } } const v = (i, j) => (l[j][1] - l[i][1]) / (l[j][0] - l[i][0]), k = turn - 1, top = Math.max(...l.map(p => p[1])); return { turn_at_px: l[k][1], v_before: v(k - 1, k), v_1: v(k, k + 1), v_2: v(k + 1, k + 2), v_3: v(k + 2, k + 3), v_4: v(k + 3, k + 4), overshoot_px: top - l[k][1] } })); await sleep(900) }
  await page.close(); return mid(takes, ['turn_at_px', 'v_before', 'v_1', 'v_2', 'v_3', 'v_4', 'overshoot_px'])
}
// 飞到一半堵主线程 200 毫秒：堵着时画出几张新画面，放开那一下最多跳多远
async function blocked(L, who) {
  const page = await L.browser.newPage(); await page.goto(url); await setup('turn', who, 1)(page); await page.addStyleTag({ content: '.m{background:#f0f!important;width:60px!important;height:60px!important;top:300px!important}' }); await page.evaluate(HOLD)
  await page.evaluate(() => { document.querySelector('#go').addEventListener('click', () => window.wait(() => { performance.mark('go:堵'); const t = performance.now(); while (performance.now() - t < 200); performance.mark('go:放') }, 120)) })
  const once = async () => { await click(page); await sleep(900); await page.evaluate(() => window.next()); await sleep(900) }; for (let i = 0; i < 2; i++) await once(); const { marks, shots } = await film(L, page, async () => { await sleep(200); for (let i = 0; i < 4; i++) await once() }); await page.close(); const free = marks('放')
  return mid(marks('堵').map((a, i) => { const z = free[i], near = shots.filter(s => s.ts > a - 6e4 && s.ts < z + 9e4), inside = near.filter(s => s.ts > a + 1.2e4 && s.ts < z); let n = 0, jump = 0; for (let k = 1; k < near.length; k++) { const d = far(near[k], near[k - 1]); jump = Math.max(jump, d); if (inside.includes(near[k]) && d > .4) n++ } return { new_pictures: n, biggest_step_px: jump } }), ['new_pictures', 'biggest_step_px'])
}

// 动和搭抢主线程：漏了几帧、最久多久没动、多久搭完
async function fight(L, who, n) {
  const page = await L.browser.newPage(); await page.goto(url); await setup('clash', who, n)(page); const go = async b => { if (SLOW > 1) await pace(page, SLOW); return page.evaluate(b => window.api.clash(b), b) }, one = async () => { const r = await go(true); await sleep(250); await reset(page); await sleep(250); return r }
  for (let i = 0; i < 3; i++) await one(); const idle = await go(false), l = []; for (let i = 0; i < 7; i++) l.push(await one()); await page.close()
  return { idle_missed: idle.missed, ...mid(l.map(r => ({ missed: r.missed, worst_gap_ms: r.worst, done_ms: r.done })), ['missed', 'worst_gap_ms', 'done_ms']), missed_max: Math.max(...l.map(r => r.missed)) }
}

// 搬家以后还是不是原来那个：在一格里打字，换页，看字、光标、元素本身还在不在
async function keep(L, who) {
  const page = await L.browser.newPage(); await page.goto(url); await setup('move', who, 24)(page); const box = await page.$$('.item input'); await box[5].click(); await page.keyboard.type('hello')
  await page.evaluate(() => { window.old = document.activeElement; const go = document.querySelector('#go'); go.addEventListener('mousedown', e => e.preventDefault()) }); await click(page); await sleep(1000) // 按钮不抢光标，只看换页本身丢不丢
  const r = await page.evaluate(() => { const b = document.querySelectorAll('.item input')[5]; return { text_kept: b.value === 'hello', focus_kept: document.activeElement === b, same_element: b === window.old } }); await page.close(); return r
}

const scenes = list.split(','), ONLY = process.env.ONLY?.split(','), TAG = process.env.TAG ?? '' // ONLY 只跑这几家；TAG 接在名字后面，比如另一版 Motion
if (ONLY) for (const P of Object.values(PLAN)) P.who = ONLY.filter(w => P.more?.includes(w) || P.who.includes(w))
try {
  if (scenes[0] === 'look') {
    const L = await lab({ alone: false }), P = PLAN[arg]; try { for (const who of P.who) { const page = await L.browser.newPage(), bad = []; page.on('pageerror', e => bad.push(String(e).slice(0, 200))); await page.goto(url); await setup(arg, who, P.n[0] || 60)(page); if (arg !== 'hot') await click(page); await sleep(140); await page.screenshot({ path: path.join(process.env.SHOTS ?? tmp, `${arg}-${who}.png`) }); await sleep(900); console.log(arg, who, JSON.stringify(await page.evaluate(() => ({ 元素: document.querySelectorAll('*').length, 卡片: document.querySelectorAll('.card').length, 圆盘: (r => r && [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2), Math.round(r.width)])(document.querySelector('#disc')?.getBoundingClientRect()), 动画: document.getAnimations().length }))), bad.length ? '报错 ' + bad : ''); await page.close() } } finally { await L.close() }
  } else for (const scene of scenes) {
    const L = await lab(), rows = []; try {
      if (scene === 'film') for (const n of arg ? arg.split(',').map(Number) : [500, 3000]) for (const who of PLAN.fly.who) { const r = { scene, who, n, ...await flight(L, who, n) }; rows.push(r); say(r) }
      else if (scene === 'feel' || scene === 'block') for (const who of PLAN.turn.who) { const r = { scene, who, n: 1, ...await (scene === 'feel' ? feel : blocked)(L, who) }; rows.push(r); say(r) }
      else if (scene === 'clash') for (const n of arg ? arg.split(',').map(Number) : PLAN.clash.n) for (const who of PLAN.clash.who) { const r = { scene, who, n, ...await fight(L, who, n) }; rows.push(r); say(r) }
      else if (scene === 'keep') for (const who of PLAN.move.who) { const r = { scene, who, n: 24, ...await keep(L, who) }; rows.push(r); say(r) }
      else if (scene === 'cold') for (const who of PLAN.fly.who) { const one = []; for (let k = 0; k < 3; k++) one.push(await L.run(`26-cold-${who}`, { url, setup: setup('fly', who, 500), warm: 0, reps: 1, each: PLAN.fly.each, keep: false })); const all = { of: s => one.flatMap(r => r.of(s)) }, r = { scene, who, n: 500, ...reduce(all, ['点'], 3) }; rows.push(r); say(r) }
      else { const P = PLAN[scene], ns = arg ? arg.split(',').map(Number) : P.n; for (const n of ns) for (const who of P.who) { let mem; const r0 = await L.run(`26-${scene}-${who}-${n}`, { url, warm: 4, reps: 5, setup: async page => { await setup(scene, who, n)(page); if (scene === 'hot' || scene === 'move') mem = await heap(page) }, each: P.each, keep: false }); const r = { scene, who, n, ...reduce(r0, P.seg), ...mem, ...(r0.页面报错.length ? { errors: r0.页面报错.length } : {}) }; rows.push(r); say(r) } }
    } finally { await L.close() }
    save(rows.map(r => ({ ...r, who: r.who + TAG, date: new Date().toISOString().slice(0, 10) })))
  }
} finally { srv.close(); fs.rmSync(tmp, { recursive: true, force: true }) }
