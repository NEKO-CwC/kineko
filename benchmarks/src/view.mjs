// 本地查看页：node benchmarks/src/view.mjs [端口]，默认 4179。只听 127.0.0.1，只读 runs 里的记录
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url)), RUNS = path.join(HERE, '../runs'), PAGE = path.join(HERE, '../viewer/index.html')
const port = Number(process.argv[2] ?? 4179)
if (!Number.isInteger(port) || port < 0 || port > 65535) { console.error('端口要在 0 到 65535 之间'); process.exit(1) }
const FILES = new Set(['result.json', 'system.json', 'memory.json']) // 网页只拿得到这三样，别的名字一律没有

// 防目录穿越：名字必须和 runs 里真有的文件夹一字不差；再看真实路径，软链接指到外面的也不给
function locate(id, name) {
  try {
    const root = fs.realpathSync(RUNS); if (!fs.readdirSync(root).includes(id)) return null
    const file = fs.realpathSync(path.join(root, id, name)); return file.startsWith(path.join(root, id) + path.sep) && fs.statSync(file).isFile() ? file : null
  } catch { return null }
}

const seen = new Map() // 每份只在文件变了的时候重读
function runs() {
  let ids = []; try { ids = fs.readdirSync(RUNS) } catch { return [] }
  return ids.flatMap(id => {
    const file = locate(id, 'result.json'); if (!file) return []
    const { mtimeMs, size } = fs.statSync(file), key = mtimeMs + ':' + size; let head = seen.get(id)
    if (head?.key !== key) {
      try { const r = JSON.parse(fs.readFileSync(file, 'utf8')); head = { key, 名: r.名 ?? id, 时间: r.时间 ?? id.replace(/^(\d+-\d+-\d+)-(\d\d)(\d\d)(\d\d).*$/, '$1T$2:$3:$4'), 有头: r.有头, 类: r.类 } } catch { return [] } // 正在写的那份，下一次再列
      seen.set(id, head)
    }
    return [{ id, 名: head.名, 时间: head.时间, 有头: head.有头, 类: head.类, 版本: key, traces: fs.readdirSync(path.dirname(file)).filter(n => /^trace(-\d+)?\.json\.gz$/.test(n)).sort((a, b) => (parseInt(a.slice(6)) || 1) - (parseInt(b.slice(6)) || 1)).map(n => locate(id, n)).filter(Boolean), system: !!locate(id, 'system.json'), memory: !!locate(id, 'memory.json') }]
  }).sort((a, b) => String(b.时间).localeCompare(String(a.时间)))
}

const HEAD = {
  'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer',
  'content-security-policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
}
const send = (res, code, type, body) => { res.writeHead(code, { ...HEAD, 'content-type': type + '; charset=utf-8' }); res.end(body) }

const server = http.createServer((req, res) => {
  if (!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(req.headers.host ?? '')) return send(res, 403, 'text/plain', '只能从本机打开') // 别的网站把域名指到本机也读不到
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'text/plain', '只能读')
  try {
    const parts = req.url.split('?')[0].split('/').slice(1).map(decodeURIComponent)
    if (parts.length === 1 && (parts[0] === '' || parts[0] === 'index.html')) return send(res, 200, 'text/html', fs.readFileSync(PAGE))
    if (parts.length === 1 && parts[0] === 'runs') return send(res, 200, 'application/json', JSON.stringify(runs()))
    if (parts.length === 3 && parts[0] === 'runs' && FILES.has(parts[2])) { const file = locate(parts[1], parts[2]); if (file) return send(res, 200, 'application/json', fs.readFileSync(file)) }
    send(res, 404, 'text/plain', '没有这个')
  } catch { send(res, 400, 'text/plain', '读不了') }
})
server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `端口 ${port} 被占了，换一个：node benchmarks/src/view.mjs ${port + 1}` : e.message); process.exit(1) })
server.listen(port, '127.0.0.1', () => console.log(`打开 http://127.0.0.1:${server.address().port}`))
