// 实验 23 乙：没见过这套东西的人只标角色搭出来的页面，查三样。
//   node 23b-check.mjs <页面目录> [输出.json]     目录要在 research/ 里面；浏览器用 CHROME 指
// 一、手写的时间、延迟、坐标、曲线、动画，每一处都列出来；二、点每个能点的，从画面上量每样东西的出发时刻，查先后和上限；
// 三、随机打断 20 次，查有没有跳：打断那一刻前后是不是同一个位置；每一帧画出来的和引擎那一刻算的差多少。
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const here = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(here, '..'), dir = path.resolve(process.argv[2] ?? path.join(here, '23-pages')), OUT = process.argv[3] ?? path.join(ROOT, 'datasets/23b-' + path.basename(dir).replace(/^23-/, '') + '.json'), sleep = ms => new Promise(r => setTimeout(r, ms))
const HITS = +(process.env.HITS ?? 20), CAP = 160, HEAD = 50, SLACK = 3 // 从画面反解出发时刻，准到几毫秒

// ---- 一、读源码 ----
const KINDS = [
  ['time', '时间', /(?<![\w#.-])\d*\.?\d+m?s\b(?!\w)/g], ['time', '定时器', /\b(setTimeout|setInterval|requestAnimationFrame|requestIdleCallback)\s*\(/g],
  ['animation', '过渡和动画', /\b(transition|animation)(-[a-z]+)?\s*:|@keyframes|@starting-style|\.animate\s*\(|startViewTransition|\bgsap\b|framer-motion|behavior\s*:\s*['"]?smooth|scroll-behavior\s*:\s*smooth/g],
  ['curve', '曲线', /cubic-bezier|\bease(-in|-out|-in-out)?\b|\blinear\s*\(|\bsteps\s*\(|\bspring\b/g],
  ['coordinate', '挪动用的坐标', /(?<![\w-])(transform|translate|scale|rotate|offset-path|offset-distance)\s*:|\.style\.(transform|translate|scale|rotate|left|top|right|bottom|inset)\b|style\.setProperty\(\s*['"](transform|translate|scale|rotate|left|top|right|bottom)|getBoundingClientRect|\bclient[XY]\b|\boffset(Left|Top)\b/g],
]
const PLACE = /(?<![\w-])(left|top|right|bottom|inset(-[a-z-]+)?)\s*:\s*[^;}"]+/g // 排版里写的定位：说一样东西静止时在哪，不是动起来要去哪。单独列，由人判
function scan(file) {
  const raw = fs.readFileSync(file, 'utf8'), name = path.relative(dir, file), html = /\.html?$/.test(file), out = [], place = [], blank = s => s.replace(/[^\n]/g, ' ')
  const text = raw.replace(/<!--[\s\S]*?-->/g, blank).replace(/\/\*[\s\S]*?\*\//g, blank).replace(/(^|[\s;{}])\/\/[^\n]*/g, (m, a) => a + blank(m.slice(a.length)))
  const code = html ? text.replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)|(<script[^>]*>)([\s\S]*?)(<\/script>)|style="([^"]*)"|<[^>]*>|[^<]+/g, (m, a, css, b, c, js, d, inline) => css !== undefined ? blank(a) + css + blank(b) : js !== undefined ? blank(c) + js + blank(d) : inline !== undefined ? m : blank(m)) : text // 网页里只看样式和脚本，正文里写的“3 秒”不算
  const line = i => raw.slice(0, i).split('\n').length, say = i => raw.slice(raw.lastIndexOf('\n', i) + 1, (raw.indexOf('\n', i) + 1 || raw.length + 1) - 1).trim().slice(0, 140)
  for (const [kind, zh, re] of KINDS) for (const m of code.matchAll(re)) out.push({ kind, kind_zh: zh, file: name, line: line(m.index), text: m[0].trim(), source: say(m.index) }); for (const m of code.matchAll(PLACE)) place.push({ file: name, line: line(m.index), text: m[0].trim() })
  return { out, place }
}
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(f => f.name.startsWith('.') ? [] : f.isDirectory() ? walk(path.join(d, f.name)) : [path.join(d, f.name)]), files = walk(dir), pages = files.filter(f => /\.html?$/.test(f)).sort()

// ---- 起浏览器 ----
const TYPE = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.json': 'application/json' }
const server = http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!f.startsWith(ROOT) || !fs.existsSync(f) || !fs.statSync(f).isFile()) { r.writeHead(404); return r.end() } r.writeHead(200, { 'content-type': TYPE[path.extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); r.end(fs.readFileSync(f)) }); await new Promise(r => server.listen(0, '127.0.0.1', r))
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'k23b-')), chrome = spawn(process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--no-first-run', '--remote-debugging-port=0', `--user-data-dir=${home}`, '--window-size=1280,800', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' }); process.on('exit', () => chrome.kill())
let port; for (let i = 0; i < 150 && !port; i++) { await sleep(80); try { port = fs.readFileSync(home + '/DevToolsActivePort', 'utf8').split('\n') } catch {} }
const ws = new WebSocket(`ws://127.0.0.1:${port[0]}${port[1]}`); await new Promise(r => { ws.onopen = r }); let id = 0; const wait = new Map(), subs = new Set(); ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)(d); wait.delete(d.id) } else for (const f of subs) f(d) }
const send = (method, params = {}, sessionId) => new Promise(r => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params, sessionId })) })
async function open(url) {
  const { result: { targetId } } = await send('Target.createTarget', { url: 'about:blank' }), { result: { sessionId } } = await send('Target.attachToTarget', { targetId, flatten: true }), cdp = (m, q) => send(m, q, sessionId), errors = []
  subs.add(d => { if (d.sessionId === sessionId && d.method === 'Runtime.exceptionThrown') errors.push((d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text).split('\n')[0]) })
  await cdp('Runtime.enable'); await cdp('Page.enable'); await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false }); await cdp('Page.navigate', { url }); await sleep(900)
  const run = async expression => { const { result } = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text); return result.result.value }
  return { cdp, run, errors, tap: (x, y) => Promise.all(['mouseMoved', 'mousePressed', 'mouseReleased'].map(type => cdp('Input.dispatchMouseEvent', { type, x, y, ...(type === 'mouseMoved' ? {} : { button: 'left', clickCount: 1 }) }))), shot: async f => { const { result } = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 70 }); fs.writeFileSync(f, Buffer.from(result.data, 'base64')) }, close: () => send('Target.closeTarget', { targetId }) }
}

