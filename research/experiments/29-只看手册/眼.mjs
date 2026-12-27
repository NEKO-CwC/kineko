// 只看画面的眼睛：要盯的几样涂成独一份的颜色，录下来，在每一帧里找那块颜色的四条边。不读应用里面的任何数，用引擎的、不用的都是这一把尺
// 帧的时刻读录制里那一帧开始的时刻，不数截图的序号。录像最长边只有 500 像素，边取颜色过半的地方，不到一个点的也认得出
// 认得出多小的跳（试尺.mjs，60 赫兹）：平常速度，走得快的时候，断开 12 像素以内的和顿了大半格分不开，24 报约 10，48 报约 34；放慢 5 倍，断开 6 像素报约 5.6。所以每条走法都要放慢再走一遍
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import zlib from 'node:zlib'
import { record } from '../../../benchmarks/src/trace.mjs'
import { load } from '../../../benchmarks/src/analyse.mjs'
import { median, sleep } from '../../../benchmarks/src/lab.mjs'

export const HUES = { 蓝: '#0000ff', 红: '#ff0000', 绿: '#00ff00' }, FRAME = 1000 / 60
const STILL = .8 // 两帧之间差不到这么多，算没动

// ---- 在页面里 ----
// 名字对上就涂，涂过的一直留着：有的应用换页时把旧那一份的名字拿掉，不留着就跟丢了
const PREP = (inks, hues) => {
  window.__ink = o => { inks = o; all(document.documentElement) }
  const mark = n => { const id = n.getAttribute('data-testid'), c = inks[id]; if (id?.endsWith('-page')) performance.mark('go:进 ' + id); if (c && n.getAttribute('data-ink') !== c) n.setAttribute('data-ink', c) }, all = r => { if (r.nodeType !== 1) return; mark(r); r.querySelectorAll('[data-testid]').forEach(mark) }
  new MutationObserver(l => { for (const m of l) m.type === 'attributes' ? mark(m.target) : m.addedNodes.forEach(all) }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-testid'] })
  const css = Object.entries(hues).map(([k, v]) => `[data-ink="${k}"]{background:${v}!important;color:transparent!important;border-color:${v}!important;box-shadow:none!important;outline:none!important;filter:none!important}`).join('') + '[data-ink] *,:is([data-testid^="cover-"],[data-testid=avatar],[data-testid=mark]) *{visibility:hidden!important}:is([data-testid^="cover-"],[data-testid=avatar],[data-testid=mark]):not([data-ink]){background:#999!important}*{accent-color:#777!important}::-webkit-scrollbar{display:none}'
  const put = () => { const s = document.createElement('style'); s.textContent = css; document.head.append(s) }; document.head ? put() : addEventListener('DOMContentLoaded', put)
  // 点下去的那一刻，哪几页已经在 DOM 里：要去的那一页备没备好，从这里看
  window.__clicks = []; addEventListener('click', e => { performance.mark('go:点', { startTime: e.timeStamp }); __clicks.push([...document.querySelectorAll('[data-testid$="-page"]')].map(n => n.dataset.testid)) }, true)
  new PerformanceObserver(l => { for (const e of l.getEntries()) if (/\/api\/|-large/.test(e.name)) performance.mark('go:到', { startTime: e.responseEnd }) }).observe({ type: 'resource' })
}
// 一张张截图里，每种颜色的每一块：[左, 上, 右, 下, 最深处多深, 多少个点, 再是边取在三成深、七成半深时的八个数]。一种颜色有多“纯”，看它那一路比另外两路高多少
const BLOBS = async (l, hues) => {
  const out = [], c = new OffscreenCanvas(1, 1), g = c.getContext('2d', { willReadFrequently: true }), LOW = 56; for (const d of l) {
    const b = await createImageBitmap(await (await fetch('data:image/' + (d.startsWith('iVBOR') ? 'png' : 'jpeg') + ';base64,' + d)).blob()); if (c.width !== b.width || c.height !== b.height) { c.width = b.width; c.height = b.height } g.drawImage(b, 0, 0); const q = g.getImageData(0, 0, b.width, b.height).data, W = b.width, H = b.height, o = { W }
    for (const [hue, ch] of hues) {
      const m = new Float32Array(W * H), up = [], find = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i }, runs = []; let last = []
      for (let i = 0, j = 0; i < m.length; i++, j += 4) { const v = [q[j], q[j + 1], q[j + 2]]; m[i] = v[ch] - Math.max(v[(ch + 1) % 3], v[(ch + 2) % 3]) }
      for (let y = 0; y < H; y++) { const now = []; for (let x = 0; x < W; x++) if (m[y * W + x] > LOW) { const a = x; while (x < W && m[y * W + x] > LOW) x++; const id = up.length; up.push(id); now.push([a, x - 1, y, id]); for (const r of last) if (r[0] <= x && r[1] >= a - 1) up[find(id)] = find(r[3]) } runs.push(...now); last = now }
      const sets = new Map(); for (const r of runs) { const k = find(r[3]); (sets.get(k) ?? sets.set(k, []).get(k)).push(r) }
      o[hue] = [...sets.values()].map(rs => {
        const l = Math.max(0, Math.min(...rs.map(r => r[0])) - 2), r = Math.min(W - 1, Math.max(...rs.map(r => r[1])) + 2), t = Math.max(0, rs[0][2] - 2), z = Math.min(H - 1, rs.at(-1)[2] + 2), X = new Float32Array(r - l + 1), Y = new Float32Array(z - t + 1); let n = 0; for (const s of rs) n += s[1] - s[0] + 1
        for (let y = t; y <= z; y++) for (let x = l; x <= r; x++) { const v = m[y * W + x]; if (v > X[x - l]) X[x - l] = v; if (v > Y[y - t]) Y[y - t] = v } const top = Math.max(...X)
        const edge = (A, at, h) => { const a = A.findIndex(v => v >= h), z = A.findLastIndex(v => v >= h); return [at + (a ? a + .5 - (A[a] - h) / Math.max(1, A[a] - A[a - 1]) : 0), at + (z < A.length - 1 ? z + .5 + (A[z] - h) / Math.max(1, A[z] - A[z + 1]) : A.length)] }, box = h => { const x = edge(X, l, h), y = edge(Y, t, h); return [x[0], y[0], x[1], y[1]] }; return [...box(top / 2), top, n, ...box(Math.max(top * .3, LOW)), ...box(top * .75)]
      }).filter(b => b[5] >= 8)
    } out.push(o)
  } return out
}

