// 01 · 目标页闲时备到哪一步最划算
//   node research/experiments/01-prepare-ladder.mjs                 八阶 × 2500 个元素，再加变体；写 research/datasets/01-prepare-ladder.json
//   node research/experiments/01-prepare-ladder.mjs 600 r1 r5 …     只量这几阶（元素数在前），结果并进同一个文件
//   node research/experiments/01-prepare-ladder.mjs weigh           每一阶多占几层、多少图块内存（不量时间）
//   node research/experiments/01-prepare-ladder.mjs spin            目标页里有个一直转的圈，静止时每一阶出不出帧
//   node research/experiments/01-prepare-ladder.mjs check           不量时间，只看对不对：点之前看不见目标页，点之后每一阶画面一样
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { lab, sleep, median } from '../../benchmarks/src/lab.mjs'
import { load, analyse } from '../../benchmarks/src/analyse.mjs'
import { snapshot } from '../../benchmarks/src/memory.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(HERE, '../datasets/01-prepare-ladder.json'), RAW = path.join(HERE, '../datasets/01-prepare-ladder.raw.json')
export const RUNGS = {
  r0: '不在 DOM，点时 append', r1: 'display:none', r2: 'content-visibility:hidden，闲时强制排过版', r3: 'visibility:hidden', r4: '压在当前页底下', r5: 'opacity .001 + will-change，在最上面', r6: '同 5，但移到窗口外 200vw', r7: '同 5，动画已建好、停在首帧',
  r2n: '2 的变体：闲时没强制排版', r2o: '2 的变体：只读它自己的 offsetHeight', r4w: '4 的变体：加 will-change', r5z: '5 的变体：opacity 0', r5p: '5 的变体：点时顺手改 pointer-events', r5n: '5 的变体：不加 will-change', r5d: '5 的变体：闲时先 img.decode()',
}
const LADDER = ['r0', 'r1', 'r2', 'r5', 'r7', 'r4', 'r3', 'r6'], EXTRA = ['r5z', 'r4w', 'r5p', 'r2n', 'r2o', 'r5n']

