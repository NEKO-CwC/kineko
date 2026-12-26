// 这台机器的刷新信号是不是真的、齐不齐：放 3 秒合成线程动画，数收到的信号和真正上屏的帧
import fs from 'node:fs'
import zlib from 'node:zlib'
import { launch, sleep } from '../src/chrome.mjs'
import { record } from '../src/trace.mjs'
const headless = process.argv.includes('--无头'), file = `/tmp/perf-base-vsync-${headless ? 'less' : 'head'}.json.gz`
const { browser, close } = await launch({ headless })
try {
  const page = (await browser.pages())[0]
  await page.setContent(`<style>body{margin:0;background:#111}i{position:absolute;width:300px;height:200px;border-radius:24px;background:linear-gradient(#f6a,#46f);will-change:transform}</style>${'<i></i>'.repeat(6)}<script>
    document.querySelectorAll('i').forEach((e,n)=>e.animate([{transform:'translate('+n*40+'px,0)'},{transform:'translate('+(700-n*40)+'px,480px)'}],{duration:900+n*60,iterations:1e9,direction:'alternate',easing:'ease-in-out'}))</script>`)
  await sleep(800)
  const r = await record(browser, file, async () => { const t = performance.now(); await sleep(3000); return performance.now() - t })
  const env = await page.evaluate(() => ({ view: [innerWidth, innerHeight, devicePixelRatio], vis: document.visibilityState, focus: document.hasFocus() }))
  const ev = JSON.parse(zlib.gunzipSync(fs.readFileSync(file))).traceEvents
  const lanes = {}; for (const e of ev) if (e.ph === 'M' && e.name === 'thread_name') lanes[e.pid + ':' + e.tid] = e.args.name
  const names = {}; for (const e of ev) names[e.name] = (names[e.name] ?? 0) + 1
  const ticks = ev.filter(e => e.name === 'ExternalBeginFrameSource::OnBeginFrame').map(e => e.args.begin_frame_args?.frame_time_us ?? e.ts).sort((a, b) => a - b)
  const uniq = [...new Set(ticks)], gaps = uniq.slice(1).map((t, i) => (t - uniq[i]) / 1000)
  const st = {}; for (const e of ev) if (e.name === 'PipelineReporter' && e.ph === 'b') { const a = e.args.frame_reporter ?? e.args.chrome_frame_reporter; const k = [a.state.replace('STATE_', ''), a.frame_type ?? '', a.affects_smoothness ? '影响流畅' : ''].join(' '); st[k] = (st[k] ?? 0) + 1 }
  const q = p => gaps.slice().sort((a, b) => a - b)[Math.floor(gaps.length * p)]
  console.log(JSON.stringify({ 模式: headless ? '无头' : '有头', 录了毫秒: Math.round(r.result), 丢数据: r.lost, 环境: env, 事件: ev.length, 文件KB: Math.round(fs.statSync(file).size / 1024) }))
  console.log('刷新信号', uniq.length, '应有约', Math.round(r.result / 16.67), '间隔毫秒 最小/中位/九五/最大', q(0)?.toFixed(2), q(.5)?.toFixed(2), q(.95)?.toFixed(2), gaps.length ? Math.max(...gaps).toFixed(2) : '')
  console.log('帧报告', JSON.stringify(st)); console.log('DisplayLink 失败', ev.filter(e => /DisplayLinkMac failed/.test(e.name)).length)
  console.log('显卡事件', JSON.stringify(Object.fromEntries(Object.entries(names).filter(([k]) => /gpu|dawn|graphite|raster/i.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 14))))
} finally { await close() }