// ---- 开一页、录一段 ----
const crc = b => { let c = ~0; for (const x of b) { c ^= x; for (let i = 0; i < 8; i++) c = c >>> 1 ^ (c & 1 ? 0xedb88320 : 0) } return ~c >>> 0 }, chunk = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), n = Buffer.alloc(4), s = Buffer.alloc(4); n.writeUInt32BE(d.length); s.writeUInt32BE(crc(b)); return Buffer.concat([n, b, s]) }
// 一张纯色的 PNG，大小和原图一样
export const flat = (hue, w, h) => { const [r, g, b] = [1, 3, 5].map(i => parseInt(HUES[hue].slice(i, i + 2), 16)), head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2; const row = Buffer.alloc(1 + w * 3); for (let x = 0; x < w; x++) { row[1 + x * 3] = r; row[2 + x * 3] = g; row[3 + x * 3] = b } return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(Buffer.concat(Array(h).fill(row)))), chunk('IEND', Buffer.alloc(0))]) }
// inks：{ 名字: 颜色 }。photos：{ 地址里的几个字: 颜色 }，图片换成同样大小的纯色，照旧等服务器那么久
export async function look(browser, url, inks, photos = {}) {
  const page = await browser.newPage(), bad = []; page.on('pageerror', e => bad.push('抛错：' + String(e.stack ?? e).slice(0, 240))); page.on('console', m => { if (m.type() === 'error') bad.push('报错：' + m.text().slice(0, 240)) }); await page.evaluateOnNewDocument(PREP, inks, HUES)
  if (Object.keys(photos).length) { const cdp = await page.createCDPSession(); await cdp.send('Fetch.enable', { patterns: Object.keys(photos).map(k => ({ urlPattern: `*${k}*`, requestStage: 'Response' })) }); cdp.on('Fetch.requestPaused', async e => { const hue = photos[Object.keys(photos).find(k => e.request.url.includes(k))]; try { const { body, base64Encoded } = await cdp.send('Fetch.getResponseBody', { requestId: e.requestId }), png = Buffer.from(body, base64Encoded ? 'base64' : 'utf8'); await cdp.send('Fetch.fulfillRequest', { requestId: e.requestId, responseCode: 200, responseHeaders: [{ name: 'content-type', value: 'image/png' }, { name: 'cache-control', value: e.responseHeaders?.find(h => /^cache-control$/i.test(h.name))?.value ?? 'no-store' }], body: flat(hue, png.readUInt32BE(16), png.readUInt32BE(20)).toString('base64') }) } catch { cdp.send('Fetch.continueRequest', { requestId: e.requestId }).catch(() => {}) } }) }
  await page.goto(url, { waitUntil: 'load' }); await page.bringToFront(); return Object.assign(page, { bad })
}
// 录下 run 这一段。还每一帧：T 是画的哪一刻，t 是几时上的屏，都是页面自己的钟；每种颜色有哪几块，按页面的像素
export async function film(page, run, hues = Object.keys(HUES)) {
  const file = path.join(os.tmpdir(), `29-${process.pid}-${Math.random().toString(36).slice(2)}.json.gz`); await page.evaluate(() => { performance.mark('go:对钟') })
  await record({ target: () => page }, file, async () => { await page.evaluate(() => { performance.mark('go:对钟') }); await sleep(100); await run(); await sleep(60) }, { categories: ['blink.user_timing', 'devtools.timeline', 'disabled-by-default-devtools.timeline.frame', 'disabled-by-default-devtools.screenshot'] })
  const ev = load(file); fs.rmSync(file); const m0 = ev.find(e => e.name === 'go:对钟' && e.args?.data?.startTime != null), ms = t => (t - m0.ts) / 1000 + m0.args.data.startTime, shots = ev.filter(e => e.name === 'Screenshot'), begin = new Map(ev.filter(e => e.name === 'BeginFrame').map(e => [e.args.frameSeqId, ms(e.ts)]))
  const eye = await page.browser().newPage(), got = []; for (let i = 0; i < shots.length; i += 60) got.push(...await eye.evaluate(BLOBS, shots.slice(i, i + 60).map(e => e.args.snapshot), hues.map(h => [h, { 红: 0, 绿: 1, 蓝: 2 }[h]]))); await eye.close(); const wide = await page.evaluate(() => innerWidth)
  const all = shots.map((e, i) => { const k = wide / got[i].W; return { t: ms(e.args.expected_display_time ?? e.ts), b: begin.get(e.args.frame_sequence) ?? null, ...Object.fromEntries(hues.map(h => [h, got[i][h].map(b => b.map((x, i) => i === 4 || i === 5 ? x : x * k))])) } }).sort((a, b) => a.t - b.t), late = median(all.filter(f => f.b != null).map(f => f.t - f.b))
  return { frames: all.map(f => ({ ...f, T: f.b ?? f.t - late })), full: shots.length >= 449, marks: ev.filter(e => /^go:/.test(e.name) && e.args?.data?.startTime != null).map(e => [e.name.slice(3), e.args.data.startTime]) }
}

