// npm start：页面、图片、接口都在这一个服务器上，改了 src/ 会自动刷新。npm run serve：同一个服务器，页面换成 npm run build 的结果。
// 有几样故意慢，见需求单“晚到的内容”。不用改这个文件。
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'

const here = import.meta.dirname, root = path.join(here, '..'), built = process.argv.includes('--dist')
const TRACKS = ['a', 'b', 'c', 'd'], GOODS = { lamp: '灯罩是亚麻的，光落在桌上是一圈暖黄。底座能转，不用起身就能把光挪开。', chair: '椅背跟着腰走，坐垫是两层不一样硬的海绵。坐一下午站起来，腿不会麻。' }
const NAMES = ['小满', '阿岸', '木子', '南枝', '老周', '一禾', '青和', '北原'], SAID = ['读到第三段停了一下，想起以前住过的那条街。', '标题我会记很久。', '原来不是只有我这样想。', '第二遍读出来的和第一遍不一样。', '抄了一句贴在桌上。', '希望作者接着写。']
const comments = Array.from({ length: 2000 }, (_, i) => ({ id: i + 1, author: NAMES[i % 8], text: `第 ${i + 1} 条。${SAID[(i * 7) % 6]}` })); comments[1999].text = '第 2000 条。最后一条在这里。'

// 名字、地址、大约多久、给什么
const SLOW = [
  ['notice', /^\/api\/notice\/(\w+)$/, 250, id => TRACKS.includes(id) && { listeners: 40 + Math.floor(Math.random() * 900) }],
  ['sections', /^\/api\/tracks\/(\w+)$/, 600, id => TRACKS.includes(id) && { sections: ['前奏', '主歌', '副歌', '尾声'].map((name, i) => ({ name, at: `${i}:${(TRACKS.indexOf(id) * 7 + i * 13 + 2) % 60}`.replace(/:(\d)$/, ':0$1') })) }],
  ['goods', /^\/api\/goods\/(\w+)$/, 400, id => GOODS[id] && { description: GOODS[id] }],
  ['photo', /^\/photos\/(\w+)-large\.png$/, 500, id => GOODS[id] && photo(`${id}-large.png`)],
  ['feed', /^\/api\/people\/(\w+)$/, 800, id => id === 'lin' && { feed: [{ id: 1, text: '把去年的录音整理完了，一共四十七段。', when: '今天' }, { id: 2, text: '傍晚去江边走了一圈，风很大。', when: '昨天' }, { id: 3, text: '新的唱片架到了，自己装的，歪了一点。', when: '周日' }] }],
  ['comments', /^\/api\/posts\/1\/comments$/, 0, () => ({ comments })],
  ['small', /^\/photos\/(\w+)\.png$/, 0, id => GOODS[id] && photo(`${id}.png`)],
]
const photo = f => fs.readFileSync(path.join(here, 'photos', f))
const pace = { scale: 1, jitter: .2, fixed: {} } // 几倍慢；上下浮动几成；单把哪一样定成几毫秒

const send = (res, code, type, body, cache = 'no-store') => { res.writeHead(code, { 'content-type': type, 'cache-control': cache }); res.end(body) }
async function api(req, res, p) {
  if (p === '/__pace') { let s = ''; for await (const c of req) s += c; if (s) Object.assign(pace, { scale: 1, jitter: .2, fixed: {} }, JSON.parse(s)); send(res, 200, 'application/json', JSON.stringify(pace)); return true }
  for (const [name, re, ms, make] of SLOW) {
    const m = p.match(re); if (!m) continue
    const got = make(m[1]), wait = pace.fixed[name] ?? ms * pace.scale * (1 + (Math.random() * 2 - 1) * pace.jitter); if (wait > 0) await new Promise(r => setTimeout(r, wait))
    if (!got) send(res, 404, 'application/json', '{"error":"没有"}'); else Buffer.isBuffer(got) ? send(res, 200, 'image/png', got, name === 'small' ? 'max-age=3600' : undefined) : send(res, 200, 'application/json; charset=utf-8', JSON.stringify(got)); return true
  }
  if (p.startsWith('/api/') || p.startsWith('/photos/')) { send(res, 404, 'application/json', '{"error":"没有"}'); return true }
  return false
}

const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json' }
const dist = path.join(root, 'dist'), files = (req, res, p) => { const f = path.join(dist, path.normalize(p)), hit = f.startsWith(dist) && path.extname(f) && fs.existsSync(f) ? f : path.join(dist, 'index.html'); send(res, 200, TYPES[path.extname(hit)] ?? 'application/octet-stream', fs.readFileSync(hit)) }
let page = files
const server = http.createServer(async (req, res) => { const p = decodeURIComponent(new URL(req.url, 'http://x').pathname); try { if (!(await api(req, res, p))) page(req, res, p) } catch (e) { console.error(e); if (!res.headersSent) send(res, 500, 'text/plain', String(e)) } })
if (!built) { const { createServer } = await import('vite'), vite = await createServer({ root, server: { middlewareMode: true, hmr: { server } }, appType: 'spa' }); page = (req, res) => vite.middlewares(req, res) }
let port = +(process.env.PORT ?? 5173)
server.on('error', e => { if (e.code !== 'EADDRINUSE' || process.env.PORT) throw e; server.listen(++port, '127.0.0.1') }).on('listening', () => console.log(`http://127.0.0.1:${port}/`)).listen(port, '127.0.0.1')