// ---- 页面里的记录员：每一帧记下每样东西画在哪，以及它那条路的钟 ----
const RECORDER = `(async () => {
  const url = performance.getEntriesByType('resource').map(r => r.name).find(n => /stage\\.js(\\?|$)/.test(n)); if (!url) return false
  const S = window.S = (await import(url)).stage, E = S.E; let tick = 0, changed = 0; window.film = []; window.jumps = []; window.gaps = []
  const own = new Map(), plan = S.R.plan.bind(S.R); S.R.onframe = (t, τ) => { tick = τ; own.clear() }; S.R.plan = (g, t, n) => { plan(g, t, n); if (g.path === 'loop') own.set(g, t - S.R.lag(t)) } // 有东西走了，内核会在两帧之间给它那一组重写一次
  const clock = e => e.x.path === 'loop' ? own.get(S.R.slot(e.x).group) ?? tick : Math.max(document.timeline.currentTime, changed)
  // 引擎说它这一刻在哪：排版给的位置加上挪的那一截，套在别的东西里面的再加外面的
  const where = (e, at) => { const c = at ?? clock(e), τ = at === undefined ? c : E.time(e.x, at), p = e.parent, o = p ? where(p, at) : { x: 0, y: 0, a: 1 }, L = e.L; const w = L.w * e.sx.y(τ), h = L.h * e.sy.y(τ); return { x: L.x + (L.w - w) / 2 + e.x.y(τ) + (p ? o.x : 0), y: L.y + (L.h - h) / 2 + e.y.y(τ) + (p ? o.y : 0), w, h, a: e.a.y(τ) * (p ? o.a : 1) } }
  const shown = e => e.L && e.node.isConnected && e.node.checkVisibility() && (!e.parent || shown(e.parent))
  const now = performance.now.bind(performance), real = S.change.bind(S)
  S.change = (fn, o) => { // 打断那一刻：同一个时刻，改之前和改之后各问一次在哪
    const t = now(), before = new Map(); S.R.tick(t); for (const e of S.all.values()) if (shown(e)) { const w = where(e, t); if (w.a > .02) before.set(e, w) }
    performance.now = () => t; try { real(fn, o) } finally { delete performance.now }
    changed = t; tick = t - S.R.lag(t); for (const e of S.all.values()) e.zero = E.time(e.x, t); let worst = 0, who = null, moving = 0; for (const [e, w] of before) { if (!shown(e)) { jumps.push({ t, who: e.key, gone: true, a: +w.a.toFixed(3) }); continue } const n = where(e, t), d = Math.max(Math.hypot(n.x - w.x, n.y - w.y), Math.abs(n.a - w.a) * 100); if (d > 1 && e.parent && !before.has(e.parent)) { jumps.push({ t, who: e.key, into: true, d }); continue } if (d > worst) { worst = d; who = e.key } }
    jumps.push({ t, worst, who })
  }
  const go = () => { const row = { c: S.log.length, list: [] }; for (const e of S.all.values()) if (shown(e)) { const r = e.node.getBoundingClientRect(), w = where(e), a = +getComputedStyle(e.node).opacity, q = e.parent?.node.getBoundingClientRect(), x = r.x - (q ? q.x : -scrollX), y = r.y - (q ? q.y : -scrollY), k = clock(e); if (w.a > .02 && a > .02) gaps.push([Math.hypot(r.x + scrollX - w.x, r.y + scrollY - w.y), e.key + ' ' + e.x.path + ' ' + Math.round(k - (e.zero ?? 0))]); row.list.push([e.key, +(k - (e.zero ?? 0)).toFixed(2), +(x - (e.over || e.parent || e.role === 'backdrop' ? 0 : S.push.y(k))).toFixed(3), +y.toFixed(3), +a.toFixed(5)]) } film.push(row); if (film.length > 4000) film.shift(); requestAnimationFrame(go) }; requestAnimationFrame(go); return true
})()`
// 眼下点得到的：按钮、链接、鼠标放上去会变手的，中心没有被别的盖住
const SPOTS = `[...document.querySelectorAll('button,a,[role=button],summary,[onclick],label,input,[data-role]'), ...[...document.querySelectorAll('body *')].filter(n => getComputedStyle(n).cursor === 'pointer' && getComputedStyle(n.parentElement).cursor !== 'pointer')].filter((n, i, l) => l.indexOf(n) === i && n.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !n.closest('[inert]')).map(n => { const r = n.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, top = document.elementFromPoint(x, y); return { sig: n.tagName + (n.id ? '#' + n.id : '') + ':' + n.textContent.trim().replace(/\\s+/g, ' ').slice(0, 24) + ':' + [...document.querySelectorAll(n.tagName)].indexOf(n), x, y, ok: !!top && (n.contains(top) || top.contains(n) && top === n), act: n.matches('button,a,[role=button],summary,[onclick],input') || getComputedStyle(n).cursor === 'pointer' } }).filter(s => s.ok && s.x > 0 && s.y > 0 && s.x < innerWidth && s.y < innerHeight)`

