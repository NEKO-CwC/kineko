// 先试尺子，判对了再拿去判卷。用法：HEADED=1 node 试尺.mjs <node_modules>（里面要有 react、react-dom、motion 15、esbuild）
// 三样必须判对：会跳的（实验 27 里的 Motion 15，开着读屏、改了终点又返回，那边量到最多跳 192 像素）、不跳的（同一处，手写的另起一条，那边最多 0.8）、起步很猛但不跳的缓动。另加两样：两份字淡入淡出不算跳，一样东西从一处淡到另一处算跳
// 头两样先拿 27 存下来的逐帧考（Motion 那 5 遍，27 自己的办法也只说 4 遍跳了一百多），再在眼前现录
// SHOW=文件：把逐帧的位置存下来。再看它认得出多小的跳：一条平常的弹簧，半路塞进 J 像素的断口，正常速度和放慢 5 倍各试几遍
import fs from 'node:fs'; import http from 'node:http'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'
import { lab } from '../../../benchmarks/src/lab.mjs'
import { film, follow, jumps, worst, begins, stops, median, sleep } from './眼.mjs'

const here = path.dirname(fileURLToPath(import.meta.url)), up = path.join(here, '..'), NM = path.resolve(process.argv[2]), REPS = +(process.env.REPS ?? 3), tmp = fs.mkdtempSync(path.join(os.tmpdir(), '29-')), links = [[path.join(up, '..'), path.join(tmp, 'research')], [path.join(up, '../../src'), path.join(tmp, 'src')], [NM, path.join(tmp, 'node_modules')]]
const { build } = await import(pathToFileURL(path.join(NM, 'esbuild/lib/main.js'))); for (const [to, at] of links) fs.symlinkSync(to, at)
await build({ entryPoints: [path.join(tmp, 'research/experiments/27-late-landing/app.jsx')], absWorkingDir: tmp, preserveSymlinks: true, bundle: true, minify: true, format: 'esm', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, outfile: path.join(tmp, 'app.js'), logLevel: 'error' })
const HTML = { '/': `<!doctype html><meta charset="utf-8"><style>${fs.readFileSync(path.join(up, '27-late-landing/style.css'))}</style><div id="root"></div><script type="module" src="/app.js"></script>`, '/own': '<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#fff}div{position:absolute;left:60px;top:60px;width:120px;height:120px;border-radius:12px;will-change:translate}</style><div data-ink="蓝"></div>' }
const js = fs.readFileSync(path.join(tmp, 'app.js')); fs.rmSync(tmp, { recursive: true, force: true }); const srv = http.createServer((q, s) => { const p = q.url.split('?')[0]; s.setHeader('content-type', p === '/app.js' ? 'text/javascript' : 'text/html'); s.end(p === '/app.js' ? js : HTML[p] ?? '') }).listen(0, '127.0.0.1'); await new Promise(r => srv.once('listening', r)); const at = p => `http://127.0.0.1:${srv.address().port}${p}`