const html = `<!doctype html><meta charset=utf-8><style>
*{box-sizing:border-box}html,body{margin:0;height:100%;overflow:hidden;font:15px/1.6 system-ui;color:#222;background:#ddd}
#home{position:absolute;inset:0;overflow:hidden;background:#f1f1f5;z-index:0;padding:32px;display:grid;grid-template-columns:repeat(4,1fr);gap:20px;align-content:start}
.card{background:#fff;border-radius:16px;box-shadow:0 6px 24px rgba(0,0,0,.14);padding:16px}.card h3{margin:0 0 6px;font-size:16px}.card p{margin:0 0 10px;color:#555;font-size:13px}
.t{position:absolute;inset:0;z-index:1}.page{position:absolute;inset:0;overflow-y:auto;background:#fff;padding:32px 64px}
.page h1{font-size:34px;margin:0 0 8px}.page h2{font-size:22px;margin:28px 0 8px}.gal{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
.gal img{width:100%;height:210px;object-fit:cover;border-radius:14px;box-shadow:0 8px 28px rgba(0,0,0,.2);display:block}
.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}button{font:inherit;border:0;border-radius:999px;padding:4px 14px;background:#e45b8f;color:#fff}
</style><div id=home></div><script>
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
const W = 'the page opens from a card and grows until it fills window while reader keeps place between list detail motion follows finger settles softly without jump every surface shares one light shadow paper rhythm stable quiet 页面 从 卡片 放大 成 整页 途中 可以 打断 返回 时 收回 原处 图片 标题 段落'.split(' ')
const say = n => { let s = ''; for (let i = 0; i < n; i++) s += (i ? ' ' : '') + W[(rnd() * W.length) | 0]; return s }
const mk = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids); return e }
const card = () => mk('div', 'card', mk('h3', '', say(4)), mk('p', '', say(16)), mk('button', '', say(1)))
for (let i = 0; i < 16; i++) home.append(card())
const blobs = []
async function draw() { for (let k = 0; k < 6; k++) { const c = Object.assign(document.createElement('canvas'), { width: 800, height: 600 }), g = c.getContext('2d'), l = g.createLinearGradient(0, 0, 800, 600)
  l.addColorStop(0, 'hsl(' + k * 57 + ' 70% 60%)'); l.addColorStop(1, 'hsl(' + (k * 57 + 90) + ' 60% 35%)'); g.fillStyle = l; g.fillRect(0, 0, 800, 600)
  for (let i = 0; i < 900; i++) { g.fillStyle = 'hsla(' + rnd() * 360 + ' 70% 60% / .35)'; g.beginPath(); g.arc(rnd() * 800, rnd() * 600, 3 + rnd() * 34, 0, 7); g.fill() }
  blobs.push(await new Promise(r => c.toBlob(r, 'image/jpeg', .85))) } }
let T, urls = [], imgs = [], anim = null, rung = null, label = ''
async function build(n) { // 每一遍都是新的节点、新的图片地址：排版、光栅化、解码都不沾上一遍的光。这一步（脚本造节点、图片下载）不算进“备”
  urls = blobs.map(b => URL.createObjectURL(b)); imgs = urls.map(u => { const i = new Image(); i.src = u; return i })
  const p = mk('div', 'page', mk('h1', '', say(6)), mk('p', '', say(24)), mk('div', 'gal', ...imgs)); T = mk('div', 't', p); let c = T.getElementsByTagName('*').length + 1
  while (c + 23 <= n) { p.append(mk('h2', '', say(5)), mk('p', '', say(20), mk('a', '', say(2)), say(14), mk('b', '', say(2)), say(8)), mk('ul', '', ...Array.from({ length: 5 }, () => mk('li', '', say(9)))), mk('div', 'cards', card(), card(), card())); c += 23 }
  while (c < n) { p.append(mk('p', '', say(12))); c++ }
  await Promise.all(imgs.map(i => i.complete ? 0 : new Promise(r => i.onload = r))); return T.getElementsByTagName('*').length + 1 }
const S = o => { Object.assign(T.style, o) }, put = () => document.body.append(T), deep = () => T.firstChild.lastElementChild.offsetHeight
const WC = { willChange: 'transform,opacity' }, LIFT = { opacity: '.001', pointerEvents: 'none', ...WC }, CV = { contentVisibility: 'hidden', pointerEvents: 'none' }
const KF = [{ transform: 'scale(.92)', opacity: .5 }, { transform: 'none', opacity: 1 }], OPT = { duration: 400, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'both' }
const PREP = {
  r0() {}, r1() { S({ display: 'none' }); put() }, r2() { S(CV); put(); deep() }, r2n() { S(CV); put() }, r2o() { S(CV); put(); T.offsetHeight }, r3() { S({ visibility: 'hidden' }); put() }, r4() { S({ zIndex: -1 }); put() }, r4w() { S({ zIndex: -1, ...WC }); put() },
  r5() { S(LIFT); put() }, r5p() { S(LIFT); put() }, r5z() { S({ ...LIFT, opacity: '0' }); put() }, r5n() { S({ ...LIFT, willChange: '' }); put() }, async r5d() { await Promise.all(imgs.map(i => i.decode())); S(LIFT); put() }, r6() { S({ transform: 'translateX(200vw)', ...WC }); put() },
  r7() { S({ pointerEvents: 'none', ...WC }); put(); anim = T.animate([{ transform: 'scale(.92)', opacity: .001 }, { transform: 'scale(.92)', opacity: .5, offset: .0001 }, { transform: 'none', opacity: 1 }], OPT); anim.pause() },
}
const vis = () => S({ contentVisibility: 'visible' }), one = () => S({ opacity: '1' }), up = () => S({ zIndex: 10 })
const SHOW = { r0: put, r1: () => S({ display: 'block' }), r2: vis, r2n: vis, r2o: vis, r3: () => S({ visibility: 'visible' }), r4: up, r4w: up, r5: one, r5z: one, r5n: one, r5d: one, r5p: () => S({ opacity: '1', pointerEvents: 'auto' }), r6: () => S({ transform: 'none' }) }
addEventListener('click', () => { if (!rung) return; performance.mark('go:' + label); const k = rung; rung = null; if (k === 'r7') anim.play(); else { SHOW[k](); anim = T.animate(KF, OPT) } })
async function prep(k) { await PREP[k](); rung = k }
function tear() { anim?.cancel(); anim = null; T?.remove(); T = null; urls.forEach(u => URL.revokeObjectURL(u)); rung = null }
</script>`

