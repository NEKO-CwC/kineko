// 骨架引擎整条链：同样的画面、同样的活，只改“什么时候做”。空白页，一张列表，每个目标页 2500 个元素
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { lab, sleep, median } from '../../benchmarks/src/lab.mjs'
const here = path.dirname(fileURLToPath(import.meta.url)), proto = path.join(here, '../prototype'), reps = +(process.env.REPS ?? 8), only = process.argv.slice(2)
const html = `<!doctype html><meta charset=utf8><style>
  body{margin:0;font:14px/1.5 system-ui;background:#eef0f4}#list{position:absolute;inset:0;overflow:auto;padding:24px;display:grid;grid-template-columns:repeat(4,1fr);gap:16px;align-content:start}
  .card{height:150px;border-radius:14px;background:#fff;box-shadow:0 2px 10px #0002;padding:14px;box-sizing:border-box}.card b{display:block;height:84px;border-radius:8px;background:linear-gradient(135deg,#7aa2ff,#ff8fb1);margin-bottom:8px}
  .page{background:#fff;padding:0 48px}.page h1{font-size:34px}.hero{height:260px;border-radius:16px;background:linear-gradient(135deg,#7aa2ff,#ff8fb1);margin:24px 0}.row{display:flex;gap:10px;padding:6px 0;border-bottom:1px solid #eee}.row i{width:28px;height:28px;border-radius:50%;background:#cdd6ea;flex:none}.row span{flex:1}
</style><div id=list>${Array.from({ length: 28 }, (_, i) => `<div class=card data-card=c${i}><b></b>第 ${i} 张卡片</div>`).join('')}</div><div id=stage></div>
<script type=module>
import { Engine } from '/engine.js'
const pages = new Map(); for (let n = 0; n < 28; n++) { const p = document.createElement('div'); p.className = 'page'; p.innerHTML = '<section><div class=hero data-land></div><h1>第 ' + n + ' 页</h1></section>' + Array.from({ length: 50 }, (_, s) => '<section>' + Array.from({ length: 12 }, (_, r) => '<div class=row><i></i><span>第 ' + s + ' 段第 ' + r + ' 行，一些文字</span><em>' + r + '</em></div>').join('') + '</section>').join(''); pages.set('c' + n, p) }
const e = window.engine = new Engine({ list, stage, pages }); window.mode = '备好'
list.addEventListener('click', ev => { performance.mark('go:点开'); const id = ev.target.closest('.card')?.dataset.card; if (!id) return; mode === '旧次序' ? e.goOld(id) : e.go(id) })
window.goBack = () => { performance.mark('go:返回'); e.back() }
window.elements = pages.get('c0').querySelectorAll('*').length
</script>`
const server = http.createServer((q, r) => { const f = q.url === '/' ? null : path.join(proto, path.basename(q.url)); if (f && !fs.existsSync(f)) { r.statusCode = 404; return r.end() } r.setHeader('content-type', f ? 'text/javascript' : 'text/html'); r.end(f ? fs.readFileSync(f) : html) }).listen(0, '127.0.0.1'); await new Promise(r => server.once('listening', r))
const stat = l => ({ median: median(l), min: Math.min(...l), max: Math.max(...l) })
// 一种做法的一次录制 → 几行数。点开和返回都会记“点下去”，要按落在哪一段分开，不能混着取中位数
function rowsOf(mode, r) {
  const of = n => r.段.filter(s => s.名 === n), rows = [], inside = (s, n) => r.量.find(x => x[0] === n && x[1] >= s.t - 1 && x[1] < s.t + s.长)?.[2]
  for (const seg of ['点开', '返回']) { const s = of(seg), all = n => s.map(x => inside(x, n)).filter(x => x != null)
    rows.push({ mode, phase: seg, n: s.length, first_frame_ms: stat(s.map(x => x.到第一帧)), longest_task_ms: stat(s.map(x => x.最长[0]?.长 ?? 0)), main_ms: stat(s.map(x => x.主线程)), dropped: stat(s.map(x => x.帧.丢 + x.帧.缺主线程)), dropped_reps: s.filter(x => x.帧.丢 + x.帧.缺主线程).length, script_ms: stat(all('点下去')), ...(seg === '点开' ? { content_ms: stat(all('内容接上')) } : {}) }) }
  const idle = of('静止'), b = of('备'); rows.push({ mode, phase: '静止', n: idle.length, frames_at_rest: stat(idle.map(x => x.帧.好)) }); if (b.length) rows.push({ mode, phase: '备', n: b.length, main_ms: stat(b.map(x => x.主线程)), longest_task_ms: stat(b.map(x => x.最长[0]?.长 ?? 0)) })
  return rows
}
if (only[0] === '重算') { // 不开浏览器，拿最近一次录下的重新算；第一次点击那两行沿用旧的
  const RUNS = path.join(here, '../../benchmarks/runs'), OUT = path.join(here, '../datasets/10-skeleton.json'), old = JSON.parse(fs.readFileSync(OUT, 'utf8'))
  const rows = ['旧次序', '新路没备', '新路备好'].flatMap(m => rowsOf(m, JSON.parse(fs.readFileSync(path.join(RUNS, fs.readdirSync(RUNS).filter(d => d.endsWith('骨架-' + m)).sort().at(-1), 'result.json'), 'utf8'))))
  fs.writeFileSync(OUT, JSON.stringify({ ...old, rows: [...rows, ...old.rows.filter(r => r.traced === false)] }, null, 1)); for (const r of rows) console.log(JSON.stringify(r)); process.exit(0)
}
const L = await lab({ headless: !process.env.HEADED }), out = []
try {
  for (const mode of ['旧次序', '新路没备', '新路备好'].filter(m => !only.length || only.includes(m))) {
    const r = await L.run('骨架-' + mode, { url: `http://127.0.0.1:${server.address().port}/`, reps, warm: 5,
      setup: page => page.evaluate(m => { window.mode = m; engine.lazy = true; return m === '旧次序' ? 0 : engine.idle.drain(engine.warm()) }, mode),
      each: async (page, step) => {
        const at = await page.evaluate(() => { const r = engine.card('c5').getBoundingClientRect(); return [r.x + 40, r.y + 40] })
        await page.mouse.move(...at); if (mode === '新路备好') { await step('备'); await page.evaluate(() => engine.prepare('c5')); await sleep(150) }
        await step('静止'); await sleep(220); await page.mouse.click(...at); await sleep(980)
        await step('停在整页'); await sleep(100); await page.evaluate(() => { goBack() }); await sleep(920); await step('收'); await sleep(120)
      } })
    if (r.页面报错.length) console.log('页面报错', r.页面报错)
    out.push(...rowsOf(mode, r))
    console.log(mode, r.dir, '旁边还有', r.同时还有几个在量)
  }
  // 第一次点击：每次一个新页面，不热身、不录制，用页面自己的钟。闲时空跑过一遍代码，和没跑过，差多少
  if (!only.length) for (const dry of [false, true]) { const script = [], paint = []
    for (let i = 0; i < 6; i++) { const page = await L.browser.newPage(); await page.goto(`http://127.0.0.1:${server.address().port}/`); await sleep(350); await page.evaluate(d => { engine.lazy = true; return d ? engine.idle.drain(engine.warm()) : 0 }, dry); await page.evaluate(() => engine.prepare('c5')); await sleep(200)
      const at = await page.evaluate(() => { window.first = new Promise(r => list.addEventListener('click', () => { const t = performance.getEntriesByName('go:点开').at(-1).startTime, s = performance.now(); requestAnimationFrame(() => { const c = new MessageChannel(); c.port1.onmessage = () => r([s - t, performance.now() - t]); c.port2.postMessage(0) }) })); const r = engine.card('c5').getBoundingClientRect(); return [r.x + 40, r.y + 40] })
      await page.mouse.click(...at); const [a, b] = await page.evaluate(() => first); script.push(+a.toFixed(2)); paint.push(+b.toFixed(2)); await page.close() }
    out.push({ mode: dry ? '第一次点，闲时空跑过' : '第一次点，没热过', phase: '点开', n: 6, traced: false, script_ms: stat(script), painted_ms: stat(paint) }); console.log(dry ? '空跑过' : '没热过', '脚本', script.join(' '), '画完', paint.join(' ')) }
  fs.writeFileSync(path.join(here, '../datasets/10-skeleton' + (only.length === 1 ? '-' + { 旧次序: 'old', 新路没备: 'cold', 新路备好: 'ready' }[only[0]] : '') + '.json'), JSON.stringify({ date: new Date().toISOString(), machine: 'MacBook Air M4, battery', chrome: 159, headless: !process.env.HEADED, rows: out }, null, 1))
  const f = x => x ? `${x.median} (${x.min}–${x.max})` : ''; for (const o of out) console.log([o.mode, o.phase, '第一帧', f(o.first_frame_ms), '最长一块', f(o.longest_task_ms), '主线程合计', f(o.main_ms), '丢帧', f(o.dropped), o.frames_at_rest ? '静止画帧 ' + f(o.frames_at_rest) : '', o.script_ms ? '脚本 ' + f(o.script_ms) : '', o.content_ms ? '内容接上 ' + f(o.content_ms) : ''].join('  '))
} finally { await L.close(); server.close() }
