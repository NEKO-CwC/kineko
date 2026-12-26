// 点下去才算的那一份，第一次算要多久：现场按弯曲程度采样，和只换两个端点的标准曲线。新页面，不录制，用页面自己的钟
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { lab, sleep } from '../../benchmarks/src/lab.mjs'
const here = path.dirname(fileURLToPath(import.meta.url)), proto = path.join(here, '../prototype')
const server = http.createServer((q, r) => { const f = path.join(proto, path.basename(q.url)); if (q.url === '/') { r.setHeader('content-type', 'text/html'); return r.end('<!doctype html><p>x') } if (!fs.existsSync(f)) { r.statusCode = 404; return r.end() } r.setHeader('content-type', 'text/javascript'); r.end(fs.readFileSync(f)) }).listen(0, '127.0.0.1'); await new Promise(r => server.once('listening', r))
const { browser, close } = await lab(), rows = []
for (const how of ['sampled', 'standard']) for (let k = 0; k < 6; k++) {
  const p = await browser.newPage(); await p.goto(`http://127.0.0.1:${server.address().port}/`); await sleep(250)
  const l = await p.evaluate(async how => { const m = await import(how === 'sampled' ? '/planner-sampled.js' : '/planner.js'), f = { view: { w: 1280, h: 800 }, card: { x: 320, y: 200, w: 280, h: 150 }, land: { x: 48, y: 24, w: 1184, h: 260 } }, out = []; await new Promise(r => setTimeout(r, 200)); for (let i = 0; i < 10; i++) { const t = performance.now(), q = m.plan({ facts: f, to: 1 }); const u = performance.now(); for (const t of q.tracks) document.body.animate(t.frames, m.CURVE ? { duration: m.DURATION, easing: m.CURVE } : { duration: q.span }).cancel(); out.push([u - t, performance.now() - u]); await new Promise(r => setTimeout(r, 40)) } return out }, how)
  l.forEach(([a, b], i) => rows.push({ method: how, page: k, call: i + 1, plan_ms: +a.toFixed(2), animate_ms: +b.toFixed(2) })); await p.close()
}
await close(); server.close(); fs.writeFileSync(path.join(here, '../datasets/11-cold-plan.json'), JSON.stringify(rows))
const med = l => l.sort((a, b) => a - b)[l.length >> 1]; for (const how of ['sampled', 'standard']) console.log(how, '第 1、2、3、5、10 次，算 + 造动画：', [1, 2, 3, 5, 10].map(c => { const s = rows.filter(r => r.method === how && r.call === c); return med(s.map(r => r.plan_ms)).toFixed(1) + '+' + med(s.map(r => r.animate_ms)).toFixed(1) }).join('  '))