const cycle = async (page, step, k, n, hot, still) => {
  await page.evaluate(n => build(n), n); await sleep(20)
  await step('备'); await page.evaluate(k => prep(k), k); await sleep(270)
  await step('静'); await sleep(still); await step('按')
  await page.evaluate(n => { label = n }, (hot ? '热身 ' : '') + '点'); await page.mouse.click(640, 400); await sleep(440)
  await step('拆'); await page.evaluate(() => tear()); await sleep(30)
}
// 新页面里头几遍都慢，先不录、同一阶同样大小走 3 遍（等的时间短些，活一样多），录起来再丢掉第 1 遍
const warmup = async (page, k, n) => { for (let i = 0; i < 3; i++) { await page.evaluate(n => build(n), n); await page.evaluate(k => prep(k), k); await sleep(170); await page.mouse.click(640, 400); await sleep(210); await page.evaluate(() => tear()); await sleep(20) } }

// 工具给的是合计。这里从同一份 trace 里补：点了以后最后一块图块、最后一张图是什么时候好的，GPU 进程里真正画图块的时间，静止时画了几次
function more(dir) {
  const ev = load(dir + '/trace.json.gz'), marks = ev.filter(e => e.name.startsWith('go:') && 'IiR'.includes(e.ph) && e.cat.includes('user_timing')), pid = marks[0].pid, ms = v => Math.round(v / 10) / 100
  const X = ev.filter(e => e.ph === 'X'), mine = X.filter(e => e.pid === pid), draws = ev.filter(e => e.name === 'DrawFrame' && e.pid === pid), by = re => mine.filter(e => re.test(e.name)), ticks = ev.filter(e => e.name === 'BeginFrame' && e.pid === pid), mains = ev.filter(e => e.name === 'BeginMainThreadFrame' && e.pid === pid)
  const ras = by(/^RasterTask$/), dec = by(/^ImageDecodeTask$/), lay = by(/^Layout$/), sty = by(/^UpdateLayoutTree$/), gr = X.filter(e => e.pid !== pid && e.name === 'RendererRasterWorker') // GPU 进程主线程上替页面画图块、传图片的任务
  return marks.slice(0, -1).map((m, i) => { const a = m.ts, z = marks[i + 1].ts, cut = l => l.filter(e => e.ts >= a && e.ts < z), sum = l => ms(l.reduce((s, e) => s + (e.dur ?? 0), 0)), end = l => l.length ? ms(Math.max(...l.map(e => e.ts + (e.dur ?? 0))) - a) : null, R = cut(ras), D = cut(dec), G = cut(gr)
    return { name: m.name.slice(3), tiles: R.length, raster_ms: sum(R), last_tile_ms: end(R), decodes: D.length, decode_ms: sum(D), last_decode_ms: end(D), gpu_raster_ms: sum(G), last_gpu_raster_ms: end(G), draws: cut(draws).length, ticks: cut(ticks).length, mains: cut(mains).length, laid: cut(lay).map(e => [e.args.beginData?.dirtyObjects, e.args.beginData?.totalObjects, ms(e.dur)]), styled: cut(sty).map(e => [e.args.elementCount, ms(e.dur)]) } })
}

function rowsOf(dir, segs, k, n, near) { // 一遍一行
  const m = more(dir), out = []; let i = 0; const next = p => { while (i < segs.length && segs[i].名 !== p) i++; return i < segs.length ? [segs[i], m[i++]] : null }
  for (;;) { const b = next('备'), s = next('静'), h = next('点'); if (!b || !s || !h) break; const c = h[0].分类
    out.push({ rung: k, elements: n, run: path.basename(dir), others_measuring: near, first_frame_ms: h[0].到第一帧, main_ms: h[0].主线程, longest_ms: h[0].最长[0]?.长, longest_split: h[0].最长[0]?.分类, script_ms: c.脚本 ?? 0, style_ms: c.样式 ?? 0, layout_ms: c.排版 ?? 0, prepaint_ms: c.预绘 ?? 0, paint_ms: c.绘制 ?? 0, layerize_ms: c.分层 ?? 0, commit_ms: c.提交 ?? 0, ...Object.fromEntries(Object.entries(h[1]).filter(([k]) => k !== 'name').map(([k, v]) => ['click_' + k, v])), gpu_process_ms: h[0].GPU进程, frames: h[0].帧,
      prep_main_ms: b[0].主线程, prep_longest_ms: b[0].最长[0]?.长, prep_split: b[0].分类, prep_tiles: b[1].tiles, prep_raster_ms: b[1].raster_ms, prep_gpu_raster_ms: b[1].gpu_raster_ms, prep_decodes: b[1].decodes, prep_laid: b[1].laid, prep_styled: b[1].styled, prep_last_tile_ms: b[1].last_tile_ms, prep_last_decode_ms: b[1].last_decode_ms,
      still_ms: s[0].长, still_ticks: s[1].ticks, still_mains: s[1].mains, still_draws: s[1].draws, still_main_ms: s[0].主线程, still_tiles: s[1].tiles, still_decodes: s[1].decodes }) }
  return out
}

