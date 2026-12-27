// 27 落点晚到：一边搭页面一边改终点，画面跳不跳、停不停
// 用法：node 27-late-landing.mjs <node_modules> <平常|读屏|慢,…>    重算：node 27-late-landing.mjs 重算（只用存下来的每一帧，不开浏览器）
// <node_modules> 里要有 react、react-dom、motion 15、esbuild。每跑一种状况，换掉 datasets/27-late-landing.json 里同一状况的行
// 过关线写在开跑以前：每一遍最大的跳 ≤ 2 像素；最长停顿不比“一开始就猜对”多出一格；平常状况 50 毫秒内看得见动；对照数得出跳
import fs from 'node:fs'; import http from 'node:http'; import os from 'node:os'; import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { lab, median, sleep } from '../../benchmarks/src/lab.mjs'
import { record } from '../../benchmarks/src/trace.mjs'
import { load } from '../../benchmarks/src/analyse.mjs'

const here = path.dirname(fileURLToPath(import.meta.url)), [, , NM, list = '平常'] = process.argv, AGAIN = NM === '重算', OUT = path.join(here, '../datasets/27-late-landing.json'), FRAMES = path.join(here, '../datasets/27-late-landing.frames.json')
const COND = { 平常: {}, 读屏: { args: ['--force-renderer-accessibility'] }, 慢: { slow: 4 } }, ONLY = process.env.ONLY?.split(',')

// 一格：同一种改法、同一种搭法，走几遍。more：知道落点以后再改几次 [毫秒, x, y]
const HOWS = ['right', 'swap', 'motion', 'layer', 'engine'], CELLS = [
  ...['tr', 'sync'].flatMap(b => ['wait', ...HOWS].map(h => ({ how: h, build: b, name: '一次' }))),
  ...['tr', 'sync'].flatMap(b => HOWS.slice(1).map(h => ({ how: h, build: b, name: '再返回', more: [[120, 0, 0]] }))),
  ...['layer', 'engine'].flatMap(h => ['tr', 'sync'].map(b => ({ how: h, build: b, name: '连着改', more: [[10, 0, 0], [40, 540, -300], [70, 0, 0], [120, 540, 300], [150, 540, -300]] }))),
].filter(c => !ONLY || ONLY.some(o => `${c.how}/${c.build}/${c.name}`.includes(o)))
const REPS = 5, K = 14, GAP = 1000 / 60, s = ms => ms <= 0 ? 0 : 1 - (1 + K * ms / 1000) * Math.exp(-K * ms / 1000), inv = p => { let lo = 0, hi = 900; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; s(m) < p ? lo = m : hi = m } return lo }

