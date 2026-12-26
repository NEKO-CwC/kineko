// 把一份 trace 变成数：用 Chrome 自带的 DevTools 解析引擎（性能面板用的那套），版本永远和被测的浏览器一致
import fs from 'node:fs'
import zlib from 'node:zlib'
import { launch, sleep } from './chrome.mjs'

// ---- 这个函数在 devtools:// 页面里跑，外面的变量一个都用不到 ----
const digest = async () => {
  const T0 = performance.now(), took = {}, lap = k => { took[k] = Math.round(performance.now() - T0) }
  const T = await import('devtools://devtools/bundled/models/trace/trace.js')
  const ev = JSON.parse(globalThis.__s.join('')); globalThis.__s = null; ev.sort((a, b) => a.ts - b.ts); lap('读入')
  const marks = ev.filter(e => e.name.startsWith('go:') && e.cat.includes('user_timing') && 'IiR'.includes(e.ph)); if (!marks.length) throw new Error('trace 里没有 go: 开头的记号')
  const pid = marks[0].pid, zero = marks[0].ts, ms = v => Math.round(v / 10) / 100, at = ts => ms(ts - zero)
  // 被测页面：记号在哪个进程，就看哪个进程里画得最多的那棵图层树
  const cnt = {}; for (const e of ev) if (e.name === 'DrawFrame' && e.pid === pid) cnt[e.args.layerTreeId] = (cnt[e.args.layerTreeId] ?? 0) + 1
  const tree = +Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]?.[0], frame = ev.find(e => e.name === 'SetLayerTreeId' && e.pid === pid && e.args.data.layerTreeId === tree)?.args.data.frame ?? 'x'
  // 从浏览器级目标开录时 TracingStartedInBrowser 是空的，引擎会抛错，这里补上
  let s = ev.find(e => e.name === 'TracingStartedInBrowser')
  if (!s) ev.unshift(s = { name: 'TracingStartedInBrowser', cat: 'disabled-by-default-devtools.timeline', ph: 'I', s: 't', pid, tid: marks[0].tid, ts: ev[0].ts, args: {} })
  if (!s.args?.data) s.args = { data: { frameTreeNodeId: 1, persistentIds: true, frames: [{ frame, url: 'http://localhost/', name: '', processId: pid, isInPrimaryMainFrame: true, isOutermostMainFrame: true }] } }
  const H = T.Handlers.ModelHandlers, need = new Set(), add = n => { if (need.has(n)) return; need.add(n); H[n].deps?.().forEach(add) }; ['Meta', 'Renderer', 'Frames'].forEach(add) // 只要这几个：全开会连性能建议一起算，慢好几倍
  const model = new T.TraceModel.Model(Object.fromEntries([...need].map(n => [n, H[n]]))); lap('建模型 ' + [...need].join(' ')); await model.parse(ev, {}); lap('引擎解析'); const d = model.parsedTrace(0).data
  const lanes = {}; for (const e of ev) if (e.ph === 'M' && e.name === 'thread_name') lanes[e.pid + ':' + e.tid] = e.args.name
  const lane = e => lanes[e.pid + ':' + e.tid] ?? ''
  const KIND = { 脚本: 'FunctionCall EvaluateScript EventDispatch TimerFire FireAnimationFrame RunMicrotasks v8.run v8.callFunction v8.compile FireIdleCallback HandlePostMessage', 回收: 'MajorGC MinorGC V8.GCFinalizeMC V8.GCScavenger BlinkGC.AtomicPhase', 样式: 'UpdateLayoutTree RecalculateStyles ParseAuthorStyleSheet', 排版: 'Layout', 命中: 'HitTest', 预绘: 'PrePaint', 绘制: 'Paint PaintImage', 分层: 'Layerize UpdateLayerTree', 提交: 'Commit' }
  const kind = {}; for (const [k, v] of Object.entries(KIND)) for (const n of v.split(' ')) kind[n] = k
  // 主线程：引擎给的调用树，每一刻算在最里层、认得出的那一类上
  const main = [...d.Renderer.processes.get(pid).threads.values()].find(t => t.name === 'CrRendererMain'), self = [], tasks = []
  const walk = (n, k, sum) => { const e = n.entry; k = kind[e.name] ?? k; let t = e.ts; const end = e.ts + (e.dur ?? 0), put = (a, z) => { self.push([a, z, k]); sum[k] = (sum[k] ?? 0) + z - a }; for (const c of n.children) { if (c.entry.ts > t) put(t, c.entry.ts); walk(c, k, sum); t = Math.max(t, c.entry.ts + (c.entry.dur ?? 0)) } if (end > t) put(t, end) }
  const calls = n => n.entry.name === 'FunctionCall' ? [n.entry.args?.data?.functionName || '匿名'] : n.children.flatMap(calls)
  for (const r of main.tree.roots) { const sum = {}; walk(r, '其他', sum); tasks.push({ ts: r.entry.ts, dur: r.entry.dur ?? 0, sum, fns: r.entry.dur > 800 ? [...new Set(calls(r))].slice(0, 4) : [] }) }
  const union = f => { const o = []; for (const e of ev) if (e.ph === 'X' && f(e)) { const a = e.ts, z = e.ts + (e.dur ?? 0), l = o.at(-1); if (l && a <= l[1]) l[1] = Math.max(l[1], z); else o.push([a, z]) } return o }
  const over = (list, a, z) => list.reduce((s, [x, y]) => s + Math.max(0, Math.min(y, z) - Math.max(x, a)), 0)
  const gpu = +Object.keys(lanes).find(k => lanes[k] === 'CrGpuMain')?.split(':')[0]
  const busy = { 合成线程: union(e => e.pid === pid && lane(e) === 'Compositor'), 光栅化: union(e => e.pid === pid && e.name === 'RasterTask'), 解码: union(e => e.pid === pid && /^(Decode Image|ImageDecodeTask|Decode LazyPixelRef)$/.test(e.name)), 出图: union(e => e.pid === gpu && lane(e) === 'VizCompositorThread'), GPU进程: union(e => e.pid === gpu && lane(e) === 'CrGpuMain') }
  const wait = union(e => e.pid === gpu && (e.name === 'SkiaOutputSurfaceImplOnGpu::SwapBuffers' || e.name.includes('WaitForCommandsToBeScheduled') || e.name.includes('ApplyBackpressure')) && e.tdur !== undefined && e.dur - e.tdur > 500)
  // 流水线：PipelineReporter 按 id 配对，里面套着各阶段；终点就是出屏的时刻
  const recs = [], open = {}
  for (const e of ev) { if (e.pid !== pid || !(e.ph === 'b' || e.ph === 'e') || !e.cat.includes('disabled-by-default-devtools.timeline.frame')) continue; const id = e.id2?.local ?? e.id, st = open[id] ??= []
    if (e.ph === 'b') { const n = { name: e.name, ts: e.ts, args: e.args, kids: [] }; if (e.name === 'PipelineReporter') { open[id] = [n]; recs.push(n) } else { st.at(-1)?.kids.push(n); st.push(n) } }
    else if (st.length) { const i = st.findLastIndex(n => n.name === e.name); if (i >= 0) { st[i].end = e.ts; st.length = i } } }
  const reps = recs.map(r => ({ a: r.args.frame_reporter ?? r.args.chrome_frame_reporter, r })).filter(x => x.a?.layer_tree_host_id === tree), byStart = {}; for (const x of reps) (byStart[x.r.ts] ??= []).push(x)
  const ticks = ev.filter(e => e.pid === gpu && e.name === 'ExternalBeginFrameSource::OnBeginFrame').map(e => e.args.begin_frame_args?.frame_time_us ?? e.ts)
  const gap = ev.find(e => e.args?.begin_frame_args?.interval_delta_us)?.args.begin_frame_args.interval_delta_us ?? 16667
  const swaps = ev.filter(e => e.name === 'DisplayScheduler:pending_swaps' && (e.ph === 'b' || e.ph === 'e')), pending = t => swaps.reduce((n, e) => e.ts > t ? n : n + (e.ph === 'b' ? 1 : -1), 0)
  const last = marks.at(-1).ts
  const frames = d.Frames.frames.filter(f => f.startTime >= zero - gap && f.startTime < last && f.endTime > f.startTime).map(f => {
    const a = f.startTime, z = f.endTime, m = {}; for (const [x, y, k] of self) { const o = Math.min(y, z) - Math.max(x, a); if (o > 0) m[k] = (m[k] ?? 0) + o }
    const all = byStart[a] ?? [], real = all.filter(x => x.a.frame_type !== 'BACKFILL'), use = real.length ? real : all, backfill = use.some(x => x.a.frame_type === 'BACKFILL'), tick = ticks.some(t => Math.abs(t - a) < 1500), late = f.dropped || f.isPartial; let who = ''
    if (late && pending(a) >= 2) who = '显卡：交换排满'; else if (late && backfill && !tick) who = '没有刷新信号'
    else if (late) { const r = use.find(x => x.a.frame_type !== 'FORKED')?.r, done = r?.kids.filter(k => k.end) ?? [], k = done.find(k => k.end - r.ts > gap) ?? done.sort((x, y) => (y.end - y.ts) - (x.end - x.ts))[0]
      const inMain = {}; if (r) for (const [x, y, n] of self) { const o = Math.min(y, r.end ?? z) - Math.max(x, r.ts); if (o > 0) inMain[n] = (inMain[n] ?? 0) + o } const top = Object.entries(inMain).sort((x, y) => y[1] - x[1])[0]
      who = !k ? '说不清' : /MainFrame|^Commit$/.test(k.name) ? '主线程' + (top ? '：' + top[0] : '') : k.name === 'EndCommitToActivation' ? '等图块画完' : /^Submit.*Presentation/.test(k.name) ? 'GPU 进程或出屏' : over(busy.合成线程, k.ts, k.end) > (k.end - k.ts) / 2 ? '合成线程' : '在等下一个信号' }
    return { t: at(a), 长: ms(z - a), 状态: f.dropped ? (f.isPartial ? '缺主线程' : '丢') : f.isPartial ? '缺主线程' : f.idle ? '空闲' : '好', 谁: who, 主线程: Object.fromEntries(Object.entries(m).map(([k, v]) => [k, ms(v)])), ...Object.fromEntries(Object.entries(busy).map(([k, v]) => [k, ms(over(v, a, z))])) }
  })
  lap('拼帧')
  const pick = (name, count) => ev.filter(e => e.pid === pid && e.ph === 'X' && e.name === name).map(e => [e.ts, e.dur ?? 0, count?.(e) ?? 0])
  const things = { 样式: pick('UpdateLayoutTree', e => e.args.elementCount), 排版: pick('Layout', e => e.args.beginData?.dirtyObjects), 预绘: pick('PrePaint'), 绘制: pick('Paint'), 提交: pick('Commit'), 图块: pick('RasterTask') }
  const segs = marks.slice(0, -1).map((m, i) => {
    const a = m.ts, z = marks[i + 1].ts, inside = tasks.filter(t => t.ts + t.dur > a && t.ts < z), sum = {}; for (const [x, y, k] of self) { const o = Math.min(y, z) - Math.max(x, a); if (o > 0) sum[k] = (sum[k] ?? 0) + o }
    const fs = frames.filter(f => f.t >= at(a) - ms(gap) && f.t < at(z)), who = {}; for (const f of fs) if (f.谁) who[f.谁] = (who[f.谁] ?? 0) + 1
    const shown = reps.find(({ a: q, r }) => r.end && /PRESENTED/.test(q.state) && q.frame_type !== 'FORKED' && r.kids.some(k => k.name === 'Commit' && k.ts >= a)) // 记号之后，第一次带着主线程新内容出屏
    return { 名: m.name.slice(3), t: at(a), 长: ms(z - a), 主线程: ms(Object.values(sum).reduce((x, y) => x + y, 0)), 分类: Object.fromEntries(Object.entries(sum).sort((x, y) => y[1] - x[1]).map(([k, v]) => [k, ms(v)])),
      最长: inside.sort((x, y) => y.dur - x.dur).slice(0, 5).map(t => ({ t: ms(t.ts - a), 长: ms(t.dur), 分类: Object.fromEntries(Object.entries(t.sum).filter(([, v]) => v > 100).sort((x, y) => y[1] - x[1]).map(([k, v]) => [k, ms(v)])), 函数: t.fns })),
      到第一帧: shown ? ms(shown.r.end - a) : null, ...Object.fromEntries(Object.entries(busy).map(([k, v]) => [k, ms(over(v, a, z))])), 等显卡: ms(over(wait, a, z)),
      次数: Object.fromEntries(Object.entries(things).map(([k, v]) => { const l = v.filter(x => x[0] >= a && x[0] < z); return [k, [l.length, ms(l.reduce((s, x) => s + x[1], 0)), Math.max(0, ...l.map(x => x[2]))]] })),
      帧: { 共: fs.length, 好: fs.filter(f => f.状态 === '好').length, 丢: fs.filter(f => f.状态 === '丢').length, 缺主线程: fs.filter(f => f.状态 === '缺主线程').length, 谁: who } }
  })
  lap('分段')
  const measures = ev.filter(e => e.pid === pid && e.cat.includes('user_timing') && e.ph === 'b').map(e => [e.name, at(e.ts), ms((ev.find(x => x.ph === 'e' && x.name === e.name && x.ts >= e.ts && (x.id2?.local ?? x.id) === (e.id2?.local ?? e.id))?.ts ?? e.ts) - e.ts)])
  lap('收'); return { 解析用时: took, 一格: ms(gap), 事件: ev.length, 段: segs, 帧: frames, 量: measures.slice(0, 400) }
}

