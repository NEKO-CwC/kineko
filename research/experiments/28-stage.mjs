// 28 圆盘加四个按钮：同一个圆盘在真的路由里跟着换页走，四页各晚在一处
// 用法：node 28-stage.mjs <node_modules> 对不对 [只跑名字里有这几个字的]      52 条行为检查（28-stage/check.mjs），约四十秒
//       node 28-stage.mjs <node_modules> 乱走 [几个种子，默认 20] [从几号起] [网址参数]   随机检查（28-stage/walk.mjs），二十个种子约四十秒
//       node 28-stage.mjs <node_modules> 看 [端口，默认 4190]                自己打开来点，角上带悬浮窗。按 Ctrl+C 停
//       node 28-stage.mjs <node_modules> <平常|读屏|慢,…>                     量快不快，一种状况约十分钟；换掉 datasets/28-stage.json 里同一状况的行
//       node 28-stage.mjs <node_modules> 记错                                上次来的时候位子在别处，这次的内容又晚到：晚 100、200、400 毫秒，上次的在真去处后面 50、150、300 像素，另有记对的、没去过的各一格。约十分钟，存进 datasets/28-wrong.json
//       node 28-stage.mjs 重算                                               只用存下来的每一帧，不开浏览器
// <node_modules> 里要有 react、react-dom、esbuild
// 过关线写在开跑以前，每一遍都要过：
//   一、点下去到看得见动，平常状况 ≤ 50 毫秒，页备没备好都算
//   二、不跳：每一帧的位置和大小，和按账算出来的差 ≤ 2 像素（容它晚一格）
//   三、不停：动起来以后，画面不动最多 33.4 毫秒（比每格都动多出一格）。账上本来就该停着的不算
//   四、停下来和位子差 ≤ 1 像素；从头到尾是同一个圆盘、同一张卡片，没有一帧不见
// 第一轮跑完以后量法改过，过关线没动。原来用截图的序号推每一帧画的是哪一刻，浏览器跳过一格就错位；现在直接读录像里那一帧的时刻（BeginFrame），和动画是同一个钟。
// “账上本来就该停着的不算”也是那时补的：联机那一页没去过、内容又没来，圆盘没有地方可去，等 0.4 秒是对的
// 数颜色的办法也改过：截图是 JPEG，别处会冒出一点偏粉的杂点，把圆盘的重心拉偏十来个像素。现在先找最实的那一块，只数它周围三个像素以内的
import fs from 'node:fs'; import http from 'node:http'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { lab, median, sleep } from '../../benchmarks/src/lab.mjs'
import { record } from '../../benchmarks/src/trace.mjs'
import { load } from '../../benchmarks/src/analyse.mjs'
import { sha } from '../kernel/源.mjs'

const here = path.dirname(fileURLToPath(import.meta.url)), [, , NM, list = '平常', only] = process.argv, WRONG = list === '记错', OUT = path.join(here, `../datasets/28-${WRONG ? 'wrong' : 'stage'}.json`), FRAMES = path.join(here, `../datasets/28-${WRONG ? 'wrong' : 'stage'}.frames.json`)
const COND = { 平常: {}, 读屏: { args: ['--force-renderer-accessibility'] }, 慢: { slow: 4 } }, REPS = 5, NET = 400, K = 14, GAP = 1000 / 60, GRACE = 48, ease = ms => ms <= 0 ? 0 : 1 - (1 + K * ms / 1000) * Math.exp(-K * ms / 1000)

