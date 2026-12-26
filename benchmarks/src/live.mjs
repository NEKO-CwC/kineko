// 悬浮窗背后的采样程序：把这台机器的显卡、处理器推给网页里的悬浮窗（hud/hud.js），顺便发一个目录里的网页
//   node benchmarks/src/live.mjs [目录] [端口]     默认只发悬浮窗，端口 4180
// 只听 127.0.0.1。没有网页连着就不采样
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { chip, gpuTime, sample, why } from './system.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url)), RUNS = path.join(HERE, '../runs'), run = (cmd, ...a) => new Promise(r => execFile(cmd, a, { maxBuffer: 1 << 25 }, (e, out) => r(out ?? '')))
export const HUD = path.join(HERE, '../hud/hud.js')

// ---- 显卡被谁用了：这个浏览器、系统合成（WindowServer，网页的图层最后由它拼到屏幕上）、别的程序 ----
const names = new Map() // pid → 程序名
async function nameAll(pids) { const l = pids.filter(p => !names.has(p)); if (!l.length) return; for (const x of (await run('/bin/ps', '-o', 'pid=,comm=', '-p', l.join())).split('\n')) { const [, p, c] = x.match(/^\s*(\d+)\s+(.+)$/) ?? []; if (p) names.set(p, path.basename(c)) } }
function split(a, b, mine) {
  const used = Object.entries(b).map(([p, v]) => [p, v - (a[p] ?? 0)]).filter(x => x[1] > 0), out = { mine: 0, sys: 0, rest: 0, top: '' }; let most = 0
  for (const [p, v] of used) { const n = names.get(p) ?? ''; if (+p === mine) out.mine += v; else if (n === 'WindowServer') out.sys += v; else { out.rest += v; if (v > most) { most = v; out.top = n.replace(/ Helper.*$/, '') } } }
  return out
}

// 网页是从哪个浏览器连过来的：看这条连接的另一头是哪个进程，往上找到浏览器，再找它的显卡进程
async function gpuOf(port) {
  const pid = (await run('/usr/sbin/lsof', '-nP', `-iTCP:${port}`, '-sTCP:ESTABLISHED', '-Fp')).split('\n').filter(x => x[0] === 'p').map(x => +x.slice(1)).find(p => p !== process.pid); if (!pid) return null
  const all = (await run('/bin/ps', '-axo', 'pid=,ppid=,command=')).split('\n').map(x => x.match(/^\s*(\d+)\s+(\d+)\s+(.*)$/)).filter(Boolean).map(m => ({ pid: +m[1], ppid: +m[2], cmd: m[3] })), up = all.find(x => x.pid === pid)
  return all.find(x => /--type=gpu-process/.test(x.cmd) && (x.ppid === pid || x.ppid === up?.ppid))?.pid ?? null
}

// 开始采样。push 每 200 毫秒收到一包；gpus() 给出要单独算的那些显卡进程。返回停的办法
export function watch(push, gpus) {
  let rows = [], before = null, stopped = false; const S = sample({ every: 100, each: r => rows.push(r) })
  chip().then(c => { if (!stopped) push({ why: why ?? '', chip: c }) })
  const send = setInterval(() => { if (rows.length) { push({ rows }); rows = [] } }, 200)
  const loop = async () => { while (!stopped) { const t = await gpuTime(); if (t) { await nameAll(Object.keys(t)); if (before) for (const g of new Set(gpus())) push({ who: split(before, t, g) }, g); before = t } await new Promise(r => setTimeout(r, 1000)) } }; loop()
  return () => { stopped = true; clearInterval(send); S.stop() }
}

// ---- 存下来的那一分钟 ----
export function save(d) {
  const at = new Date(Date.now() + 288e5).toISOString().slice(0, 19).replace('T', '-').replace(/:/g, ''), name = at + '-悬浮窗-' + (String(d?.标题 ?? '').replace(/[^\p{L}\p{N}.-]+/gu, '-').slice(0, 40) || '网页')
  fs.mkdirSync(path.join(RUNS, name), { recursive: true }); fs.writeFileSync(path.join(RUNS, name, 'hud.json'), JSON.stringify(d)); return name
}

const TYPE = { html: 'text/html', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', png: 'image/png' }, LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1|[\w-]+\.localhost)(:\d+)?$/
export function live({ dir, port = 4180 } = {}) {
  const pages = new Map(), root = dir && fs.realpathSync(dir); let stop = null // 连着的网页 → 它那个浏览器的显卡进程
  const push = (m, only) => { const text = `data: ${JSON.stringify(m)}\n\n`; for (const [res, g] of pages) if (only === undefined || only === g) res.write(text) }
  const server = http.createServer((q, s) => {
    const from = q.headers.origin, ok = !from || LOCAL.test(from), url = new URL(q.url, 'http://x'), head = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...(from && ok ? { 'access-control-allow-origin': from, vary: 'origin' } : {}) }
    const send = (code, type, body) => { s.writeHead(code, { ...head, 'content-type': type + '; charset=utf-8' }); s.end(body) }
    if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(q.headers.host ?? '') || !ok) return send(403, 'text/plain', '只给本机的网页用') // 外面的网站读不到这台机器在忙什么
    if (url.pathname === '/hud.js') return send(200, TYPE.js, fs.readFileSync(HUD))
    if (url.pathname === '/live') {
      s.writeHead(200, { ...head, 'content-type': 'text/event-stream' }); s.write('retry: 60000\n\n'); pages.set(s, null); gpuOf(q.socket.remotePort).then(g => { if (pages.has(s)) pages.set(s, g) })
      if (!stop) stop = watch(push, () => pages.values()); else chip().then(c => pages.has(s) && s.write(`data: ${JSON.stringify({ why: why ?? '', chip: c })}\n\n`))
      return s.on('close', () => { pages.delete(s); if (!pages.size) { stop?.(); stop = null } })
    }
    if (url.pathname === '/save') {
      if (q.method === 'OPTIONS') { s.writeHead(204, { ...head, 'access-control-allow-headers': 'content-type' }); return s.end() } if (q.method !== 'POST') return send(405, 'text/plain', '要用 POST')
      let n = 0; const l = []; q.on('data', d => { n += d.length; if (n > 2e7) q.destroy(); else l.push(d) }); return q.on('end', () => { try { send(200, TYPE.json, JSON.stringify({ name: save(JSON.parse(Buffer.concat(l))) })) } catch { send(400, 'text/plain', '读不了') } })
    }
    if (!root) return send(404, 'text/plain', '没有这个')
    try { const file = fs.realpathSync(path.join(root, decodeURIComponent(url.pathname).replace(/\/$/, '/index.html'))); if (!file.startsWith(root + path.sep) || !fs.statSync(file).isFile()) throw 0; send(200, TYPE[path.extname(file).slice(1)] ?? 'application/octet-stream', fs.readFileSync(file)) } catch { send(404, 'text/plain', '没有这个') }
  })
  return new Promise((done, fail) => { server.on('error', fail); server.listen(port, '127.0.0.1', () => done({ port: server.address().port, close: () => { stop?.(); for (const s of pages.keys()) s.end(); server.close() } })) })
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [, , dir, port = 4180] = process.argv
  live({ dir, port: +port }).then(s => console.log(`开着：http://127.0.0.1:${s.port}${dir ? '/' : '/hud.js'}`), e => { console.error(e.code === 'EADDRINUSE' ? `端口 ${port} 被占了，多半已经开着一份` : e.message); process.exit(1) })
}
