// 内存快照，像 DevTools 的 Memory 面板：JS 堆、DOM 计数、图层、显存；再比前后两次差多少，涨的是什么、被谁留着
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { sleep } from './chrome.mjs'

const read = async (cdp, stream, sink) => { for (;;) { const r = await cdp.send('IO.read', { handle: stream, size: 1 << 20 }); sink(Buffer.from(r.data, r.base64Encoded ? 'base64' : 'utf8')); if (r.eof) return cdp.send('IO.close', { handle: stream }) } }

// 图层：宽高是物理像素。“宽×高×4 字节”只是上限：离屏幕远的部分不一定画，纯色的图层不占贴图
async function layers(page, cdp) {
  let last = null; const on = e => { last = e.layers ?? [] }; cdp.on('LayerTree.layerTreeDidChange', on)
  try {
    await cdp.send('LayerTree.enable'); await Promise.race([cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 1 }), sleep(3000)]).catch(() => {}); for (let i = 0; !last && i < 10; i++) await sleep(50) // 页面静止时 Chrome 不会主动报，截一张图逼它报
    if (!last) return { 拿不到: '页面没有出新的一帧' }
    const l = last.filter(x => x.drawsContent && x.width * x.height); return { 数: last.length, 有内容: l.length, 像素: l.reduce((s, x) => s + x.width * x.height, 0), 上限字节: l.reduce((s, x) => s + x.width * x.height * 4, 0) }
  } finally { cdp.off('LayerTree.layerTreeDidChange', on); await cdp.send('LayerTree.disable').catch(() => {}) }
}

// 显存：让所有进程各报一次账。同一块贴图在渲染进程和 GPU 进程各记一次，GPU 进程的 gpu 总数里交换用的缓冲又记了两次，所以分项给，不相加
async function gpuMemory(page) {
  const c = await page.browser().target().createCDPSession(), tag = 'mem:' + Date.now()
  try {
    await c.send('Tracing.start', { transferMode: 'ReturnAsStream', streamFormat: 'json', traceConfig: { includedCategories: ['disabled-by-default-memory-infra', 'blink.user_timing'], excludedCategories: ['*'], memoryDumpConfig: { triggers: [] } } })
    await page.evaluate(n => { performance.mark(n) }, tag); const { success } = await c.send('Tracing.requestMemoryDump', { levelOfDetail: 'detailed' })
    const done = new Promise(r => c.once('Tracing.tracingComplete', r)); await c.send('Tracing.end'); const parts = []; await read(c, (await done).stream, b => parts.push(b)); if (!success) return { 拿不到: 'Chrome 说这次转储没成' }
    const ev = JSON.parse(Buffer.concat(parts)).traceEvents, mine = ev.find(e => e.name === tag)?.pid, gpu = ev.find(e => e.name === 'process_name' && e.args.name === 'GPU Process')?.pid
    const of = pid => { const a = Object.assign({}, ...ev.filter(e => e.ph === 'v' && e.pid === pid).map(e => e.args.dumps?.allocators)); return n => a[n]?.attrs?.size ? parseInt(a[n].attrs.size.value, 16) : 0 }, r = of(mine), g = of(gpu)
    return { 本页图块: r('cc/tile_memory'), 全部贴图: g('gpu/shared_images'), skia: g('skia'), dawn: g('gpu/dawn'), angle: g('gpu/angle') } // 全部贴图包含浏览器自己的界面和交换缓冲
  } catch (e) { return { 拿不到: String(e.message ?? e) } } finally { await c.detach().catch(() => {}) }
}

export async function snapshot(page, { file = path.join(os.tmpdir(), `perf-base-${process.pid}-${Date.now()}.heapsnapshot`) } = {}) {
  const cdp = await page.createCDPSession()
  try {
    await cdp.send('HeapProfiler.enable'); for (let i = 0; i < 2; i++) { await cdp.send('HeapProfiler.collectGarbage'); await sleep(50) } // 先回收：剩下的才是真被留着的
    const { documents, nodes, jsEventListeners } = await cdp.send('Memory.getDOMCounters'), 显存 = await gpuMemory(page), 图层 = await layers(page, cdp) // 图层要截图，会多出贴图，所以排在显存后面
    const out = fs.openSync(file, 'w'), on = e => fs.writeSync(out, e.chunk); cdp.on('HeapProfiler.addHeapSnapshotChunk', on)
    try { await cdp.send('HeapProfiler.takeHeapSnapshot', { reportProgress: false }) } finally { cdp.off('HeapProfiler.addHeapSnapshotChunk', on); fs.closeSync(out) }
    return { 时刻: Date.now(), 堆文件: file, 网页: { 文档: documents, 节点: nodes, 监听器: jsEventListeners }, 图层, 显存 }
  } finally { await cdp.detach().catch(() => {}) }
}