// 一格：从哪一页、点什么、那一页原先是什么情形。then：点完以后再做的 [毫秒, 做什么]
const PAGES = { songs: '选歌', settings: '设置', online: '联机', about: '关于' }, STATES = ['没去过', '去过', '备好']
const CELLS = WRONG ? [100, 200, 400].flatMap(net => [...[0, 50, 150, 300].map(wrong => ({ state: wrong ? `记错 ${wrong}` : '记对', wrong })), { state: '没去过' }].map(c => ({ name: `晚 ${net}`, from: '/far', to: '/wrong', tap: '#towrong', who: ['disc'], net, ...c }))) : [
  ...Object.keys(PAGES).flatMap(k => STATES.map(state => ({ name: PAGES[k], state, from: '/', to: '/' + k, tap: '#to' + k, who: ['disc'] }))),
  { name: '选歌到关于', state: '备好', from: '/songs', to: '/about', tap: '#about', who: ['disc'] }, // 两页的圆盘在同一处，该一动不动
  ...['没去过', '备好'].map(state => ({ name: '选歌，半路返回', state, from: '/', to: '/songs', tap: '#tosongs', who: ['disc'], then: [[120, 'back']] })),
  { name: '连着换三页', state: '没去过', from: '/', to: '/about', tap: '#tosongs', who: ['disc'], then: [[80, '/settings'], [80, '/about']] },
  ...['没去过', '备好'].map(state => ({ name: '点一张卡片', state, from: '/songs', to: '/songs/6', tap: '[data-song="6"] ', who: ['disc', 'song-6'] })),
  { name: '卡片还回去', state: '备好', from: '/songs/6', via: '/songs', by: '[data-song="6"]', to: '/songs', tap: '#back', who: ['disc', 'song-6'] }, // 点卡片过去的，不是输网址过去的：点了才会借出来
]; const RUN = CELLS.filter(c => !process.env.ONLY || process.env.ONLY.split(',').some(o => `${c.name}/${c.state}`.includes(o)))

export async function serve(NM, { dev = false, port = 0, head = '' } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), '28-')), { build } = await import(pathToFileURL(path.join(path.resolve(NM), 'esbuild/lib/main.js'))), links = [[path.join(here, '..'), path.join(tmp, 'research')], [process.env.SRC ?? path.join(here, '../../src'), path.join(tmp, 'src')], [path.resolve(NM), path.join(tmp, 'node_modules')]]; for (const [to, at] of links) fs.symlinkSync(to, at) // 理由见 26-four-way.mjs
  await build({ entryPoints: [path.join(tmp, 'research/experiments/28-stage/app.jsx')], absWorkingDir: tmp, preserveSymlinks: true, bundle: true, minify: !dev, format: 'esm', jsx: 'automatic', define: { 'process.env.NODE_ENV': dev ? '"development"' : '"production"' }, outfile: path.join(tmp, 'app.js'), logLevel: 'error' }).finally(() => { for (const [, at] of links) fs.unlinkSync(at) })
  const js = fs.readFileSync(path.join(tmp, 'app.js')), html = `<!doctype html><meta charset="utf-8">${head}<style>${fs.readFileSync(path.join(here, '28-stage/style.css'))}</style><div id="root"></div><script type="module" src="/app.js"></script>`; fs.rmSync(tmp, { recursive: true, force: true })
  const srv = http.createServer((q, s) => { if (q.url === '/app.js') { s.setHeader('content-type', 'text/javascript'); return s.end(js) } if (q.url === '/api/rooms') return void setTimeout(() => { s.setHeader('content-type', 'application/json'); s.end(JSON.stringify(Array.from({ length: 60 }, (_, i) => ({ id: i, name: '房间 ' + i, n: i % 8 })))) }, srv.net); s.setHeader('content-type', 'text/html'); s.end(html) }); srv.net = NET
  await new Promise((ok, no) => srv.once('error', no).listen(port, '127.0.0.1', ok)); srv.url = `http://127.0.0.1:${srv.address().port}`; return srv
}