// 先考存下来的：实验 27 在 M4 那台录的每一帧，每一格 5 遍
const kept = (how, only) => JSON.parse(fs.readFileSync(path.join(up, '../datasets/27-late-landing.frames.json'))).filter(c => c.how === how && (!only || `${c.cond}/${c.build}/${c.name}` === only)).flatMap(c => {
  const late = median(c.frames.filter(f => f.b != null).map(f => f.t - f.b)), clicks = c.marks.filter(m => m[0] === '点').map(m => m[1]).slice(-5)
  return c.reps.map((r, i) => { const p = c.frames.filter(f => f.t >= clicks[i] - 120 && f.t < Math.min(clicks[i] + 1700, (clicks[i + 1] ?? Infinity) - 150) && !(r.log.done && f.t > r.log.done)).map(f => ({ t: f.t, T: f.b ?? f.t - late, v: [f.x, f.y] })), l = jumps(p); return { jump: worst(l)[0], first: begins(p, clicks[i]), stop: stops(p) } })
})
let L, bad = 0; const CSS = '[data-ink="蓝"]{background:#00f!important;color:transparent!important;border-color:#00f!important;box-shadow:none!important}[data-ink] *{visibility:hidden!important}'
// m：断口两边各拿几帧；写“字”的，照判卷里会换行的字来算
async function one(url, ready, go, wait, m) {
  const how = m === '字' ? [6, true] : [m]
  const page = await L.browser.newPage(); await page.goto(at(url)); await page.addStyleTag({ content: CSS }); await page.bringToFront(); await ready(page); await sleep(300); const { frames, marks } = await film(page, async () => { await go(page); await sleep(wait) }, ['蓝']); const start = frames[0].蓝[0] ?? frames.find(f => f.蓝.length).蓝[0], p = follow(frames, '蓝', start), t0 = marks.findLast(m => m[0] === '点')?.[1] ?? frames[0].t; await page.close()
  if (process.env.SHOW) fs.appendFileSync(process.env.SHOW, JSON.stringify({ t0, p: p.map(f => [f.t, f.T, f.v]), js: jumps(p, ...how), m }) + '\n')
  const l = jumps(p, ...how), [jump, when] = worst(l); return { jump, leap: worst(l, 3)[3], when: when - t0, first: begins(p, t0), stop: stops(p) }
}
const px = l => l.map(o => `${o.jump.toFixed(1)}${o.jump - o.leap > 1 ? `（容它顿一下，${o.leap.toFixed(1)}）` : ''}`).join('、'), say = (name, l, want) => { const ok = l.every(o => want(o.jump)); bad += !ok; console.log(ok ? '✓' : '✗', name, '跳', px(l), '看见动', l.map(o => o.first?.toFixed(0)).join('、'), '停', l.map(o => o.stop.toFixed(0)).join('、')) }
const times = async (n, f) => { const l = []; for (let i = 0; i < n; i++) l.push(await f()); return l }
// 实验 27 的一格：点一下圆盘，一口气搭 3000 张卡片，落点晚到就改；改完 0.12 秒再返回。照那边的办法，先热身 5 遍
const old = how => times(REPS, () => one('/', async p => { await p.waitForFunction('window.ready'); await p.evaluate(h => window.start(h, 'sync', [[120, 0, 0]]), how); await sleep(300); for (let i = 0; i < 5; i++) { await p.mouse.click(100, 60); await sleep(500); await p.evaluate(() => window.api.reset()); await sleep(200) } await p.evaluate(() => { document.querySelector('#disc').dataset.ink = '蓝' }) }, p => p.mouse.click(100, 60), 1300, 6))
const own = (go, wait, m, ...args) => laid(null, go, wait, m, ...args), laid = (set, go, wait, m, ...args) => one('/own', async p => { if (set) await p.evaluate(set, ...args) }, async p => { await p.evaluate(() => { performance.mark('go:点') }); await p.evaluate(go, ...args) }, wait, m)
const most = (name, l, want) => { const v = l.map(o => o.jump), ok = want(v); bad += !ok; console.log(ok ? '✓' : '✗', name, `${l.length} 遍，跳中位 ${median(v).toFixed(1)}，最少 ${Math.min(...v).toFixed(1)}，最多 ${Math.max(...v).toFixed(1)}`) }
try {
  most('27 存下来的 Motion 15（读屏、一口气搭、再返回）', kept('motion', '读屏/sync/再返回'), v => v.filter(x => x > 20).length >= 4); most('27 存下来的手写', kept('layer'), v => Math.max(...v) <= 2); most('27 存下来的引擎', kept('engine'), v => Math.max(...v) <= 2)
  L = await lab({ size: [1200, 860], args: ['--force-renderer-accessibility'] }); console.log('  现录的 Motion 15，开着读屏：跳', px(await old('motion'))); say('手写的另起一条，开着读屏', await old('layer'), x => x <= 2); say('引擎，开着读屏', await old('engine'), x => x <= 2); await L.close()
  L = await lab({ size: [1200, 860] }); say('手写的另起一条，平常', await old('layer'), x => x <= 2); say('引擎，平常', await old('engine'), x => x <= 2)
  // 走 900 像素、半秒；第二种走到 0.12 秒改主意，从那一刻的位置重新猛地起步。整条事先算好，不靠主线程半路接手：机器一忙，接手真的会晚两格，那就是真跳了
  const kick = turn => { const ease = q => { let a = 0, b = 1; for (let i = 0; i < 40; i++) { const s = (a + b) / 2; 3 * (1 - s) ** 2 * s * .16 + 3 * (1 - s) * s * s * .3 + s ** 3 < q ? a = s : b = s } return 3 * (1 - a) ** 2 * a + 3 * (1 - a) * a * a + a ** 3 }, p = ease(.24), D = turn ? 620 : 500, n = D / 4; document.querySelector('div').animate(Array.from({ length: n + 1 }, (_, i) => { const q = i * 4, u = ease(Math.min(1, (q - 120) / 500)), v = ease(q / 500), [x, y] = turn && q > 120 ? [900 * p + (200 - 900 * p) * u, 400 * p + (500 - 400 * p) * u] : [900 * v, 400 * v]; return { translate: `${x}px ${y}px` } }), { duration: D, fill: 'forwards' }) }
  say('起步很猛的缓动', await times(REPS * 2, () => own(kick, 1100, 6, false)), x => x <= 2); say('起步很猛，半路又来一次', await times(REPS * 2, () => own(kick, 1100, 6, true)), x => x <= 2)
  // 两份叠着淡入淡出，一起往右下走。字换了行数的，左上角对齐，一份窄高、一份宽矮：没有跳。一样大的两份，新的那份错开一截：跳了
  const pair = (same, dx, dy) => { const a = document.querySelector('div'), b = a.cloneNode(); a.after(b); a.style.cssText = 'width:250px;height:100px;border-radius:0'; b.style.cssText = `width:${same ? 250 : 560}px;height:${same ? 100 : 60}px;border-radius:0;opacity:0;margin:${dy}px 0 0 ${dx}px` }
  const fade = () => { const [a, b] = document.querySelectorAll('div'); for (const n of [a, b]) n.animate({ translate: ['0 0', '420px 260px'] }, { duration: 700, easing: 'cubic-bezier(.3, 0, .2, 1)', fill: 'forwards' }); a.animate({ opacity: [1, 0] }, { duration: 320, fill: 'forwards' }); b.animate({ opacity: [0, 1] }, { duration: 320, delay: 60, fill: 'both' }) }
  say('两份字淡入淡出，行数不同，一起走', await times(REPS * 2, () => laid(pair, fade, 1000, '字', false, 0, 0)), x => x <= 2); say('一样大的两份，淡到错开 60、40 像素的地方', await times(REPS * 2, () => laid(pair, fade, 1000, 6, true, 60, 40)), x => x > 2)
  // 弹簧走 900 像素，走到四成时横着断开 J 像素：断开的那一刻放两个关键帧，中间没有过渡
  const hole = (J, slow) => { const K = .014 / slow, f = q => 1 - (1 + K * q) * Math.exp(-K * q), n = 240, D = 900 * slow, cut = 145 * slow, key = (q, j) => ({ offset: q / D, translate: `${900 * f(q) + j}px ${300 * f(q)}px` }), l = Array.from({ length: n + 1 }, (_, i) => i / n * D); document.querySelector('div').animate([...l.filter(q => q < cut).map(q => key(q, 0)), key(cut, 0), key(cut, J), ...l.filter(q => q > cut).map(q => key(q, J))], { duration: D, fill: 'forwards' }) }
  for (const slow of [1, 5]) for (const J of [0, 3, 6, 12, 24, 48, -12, -48]) { const l = await times(REPS, () => own(hole, 1000 * slow, slow > 1 ? 8 : 6, J, slow)); console.log(`  断开 ${J} 像素${slow > 1 ? `，放慢 ${slow} 倍` : ''}：量到 ${px(l)}，在第 ${l.map(o => o.when.toFixed(0)).join('、')} 毫秒`) }
} finally { await L?.close(); srv.close() } console.log(bad ? `有 ${bad} 样判错，尺子不能用` : '都判对了'); process.exit(bad ? 1 : 0)