// ---- 读 .heapsnapshot。叫法照 Memory 面板。2026-12-24 拿同一对文件和 DevTools 自带的引擎（heap_snapshot.js）对过，总量和涨得最多的 8 种，个数、字节都一样；那个引擎读完 8 MB 的两份要 73 秒，这里 0.1 秒，所以自己读 ----
const NAMED = { hidden: '(system)', code: '(compiled code)', closure: 'Function', regexp: 'RegExp' }
export function parse(file) {
  const s = JSON.parse(fs.readFileSync(file, 'utf8')), m = s.snapshot.meta, F = m.node_fields, W = F.length, T = m.node_types[0], N = s.nodes, at = k => F.indexOf(k), ty = at('type'), nm = at('name'), id = at('id'), sz = at('self_size'), ec = at('edge_count'), de = at('detachedness')
  const cls = i => { const t = T[N[i + ty]]; if (t !== 'object' && t !== 'native') return NAMED[t] ?? `(${t})`; let n = s.strings[N[i + nm]]; if (n[0] === '<' && n.includes(' ')) n = n.slice(0, n.indexOf(' ')) + '>'; return de >= 0 && N[i + de] === 2 && !n.startsWith('Detached ') ? 'Detached ' + n : n }
  const kinds = new Map(), ids = new Set(); let total = 0
  for (let i = 0; i < N.length; i += W) { total += N[i + sz]; ids.add(N[i + id]); const k = cls(i), v = kinds.get(k) ?? kinds.set(k, { 个: 0, 字节: 0 }).get(k); v.个++; v.字节 += N[i + sz] }
  // 从根走到每个对象的最短一条路：先不走引擎内部的临时根，走不到的再放开
  const holders = () => {
    const n = N.length / W, E = s.edges, EW = m.edge_fields.length, ET = m.edge_types[0], start = new Uint32Array(n + 1), from = new Int32Array(n).fill(-1), via = new Int32Array(n).fill(-1); for (let i = 0; i < n; i++) start[i + 1] = start[i] + N[i * W + ec] * EW
    const skip = i => T[N[i * W + ty]] === 'synthetic' && /Handle scope|Identity map|Stack roots|Weak|Compilation|Builtins|Internalized|Read-only/i.test(s.strings[N[i * W + nm]])
    for (const strict of [true, false]) { const q = [0]; if (!strict) for (let i = 0; i < n; i++) if (from[i] >= 0) q.push(i); from[0] = 0
      for (let h = 0; h < q.length; h++) { const i = q[h]; if (strict && skip(i)) continue; for (let e = start[i]; e < start[i + 1]; e += EW) { if (ET[E[e]] === 'weak') continue; const to = E[e + 2] / W; if (from[to] < 0) { from[to] = i; via[to] = e; q.push(to) } } } }
    const step = i => { const e = via[i], t = ET[E[e]], v = E[e + 1]; return t === 'element' || t === 'hidden' ? '[]' : s.strings[v] }
    return i => { const l = []; for (let x = i / W; x > 0 && from[x] >= 0 && l.length < 40; x = from[x]) l.unshift([step(x), cls(x * W)]); return l }
  }
  return { total, kinds, ids, each: f => { for (let i = 0; i < N.length; i += W) f(i, cls(i), N[i + id]) }, holders }
}

// 前后两次差多少。times：中间那个操作做了几遍；一种对象多出来的个数不少于遍数，就是每做一遍都留下一些
export function diff(a, b, { times = 1, top = 10 } = {}) {
  const x = parse(a.堆文件), y = parse(b.堆文件), pair = (p, q) => ({ 前: p, 后: q, 差: q - p }), sides = (p, q) => p.拿不到 || q.拿不到 ? { 拿不到: p.拿不到 ?? q.拿不到 } : Object.fromEntries(Object.keys(q).map(k => [k, pair(p[k], q[k])]))
  const rows = [...new Set([...x.kinds.keys(), ...y.kinds.keys()])].map(k => { const p = x.kinds.get(k) ?? { 个: 0, 字节: 0 }, q = y.kinds.get(k) ?? { 个: 0, 字节: 0 }; return { 名: k, 多几个: q.个 - p.个, 多多少字节: q.字节 - p.字节, 每遍: +((q.个 - p.个) / times).toFixed(2) } })
  const 涨得最多 = rows.filter(r => r.多多少字节 > 0).sort((p, q) => q.多多少字节 - p.多多少字节).slice(0, top)
  // 每遍都留下的那几种，说出被谁留着：新对象各自的来路里最常见的一条
  const 留下的 = rows.filter(r => r.每遍 >= 1 && r.多多少字节 / times >= 256).sort((p, q) => q.多多少字节 - p.多多少字节).slice(0, top)
  if (留下的.length) { const path = y.holders(), want = new Map(留下的.slice(0, 5).map(r => [r.名, { r, n: 0, m: new Map() }])); y.each((i, k, id) => { const w = want.get(k); if (!w || x.ids.has(id) || w.n >= 400) return; w.n++; const t = path(i).filter(([e], j) => j > 0 && !/^\d+$/.test(e)).map(([e, c]) => e === '[]' ? '[]' : `${e}（${c}）`).join(' → '); w.m.set(t, (w.m.get(t) ?? 0) + 1) }); for (const { r, m } of want.values()) r.来路 = [...m].sort((p, q) => q[1] - p[1])[0]?.[0] }
  const 堆 = pair(x.total, y.total), 网页 = sides(a.网页, b.网页), 每遍 = { 堆字节: Math.round(堆.差 / times), 节点: +(网页.节点.差 / times).toFixed(2), 监听器: +(网页.监听器.差 / times).toFixed(2) }
  // 判据：每遍都多出至少一个节点或监听器，或者堆每遍多 10 KB 以上。遍数越多越准，至少 10 遍
  const 漏 = times >= 10 ? 每遍.节点 >= 1 || 每遍.监听器 >= 1 || 每遍.堆字节 >= 10240 : null
  return { 遍数: times, 漏, 每遍, 堆, 网页, 图层: sides(a.图层, b.图层), 显存: sides(a.显存, b.显存), 涨得最多, 留下的 }
}