// ---- 量 ----
// 摆成要的情形：回到出发的那一页，停稳；要去的那一页扔掉，或者先备好
// 记错：上一遍留下的那一页先拆掉（不拆，再去看见的还是老样子，位子没有错），按错的位子去一趟，回来再拆。记着的不是那一处就报错
const READY = async ({ from, via, by, to, state, wrong }) => {
  const s = lab.stage, nap = ms => new Promise(r => setTimeout(r, ms)), rest = async () => { await nap(80); while (s.beat || s.R.raf) await nap(30) }, drop = k => { const P = s.pages.get(k); if (P && P !== s.at) { s.pages.delete(k); P.el.release() } if (state === '没去过') { s.memory.delete(k); s.memory.delete(s.kind(k)) } }
  if (via && s.at.key !== via) { navigation.navigate(via); await rest() } if (s.at.key !== from) { by ? document.querySelector(by).click() : navigation.navigate(from); await rest() } if (from === '/') { lab.menu(true); await rest() }
  if (state !== '备好') { lab.forget(); if (wrong != null) { drop(to); s.paint(s.list()); await nap(100); lab.far = wrong; navigation.navigate(to); await nap(50); while (!s.at.laid || s.at.key !== to) await nap(30); await rest(); await nap(500); navigation.navigate(from); await rest(); lab.far = 0; lab.forget() } for (const k of ['/songs', '/settings', '/online', '/about', '/songs/6', '/wrong']) if (k !== from) drop(k); s.paint(s.list()); await nap(150); if (wrong != null) { const x = s.memory.get(to)?.get('disc')?.x; if (!(Math.abs(x - 468 + wrong) < 1)) throw new Error(`记着的位子在 ${x}，该在 ${468 - wrong}`) } } else { const P = s.prepare(to); for (let i = 0; i < 100 && !P.laid; i++) await nap(30) }
  await nap(1000)
}
// own：使用者自己给它写的横向位移，跟着放大
const PLACE = who => who.map(id => { const T = lab.stage.things.get(id), n = document.querySelector(id === 'disc' ? '#disc' : `[data-song="${id.slice(5)}"]`), r = n?.getBoundingClientRect(); return r && r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, W: T?.W ?? r.width, own: parseFloat(getComputedStyle(n).translate) || 0 } : null })
async function cell(L, url, c, slow = 1) {
  const p = await L.browser.newPage(), bad = []; p.on('pageerror', e => bad.push(String(e).slice(0, 200))); await p.goto(url + (c.via ?? c.from) + '?plain&late'); await p.waitForFunction('window.lab?.stage?.begun')
  await p.evaluate(() => addEventListener('click', e => { performance.mark('go:点', { startTime: e.timeStamp }); lab.click = e.timeStamp }, true)); const cdp = await p.createCDPSession(), pace = rate => slow > 1 ? cdp.send('Emulation.setCPUThrottlingRate', { rate }) : 0
  const once = async film => {
    await p.evaluate(READY, c); await p.evaluate(() => { document.querySelector('#disc').mark = 1 }); const home = await p.evaluate(PLACE, c.who), at = await p.evaluate(sel => { const r = lab.stage.at.body.querySelector(sel).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] }, c.tap)
    const [, ev] = await film(async () => { await pace(slow); await p.mouse.click(...at); for (const [ms, what] of c.then ?? []) { await sleep(ms); await p.evaluate(w => { w === 'back' ? navigation.back() : navigation.navigate(w) }, what) } await sleep(1300 * (slow > 1 ? 1.4 : 1)); await pace(1) }) ?? []
    const o = await p.evaluate(who => ({ click: lab.click, done: performance.now(), log: lab.stage.log.filter(l => l.t >= lab.click - 1), notes: lab.stage.E.log.filter(l => (l.step || l.turn) && l.t >= lab.click - 1), same: document.querySelector('#disc').mark === 1 && lab.mounts.disc === 1, at: lab.stage.at.key }), c.who)
    return { ...o, ev, home, end: await p.evaluate(PLACE, c.who), seat: await p.evaluate(who => who.map(id => { const T = lab.stage.things.get(id), n = T ? T.goal.node : document.querySelector(`[data-k-shell="${id}"] .card`); if (!n) return null; const r = n.getBoundingClientRect(), k = T ? Math.min(r.width / T.W, r.height / T.H) : 1, own = T ? parseFloat(getComputedStyle(T.box.querySelector('.disc,.card')).translate) || 0 : 0; return { x: r.x + r.width / 2 + own * k, y: r.y + r.height / 2, w: T ? T.W * k : r.width } }), c.who) }
  }
  const film = async f => { const file = path.join(os.tmpdir(), `28-${process.pid}.json.gz`); let out; await record({ target: () => p }, file, async () => { await sleep(200); out = await f() }, { categories: ['blink.user_timing', 'devtools.timeline', 'disabled-by-default-devtools.timeline.frame', 'disabled-by-default-devtools.screenshot'] }); const ev = load(file); fs.rmSync(file); return [out, ev] }
  for (let i = 0; i < 2; i++) await once(f => f()); const reps = [], frames = [], r2 = x => +x.toFixed(2)
  for (let n = 0; n < REPS; n++) { // 一遍录一段：一段录制里截图有张数上限，连摆场子一起录会录不全
    const got = await once(film), ev = got.ev; delete got.ev; reps.push(got); const m0 = ev.find(e => e.name === 'go:点' && e.args?.data?.startTime != null), ms = t => (t - m0.ts) / 1000 + m0.args.data.startTime, shots = ev.filter(e => e.name === 'Screenshot'), begin = new Map(ev.filter(e => e.name === 'BeginFrame').map(e => [e.args.frameSeqId, ms(e.ts)]))
    // 每张截图里：粉的（圆盘）和绿的（第 6 张卡片）各自的重心和大小
    const pos = await p.evaluate(async l => { const out = [], c = new OffscreenCanvas(1, 1), g = c.getContext('2d', { willReadFrequently: true }); for (const d of l) { const b = await createImageBitmap(await (await fetch('data:image/jpeg;base64,' + d)).blob()); if (c.width !== b.width) { c.width = b.width; c.height = b.height } g.drawImage(b, 0, 0); const p = g.getImageData(0, 0, b.width, b.height).data, how = [i => Math.min(p[i], p[i + 2]) - p[i + 1], i => p[i + 1] - Math.max(p[i], p[i + 2])], box = how.map(() => [1e9, 1e9, -1, -1]), W = b.width
      for (let i = 0, n = 0; i < p.length; i += 4, n++) for (const k of [0, 1]) if (how[k](i) > 85) { const X = n % W, Y = n / W | 0, q = box[k]; q[0] = Math.min(q[0], X); q[1] = Math.min(q[1], Y); q[2] = Math.max(q[2], X); q[3] = Math.max(q[3], Y) }
      out.push([W, ...box.map((q, k) => { let w = 0, x = 0, y = 0; for (let Y = Math.max(0, q[1] - 3); Y <= Math.min(b.height - 1, q[3] + 3); Y++) for (let X = Math.max(0, q[0] - 3); X <= Math.min(W - 1, q[2] + 3); X++) { const v = how[k]((Y * W + X) * 4); if (v > 12) { w += v; x += v * (X + .5); y += v * (Y + .5) } } return [w, x / w, y / w] })]) } return out }, shots.map(e => e.args.snapshot))
    frames.push(...shots.map((e, i) => { const [w, ...l] = pos[i], k = 1280 / w; return { t: r2(ms(e.args.expected_display_time ?? e.ts)), b: begin.has(e.args.frame_sequence) ? r2(begin.get(e.args.frame_sequence)) : null, at: l.map(([s, x, y]) => s ? [r2(x * k), r2(y * k), r2(Math.sqrt(s) * k)] : null) } }).sort((a, b) => a.t - b.t))
  }
  await p.close(); return { ...c, bad, reps, frames }
}

