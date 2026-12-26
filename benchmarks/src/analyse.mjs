// 一份 trace → 每一帧、每一段花在哪。直接从原始事件里算；结果用 DevTools 自带的引擎对过账（test/对账.mjs）
import fs from 'node:fs'
import zlib from 'node:zlib'

const KIND = {
  脚本: 'FunctionCall EvaluateScript EventDispatch TimerFire FireAnimationFrame RunMicrotasks v8.run v8.callFunction v8.compile FireIdleCallback HandlePostMessage',
  回收: 'MajorGC MinorGC V8.GCFinalizeMC V8.GCScavenger BlinkGC.AtomicPhase', 样式: 'UpdateLayoutTree RecalculateStyles ParseAuthorStyleSheet', 排版: 'Layout', 命中: 'HitTest',
  预绘: 'PrePaint', 绘制: 'Paint PaintImage', 分层: 'Layerize UpdateLayerTree', 提交: 'Commit',
}
const kind = {}; for (const [k, v] of Object.entries(KIND)) for (const n of v.split(' ')) kind[n] = k

export function load(file) {
  const raw = fs.readFileSync(file); let text = (raw[0] === 0x1f ? zlib.gunzipSync(raw) : raw).toString('utf8')
  text = text.replace(/("\w+":)(-?\d{16,})(?=[,}\]])/g, '$1"$2"') // 64 位编号先变成字符串，免得丢精度
  const d = JSON.parse(text); return (Array.isArray(d) ? d : d.traceEvents).sort((a, b) => a.ts - b.ts)
}

