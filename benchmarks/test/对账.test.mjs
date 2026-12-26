// 同一份 trace，DevTools 性能面板自己的引擎和我们的 analyse 各算一遍，主线程各类合计、上屏帧数要一致
// 现录一份一秒多的：DevTools 那套解析很慢，三秒多的 trace 在这台机器上一分钟都没算完，所以只对一份短的
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { lab, sleep } from '../src/lab.mjs'
import { analyse, load } from '../src/analyse.mjs'
import { engine } from '../src/devtools.mjs'

const RUNS = path.join(path.dirname(fileURLToPath(import.meta.url)), '../runs')
// 主线程带着动画，每按一下先排版再堵 60 毫秒：样式、排版、脚本、绘制、上屏的帧和丢的帧都有
const PAGE = `<style>i{position:absolute;width:200px;height:200px;background:#46f}</style><i id=m></i><div id=d>${'<p>要排的一行字</p>'.repeat(600)}</div><script>const go=t=>{m.style.left=(300+300*Math.sin(t/300))+'px';requestAnimationFrame(go)};requestAnimationFrame(go);let n=0;addEventListener('mousedown',()=>{d.style.width=(400+(++n%5)*30)+'px';window.h=d.offsetHeight;const t=performance.now();while(performance.now()-t<60);})</script>`
let L, E; before(async () => { L = await lab({ alone: false }) }); after(async () => { await E?.close(); await L?.close() }) // 比的是两种算法，不是快慢，所以不占实验台

test('和 DevTools 自己的引擎对账', { timeout: 120000 }, async () => {
  const r = await L.run('对账', { warm: 1, reps: 2, settle: 100, html: PAGE, each: async (page, step) => { await step('按'); await page.mouse.move(700, 500); await page.mouse.down(); await page.mouse.up(); await sleep(220) } })
  const file = path.join(r.dir, 'trace.json.gz'), ours = analyse(load(file)); E = await engine(); const t0 = Date.now(), theirs = await E.parse(file), took = Date.now() - t0
  const all = r => { const m = {}; for (const s of r.段) for (const [k, v] of Object.entries(s.分类)) m[k] = (m[k] ?? 0) + v; return m }, a = all(ours), b = all(theirs), rows = []
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const x = a[k] ?? 0, y = b[k] ?? 0; rows.push({ condition: '主线程·' + k, tool_ms: +x.toFixed(2), devtools_ms: +y.toFixed(2), diff_ms: +(x - y).toFixed(2) }) }
  // 两边帧的定义不同，按刷新信号对齐了再比：
  // 一、它的一“帧”从一次画到下一次画，中间那次刷新没有 DrawFrame 就并进前一帧（长 33 毫秒算两次）；我们每个刷新信号一行
  // 二、它把 DroppedFrame 带 hasPartialUpdate 的叫“只上了一部分”；这页只有主线程的动画，那几次刷新其实什么都没上屏，我们记“丢”
  // 三、主线程刚被堵住、刚放开的那两次，它可能标“空闲”或“丢”（浏览器补发的编号和真的那次落在同一刻），可原始事件里那一格有 DrawFrame。
  //     所以按时刻一次次对：它说上屏的，我们都得说上屏；我们说上屏、它没说的，那一格必须真的画过
  const raw = load(file), zero = Math.min(...raw.filter(e => e.name.startsWith('go:')).map(e => e.ts)), draws = raw.filter(e => e.name === 'DrawFrame').map(e => (e.ts - zero) / 1000), T = theirs.一格, drawn = t => draws.some(d => d >= t - .5 && d < t + T)
  const inside = r => r.帧.filter(f => f.t >= 0), bad = f => /丢|缺主线程/.test(f.状态)
  const mine = inside(ours), its = inside(theirs), lost = mine.filter(f => f.状态 === '丢'), shown = mine.filter(f => f.状态 === '好' || f.状态 === '缺主线程').map(f => f.t), itsBad = its.filter(bad), near = (l, t) => l.some(x => Math.abs(x - t) < 1)
  const itsShown = its.filter(f => f.状态 === '好').flatMap(f => Array.from({ length: Math.round(f.长 / T) }, (_, i) => f.t + i * T)), extra = shown.filter(t => !near(itsShown, t)), lacking = itsShown.filter(t => !near(shown, t))
  rows.push({ condition: '上屏的刷新次数', tool_frames: shown.length, devtools_frames: itsShown.length, settled_by_draw_events: extra.length }, { condition: '丢的刷新次数', tool_frames: lost.length, devtools_frames: itsBad.length }, { condition: '解析用时', events: ours.事件, devtools_ms: took })
  fs.writeFileSync(path.join(RUNS, '对账.json'), JSON.stringify({ file, 我们: ours.帧, 它: theirs.帧, rows }, null, 1))
  for (const r of rows.filter(r => 'diff_ms' in r)) assert.ok(Math.abs(r.diff_ms) <= Math.max(.3, r.devtools_ms * .02), `${r.condition}：我们 ${r.tool_ms}，DevTools ${r.devtools_ms}`)
  assert.deepEqual(lacking, [], '它说上屏、我们没说'); assert.ok(extra.every(drawn), '我们说上屏，可那一格没画过'); assert.ok(extra.length <= 4, `说法不同的有 ${extra.length} 次，太多了`)
  assert.equal(lost.length, itsBad.length, '丢的次数对不上'); assert.ok(lost.every(f => itsBad.some(x => Math.abs(x.t - f.t) < 1)), '丢的不是同一次刷新')
})