export async function engine() {
  const { browser, close } = await launch({ headless: true }), root = await browser.target().createCDPSession()
  const { targetId } = await root.send('Target.createTarget', { url: 'devtools://devtools/bundled/devtools_app.html' })
  const target = await browser.waitForTarget(t => t._targetId === targetId, { timeout: 15000 }), cdp = await target.createCDPSession()
  const run = async expression => { const r = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value }
  for (let i = 0; i < 50 && !(await run('location.href')).startsWith('devtools://'); i++) await sleep(100)
  const parse = async file => {
    const raw = fs.readFileSync(file); let text = (raw[0] === 0x1f ? zlib.gunzipSync(raw) : raw).toString('utf8').trim()
    if (text[0] === '{') { const a = text.indexOf('['), z = text.lastIndexOf(']'); text = text.slice(a, z + 1).replace(/\]\s*,\s*"metadata"[\s\S]*$/, ']') }
    text = text.replace(/("\w+":)(-?\d{16,})(?=[,}\]])/g, '$1"$2"') // 64 位编号先变成字符串，免得丢精度
    await run('globalThis.__s=[];0'); for (let i = 0; i < text.length; i += 4e6) await run(`globalThis.__s.push(${JSON.stringify(text.slice(i, i + 4e6))});0`)
    return run(`(${digest})()`)
  }
  return { parse, close }
}