// content-visibility:hidden 的子树要怎么读才真的排版：读它自己不管用，要读它里面的元素
const probeCV = async n => { await build(n); S(CV); put(); const e = T.firstChild.lastElementChild, t = f => { const a = performance.now(); const v = f(); return [+(performance.now() - a).toFixed(1), v] }, [own_ms] = t(() => T.offsetHeight), [inner_ms, inner_height] = t(() => e.offsetHeight), [again_ms] = t(() => e.getBoundingClientRect().height), out = { own_ms, inner_ms, again_ms, inner_height, checkVisibility: e.checkVisibility() }; tear(); return out }

// 量一阶：新开一个页面，不录先走 3 遍，录起来再走 1 遍不算数，然后 5 遍算数
export async function measure(L, k, n, reps = 5) {
  const t0 = Date.now(); let probe = null
  const r = await L.run('01-' + k + '-' + n, { html, reps, warm: 1, settle: 200, setup: async page => { await page.evaluate(() => draw()); await page.mouse.move(640, 400); await page.evaluate(() => { label = '暖' }); await warmup(page, k, n); if (k === 'r2') probe = await page.evaluate(probeCV, n) }, each: (page, step, i) => cycle(page, step, k, n, i < 0, i === 0 ? 1000 : 110) })
  return { segs: r.段, near: r.同时还有几个在量 ?? 0, held_s: (Date.now() - t0) / 1000, errors: r.页面报错, lost: r.丢数据, env: r.环境, dir: r.dir, probe }
}

// 不量时间的部分：图层数，和“点之前看不见、点之后画面都一样”
export async function look(list, n) {
  const L = await lab({ alone: false }), res = {}
  try {
    const page = await L.browser.newPage(), cmp = await L.browser.newPage(); await page.bringToFront(); await page.setContent(html, { waitUntil: 'load' }); await page.evaluate(() => draw()); await page.mouse.move(640, 400)
    const count = async () => { const s = await snapshot(page); fs.rmSync(s.堆文件, { force: true }); return { layers: s.图层.数, tile_mb: +(s.显存.本页图块 / 2 ** 20).toFixed(1) } }
    const shot = () => page.screenshot({ encoding: 'base64' }), diff = (a, b) => cmp.evaluate(async (a, b) => { const px = async s => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = new OffscreenCanvas(i.width, i.height), g = c.getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height).data }; const [x, y] = [await px(a), await px(b)]; let m = 0, k = 0; for (let i = 0; i < x.length; i++) { const d = Math.abs(x[i] - y[i]); if (d > m) m = d; if (d > 2) k++ } return { max: m, share: k / x.length } }, a, b)
    await sleep(200); const home = await shot(), base = await count(); let ref
    for (const k of list) {
      await page.evaluate(n => { seed = 7; return build(n) }, n); await page.evaluate(k => prep(k), k); await sleep(500); const own = await count(), before = await shot()
      const box = await page.evaluate(() => { const e = T.firstChild.querySelector('ul'); return { checkVisibility: e.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true, opacityProperty: true }) } })
      await page.evaluate(() => { label = 'x' }); await page.mouse.click(640, 400); await sleep(700); const after = await shot(); ref ??= after
      res[k] = { ...own, home_layers: base.layers, home_tile_mb: base.tile_mb, before: await diff(home, before), after: await diff(ref, after), ...box }; await page.evaluate(() => tear()); await sleep(120)
    }
  } finally { await L.close() }
  return res
}

// 备好以后多占多少图块内存：每一阶开一个新页面，免得算进上一阶还没放掉的贴图
export async function weigh(list, n) {
  const L = await lab({ alone: false }), res = {}
  try { for (const k of ['home', ...list]) { const page = await L.browser.newPage(); await page.setContent(html, { waitUntil: 'load' }); await page.evaluate(() => draw()); await sleep(150); if (k !== 'home') { await page.evaluate(n => build(n), n); await page.evaluate(k => prep(k), k) } await sleep(500); const s = await snapshot(page); fs.rmSync(s.堆文件, { force: true }); await page.close(); res[k] = { layers: s.图层.数, tile_mb: +(s.显存.本页图块 / 2 ** 20).toFixed(1) } } } finally { await L.close() }
  return res
}