const K = .014, S = s => s <= 0 ? 0 : 1 - (1 + K * s) * Math.exp(-K * s), inv = r => { let lo = 0, hi = 2500; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; S(m) < r ? lo = m : hi = m } return (lo + hi) / 2 }, mid = r => [r.x + r.w / 2, r.y + r.h / 2], near = ([x, y], r) => Math.hypot(Math.max(r.x - x, 0, x - r.x - r.w), Math.max(r.y - y, 0, y - r.y - r.h)), median = l => [...l].sort((a, b) => a - b)[l.length >> 1]
const cross = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
// 从画面上反解每样东西几时出发：走到几成，倒推走了多久
function departures(film, log, n) {
  const rows = film.filter(r => r.c === n), was = film.filter(r => r.c === n - 1).at(-1), at = new Map(), start = new Map(was?.list.map(l => [l[0], l]) ?? []); for (const r of rows) for (const l of r.list) (at.get(l[0]) ?? at.set(l[0], []).get(l[0])).push(l)
  const out = []; for (const i of log.items) { if (i.role === 'backdrop' || (!i.from && !i.to)) continue; const l = at.get(i.id); if (!l || l.length < 4) continue
    const s = i.from ? start.get(i.id) : null, end = l.at(-1), stay = i.to && !log.give[i.id]?.hide, tracks = [[4, s ? s[4] : 0, stay ? end[4] : 0, .1]]; if (s && stay) tracks.push([2, s[2], end[2], 3], [3, s[3], end[3], 3]) // 出现和消失看不透明度；还在的看位置
    const best = tracks.filter(([, a, b, min]) => Math.abs(b - a) > min).sort((a, b) => (a[0] === 4) - (b[0] === 4) || Math.abs(b[2] - b[1]) - Math.abs(a[2] - a[1]))[0]; if (!best) continue
    const [k, a, b] = best, est = l.map(p => [(p[k] - a) / (b - a), p[1]]).filter(([r]) => r > .03 && r < .97).map(([r, c]) => c - inv(r)); if (est.length) out.push({ id: i.id, group: i.group, planned_ms: log.delay[i.id] ?? 0, measured_ms: +median(est).toFixed(2), spread_ms: +(Math.max(...est) - Math.min(...est)).toFixed(2), frames: est.length }) }
  return out
}
function judge(log, dep) {
  const I = new Map(log.items.map(i => [i.id, i])), lead = I.get(log.leader); if (!lead) return { order: 0, late: 0, now: 0, pairs: 0 }
  const o = mid(lead.from ?? lead.to), team = i => i.group ?? '#' + i.id, hot = new Set(log.items.filter(i => i.id === log.leader || i.id === log.trigger || i.moving || log.give[i.id]).map(team)), wave = new Map(); let order = 0, pairs = 0, now = 0
  for (const d of dep) { const i = I.get(d.id); if (hot.has(team(i))) { if (Math.abs(d.measured_ms) > SLACK) now++; continue } if (![i.from, i.to].some(r => r && cross(r, { x: 0, y: 0, w: 1280, h: 800 }))) continue; const g = wave.get(team(i)) ?? { d: Infinity, t: [] }; g.d = Math.min(g.d, near(o, i.from ?? i.to)); g.t.push(d.measured_ms); wave.set(team(i), g) }
  const l = [...wave.values()].sort((a, b) => a.d - b.d); for (let i = 1; i < l.length; i++) { pairs++; if (Math.min(...l[i].t) < Math.max(...l.slice(0, i).map(g => Math.max(...g.t))) - SLACK) order++ } for (const g of wave.values()) if (Math.max(...g.t) - Math.min(...g.t) > SLACK) order++
  return { order, pairs, now, late: dep.filter(d => d.measured_ms > CAP + SLACK).length }
}