let tmp, srv, url
async function open() {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), '27-')) ; const { build } = await import(pathToFileURL(path.join(NM, 'esbuild/lib/main.js')))
  const links = [[path.join(here, '..'), path.join(tmp, 'research')], [path.join(here, '../../src'), path.join(tmp, 'src')], [path.resolve(NM), path.join(tmp, 'node_modules')]]; for (const [to, at] of links) fs.symlinkSync(to, at) // 理由见 26-four-way.mjs
  await build({ entryPoints: [path.join(tmp, 'research/experiments/27-late-landing/app.jsx')], absWorkingDir: tmp, preserveSymlinks: true, bundle: true, minify: true, format: 'esm', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, outfile: path.join(tmp, 'app.js'), logLevel: 'error' }).finally(() => { for (const [, at] of links) fs.unlinkSync(at) })
  const html = `<!doctype html><meta charset="utf-8"><style>${fs.readFileSync(path.join(here, '27-late-landing/style.css'))}</style><div id="root"></div><script type="module" src="/app.js"></script>`
  srv = http.createServer((q, s) => { const js = q.url === '/app.js'; s.setHeader('content-type', js ? 'text/javascript' : 'text/html'); s.end(js ? fs.readFileSync(path.join(tmp, 'app.js')) : html) }).listen(0, '127.0.0.1'); await new Promise(r => srv.once('listening', r)); url = `http://127.0.0.1:${srv.address().port}/`
}
async function cell(L, c, slow = 1) {
  const page = await L.browser.newPage(), bad = []; page.on('pageerror', e => bad.push(String(e).slice(0, 200))); await page.goto(url); await page.waitForFunction('window.ready'); await page.evaluate((h, b, m) => window.start(h, b, m), c.how, c.build, c.more ?? null); await sleep(300)
  const cdp = await page.createCDPSession(), pace = rate => slow > 1 ? cdp.send('Emulation.setCPUThrottlingRate', { rate }) : 0
  const once = async (wait = c.more ? 1300 : 1100) => { await pace(slow); await page.mouse.click(100, 60); await sleep(wait * (slow > 1 ? 1.3 : 1)); const o = await page.evaluate(() => { const { api } = window; api.log.done = performance.now(); return { log: api.log, book: api.two?.book(), full: api.two?.full ?? 0, end: (r => [r.x + 50, r.y + 50])(document.querySelector('#disc').getBoundingClientRect()), cards: document.querySelectorAll('.card').length } }); await pace(1); await page.evaluate(() => window.api.reset()); await sleep(200); return o }
  for (let i = 0; i < 5; i++) await once(400)
  const file = path.join(tmp, 'film.json.gz'); let reps
  await record({ target: () => page }, file, async () => { await sleep(150); reps = []; for (let i = 0; i < REPS; i++) reps.push(await once()) }, { categories: ['blink.user_timing', 'devtools.timeline', 'disabled-by-default-devtools.timeline.frame', 'disabled-by-default-devtools.screenshot'] })
  const ev = load(file); fs.rmSync(file); const m0 = ev.find(e => e.name === 'go:点' && e.args?.data?.startTime != null), off = m0.ts - m0.args.data.startTime * 1000, shots = ev.filter(e => e.name === 'Screenshot'), begin = new Map(ev.filter(e => e.name === 'BeginFrame').map(e => [e.args.frameSeqId, (e.ts - off) / 1000]))
  const pos = await page.evaluate(async l => { const out = [], c = new OffscreenCanvas(1, 1), g = c.getContext('2d', { willReadFrequently: true }); for (const d of l) { const b = await createImageBitmap(await (await fetch('data:image/jpeg;base64,' + d)).blob()); if (c.width !== b.width) { c.width = b.width; c.height = b.height } g.drawImage(b, 0, 0); const p = g.getImageData(0, 0, b.width, b.height).data; let x = 0, y = 0, w = 0; for (let i = 0; i < p.length; i += 4) { const k = Math.min(p[i], p[i + 2]) - p[i + 1] - 60; if (k > 0) { w += k; x += k * ((i >> 2) % b.width + .5); y += k * (((i >> 2) / b.width | 0) + .5) } } out.push([x / w, y / w, b.width, b.height]) } return out }, shots.map(e => e.args.snapshot))
  await page.close(); const k = 1280 / pos[0][2], ms = t => (t - off) / 1000
  return { ...c, bad, reps: reps.map((r, i) => ({ ...r, frames: [] })), frames: shots.map((e, i) => ({ t: ms(e.args.expected_display_time ?? e.ts), at: ms(e.ts), q: e.args.frame_sequence, b: begin.get(e.args.frame_sequence), x: pos[i][0] * k, y: pos[i][1] * k })).sort((a, b) => a.t - b.t), marks: ev.filter(e => /^go:/.test(e.name) && e.args?.data?.startTime != null).map(e => [e.name.slice(3), e.args.data.startTime]) }
}