// 账：每样东西的位置、大小都是几截“差值 × 标准曲线”叠起来的，内核交给浏览器一截就记一笔。step 是从静止另起的，几时开始由浏览器说；turn 是写明了时刻的转弯，约得更早的那次把后面的顶掉。
// 弹一下的，头一帧就画走了一格的样子，点的时候已经在路上的那一帧也这样画
export function book(r, i, id) {
  const h = r.home[i], born = new Set(r.log.flatMap(l => l.goals.filter(g => g[0] === id).map(g => g[2]))), track = (css, k, from) => {
    let l = []; for (const n of r.notes) if ([...born].some(b => n.group === `s:${b}:${css}`)) { if (n.step?.[k]) l.push({ t: n.t0, d: n.step[k] }); else if (n.turn?.[k] !== undefined) { if (from === undefined) throw new Error('位置整条重编了，账要另算'); l = l.filter(e => e.d !== undefined || e.t < n.at); l.push({ t: n.at, to: n.turn[k] }) } }
    let at = from ?? 0; return l.sort((a, b) => a.t - b.t).map(e => { const d = e.d ?? e.to - at; at += d; return [d, e.t] })
  }
  const x = track('translate', 'x'), y = track('translate', 'y'), k0 = h.w / h.W, k = track('scale', 'scale', k0), kick = r.log.flatMap(l => l.goals.filter(g => g[0] === id && g[4]).map(g => [g[4], l.at])), sum = (l, t) => l.reduce((a, [d, t0]) => a + d * ease(t - t0), 0)
  return t => { const s = sum(k, t) - kick.reduce((a, [q, t0]) => { const u = Math.max(t - t0, 0) + GAP; return a + (t > t0 - GAP ? q * u * Math.exp(-K * u / 1000) : 0) }, 0); return [h.x + sum(x, t) + h.own * s, h.y + sum(y, t), h.w + h.W * s] }
}
export const scaler = (a, A, b, B) => b && B && Math.abs(a / b - 1) > .2 ? x => A + (x - a) * (B - A) / (b - a) : x => x * A / a
export function read(c) {
  return c.reps.map((r, n) => {
    const late = median(c.frames.filter(f => f.b != null).map(f => f.t - f.b)), T = f => f.b ?? f.t - late, t0 = r.click, fr = c.frames.filter(f => f.t >= t0 && f.t < r.done), rest = c.frames.filter(f => f.t < t0).at(-1), laid = r.log.find(l => l.laid && l.page === c.to), o = { shown_ms: laid?.t - t0, known_ms: laid && laid.t + laid.took - t0, aim_ms: r.log[0]?.took } /* shown：页搭好了，开始量；known：排完版，知道位子了 */; if (!rest || fr.length < 8) return { short: fr.length }
    c.who.forEach((id, i) => {
      const j = id === 'disc' ? 0 : 1, P = id === 'disc' ? '' : 'card_', size = scaler(rest.at[j][2], r.home[i].w, fr.at(-1).at[j]?.[2], r.end[i]?.w), see = f => f.at[j] && [f.at[j][0] - rest.at[j][0] + r.home[i].x, f.at[j][1] - rest.at[j][1] + r.home[i].y, size(f.at[j][2])], seen = fr.map(f => [f, see(f)]), gone = seen.filter(([, v]) => !v).length, l = seen.filter(([, v]) => v), at = book(r, i, id)
      const far = (a, b) => Math.max(Math.hypot(a[0] - b[0], a[1] - b[1]), Math.abs(a[2] - b[2])), home = [r.home[i].x, r.home[i].y, r.home[i].w], first = l.find(([, v]) => far(v, home) > 2), fly = l.find(([, v]) => Math.hypot(v[0] - home[0], v[1] - home[1]) > 2), last = l.at(-1)[1], still = l.findLastIndex(([, v]) => far(v, last) > 6)
      const off = l.map(([f, v]) => [T(f) - t0, Math.min(far(v, at(T(f))), far(v, at(T(f) - GAP)))]), worst = off.reduce((a, b) => b[1] > a[1] ? b : a)
      // 停了多久：从上一次动，或者账上该动的那一刻算起
      let stop = 0, was = first; if (first) for (const x of l.slice(l.indexOf(first) + 1)) { if (l.indexOf(x) > still) break; if (far(x[1], was[1]) > .4) { let q = T(was[0]); while (q < T(x[0]) && far(at(q), at(T(was[0]))) < .5) q++; stop = Math.max(stop, Math.min(x[0].t - was[0].t, T(x[0]) - q + GAP)); was = x } }
      Object.assign(o, { [P + 'first_ms']: first && first[0].t - t0, [P + 'fly_ms']: fly && fly[0].t - t0, [P + 'arrive_ms']: l[still + 1]?.[0].t - t0, [P + 'stop_ms']: stop, [P + 'jump_px']: worst[1], [P + 'jump_at']: worst[0], [P + 'end_px']: r.end[i] && r.seat[i] ? far([r.end[i].x, r.end[i].y, r.end[i].w], [r.seat[i].x, r.seat[i].y, r.seat[i].w]) : null, [P + 'gone_frames']: gone })
    })
    if (c.net) { const l = fr.filter(f => f.at[0]).map(f => f.at[0]), z = l.at(-1), n = l.findLastIndex(p => Math.hypot(p[0] - z[0], p[1] - z[1]) > 6) + 1, to = p => Math.hypot(p[0] - z[0], p[1] - z[1]), steps = l.slice(1, n + 1).map((p, i) => [Math.hypot(p[0] - l[i][0], p[1] - l[i][1]), to(p) > to(l[i]) + .2]); o.path_px = steps.reduce((a, [d]) => a + d, 0); o.away_px = steps.reduce((a, [d, w]) => a + (w ? d : 0), 0); o.straight_px = to(l[0]); o.away_share = 100 * o.away_px / o.path_px } // 一共走了多远，里面离位子越来越远的有多少、占百分之几
    return { ...o, same: r.same }
  })
}
const r1 = x => x == null || !Number.isFinite(x) ? null : +x.toFixed(1), LINE = { first_ms: 50, card_first_ms: 50, jump_px: 2, card_jump_px: 2, stop_ms: 33.4, card_stop_ms: 33.4, end_px: 1, card_end_px: 1, gone_frames: 0, card_gone_frames: 0 }
function row(cond, c, l) {
  const keys = [...new Set(l.flatMap(o => Object.keys(o)))].filter(k => !['same', 'short'].includes(k) && !/jump_at/.test(k)), over = keys.filter(k => k in LINE && !(cond !== '平常' && k.endsWith('first_ms')) && l.some(o => o[k] > LINE[k])); if (l.some(o => !o.same)) over.push('换了一个')
  return { cond, scene: c.name, state: c.state, reps: l.length, pass: !over.length && !c.bad.length && l.every(o => !o.short), over, ...Object.fromEntries(keys.flatMap(k => { const v = l.map(o => o[k]).filter(x => Number.isFinite(x)); return v.length ? [[k, r1(median(v))], [k + '_worst', r1(Math.max(...v))]] : [] })), ...(c.bad.length ? { errors: c.bad } : {}) }
}
const put = (file, now, key) => { const old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : [], had = new Set(now.map(key)); fs.writeFileSync(file, '[\n' + [...old.filter(r => !had.has(key(r))), ...now].map(r => JSON.stringify(r)).join(',\n') + '\n]\n') }, key = r => [r.cond, r.scene ?? r.name, r.state].join()
const say = r => console.log(`${r.pass ? '✓' : '✗'} ${r.cond} ${r.scene}（${r.state}） ${r.over.length ? '没过：' + r.over.join('、') + '  ' : ''}` + Object.entries(r).filter(([k]) => !['cond', 'scene', 'state', 'reps', 'pass', 'over'].includes(k)).map(([k, v]) => k.endsWith('_worst') ? `(${v})` : ` ${k.replace(/_(ms|px|frames)$/, '')} ${typeof v === 'object' ? JSON.stringify(v) : v}`).join(''))
if (NM === '重算') { const date = new Map(JSON.parse(fs.readFileSync(OUT)).map(r => [key(r), r.date])), rows = JSON.parse(fs.readFileSync(FRAMES)).map(d => ({ ...row(d.cond, d, read(d)), date: date.get(key(d)) })); rows.forEach(say); put(OUT, rows, key) }
else if (list === '对不对') { const { check } = await import('./28-stage/check.mjs'); const srv = await serve(NM, { dev: true }); let bad = 1; try { bad = await check(srv, only) } finally { srv.close(); process.exit(bad ? 1 : 0) } }
else if (list === '乱走') { const { walk } = await import('./28-stage/walk.mjs'), n = +(only ?? 20), from = +(process.argv[5] ?? 1), srv = await serve(NM); let bad = 1; try { bad = await walk(srv, Array.from({ length: n }, (_, i) => from + i), { extra: process.argv[6] }) } finally { srv.close(); process.exit(bad ? 1 : 0) } }
else if (list === '看') { const srv = await serve(NM, { port: +(only ?? 4190), head: '<script src="http://127.0.0.1:4180/hud.js"></script>' }), hud = spawn(process.execPath, [path.join(here, '../../benchmarks/src/live.mjs')], { stdio: 'ignore' }); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { hud.kill(); process.exit() }); console.log('打开 ' + srv.url) }
else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const srv = await serve(NM); try {
    for (const cond of WRONG ? ['平常'] : list.split(',')) {
      const L = await lab({ args: COND[cond].args ?? [] }), rows = [], raw = []; try { for (const c of RUN) { srv.net = c.net ?? NET; const d = await cell(L, srv.url, c, COND[cond].slow), r = row(cond, d, read(d)); rows.push({ ...r, ...(WRONG ? { net: c.net, wrong: c.wrong ?? null, kernel: sha().slice(0, 8), machine: os.cpus()[0].model } : {}), date: new Date().toLocaleDateString('sv') }); raw.push({ cond, ...d }); say(r) } } finally { await L.close() }
      if (!process.env.DRY) { put(OUT, rows, key); put(FRAMES, raw, key) } else fs.writeFileSync(process.env.DRY, JSON.stringify(raw))
    }
  } finally { srv.close(); setTimeout(() => process.exit(), 50) }
}