export function analyse(ev) {
  const marks = ev.filter(e => e.name.startsWith('go:') && e.cat.includes('user_timing') && 'IiR'.includes(e.ph)); if (!marks.length) throw new Error('trace 里没有 go: 开头的记号')
  const pid = marks[0].pid, zero = marks[0].ts, ms = v => Math.round(v / 10) / 100, at = ts => ms(ts - zero)
  const lanes = {}; for (const e of ev) if (e.ph === 'M' && e.name === 'thread_name') lanes[e.pid + ':' + e.tid] = e.args.name
  const lane = e => lanes[e.pid + ':' + e.tid] ?? '', gpu = +Object.keys(lanes).find(k => lanes[k] === 'CrGpuMain')?.split(':')[0]
  const cnt = {}; for (const e of ev) if (e.name === 'DrawFrame' && e.pid === pid) cnt[e.args.layerTreeId] = (cnt[e.args.layerTreeId] ?? 0) + 1
  const tree = +Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]?.[0] // 被测页面：记号所在的进程里画得最多的那棵图层树

  // 主线程：每一刻算在最里层、认得出的那一类上
  const self = [], tasks = [], st = []
  const pop = () => { const n = st.pop(); if (n.end > n.t) n.put(n.t, n.end); const p = st.at(-1); if (p) p.t = Math.max(p.t, n.end) }
  for (const e of ev.filter(e => e.ph === 'X' && e.pid === pid && lane(e) === 'CrRendererMain').sort((a, b) => a.ts - b.ts || (b.dur ?? 0) - (a.dur ?? 0))) {
    while (st.length && st.at(-1).end <= e.ts) pop()
    const p = st.at(-1), end = Math.min(e.ts + (e.dur ?? 0), p?.end ?? Infinity), k = kind[e.name] ?? p?.k ?? '其他', task = p?.task ?? { ts: e.ts, dur: e.dur ?? 0, sum: {}, fns: [] }
    if (p) { if (e.ts > p.t) p.put(p.t, e.ts); p.t = Math.max(p.t, e.ts) } else tasks.push(task)
    if (e.name === 'FunctionCall' && task.fns.length < 4) { const f = e.args?.data?.functionName || '匿名'; if (!task.fns.includes(f)) task.fns.push(f) }
    st.push({ end, k, t: e.ts, task, put: (a, z) => { self.push([a, z, k]); task.sum[k] = (task.sum[k] ?? 0) + z - a } })
  }
  while (st.length) pop()
  self.sort((a, b) => a[0] - b[0])

  const union = f => { const o = []; for (const e of ev) if (e.ph === 'X' && f(e)) { const a = e.ts, z = e.ts + (e.dur ?? 0), l = o.at(-1); if (l && a <= l[1]) l[1] = Math.max(l[1], z); else o.push([a, z]) } return o }
  const from = (l, a) => { let lo = 0, hi = l.length; while (lo < hi) { const m = (lo + hi) >> 1; if (l[m][1] <= a) lo = m + 1; else hi = m } return lo } // 这些区间互不重叠，按终点二分
  const over = (l, a, z) => { let s = 0; for (let i = from(l, a); i < l.length && l[i][0] < z; i++) s += Math.max(0, Math.min(l[i][1], z) - Math.max(l[i][0], a)); return s }
  const split = (a, z) => { const m = {}; for (let i = from(self, a); i < self.length && self[i][0] < z; i++) { const o = Math.min(self[i][1], z) - Math.max(self[i][0], a); if (o > 0) m[self[i][2]] = (m[self[i][2]] ?? 0) + o } return m }
  const tidy = (m, min = 0) => Object.fromEntries(Object.entries(m).filter(([, v]) => v > min).sort((x, y) => y[1] - x[1]).map(([k, v]) => [k, ms(v)]))
  // 处理器时间 tdur：苹果芯片上的 Chrome 159 写进来的是时钟刻度（24 MHz），没换成微秒，偏小 41.67 倍：12 毫秒的空转只记 0.29；不到一格的干脆不写。
  // 从数据里认：全程没停过的任务，墙钟和处理器时间相等，所以比值的低分位就是刻度。单位没错的机器上它贴着 1。不取最小值：偶尔有一两个事件的 tdur 偏大
  const ratios = ev.filter(e => e.ph === 'X' && e.tdur >= 20 && e.dur >= 500).map(e => e.dur / e.tdur).sort((a, b) => a - b), low = ratios[Math.floor(ratios.length / 10)] ?? 1
  const tick = low < 3 ? 1 : Math.abs(low * 3 / 125 - 1) < .1 ? 125 / 3 : low
  const idle = e => e.tts === undefined ? 0 : Math.max(0, e.dur - (e.tdur ?? 0) * tick) // 这个事件里线程没在跑的那部分
  const busy = {
    合成线程: union(e => e.pid === pid && lane(e) === 'Compositor'), 光栅化: union(e => e.pid === pid && e.name === 'RasterTask'), 解码: union(e => e.pid === pid && /^(Decode Image|ImageDecodeTask|Decode LazyPixelRef)$/.test(e.name)),
    出图: union(e => e.pid === gpu && lane(e) === 'VizCompositorThread'), GPU进程: union(e => e.pid === gpu && lane(e) === 'CrGpuMain'),
    // 名字就是“等”的，整段算；交换和收尾这两个平时也干活，大半时间没在跑才算
    等显卡: union(e => e.pid === gpu && e.dur > 500 && (/WaitForCommandsToBeScheduled|ApplyBackpressure/.test(e.name) || (/^SkiaOutputSurfaceImplOnGpu::(SwapBuffers|FinishPaintRenderPass)$/.test(e.name) && idle(e) > e.dur / 2))),
  }

  // 流水线：PipelineReporter 按 id 配对，里面套着各阶段；终点就是出屏的时刻
  const recs = [], open = {}
  for (const e of ev) {
    if (e.pid !== pid || !(e.ph === 'b' || e.ph === 'e') || !e.cat.includes('disabled-by-default-devtools.timeline.frame')) continue
    const id = e.id2?.local ?? e.id, s = open[id] ??= []
    if (e.ph === 'b') { const n = { name: e.name, ts: e.ts, args: e.args, kids: [] }; if (e.name === 'PipelineReporter') { open[id] = [n]; recs.push(n) } else { s.at(-1)?.kids.push(n); s.push(n) } }
    else if (s.length) { const i = s.findLastIndex(n => n.name === e.name); if (i >= 0) { s[i].end = e.ts; s.length = i } }
  }
  const reps = recs.map(r => ({ a: r.args.frame_reporter ?? r.args.chrome_frame_reporter, r })).filter(x => x.a?.layer_tree_host_id === tree)
  const ticks = new Set(ev.filter(e => e.pid === gpu && e.name === 'ExternalBeginFrameSource::OnBeginFrame').map(e => Math.round((e.args.begin_frame_args?.frame_time_us ?? e.ts) / 1000)))
  const gap = ev.find(e => e.args?.begin_frame_args?.interval_delta_us)?.args.begin_frame_args.interval_delta_us ?? 16667
  const swaps = ev.filter(e => e.name === 'DisplayScheduler:pending_swaps' && (e.ph === 'b' || e.ph === 'e')), pending = t => swaps.reduce((n, e) => e.ts > t ? n : n + (e.ph === 'b' ? 1 : -1), 0)

  // 一次刷新信号一行：好 = 更新全上屏；缺主线程 = 只有合成线程那份上了屏；丢 = 该动没动
  const bySeq = new Map(); for (const x of reps) { const k = x.a.frame_source + ':' + x.a.frame_sequence; bySeq.has(k) ? bySeq.get(k).push(x) : bySeq.set(k, [x]) }
  const last = marks.at(-1).ts, frames = [...bySeq.values()].map(l => ({ l, a: Math.min(...l.map(x => x.r.ts)) })).filter(({ a }) => a >= zero - gap && a < last).sort((x, y) => x.a - y.a).map(({ l, a }) => {
    const real = l.filter(x => x.a.frame_type !== 'BACKFILL'), shown = l.filter(x => /PRESENTED/.test(x.a.state) && x.r.end), late = l.find(x => /DROPPED|PARTIAL/.test(x.a.state) && x.a.frame_type !== 'FORKED')
    // 同一次刷新会分成两份报告：FORKED 是合成线程那份。它被丢了，这次刷新就什么新东西都没出来；主线程那份哪怕后来补上了，也晚了
    const missed = l.some(x => x.a.frame_type === 'FORKED' && /DROPPED/.test(x.a.state) && x.a.affects_smoothness)
    const state = missed ? '丢' : shown.some(x => /ALL/.test(x.a.state)) ? '好' : shown.length ? '缺主线程' : l.some(x => x.a.affects_smoothness) ? '丢' : '空闲'; let who = ''
    if (state === '丢' || state === '缺主线程') {
      const r = (late ?? l[0]).r, z = a + gap, own = split(a, z), mine = Object.values(own).reduce((x, y) => x + y, 0) // 这一格里主线程忙了多久
      if (pending(a) >= 2) who = '显卡：交换排满'; else if (mine < gap / 2 && over(busy.等显卡, a, z) > gap / 2) who = '显卡：GPU 进程在等它'
      else if (mine < gap / 2 && over(busy.GPU进程, a, z) > gap / 2) who = 'GPU 进程：自己忙满了' // 它在算，不是在等
      else if (!real.length && ![0, 1, -1].some(d => ticks.has(Math.round(a / 1000) + d))) who = '没有刷新信号'
      else { const done = r.kids.filter(k => k.end), k = done.find(k => k.end - r.ts > gap) ?? done.sort((x, y) => (y.end - y.ts) - (x.end - x.ts))[0], top = Object.entries(split(r.ts, r.end ?? z)).sort((x, y) => y[1] - x[1])[0]
        // BeginImplFrameToSendBeginMainFrame 是合成线程等着发，主线程真的忙才怪它；SendBeginMainFrameToCommit 和 Commit 才是主线程自己的
        who = !k ? '说不清' : /^(SendBeginMainFrameToCommit|Commit)$/.test(k.name) || (/MainFrame/.test(k.name) && mine > gap / 2) ? '主线程' + (top ? '：' + top[0] : '') : k.name === 'EndCommitToActivation' ? '等图块画完' : /^Submit.*Presentation/.test(k.name) ? 'GPU 进程或出屏' : over(busy.合成线程, k.ts, k.end) > (k.end - k.ts) / 2 ? '合成线程' : '在等下一个信号' }
    }
    return { t: at(a), 状态: state, 谁: who, 出屏: shown.length ? at(Math.max(...shown.map(x => x.r.end))) : null, 主线程: tidy(split(a, a + gap)), ...Object.fromEntries(Object.entries(busy).map(([k, v]) => [k, ms(over(v, a, a + gap))])) }
  })

  const pick = (name, count) => ev.filter(e => e.pid === pid && e.ph === 'X' && e.name === name).map(e => [e.ts, e.dur ?? 0, count?.(e) ?? 0])
  const things = { 样式: pick('UpdateLayoutTree', e => e.args.elementCount), 排版: pick('Layout', e => e.args.beginData?.dirtyObjects), 预绘: pick('PrePaint'), 绘制: pick('Paint'), 提交: pick('Commit'), 图块: pick('RasterTask') }
  const segs = marks.slice(0, -1).map((m, i) => {
    const a = m.ts, z = marks[i + 1].ts, sum = split(a, z), fs = frames.filter(f => f.t + ms(gap) / 2 >= at(a) && f.t + ms(gap) / 2 < at(z)), who = {} // 一帧只算一次，算在它大半落在的那一段
    for (const f of fs) if (f.谁) who[f.谁] = (who[f.谁] ?? 0) + 1
    const shown = reps.filter(({ a: q, r }) => r.end && /PRESENTED/.test(q.state) && r.kids.some(k => k.name === 'Commit' && k.ts >= a && k.ts < z)).sort((x, y) => x.r.end - y.r.end)[0] // 这一段里提交的新内容，第一次出屏；这段没改画面就是空，不拿下一段的帧顶替
    return { 名: m.name.slice(3), t: at(a), 长: ms(z - a), 主线程: ms(Object.values(sum).reduce((x, y) => x + y, 0)), 分类: tidy(sum),
      最长: tasks.filter(t => t.ts + t.dur > a && t.ts < z).sort((x, y) => y.dur - x.dur).slice(0, 5).map(t => ({ t: ms(t.ts - a), 长: ms(t.dur), 分类: tidy(t.sum, 100), 函数: t.fns })),
      到第一帧: shown ? ms(shown.r.end - a) : null, ...Object.fromEntries(Object.entries(busy).map(([k, v]) => [k, ms(over(v, a, z))])),
      次数: Object.fromEntries(Object.entries(things).map(([k, v]) => { const l = v.filter(x => x[0] >= a && x[0] < z); return [k, [l.length, ms(l.reduce((s, x) => s + x[1], 0)), Math.max(0, ...l.map(x => x[2] ?? 0))]] })),
      帧: { 共: fs.length, 好: fs.filter(f => f.状态 === '好').length, 丢: fs.filter(f => f.状态 === '丢').length, 缺主线程: fs.filter(f => f.状态 === '缺主线程').length, 空闲: fs.filter(f => f.状态 === '空闲').length, 谁: who } }
  })
  const ends = new Map(), measures = []; for (const e of ev) if (e.pid === pid && e.cat.includes('user_timing')) { const k = e.name + '|' + (e.id2?.local ?? e.id); if (e.ph === 'b') ends.set(k, e.ts); else if (e.ph === 'e' && ends.has(k)) measures.push([e.name, at(ends.get(k)), ms(e.ts - ends.get(k))]) }
  return { 一格: ms(gap), 事件: ev.length, 处理器时间刻度: +tick.toFixed(2), 段: segs, 帧: frames, 量: measures.slice(0, 1000) }
}