// 目标页里要是有一个一直转的 CSS 动画（加载圈、骨架屏），备在每一阶时，静止的那一秒会不会跟着出帧
export async function spin(list, n) {
  const L = await lab(), out = {}
  try {
    const r = await L.run('01-spin', { html: html.replace('</style>', '@keyframes z{to{transform:rotate(1turn)}}.z{width:40px;height:40px;border:4px solid #e45b8f;border-top-color:#eee;border-radius:50%;animation:z 1s linear infinite}</style>'), reps: 1, warm: 0, setup: async page => { await page.evaluate(() => draw()); await warmup(page, 'r5', n) },
      each: async (page, step) => { for (const k of list) { await page.evaluate(async n => { await build(n); T.firstChild.firstChild.after(mk('div', 'z')) }, n); await step('备 ' + k); await page.evaluate(k => prep(k), k); await sleep(350); await step('静 ' + k); await sleep(1000); await step('拆 ' + k); await page.evaluate(() => tear()); await sleep(60) } } })
    const m = more(r.dir); r.段.forEach((s, i) => { if (s.名.startsWith('静 ')) out[s.名.slice(2)] = { still_ms: s.长, draws: m[i].draws, begin_frames: m[i].ticks, main_frames: m[i].mains, main_ms: s.主线程, gpu_process_ms: s.GPU进程 } })
  } finally { await L.close(); process.removeAllListeners('exit') }
  return out
}

