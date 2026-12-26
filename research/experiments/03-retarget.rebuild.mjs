// 从存下的 trace 重建 03 的逐遍记录。20:16～20:19 独占那批的页面日志被误删，trace 还在：
// 点击时刻取“新动画建好”的事件，位置取截图；读位置的时刻 n 和起点 t0 只在帧的格子上挑，挑的标准是整遍和理论曲线的差最小
// node research/experiments/03-retarget.rebuild.mjs <runs 下的目录名>…
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { lab, median } from '../../benchmarks/src/lab.mjs'
import { load } from '../../benchmarks/src/analyse.mjs'
const HERE = path.dirname(fileURLToPath(import.meta.url)), RUNS = path.join(HERE, '../../benchmarks/runs'), K = 14, D = 1000, GAP = 1000 / 60, B4 = [0, 8, 20, 50], css = i => i * 2.5604 - 90.12
const spring = (x0, v0, g, t) => { const d = x0 - g, c = v0 + K * d, e = Math.exp(-K * t); return [g + (d + c * t) * e, (v0 - K * c * t) * e] }, O = t => t <= 0 ? [0, 0] : spring(0, 0, D, t / 1000), when = x => { let lo = 0, hi = 0.4; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; spring(0, 0, D, m)[0] < x ? lo = m : hi = m } return lo * 1000 }
const L = await lab({ alone: false }), page = await L.browser.newPage(), sets = []; await page.setContent('<p>')
try { for (const dir of process.argv.slice(2)) {
  const ev = load(path.join(RUNS, dir, 'trace.json.gz')), m = ev.find(e => e.name === 'go:起'), o = m.ts - m.args.data.startTime * 1000, at = e => (e.ts - o) / 1000, name = dir.split('-03-')[1], shots = ev.filter(e => e.name === 'Screenshot' && e.ts > m.ts)
  const pos = await page.evaluate(async list => { const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }), out = []; for (const s of list) { const b = await createImageBitmap(new Blob([Uint8Array.from(atob(s), x => x.charCodeAt(0))], { type: 'image/jpeg' })), h = Math.round(b.height * 0.14), y = Math.round(b.height * 0.345); if (c.width !== b.width) { c.width = b.width; c.height = h } g.drawImage(b, 0, -y); const d = g.getImageData(0, 0, b.width, h).data; let w = 0, sx = 0; for (let i = 0; i < d.length; i += 4) { const l = Math.max(0, d[i] - 16); w += l; sx += l * ((i / 4) % b.width + 0.5) } out.push(sx / w) } return out }, shots.map(e => e.args.snapshot))
  const frames = shots.map((e, i) => [+((e.args.expected_display_time - o) / 1000 - GAP).toFixed(3), pos[i], e.args.frame_sequence]).sort((a, b) => a[0] - b[0]), A = ev.filter(e => e.name === 'Animation'), born = A.filter(e => e.ph === 'b'), gone = A.filter(e => e.ph === 'e').map(at), reps = []
  for (let r = 0; r * 2 + 1 < born.length; r++) {
    const b0 = at(born[r * 2]), p = at(born[r * 2 + 1]), next = born[r * 2 + 2] ? at(born[r * 2 + 2]) : Infinity, end = Math.max(...gone.filter(t => t > p && t < next)), all = frames.filter(f => f[0] >= b0 - 20 && f[0] + GAP <= end + 1), go = all.filter(f => f[0] <= p && css(f[1]) > 60 && css(f[1]) < 700)
    if (go.length < 3 || end > frames.at(-1)[0] - GAP) continue // 截图到 450 张就停，后面的遍不全
    const seq0 = median(go.map(f => f[2] - when(css(f[1])) / GAP)), early = Math.min(...go.map(f => f[0] - when(css(f[1])))), S0 = early, shift = S0 - seq0 * GAP, F = all.map(f => [shift + f[2] * GAP, css(f[1])]).filter(f => f[0] >= S0 - 1), k0 = Math.floor((p - S0) / GAP + 0.02), grid = (a, z) => Array.from({ length: z - a + 1 }, (_, i) => S0 + (k0 + a + i) * GAP)
    let best = null; const tryit = (n, t0, T, f) => { const N = F.map(q => f(q[0])), old = F.map(q => O(q[0] - S0)[0]); let tail = 0; const e2 = F.map((q, i) => Math.abs(q[1] - N[i])), e1 = F.map((q, i) => Math.abs(q[1] - old[i])); let sum = e2.reduce((a, b) => a + b, 0); for (let j = 0; j <= F.length; j++) { if (!best || sum < best.sum - 0.01) best = { sum, n, t0, T, j }; if (j < F.length) sum += e1[j] - e2[j] } }
    for (const n of grid(-6, 0)) { if (name === '1') { const [x, v] = O(n - S0); for (const t0 of grid(-1, 20)) tryit(n, t0, null, t => t < t0 ? x : spring(x, v, 0, (t - t0) / 1000)[0]) } if (name === '2') { const [x, v] = O(n - S0); tryit(n, n, null, t => spring(x, v, 0, (t - n) / 1000)[0]) } if (/^3/.test(name)) { const T = n + 50, [x, v] = O(T - S0); tryit(n, T, T, t => t < T ? O(t - S0)[0] : spring(x, v, 0, (t - T) / 1000)[0]) } if (/^[45]/.test(name)) for (const t0 of grid(-1, 20)) tryit(n, t0, null, t => O(t - S0)[0] + (t > t0 ? spring(0, 0, -D, (t - t0) / 1000)[0] : 0)) }
    const { n, t0, T } = best, first = { t0: S0, x0: 0, v0: 0, g: D }, [x0, v0] = O((T ?? n) - S0), plan = /^[45]/.test(name) ? { sum: [{ t0: S0, to: D }, { t0, to: -D }] } : { seq: T ? [first, { t0: T, x0, v0, g: 0 }] : [{ t0, x0, v0, g: 0 }] }
    reps.push({ method: name, block: B4[r % 4], index: r, S: S0, shift, log: [{ n, p, T, g: 0 }], clicks: [name === '3r' ? S0 + 150 + ((Math.floor(r / 4) + 0.5) / 5) * GAP : p], plans: [{ seq: [first] }, plan], end, held: null, rebuilt: true, misfit: +(best.sum / F.length).toFixed(2) })
  }
  const why = {}; for (const e of A) if (e.args?.data?.compositeFailed != null) (why['?'] ??= {})[e.args.data.compositeFailed] = (why['?']?.[e.args.data.compositeFailed] ?? 0) + 1
  sets.push({ name, dir, env: 'Chrome/159.0.0.0', still: [], reps, frames, why }); console.log(name, '截图', frames.length, '完整', reps.length, '遍，平均差', Math.max(...reps.map(r => r.misfit)), reps.filter(r => r.misfit > 1).map(r => '#' + r.index + ':' + r.misfit).join(' '))
} } finally { await L.close() }
const RAW = path.join(HERE, '../datasets/03-retarget.frames.json'), old = fs.existsSync(RAW) ? JSON.parse(fs.readFileSync(RAW, 'utf8')) : []
fs.writeFileSync(RAW, JSON.stringify([...old.filter(s => !sets.some(q => q.name === s.name)), ...sets.map(s => ({ ...s, batch: 'exclusive' }))]))