// ---- 一页一页查 ----
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
const shared = files.filter(f => !/\.html?$/.test(f) && /\.(css|m?js)$/.test(f)).map(f => [path.relative(dir, f), scan(f)]), out = []
for (const f of pages) {
  const name = path.relative(dir, f), own = scan(f), used = [own, ...shared.filter(([n]) => fs.readFileSync(f, 'utf8').includes(path.basename(n))).map(([, s]) => s)], hand = used.flatMap(s => s.out), place = used.flatMap(s => s.place), count = Object.fromEntries(['time', 'curve', 'animation', 'coordinate'].map(k => [k, hand.filter(h => h.kind === k).length]))
  const row = { part: 'page', page: name, date: new Date().toISOString(), handwritten: count, handwritten_total: hand.length, handwritten_list: hand, layout_positions: place.length, layout_positions_list: place }; out.push(row)
  const P = await open(`http://127.0.0.1:${server.address().port}/${path.relative(ROOT, f).split(path.sep).map(encodeURIComponent).join('/')}`); if (!await P.run(RECORDER)) { row.errors = [...P.errors, '页面没有用 stage.js']; await P.close(); continue }
  await P.run("S.R.mode = 'comp'; S.R.lagT = null; S.change(() => {})"); await sleep(400); await P.run('S.change(() => {})'); await sleep(200); await P.run('gaps.length = 0'); row.roles = await P.run(`Object.fromEntries(['anchor','primary','secondary','control','backdrop'].map(r => [r, document.querySelectorAll('[data-role=' + r + ']').length]))`); row.over = await P.run(`document.querySelectorAll('[data-over]').length`); row.groups = await P.run(`new Set([...document.querySelectorAll('[data-group]')].map(n => n.dataset.group)).size`)
  if (process.env.SHOTS) { fs.mkdirSync(process.env.SHOTS, { recursive: true }); await P.shot(path.join(process.env.SHOTS, name.replace(/\W+/g, '_') + '-0.jpg')) }
  // 二、每个能点的点一次，等它停稳。这一段全走合成线程：远端无头浏览器的帧有时隔 100 毫秒才来一次，走主循环时钟会一直落后，量不准出发时刻
  const done = new Set(), live = new Set(), steps = []; let gapMax = 0, gapWho = null, frames = 0, shots = 0, slow = 0; const drain = async () => { const g = await P.run('(() => { const l = window.gaps, m = l.reduce((a, b) => b[0] > a[0] ? b : a, [0, null]), n = l.length; window.gaps = []; return [m[0], m[1], n] })()'); if (g[0] > gapMax) { gapMax = g[0]; gapWho = g[1] } frames += g[2] }
  for (let i = 0; i < 40; i++) {
    const spot = (await P.run(SPOTS)).find(s => s.act && !done.has(s.sig)); if (!spot) break; done.add(spot.sig); const n = await P.run('S.log.length'); if (await P.run("S.R.report().some(g => g.path === 'loop')")) slow++; await P.run('film.splice(0, film.length - 2)'); await P.tap(spot.x, spot.y)
    if (process.env.SHOTS) { await sleep(110); await P.shot(path.join(process.env.SHOTS, name.replace(/\W+/g, '_') + '-' + ++shots + 'a.jpg')) } await sleep(1300); const m = await P.run('S.log.length'); if (m === n) continue; live.add(spot.sig); if (process.env.SHOTS) await P.shot(path.join(process.env.SHOTS, name.replace(/\W+/g, '_') + '-' + shots + 'b.jpg'))
    const log = await P.run('S.log.at(-1)'), dep = departures(await P.run('film'), log, m), v = judge(log, dep); steps.push({ part: 'click', page: name, clicked: spot.sig, leader: log.leader, items: log.items.length, measured: dep.length, order_pairs: v.pairs, order_violations: v.order, not_at_once: v.now, over_cap: v.late, latest_ms: dep.length ? Math.max(...dep.map(d => d.measured_ms)) : null, plan_gap_max_ms: dep.length ? +Math.max(...dep.map(d => Math.abs(d.measured_ms - d.planned_ms))).toFixed(2) : null, gave_way: Object.keys(log.give).length, departures: dep }); await drain()
  }
  // 三、随机打断：不等停稳就再点
  await P.run("S.R.mode = 'auto'; jumps.length = 0"); const r = rng(23 + out.length); let hits = 0, busy = 0; for (let i = 0; i < HITS * 4 && hits < HITS; i++) { const l = (await P.run(SPOTS)).filter(s => live.has(s.sig)); if (!l.length) { await sleep(200); continue } const s = l[Math.floor(r() * l.length)], n = await P.run('S.log.length'); await P.tap(s.x, s.y); await sleep(20 + r() * 500); if (await P.run('S.log.length') > n) { hits++; if (await P.run('S.log.at(-1).items.some(i => i.moving)')) busy++ } if (i % 5 === 4) await drain() }
  await sleep(1400); await drain(); const jumps = await P.run('window.jumps'), changes = jumps.filter(j => j.worst !== undefined), sum = k => steps.reduce((a, s) => a + s[k], 0)
  Object.assign(row, { clickable_with_effect: live.size, changes_measured: steps.length, clicks_started_in_loop: slow, departures_measured: sum('measured'), order_pairs: sum('order_pairs'), order_violations: sum('order_violations'), not_at_once: sum('not_at_once'), over_cap: sum('over_cap'), latest_ms: Math.max(...steps.map(s => s.latest_ms ?? 0)), plan_gap_max_ms: Math.max(...steps.map(s => s.plan_gap_max_ms ?? 0)), interrupts: hits, interrupts_in_motion: busy, jump_max_px: +Math.max(0, ...changes.map(j => j.worst)).toFixed(3), vanished_while_visible: jumps.filter(j => j.gone).length, moved_into_appearing_container: jumps.filter(j => j.into).length, worst_jumps: [...jumps].sort((a, b) => (b.worst ?? 1e9) - (a.worst ?? 1e9)).slice(0, 4), drawn_vs_engine_max_px: +gapMax.toFixed(2), drawn_vs_engine_who: gapWho, drawn_samples: frames, errors: P.errors }); out.push(...steps); await P.close()
  console.log(`\n== ${name}  角色 ${JSON.stringify(row.roles)} 盖上来的 ${row.over}，编组 ${row.groups}`); console.log(`手写的：时间 ${count.time} 曲线 ${count.curve} 动画 ${count.animation} 坐标 ${count.coordinate}；排版定位 ${place.length} 处（单独列）`); for (const h of hand) console.log(`  ${h.kind_zh} ${h.file}:${h.line}  ${h.text}  | ${h.source}`)
  console.log(`点了 ${live.size} 个有反应的，量到 ${row.departures_measured} 次出发；先后错 ${row.order_violations}/${row.order_pairs}，该马上动没动 ${row.not_at_once}，超过上限 ${row.over_cap}（最晚 ${row.latest_ms}），和安排差最多 ${row.plan_gap_max_ms} 毫秒`); console.log(`打断 ${hits} 次（其中 ${busy} 次还在动）：打断处最多跳 ${row.jump_max_px} 像素，看得见时突然没了 ${row.vanished_while_visible} 次，挪进正要出现的容器 ${row.moved_into_appearing_container} 样次；画出来的和引擎算的最多差 ${row.drawn_vs_engine_max_px} 像素（${gapWho}，${frames} 个样）；报错 ${P.errors.length ? P.errors.join(' | ') : '无'}`)
}
fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(out, null, 1)); send('Browser.close'); await sleep(400); chrome.kill(); server.close(); try { fs.rmSync(home, { recursive: true, force: true }) } catch {} process.exit(0)