const span = (l, f) => { const v = l.map(f).filter(x => x != null); return v.length ? { mid: median(v), lo: Math.min(...v), hi: Math.max(...v) } : { mid: null, lo: null, hi: null } }
export function tidy({ rows, weight: seen = {}, spinner = {} }) { // 一行一个条件，毫秒；取中位数，附最小最大
  const keys = [...new Set(rows.map(r => r.elements + ' ' + r.rung))], order = Object.keys(RUNGS)
  return keys.map(key => { const l = rows.filter(r => r.elements + ' ' + r.rung === key), { rung, elements } = l[0], f = span(l, r => r.first_frame_ms), m = span(l, r => r.main_ms), g = span(l, r => r.longest_ms), y = span(l, r => Math.max(r.first_frame_ms ?? 0, r.click_last_tile_ms ?? 0, r.click_last_decode_ms ?? 0)), p = span(l, r => r.prep_longest_ms), mid = k => median(l.map(r => r[k])), quiet = l.reduce((s, r) => s + r.still_ms, 0)
    return { rung, elements, what: RUNGS[rung], reps: l.length, others_measuring: Math.max(...l.map(r => r.others_measuring ?? 0)), first_frame_ms: f.mid, first_frame_min_ms: f.lo, first_frame_max_ms: f.hi, complete_ms: y.mid, complete_max_ms: y.hi, click_main_ms: m.mid, click_longest_task_ms: g.mid, click_longest_task_max_ms: g.hi, click_style_ms: mid('style_ms'), click_layout_ms: mid('layout_ms'), click_prepaint_ms: mid('prepaint_ms'), click_paint_ms: mid('paint_ms'), click_commit_ms: mid('commit_ms'), click_raster_tasks: mid('click_tiles'), click_raster_ms: mid('click_raster_ms'), click_gpu_raster_ms: mid('click_gpu_raster_ms'), click_decode_tasks: mid('click_decodes'), click_decode_ms: mid('click_decode_ms'),
      frames_dropped_or_partial_total: l.reduce((s, r) => s + r.frames.丢 + r.frames.缺主线程, 0), prep_main_ms: mid('prep_main_ms'), prep_longest_task_ms: p.mid, prep_longest_task_max_ms: p.hi, prep_layout_ms: median(l.map(r => r.prep_split.排版 ?? 0)), prep_raster_tasks: mid('prep_tiles'), prep_raster_ms: mid('prep_raster_ms'), prep_decode_tasks: mid('prep_decodes'), still_watched_ms: Math.round(quiet), still_draws: l.reduce((s, r) => s + r.still_draws, 0), still_begin_frames: l.reduce((s, r) => s + r.still_ticks, 0), still_main_ms_per_s: +(l.reduce((s, r) => s + r.still_main_ms, 0) / quiet * 1000).toFixed(2),
      extra_layers: seen[rung] ? seen[rung].layers - seen.home.layers : null, extra_tile_memory_mb: seen[rung] ? +(seen[rung].tile_mb - seen.home.tile_mb).toFixed(1) : null, spinner_draws_per_s: spinner[rung]?.draws ?? null } }).sort((a, b) => b.elements - a.elements || order.indexOf(a.rung) - order.indexOf(b.rung))
}
const read = () => { try { return JSON.parse(fs.readFileSync(RAW, 'utf8')) } catch { return { env: null, rows: [], weight: {} } } }
const save = d => { fs.writeFileSync(RAW, JSON.stringify(d)); fs.writeFileSync(OUT, '[\n' + tidy(d).map(r => JSON.stringify(r)).join(',\n') + '\n]\n') }

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [first, ...rest] = process.argv.slice(2)
  if (first === 'check') { const seen = await look(rest.length > 1 ? rest.slice(1) : [...LADDER, ...EXTRA], +rest[0] || 2500); for (const [k, v] of Object.entries(seen)) console.log(k, '图层', v.layers, '/', v.home_layers, '图块 MB', v.tile_mb, '/', v.home_tile_mb, '点前', JSON.stringify(v.before), '点后', JSON.stringify(v.after), 'checkVisibility', v.checkVisibility) }
  else if (first === 'weigh') { const w = await weigh(rest.length > 1 ? rest.slice(1) : [...LADDER, ...EXTRA], +rest[0] || 2500), d = read(); delete d.look; d.weight = { ...d.weight, ...w }; save(d); console.log(w) }
  else if (first === 'spin') { const w = await spin(rest.length > 1 ? rest.slice(1) : ['r1', 'r2', 'r3', 'r4', 'r5', 'r5z', 'r6', 'r7'], +rest[0] || 600), d = read(); d.spinner = w; save(d); console.log(w) }
  else if (first === 'redo') { // 不重跑，从存下的 trace 重算这几次运行（benchmarks/runs 里的目录名），替掉同一格原来的数；不给名字就把现有的全部重算
    const runs = rest.length ? rest : [...new Set(read().rows.map(r => r.run))], fresh = runs.flatMap(run => { const dir = path.join(HERE, '../../benchmarks/runs', run), [, k, n] = run.match(/-01-(r\w+)-(\d+)$/), old = JSON.parse(fs.readFileSync(dir + '/result.json', 'utf8')); return rowsOf(dir, analyse(load(dir + '/trace.json.gz')).段, k, +n, old.同时还有几个在量 ?? 0) })
    const d = read(), key = r => r.rung + ' ' + r.elements, got = new Set(fresh.map(key)); d.rows = d.rows.filter(r => !got.has(key(r))).concat(fresh); save(d)
  } else {
    const n = +first || 2500, list = rest.length ? rest : [...LADDER, ...EXTRA]
    // 八阶用同一个浏览器、挨着量，互相能比。先只量，解析成表放到让出实验台以后。一轮最多占 110 秒，剩的时间不够一格就停
    const L = await lab(), t0 = Date.now(), done = []
    try { for (const k of list) { if (Date.now() - t0 > 96.5e3) { console.log('时间不够，没量：', list.slice(done.length).join(' ')); break }
      const r = await measure(L, k, n); done.push([k, r]); console.log(new Date().toTimeString().slice(0, 8), k, n, '用', r.held_s, '秒，报错', r.errors.length, '丢数据', r.lost, path.basename(r.dir), r.probe ? '读哪个元素才排版 ' + JSON.stringify(r.probe) : '') }
    } finally { await L.close(); process.removeAllListeners('exit') } // lab() 挂的 exit 不看锁现在是谁的就删，退出时会删掉别人的，这里摘掉
    console.log('共占', (Date.now() - t0) / 1000, '秒')
    const rows = done.map(([k, r]) => [k, r, rowsOf(r.dir, r.segs, k, n, r.near)]), d = read(); d.env = { date: new Date().toString().slice(0, 24), machine: 'M4 MacBook Air，用电池', headless: true, ...done.at(-1)?.[1].env }
    for (const [k, r, l] of rows) { d.rows = d.rows.filter(x => !(x.rung === k && x.elements === n)).concat(l); if (r.probe) d.probe = r.probe } save(d)
    for (const [k, , l] of rows) { const t = tidy({ rows: l })[0]; console.log(k, n, '首帧', t.first_frame_ms, `(${t.first_frame_min_ms}–${t.first_frame_max_ms})`, '最长', t.click_longest_task_ms, '图块', t.click_raster_tasks, '解码', t.click_decode_tasks, '| 备最长', t.prep_longest_task_ms, '| 静止画', t.still_draws, '信号', t.still_begin_frames) }
  }
}