// 横向一直是“朝右 540”那条已知的曲线，拿它当钟：每一帧用的是哪一刻，由横坐标反推。纵向减去“没改的话该在哪”，剩下的就是改终点那一截走了几成
// 帧和帧隔多久，读录制里那一帧开始的时刻；照截图的序号推会错，浏览器有时一格跳三个号，平白多出十几像素
function read(c) {
  const late = median(c.frames.filter(f => f.b != null).map(f => f.t - f.b)), tick = f => late == null ? f.q * GAP : f.b ?? f.t - late, clicks = c.marks.filter(m => m[0] === '点').map(m => m[1]).slice(-REPS), known = c.marks.filter(m => m[0] === '改').map(m => m[1]).slice(-REPS)
  return c.reps.map((r, i) => {
    const t0 = clicks[i], home = c.frames.filter(f => f.t < t0).at(-1), fr = c.frames.filter(f => f.t >= t0 && f.t < Math.min(t0 + 1700, (clicks[i + 1] ?? Infinity) - 150) && !(r.log.done && f.t > r.log.done)), last = fr.at(-1); if (!home || fr.length < 8) return null
    const fx = f => f.x - home.x, fy = f => f.y - home.y, first = fr.find(f => Math.hypot(fx(f), fy(f)) > 3), goal = c.more ? c.more.at(-1).slice(1) : [540, -300], near = f => Math.hypot(fx(f) - goal[0], fy(f) - goal[1]), still = fr.findLastIndex(f => near(f) > 6)
    let stop = 0, was = first; for (const f of fr.slice(fr.indexOf(first) + 1)) { if (fr.indexOf(f) > still) break; if (Math.hypot(f.x - was.x, f.y - was.y) > .4) { stop = Math.max(stop, f.t - was.t); was = f } }
    const o = { first_move_ms: first.t - t0, known_ms: known[i] - t0, arrive_ms: fr[still + 1]?.t - t0, longest_stop_ms: stop, end_error_px: near(last) }
    // 钟：横坐标在 20 到 470 之间、还没被改过的那些帧，反推出时刻，和帧序号对上
    const free = c.more && c.how !== 'wait' ? fr.filter(f => f.t < known[i] + c.more[0][0]) : fr, good = free.filter(f => fx(f) > 20 && fx(f) < 470), shift = median(good.map(f => inv(fx(f) / 540) - tick(f))); if (shift == null) return o
    const T = f => shift + tick(f); o.clock_error_ms = Math.max(...good.map(f => Math.abs(inv(fx(f) / 540) - T(f))))
    // 走了不到 2 像素的不算已经转弯：量位置有不到 1 像素的抖动，拿它当起点会凭空算出十几像素的跳（第一遍就这样错过）
    // 一条轴上：减去旧的走法，剩下的除以该走的距离，得到几成；上一帧几成，这一帧最多最少该几成，出了范围的就是跳
    const jump = (l, val, D) => { let worst = 0, begun = null; for (let j = 1; j < l.length; j++) { const p = val(l[j - 1]) / D, n = val(l[j]) / D, dt = T(l[j]) - T(l[j - 1]), e = .6 / Math.abs(D), a = inv(Math.max(0, p - e)), b = inv(Math.min(.9999, Math.max(0, p + e))), lo = p < 2 / Math.abs(D) ? 0 : s(a + dt) - e, hi = s(b + dt) + e, over = n > hi ? n - hi : n < lo ? n - lo : 0; if (Math.abs(over * D) > Math.abs(worst)) worst = over * D; if (begun == null && n > 2 / Math.abs(D)) begun = l[j].t } return [worst, begun] }
    if (c.how !== 'wait' && c.how !== 'right') { const l = fr.filter(f => T(f) < 700 && (!c.more || f.t < known[i] + c.more[0][0])), [w, b] = jump(l, f => fy(f) - 300 * s(T(f)), -600); o.jump_px = w; o.turn_ms = b == null ? null : b - known[i] }
    if (c.name === '再返回') { const l = fr.filter(f => T(f) < 1100), [w] = jump(l, f => fx(f) - 540 * s(T(f)), -540); o.jump_back_px = w * 1.144 } // 横向 540、纵向 300 一起往回，全长 617
    // 叠加的：拿账上的每一截和起点算一遍，和画面比。这一条同时查跳没跳、账对不对
    if (r.book?.every(b => b.t0 != null) && r.book.length) { const S = r.book[0].t0, first0 = median(good.map(f => S + inv(fx(f) / 540) - tick(f))), at = f => { const t = first0 + tick(f); return r.book.reduce(([x, y], b) => [x + b.d[0] * s(t - b.t0), y + b.d[1] * s(t - b.t0)], [0, 0]) }; if (c.how !== 'wait') o.book_error_px = Math.max(...fr.map(f => { const [x, y] = at(f); return Math.hypot(fx(f) - x, fy(f) - y) })) }
    if (r.full) o.slots_full = r.full
    return o
  }).filter(Boolean)
}
const r1 = x => x == null || !Number.isFinite(x) ? null : +x.toFixed(1), KEYS = ['first_move_ms', 'known_ms', 'turn_ms', 'arrive_ms', 'longest_stop_ms', 'jump_px', 'jump_back_px', 'book_error_px', 'end_error_px', 'clock_error_ms']
const row = (cond, c, l) => ({ cond, how: c.how, build: c.build, scene: c.name, reps: l.length, ...Object.fromEntries(KEYS.filter(k => l.some(o => o[k] != null)).flatMap(k => { const v = l.map(o => o[k]).filter(x => x != null), abs = v.map(Math.abs); return [[k, r1(median(v))], [k + '_worst', r1(k.startsWith('jump') || k.includes('error') ? v[abs.indexOf(Math.max(...abs))] : Math.max(...v))]] })), ...(c.bad.length ? { errors: c.bad } : {}) })
const put = (file, now, key) => { const old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : [], had = new Set(now.map(key)); fs.writeFileSync(file, '[\n' + [...old.filter(r => !had.has(key(r))), ...now].map(r => JSON.stringify(r)).join(',\n') + '\n]\n') }, key = r => [r.cond, r.how, r.build, r.scene ?? r.name].join()
if (AGAIN) { const date = new Map(JSON.parse(fs.readFileSync(OUT)).map(r => [key(r), r.date])); put(OUT, JSON.parse(fs.readFileSync(FRAMES)).map(d => ({ ...row(d.cond, d, read(d)), date: date.get(key(d)) })), key) }
else try {
  await open()
  for (const cond of list.split(',')) {
    const L = await lab({ args: COND[cond].args ?? [] }), rows = [], raw = []; try { for (const c of CELLS) { const d = await cell(L, c, COND[cond].slow), l = read(d), r = row(cond, d, l); rows.push({ ...r, date: new Date().toLocaleDateString('sv') }); raw.push({ cond, ...d }); console.log(Object.entries(r).map(([k, v]) => ['cond', 'how', 'build', 'scene'].includes(k) ? v : `${k.replace(/_(ms|px)/, '')} ${typeof v === 'object' ? JSON.stringify(v) : v}`).join('  ')) } } finally { await L.close() }
    if (!process.env.DRY) { put(OUT, rows, key); put(FRAMES, raw, key) } else fs.writeFileSync(process.env.DRY, JSON.stringify(raw))
  }
} finally { srv?.close(); if (tmp) fs.rmSync(tmp, { recursive: true, force: true }) }