// 停稳以后的一张：每种颜色有哪几块，按页面的像素
export async function shot(page, hues = Object.keys(HUES)) { const d = await page.screenshot({ type: 'png', encoding: 'base64' }), eye = await page.browser().newPage(), [o] = await eye.evaluate(BLOBS, [d], hues.map(h => [h, { 红: 0, 绿: 1, 蓝: 2 }[h]])); await eye.close(); await page.bringToFront(); const k = await page.evaluate(() => innerWidth) / o.W; return Object.fromEntries(hues.map(h => [h, o[h].map(b => [b[0] * k, b[1] * k, b[2] * k, b[3] * k, b[4], b[5]])])) }

// ---- 算 ----
const far = (a, b) => { let d = 0; for (let i = 0; i < Math.min(4, a.length, b.length); i++) d = Math.max(d, Math.abs(a[i] - b[i])); return d } // 只比前四个数，后面跟着的是多深、多少个点
// 从 start 起一帧帧跟着走：同一种颜色有好几块的，挑离上一帧最近的；淡得快看不见的不算。一下挪出老远、颜色又浅了一截的是别的东西，它自己那一帧算没见着
export function follow(frames, hue, start) { let cur = start; return frames.map(f => { const l = f[hue].filter(b => b[4] > 70 && !(far(b, cur) > 150 && b[4] < (cur[4] ?? 255) * .7)); if (!l.length) return { t: f.t, T: f.T, v: null }; const b = l.reduce((p, q) => far(q, cur) < far(p, cur) ? q : p); cur = b; return { t: f.t, T: f.T, v: b.slice(0, 4), ...b.length > 6 && { lo: b.slice(6, 10), hi: b.slice(10, 14) } } }) }
// 跳：两边各拿几帧拟合一条曲线，往中间那一格里推；两条在这一格里碰得上就不算跳（快慢突然变了、起步很猛都碰得上），碰不上的那一截才是跳
// 哪一格断开，看把哪一格空出来以后两边最顺。几种推法里有一种说得通，就算说得通。认得出多小的跳，见 试尺.mjs
const solve = (A, b) => { const n = b.length; for (let i = 0; i < n; i++) { let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r; [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]]; for (let r = i + 1; r < n; r++) { const f = A[r][i] / A[i][i]; for (let c = i; c < n; c++) A[r][c] -= f * A[i][c]; b[r] -= f * b[i] } } for (let i = n - 1; i >= 0; i--) { for (let c = i + 1; c < n; c++) b[i] -= A[i][c] * b[c]; b[i] /= A[i][i] } return b }
const at = (c, x) => c.reduceRight((s, v) => s * x + v, 0), fit = (x, y, deg) => solve(Array.from({ length: deg + 1 }, (_, i) => Array.from({ length: deg + 1 }, (_, j) => x.reduce((s, v) => s + v ** (i + j), 0))), Array.from({ length: deg + 1 }, (_, i) => x.reduce((s, v, k) => s + y[k] * v ** i, 0)))
// 屏幕停了几格又接着走：一两格当没录到，停多久另外量；更久的是真的停住了，那几格补成原地不动，停完一下追上去的就算跳
function held(p, still = .25, miss = 2) {
  const out = []; for (let i = 0; i < p.length;) {
    let j = i + 1; while (j < p.length && far(p[j].v, p[i].v) < still) j++; const n = j < p.length ? Math.round((p[j].T - p[i].T) / FRAME) - 1 : 0, moving = out.length && far(p[i].v, out.at(-1).v) > still * 2
    if (moving && n <= miss) out.push(p[i]); else if (n > j - i - 1) { out.push(p[i]); for (let k = n; k > 0; k--) if (p[j].T - k * FRAME > p[i].T + FRAME / 2) out.push({ ...p[i], T: p[j].T - k * FRAME }) } else out.push(...p.slice(i, j)); i = j
  } return out
}
// 交回每一处断开的 [跳了多少, 几时, 快慢一下变了多少（像素每格）, 其中顿一下解释不了的, 断开以前的四条边, 以后的, 断的是哪一条边]。m：一边拿几帧；放慢以后走得慢，可以多拿几帧
// 跳了多少，照判卷写的，把两边推到同一刻去比。顿了大半格再接着走，和往回跳了一小截，画面上是同一回事，所以另给一个数，容它在这一格里顿一下
const Q = Array.from({ length: 9 }, (_, i) => i / 8), apart = l => { const a = Math.min(...l), b = Math.max(...l); return a > 0 ? a : b < 0 ? -b : 0 }
// 一条动画从哪一刻算起，和画出来的那一帧差一两毫秒是常事，按当时的快慢扣掉这一点路
const SLIP = 2
// 字换了行数，路上是新旧两份淡入淡出，叠在一起是一大块。哪一份淡过了取边的那道线，那一大块的边就一下缩掉或者长出一截，两份其实都没有挪。所以 text 的，边取在三种深浅上各算一遍：真跳，三遍断在同一格；淡入淡出的，断在三格，平常速度下只各差一格
// 只给会换行的字用。封面和图两份一样方，从一处淡到另一处就是跳了，用这条规矩会放过去
export function jumps(p, m = 6, text = false) {
  const mid = broken(p, m); if (!text || !p.some(f => f.lo)) return mid; const [lo, hi] = ['lo', 'hi'].map(k => broken(p.map(f => ({ ...f, v: f[k] ?? null })), m)), both = (o, i) => Math.min(o[i], ...[lo, hi].map(l => Math.max(0, ...l.filter(q => q[6] === o[6] && Math.abs(q[1] - o[1]) < FRAME / 2).map(q => q[i])))); return mid.map(o => [both(o, 0), o[1], o[2], both(o, 3), o[4], o[5], o[6]])
}
function broken(p, m) {
  const l = held(p.filter(f => f.v)), n = l.length, E = l[0]?.v.length ?? 0, out = [], cell = []
  // 每一边四种推法：整段的二次和三次，最近三帧的二次、最近四帧的三次（起步很猛的，整段的曲线跟不上）
  const side = (idx, k, t0) => { const x = idx.map(i => (l[i].T - t0) / FRAME), y = idx.map(i => l[i].v[k]), use = (c, d) => { const a = Math.abs(x[0]) < Math.abs(x.at(-1)) ? 0 : x.length - c; return fit(x.slice(a, a + c), y.slice(a, a + c), d) }, a = fit(x, y, 2), b = x.length > 4 ? fit(x, y, 3) : a; return [[a, b, use(3, 2), ...x.length > 3 ? [use(4, 3)] : []], Math.sqrt(x.reduce((s, v, i) => s + (at(b, v) - y[i]) ** 2, 0) / Math.max(1, x.length - b.length))] }
  for (let i = 0; i + 1 < n; i++) {
    const B = [], A = []; for (let j = i; j >= 0 && B.length < m && l[i].T - l[j].T < (m + 4) * FRAME; j--) B.unshift(j); for (let j = i + 1; j < n && A.length < m && l[j].T - l[i + 1].T < (m + 4) * FRAME; j++) A.push(j); if (B.length < 3 || A.length < 3) { cell.push(null); continue }
    const t0 = l[i].T, w = (l[i + 1].T - t0) / FRAME; cell.push({ t: l[i + 1].T, was: l[i].v, now: l[i + 1].v, edge: Array.from({ length: E }, (_, k) => {
      const s = side(B, k, t0), e = side(A, k, t0), v = c => at(c, w / 2 + .5) - at(c, w / 2 - .5); let gap = Infinity, tight = Infinity; for (const f of s[0]) for (const g of e[0]) { const S = Q.map(q => at(f, w * q)), Z = Q.map(q => at(g, w * q)); tight = Math.min(tight, apart(S.map((x, q) => Z[q] - x))); gap = Math.min(gap, apart(S.flatMap((x, q) => Z.slice(q).map(z => z - x)))) }
      const slip = SLIP / FRAME * Math.max(...[...s[0], ...e[0]].map(c => Math.abs(v(c)))); return { J: Math.max(0, Math.min(gap - slip, Math.abs(l[i + 1].v[k] - l[i].v[k]))), L: Math.max(0, tight - slip), R: s[1] + e[1], K: Math.abs(v(e[0][0]) - v(s[0][0])) }
    }) })
  }
  // 四条边各找各的。合在一起找的话，左边和右边先后断开、隔得很近（一样东西从一处淡到另一处就是这样），两处互相遮住，一处都认不出
  cell.forEach((c, i) => { if (c) c.edge.forEach((o, k) => { if (!cell.slice(Math.max(0, i - m + 1), i + m).some(q => q && q.edge[k].R < o.R)) out.push([o.L, c.t, o.K, o.J, c.was, c.now, k]) }) }); return out
}
// 从别的东西底下露出来，或者被盖住：一头是它本来的长宽比，另一头是里面的一截。画面上那条边一下变了，它自己没有挪。ratios：它本来是几比几
export const bared = (was, now, ratios) => { const area = v => (v[2] - v[0]) * (v[3] - v[1]), [big, small] = area(was) > area(now) ? [was, now] : [now, was], whole = v => ratios.some(r => Math.abs((v[2] - v[0]) / Math.max(1, v[3] - v[1]) / r - 1) < .08); return whole(big) && !whole(small) && small[0] > big[0] - 4 && small[1] > big[1] - 4 && small[2] < big[2] + 4 && small[3] < big[3] + 4 }
export const worst = (l, i = 0) => l.reduce((a, b) => b[i] > a[i] ? b : a, [0, 0, 0, 0])
// 动起来以后最长停了多久：停下以前、停下以后都还在动的才算。离最后停下的地方不到 6 像素的不算在路上，和实验 28、30 一样：弹簧末尾一格挪不到 STILL，坐下那一刻字的虚实又会变一下，都不是停顿
export function stops(p) { const all = p.filter(f => f.v), end = all.at(-1)?.v, l = all.slice(0, all.findLastIndex(f => far(f.v, end) > 6) + 2); let was = null, on = false, worst = 0; for (const f of l) { if (!was) { was = f; continue } if (far(f.v, was.v) > STILL) { if (on) worst = Math.max(worst, f.t - was.t); on = true; was = f } } return worst }
// 点下去多久看得见动；多久停稳（离最后停下的地方不到 2 像素）
export const begins = (p, t0) => { const l = p.filter(f => f.v), i = l.findLastIndex(f => f.t <= t0), v = (l[i] ?? l[0])?.v; return l.slice(i + 1).find(f => far(f.v, v) > 2)?.t - t0 }
export const settles = (p, t0) => { const l = p.filter(f => f.v), end = l.at(-1).v, i = l.findLastIndex(f => far(f.v, end) > 2); return (l[i + 1] ?? l.at(-1)).t - t0 }
export { far, median, sleep }
