// 性能悬浮窗，挂在网页角上：每帧用时、掉帧、上一次操作花在哪、显卡和处理器负载、内存、React 渲染了几个组件。
// 自己的页面加一行，放在 <head> 最前面（要赶在 React 之前，才数得到它渲染了什么）：
//   <script src="http://127.0.0.1:4180/hud.js"></script>
// 别人的网页用 node benchmarks/cli.mjs watch <网址> 打开，工具会自己塞进去。
// 点小标展开，按住能拖到别的角，Alt+G 整个收起来；收起以后什么都不采。页面静止时它也睡着，不逼页面多画。
//
// 网页自己只看得到主线程。显卡和处理器由本机的采样程序送来（src/live.mjs），没开就空着。
(() => {
'use strict'
if (window.top !== window || window.__hud) return
const now = () => performance.now(), KEEP = 60e3, SPAN = 10e3, HOME = document.currentScript?.src ? new URL(document.currentScript.src).origin : null
const F = [], stalls = [], longs = [], ops = [], commits = [], rows = [] // 帧；主线程叫不应的时段；浏览器报的长帧；操作；React 提交；整机采样。都按时间排
let on = false, raf = 0, due = 0, step = 8, tick = 1000 / 60, best = Infinity, cur = null, own = 0, until = 0, woke = 0
const mine = f => function (...a) { const t = now(); try { return f.apply(this, a) } finally { own += now() - t } } // 面板自己花的时间，单记一笔
const at = (l, t, k) => { let lo = 0, hi = l.length; while (lo < hi) { const m = (lo + hi) >> 1; if (k(l[m]) < t) lo = m + 1; else hi = m } return lo }
const mean = (l, k = x => x) => l.length ? l.reduce((n, x) => n + (k(x) ?? 0), 0) / l.length : null
const push = (l, x, k) => { l.push(x); if (l.length % 256 === 0) l.splice(0, at(l, now() - KEEP, k)) }

// ---- 量主线程 ----
// 一帧：rAF 开始到这一帧画完交出去。用高优先级的任务来认“画完了”，不然会排在页面自己攒的活后面，把别人的活算进这一帧
const soon = (f, delay) => { scheduler.postTask(f, { priority: 'user-blocking', delay }) }, done = mine(() => { if (cur) close(now()) })
// 掉几帧：看刷新信号的时间跳了几格。真屏幕的信号自己会抖，隔 9 到 31 毫秒都见过，那时录制说一帧没掉；
// 所以只跳一格的要有凭据才算：主线程占了大半格，或者最近老是在跳（显卡跟不上就是这样）。信号往往跳在画面停住之后的一两帧，算给附近停得最久的那一帧
const close = end => {
  const f = cur, p = F.at(-1); cur = null; f.end = end; f.miss = 0; f.gap = p ? end - p.end : tick; f.skip = p ? Math.max(0, Math.round((f.ts - p.ts) / tick) - 1) : 0; push(F, f, x => x.end); if (F.length % 30 === 0) pace(); if (!f.skip) return
  const near = F.slice(-8), w = near.slice(-4).reduce((w, x) => x.gap > w.gap ? x : w, f); if (f.skip < 2 && total(busy(w.end - w.gap, end)) < tick * .75 && near.filter(x => x.skip).length < 3) return
  w.miss += f.skip
}
const frame = mine(ts => { const t = now(), from = late(t); if (cur) close(cur.start); if (t > until) return nap(); raf = nextFrame(frame); cur = { ts, start: t, end: 0, from }; soon(done, 0); arm(t) })
// 屏幕多久刷新一次：看最近 60 帧里最短的那一档间隔，凑到最近的常见刷新率。一直掉帧的页面会看成刷新慢，所以只往短里改；换了屏幕再重来
const RATES = [24, 30, 48, 50, 60, 72, 75, 90, 100, 120, 144, 160, 165, 180, 200, 240, 280, 360]
const pace = () => {
  const l = F.slice(-60).map((f, i, a) => i && !a[i - 1].mark ? f.ts - a[i - 1].ts : 0).filter(x => x > 2).sort((a, b) => a - b), low = l.filter(v => v < l[l.length / 10 | 0] * 1.06); if (low.length < l.length * .3 || low.length < 6) return // 太乱的时候不算
  const hz = 1000 / mean(low), near = RATES.reduce((a, b) => Math.abs(b - hz) < Math.abs(a - hz) ? b : a), x = 1000 / (Math.abs(near / hz - 1) < .06 ? near : Math.round(hz)); if (x < best * .97) { best = tick = x; step = Math.max(4, Math.min(8, tick / 2)) }
}
// 心跳：每帧中间叫一次，叫晚了就是主线程被占着。真正几时开始占的不知道，取两次之间的中点，误差不超过半步
const arm = t => { due = t + step; soon(beat, step) }, late = t => { if (!due || t - due <= 2) return null; const s = { a: due - step / 2, z: t, due }; push(stalls, s, s => s.z); return s }
const beat = mine(() => { const t = now(); if (!due || t < due - .5) return; late(t); arm(t) }) // 每帧开头都会重新定一次，旧的那次到点就不算了

// 页面不动就睡：一直要帧，会逼着静止的页面每秒画 60 次，既费又骗人。有操作、有动画、页面自己在要帧，才醒着量
const nextFrame = requestAnimationFrame.bind(window), stir = (ms = 2500) => { until = Math.max(until, now() + ms); if (on && !raf && !document.hidden) { const t = woke = now(); push(F, { ts: t, start: t, end: t, miss: 0, gap: tick, b: 0, mark: true }, x => x.end); cur = null; raf = nextFrame(frame); arm(t) } } // 醒来先记一个起点：点一下静止的页面，头一帧晚了多少从这里数
const nap = () => { cancelAnimationFrame(raf); raf = due = 0; cur = null }
window.requestAnimationFrame = f => { if (on) stir(500); return nextFrame(f) }

const seen = [], watch = (type, opts, f) => { try { const o = new PerformanceObserver(mine(l => l.getEntries().forEach(f))); o.observe({ type, ...opts }); seen.push(o) } catch {} }
const longFrame = e => { stir()
  const l = e.scripts.map(s => ({ ms: s.duration - s.forcedStyleAndLayoutDuration, forced: s.forcedStyleAndLayoutDuration, who: s.sourceFunctionName || s.invoker || '匿名', file: s.sourceURL.split(/[?#]/)[0].split('/').pop() })).sort((a, b) => b.ms - a.ms)
  const x = { a: e.startTime, z: e.startTime + e.duration, script: l.reduce((n, s) => n + s.ms, 0), forced: l.reduce((n, s) => n + s.forced, 0), top: l[0] }; push(longs, x, v => v.z) // forced：脚本改了页面又马上读尺寸，逼浏览器当场排的版
  for (const s of stalls.slice(-6)) if (x.a < s.due && x.a > s.due - step - 2 && x.z > s.a) s.a = x.a // 浏览器说得出几时开始，就用它的
}
// 主线程在 [a, z] 里忙的那几段。一帧要是紧接着一段活开始，两段算一口气：中间它没真的闲过
const busy = (a, z) => { const l = []; for (let i = at(F, a, f => f.end); i < F.length && F[i].start < z; i++) { const f = F[i], b = f.from?.a ?? f.start; if (f.end > b) l.push([Math.max(a, b), Math.min(z, f.end)]) } for (let i = at(stalls, a, s => s.z); i < stalls.length && stalls[i].a < z; i++) l.push([Math.max(a, stalls[i].a), Math.min(z, stalls[i].z)]); return l.sort((x, y) => x[0] - y[0]) }
const total = l => { let n = 0, end = -Infinity; for (const [a, z] of l) { if (z <= end) continue; n += z - Math.max(a, end); end = z } return n }
const lost = (a, z) => { let n = 0; for (let i = at(F, a, f => f.end); i < F.length && F[i].ts <= z; i++) n += F[i].miss; return n }

// ---- 操作：点一下、按一个键、开始滚动，都算一次，往后看两秒 ----
const say = e => { const n = e.target?.closest?.('button,a,[role=button],label,summary'), t = n && (n.getAttribute('aria-label') || n.textContent).trim().replace(/\s+/g, ' '); return t ? `「${t.length > 12 ? t.slice(0, 12) + '…' : t}」` : ' ' + (e.target?.localName ?? '') } // 不用 innerText：它会逼页面当场排版
const act = mine(e => {
  if (e.type === 'scroll') return stir(); if (e.target === host || e.type === 'keydown' && (e.repeat || ['Alt', 'Shift', 'Control', 'Meta'].includes(e.key))) return; const last = ops.at(-1), t = e.timeStamp
  if (e.type === 'wheel') { if (last?.type === 'wheel' && t - last.last < 600) { last.last = t; return stir() } } else if (e.type === 'click' && last?.type === 'pointerdown' && t - last.t < 1500) ops.pop() // 按下、松开、点中是同一次
  stir(); push(ops, { t, last: t, type: e.type, what: e.type === 'wheel' ? '滚动' : e.type === 'keydown' ? '按 ' + (e.key === ' ' ? '空格' : e.key.length > 1 ? e.key : '键') : '点' + say(e), shown: 0 }, o => o.t)
})
const timed = e => { for (const o of ops.slice(-4)) if (o.type === e.name && Math.abs(o.t - e.startTime) < 2) o.shown = Math.max(o.shown, e.duration) }
const report = o => {
  const i = ops.indexOf(o), z = Math.min((o.type === 'wheel' ? o.last : o.t) + 2000, ops[i + 1]?.t ?? Infinity, now()), l = busy(o.t, z), done = commits.filter(c => c.t >= o.t && c.t < z), most = done.filter(c => c.most).sort((a, b) => b.most[1] - a.most[1])[0]?.most
  const worst = l.reduce((w, x) => x[1] - x[0] > w[1] - w[0] ? x : w, [0, 0]), long = longs.find(x => x.a < worst[1] - 1 && x.z > worst[0] + 1 && worst[1] - worst[0] > 30)
  const all = worst[1] - worst[0], rest = long ? Math.max(0, worst[1] - long.z) : 0, tail = rest > 10 ? rest : 0 // 浏览器没报长帧，说明画完以前不到 50 毫秒，多的都在画完以后。tail：画完交出去以后又占了多久。大的多半是辅助功能：有程序在读屏幕，Chrome 要另外给它建一份
  return { what: o.what, shown: o.shown, longest: all, script: long ? Math.min(long.script, all) : null, layout: long ? Math.max(0, all - tail - long.script) : null, forced: long?.forced ?? 0, tail, top: long?.top, busy: total(l), lost: lost(o.t, z), commits: done.length, rendered: done.reduce((n, c) => n + (c.n ?? 0), 0), most, part: done.some(c => c.n === null) }
}

// ---- React：每次提交渲染了几个组件 ----
const nameOf = t => { if (t && typeof t === 'object') t = t.render ?? t.type ?? t; return t?.displayName || t?.name || '匿名' }
const walk = root => { // 只走 React 碰过的：一棵子树没动过，新旧两份的 child 是同一个，跳过
  let n = 0; const by = new Map(), todo = [], into = f => { if (f.child && f.child !== f.alternate?.child) todo.push(f.child) }; into(root)
  while (todo.length) for (let f = todo.pop(); f; f = f.sibling) { if ((f.tag === 0 || f.tag === 1 || f.tag === 11 || f.tag === 15) && (!f.alternate || f.flags & 1)) { n++; by.set(f.type, (by.get(f.type) ?? 0) + 1) } into(f) }
  const top = [...by].sort((a, b) => b[1] - a[1])[0]; return { n, most: top && [nameOf(top[0]), top[1]] }
}
let rest = 0 // 数一遍本身要时间：花了多久，就歇它的三十倍再数，免得每帧都提交的页面被数慢
const commit = mine((id, root) => { if (!on) return; const t = now(); let c = { n: null }; if (t >= rest) { c = walk(root.current); rest = now() + (now() - t) * 30 } push(commits, { t, ...c }, x => x.t) })
const safe = (...a) => { try { commit(...a) } catch {} }, hook = window.__REACT_DEVTOOLS_GLOBAL_HOOK__
if (hook) { const old = hook.onCommitFiberRoot; hook.onCommitFiberRoot = function (...a) { safe(...a); return old?.apply(this, a) } }
else window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = { renderers: new Map(), supportsFiber: true, checkDCE() {}, inject(r) { this.renderers.set(this.renderers.size + 1, r); return this.renderers.size }, onScheduleFiberRoot() {}, onCommitFiberRoot: safe, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {} }

// ---- 整机：采样程序送来的 ----
let who = null, chip = null, cdp = null, why = '没连上采样程序', es = null, tries = 0
const feed = mine(m => { const shift = Date.now() - now(); if (m.chip) chip = m.chip; if (m.why !== undefined) why = m.why; if (m.who) who = m.who; if (m.main) cdp = m.main; for (const r of m.rows ?? []) push(rows, { ...r, t: r.t - shift }, x => x.t); const out = mail; mail = null; return out })
const connect = () => { if (!HOME || es) return; es = new EventSource(HOME + '/live'); es.onmessage = e => { tries = 0; feed(JSON.parse(e.data)) }; es.onerror = () => { es?.close(); es = null; why = '采样程序停了'; if (on && tries++ < 20) setTimeout(connect, Math.min(3e4, 2e3 * tries)) } }

// ---- 存下来：最近一分钟的原始数，写进 benchmarks/runs，事后还能读 ----
let mail = null
const r1 = x => Math.round(x * 10) / 10
const dump = () => ({ 类: '悬浮窗', 时间: new Date().toISOString(), 网址: location.href, 标题: document.title, 环境: { 浏览器: navigator.userAgent.match(/Chrome\/[\d.]+/)?.[0], 窗口: [innerWidth, innerHeight, devicePixelRatio], 一格: tick, 芯片: chip?.name }, 帧: F.map(f => [r1(f.ts), r1(f.start), r1(f.end), f.miss]), 叫不应: stalls.map(s => [r1(s.a), r1(s.z)]), 长帧: longs, 操作: ops.map(o => ({ t: r1(o.t), ...report(o) })), 提交: commits, 整机: rows, 谁在用显卡: who, 面板自己: r1(own) })

// ---- 样子 ----
const C = { ink: '#efefef', soft: '#9c9c9c', grid: '#303030', busy: '#338ced', wait: '#767676', gpu: '#0aac23', sys: '#9887ef', bad: '#dc3c3d' }
const css = `:host{all:initial!important;position:fixed!important;inset:auto!important;z-index:2147483647!important;margin:0!important;border:0!important;padding:0!important;background:none!important;overflow:visible!important;display:flex!important;flex-direction:column!important;gap:8px!important;color:${C.ink}!important;color-scheme:dark!important;font:14px/22px "Segoe UI",-apple-system,BlinkMacSystemFont,"PingFang SC","HarmonyOS Sans SC","Microsoft YaHei",sans-serif!important;font-variant-numeric:tabular-nums!important}
:host([hidden]){display:none!important}:host([at^=b]){bottom:12px!important}:host([at^=t]){top:12px!important;flex-direction:column-reverse!important}:host([at$=l]){left:12px!important;align-items:flex-start!important}:host([at$=r]){right:12px!important;align-items:flex-end!important}
*{box-sizing:border-box;margin:0}button{font:inherit;color:inherit;border:0;cursor:pointer}:focus-visible{outline:2px solid ${C.busy};outline-offset:2px}
.pill{display:flex;align-items:center;gap:8px;height:36px;padding:0 14px 0 12px;border-radius:18px;background:#191919;box-shadow:0 0 0 1px #ffffff24,0 4px 16px #0006;touch-action:none;user-select:none;white-space:nowrap}
.pill i{width:8px;height:8px;border-radius:4px;background:${C.gpu}}.pill.bad i{background:${C.bad}}.pill .g{color:${C.soft}}.pill .g:empty{display:none}
.panel{width:min(392px,calc(100vw - 24px));max-height:calc(100dvh - 68px);overflow-y:auto;overscroll-behavior:contain;padding:14px 16px 16px;border-radius:14px;background:#191919;box-shadow:0 0 0 1px #ffffff24,0 12px 40px #0008}.panel[hidden]{display:none}
.top{display:flex;align-items:baseline;gap:4px 24px}.top b{font-size:28px;line-height:36px;font-weight:600;margin-right:4px;font-variant-numeric:normal}.top span{color:${C.soft}}.top button{margin-left:auto;align-self:center;height:28px;padding:0 12px;border-radius:14px;background:#303030}.top button:hover{background:#474747}
canvas{display:block;width:100%;height:136px;margin-top:8px}.key{display:flex;flex-wrap:wrap;gap:0 16px;font-size:12px;line-height:20px;color:${C.soft}}.key i{display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:6px}
.read{font-size:12px;line-height:20px;color:${C.ink};min-height:20px;margin-top:4px}
section{margin-top:12px;padding-top:10px;border-top:1px solid ${C.grid}}section[hidden]{display:none}h2{font-size:14px;line-height:22px;font-weight:600}
dl{display:grid;grid-template-columns:84px minmax(0,1fr);gap:0 12px}dl[hidden],dt[hidden],dd[hidden]{display:none}dt{color:${C.soft}}dd{overflow-wrap:anywhere}
.share{display:flex;gap:2px;height:8px;margin:8px 0 4px}.share i{border-radius:2px;min-width:2px}.share i[hidden]{display:none}`
const h = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n }
const put = (n, t) => { if (n.textContent !== t) n.textContent = t }
const key = (color, text) => { const i = h('i'); i.style.background = color; return h('span', {}, i, text) }
const host = document.createElement('perf-hud'), root = host.attachShadow({ mode: 'open' }), sheet = new CSSStyleSheet(); sheet.replaceSync(css); root.adoptedStyleSheets = [sheet] // 不写 <style>、不用 innerHTML：安全规则严的网站也挂得上
const dot = h('i'), pf = h('span'), pg = h('span', { className: 'g' }), pill = h('button', { className: 'pill', type: 'button', title: '点开看明细，按住能拖，Alt+G 收起' }, dot, pf, pg)
const fps = h('b'), hz = h('span'), gp = h('b'), gl = h('span', {}, '显卡'), keep = h('button', { type: 'button' }, '存下来'), cv = h('canvas'), read = h('div', { className: 'read' })
const table = names => { const l = h('dl'), m = {}; for (const n of names) { const dt = h('dt', {}, n), dd = h('dd'); l.append(dt, dd); m[n] = t => { dt.hidden = dd.hidden = !t; put(dd, t || '') } } return [l, m] }
const [opl, op] = table(['出画面', '最长卡住', '其中', '最久的脚本', '一共忙', 'React 渲染']), opName = h('h2'), opBox = h('section', {}, opName, opl)
const [gdl, gt] = table(['显卡']), [mdl, mt] = table(['处理器', '主线程', '内存', '动画', 'React', '面板自己']), share = ['gpu', 'sys', 'wait'].map(k => { const i = h('i'); i.style.background = C[k]; return i }), shareKey = ['', '', ''].map((t, i) => { const s = key(C[['gpu', 'sys', 'wait'][i]], ''), n = h('span', {}, t); s.append(n); return [s, n] })
const shareBox = h('div', {}, h('div', { className: 'share' }, ...share), h('div', { className: 'key' }, ...shareKey.map(x => x[0]))), more = h('dl'), moreBox = h('section', {}, more)
const panel = h('div', { className: 'panel', hidden: true }, h('div', { className: 'top' }, h('div', {}, fps, hz), h('div', {}, gp, gl), keep), cv, read, h('div', { className: 'key' }, key(C.busy, '主线程在忙'), key(C.wait, '主线程闲着，画面在等'), key(C.bad, '掉帧'), key(C.gpu, '显卡占用')), opBox, h('section', {}, gdl, shareBox), h('section', {}, mdl), moreBox)
panel.setAttribute('role', 'region'); panel.setAttribute('aria-label', '性能明细'); cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', '最近 10 秒每一帧的用时和显卡占用'); root.append(panel, pill)
const saved = { at: 'bl', open: false, ...(() => { try { return JSON.parse(localStorage.__hud) } catch {} })() }, note = () => { try { localStorage.__hud = JSON.stringify(saved) } catch {} }

const ms = x => x >= 100 ? x.toFixed(0) : x.toFixed(x >= 9.95 ? 0 : 1), pct = x => x == null ? '—' : (x * 100).toFixed(x < .0995 && x > 0 ? 1 : 0) + '%', num = x => x.toLocaleString('en-US')
const gpuNow = () => mean(rows.slice(at(rows, now() - 1000, r => r.t)), r => r.gpu) // 最近一秒的平均，不然数字跳得看不清

// 两张图共用一条时间轴：上面每帧一根，宽和高都是它的用时；下面显卡占用
let hover = null, held = null
const draw = () => {
  const dpr = devicePixelRatio, W = cv.clientWidth, H1 = 76, TOP = 88, H2 = 44; if (!W) return; if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = 136 * dpr } const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, 136)
  const t1 = held ?? now(), t0 = t1 - SPAN, X = t => (t - t0) / SPAN * W, max = tick * 3, Y = v => Math.min(1, v / max) * H1, l = busy(t0, t1), N = Math.round(W * dpr), work = new Float32Array(N), gone = new Float32Array(N); let k = 0, worst = null
  g.fillStyle = C.grid; g.fillRect(0, Math.round(H1 - Y(tick)), W, 1); g.fillRect(0, H1, W, 1); g.fillRect(0, TOP + H2, W, 1)
  for (let i = Math.max(1, at(F, t0, f => f.end)); i < F.length && F[i].end <= t1; i++) {
    const f = F[i], a = f.end - f.gap; while (k < l.length && l[k][1] <= a) k++
    let b = 0, end = a; for (let j = k; j < l.length && l[j][0] < f.end; j++) { if (l[j][1] <= end) continue; b += Math.min(l[j][1], f.end) - Math.max(l[j][0], end); end = Math.min(l[j][1], f.end) } f.b = b
    if (f.miss && (!worst || f.gap > worst.gap)) worst = { gap: f.gap, x: X(a) }
    for (let c = Math.max(0, Math.floor(X(a) * dpr)), z = Math.min(N - 1, Math.floor(X(f.end) * dpr)); c <= z; c++) { work[c] = Math.max(work[c], b); if (f.miss) gone[c] = Math.max(gone[c], f.gap) }
  }
  const px = 1 / dpr; for (let c = 0; c < N; c++) { const x = c * px; if (gone[c]) { g.fillStyle = C.wait; g.fillRect(x, H1 - Y(gone[c]), px, Y(gone[c])); g.fillStyle = C.bad; g.fillRect(x, H1 + 1, px, 3) } if (work[c]) { const y = Math.max(px, Y(work[c])); g.fillStyle = C.busy; g.fillRect(x, H1 - y, px, y) } }
  const from = at(rows, t0 - 300, r => r.t); if (rows.length > from + 1) {
    const y = r => TOP + H2 - Math.min(1, r.gpu) * H2; g.beginPath(); for (let i = from; i < rows.length && rows[i].t <= t1 + 200; i++) g.lineTo(X(rows[i].t), y(rows[i])); g.strokeStyle = C.gpu; g.lineWidth = 1.5; g.lineJoin = 'round'; g.stroke()
    const last = Math.min(rows.length - 1, Math.max(from, at(rows, t1 + 200, r => r.t) - 1)); g.lineTo(X(rows[last].t), TOP + H2); g.lineTo(X(rows[from].t), TOP + H2); g.globalAlpha = .18; g.fillStyle = C.gpu; g.fill(); g.globalAlpha = 1
  }
  g.font = `12px "Segoe UI",-apple-system,sans-serif`; g.textBaseline = 'top'; const label = (t, x, y, color) => { const w = g.measureText(t).width; x = Math.max(0, Math.min(W - w, x)); g.fillStyle = '#191919cc'; g.fillRect(x - 3, y - 1, w + 6, 15); g.fillStyle = color; g.fillText(t, x, y) }
  label(`${ms(tick)} 毫秒`, 0, H1 - Y(tick) - 15, C.soft); label('100%', 0, TOP, C.soft); if (worst) label(ms(worst.gap), worst.x + 6, 0, C.ink)
  const z = Math.min(t1, F.at(-1)?.end ?? t1)
  if (hover != null) { const t = t0 + hover / W * SPAN, i = at(F, t, f => f.end), f = F[i], r = rows[Math.min(rows.length - 1, at(rows, t, x => x.t))], c = longs.find(x => x.z > t && x.a < t); g.fillStyle = '#ffffff66'; g.fillRect(hover, 0, 1, 132); put(read, f ? `${((t1 - f.end) / 1000).toFixed(1)} 秒前：${f.miss ? `停了 ${ms(f.gap)} 毫秒，掉 ${f.miss} 帧` : '没掉'}，主线程忙 ${ms(f.b ?? 0)} 毫秒${c ? `（脚本 ${ms(c.script)}）` : ''}${r ? `，显卡 ${pct(r.gpu)}` : ''}` : '') }
  else { const n = lost(t0, t1), peak = rows.length ? Math.max(0, ...rows.slice(from).map(r => r.gpu)) : null; put(read, `最近 10 秒：${n ? `掉 ${n} 帧，最长停 ${ms(worst?.gap ?? 0)} 毫秒` : '没掉帧'}${peak != null ? `，显卡最高 ${pct(peak)}` : ''}`) }
}
cv.addEventListener('pointermove', e => { held ??= now(); hover = e.offsetX; mine(draw)() }); cv.addEventListener('pointerleave', () => { hover = held = null })

let spent = [], base = .3, playing = 0, animAt = 0, display = '', turn = 0
const paint = mine(() => {
  if (!host.isConnected) { document.documentElement.append(host); show() } const d = screen.width + 'x' + screen.height + '@' + devicePixelRatio; if (d !== display) { display = d; best = Infinity } // 挪到别的屏幕，重新认刷新率
  const t = now(), span = Math.min(1000, t - woke), n = !raf ? null : span < 250 ? Math.round(1000 / tick) : Math.min(Math.round(1000 / tick), Math.round((F.length - at(F, t - span, f => f.end)) / span * 1000)), bad = lost(t - 3000, t), g = gpuNow()
  if (t > animAt) { const a = now(), l = document.getAnimations().filter(x => x.playState === 'running'); playing = l.length; animAt = t + (now() - a) * 200 } if (playing) stir(1000) // 数动画也要时间：花了多久，就歇它的两百倍
  if (!raf && turn++ % 2) return // 睡着时刷得慢些
  put(pf, bad ? `掉 ${bad} 帧` : n == null ? '静止' : `${n} 帧`); put(pg, g == null ? '' : `显卡 ${pct(g)}`); pill.classList.toggle('bad', bad > 0); spent = [...spent.slice(-8), [t, own]]; if (panel.hidden) return
  put(fps, n == null ? '静止' : String(n)); put(hz, n == null ? '' : `/ ${Math.round(1000 / tick)} 帧`); put(gp, pct(g)); draw()
  const o = ops.at(-1); opBox.hidden = !o
  if (o) { const r = report(o); put(opName, r.what); op.出画面(r.shown ? `${r.shown} 毫秒` : t - o.t > 300 ? '不到 16 毫秒' : '……'); op.最长卡住(`${ms(r.longest)} 毫秒${r.lost ? `，掉 ${r.lost} 帧` : '，没掉帧'}`); op.一共忙(`${ms(r.busy)} 毫秒`); op.其中(r.script == null ? r.longest > 60 ? `收尾至少 ${ms(r.longest - 50)}` : '' : `脚本${r.script ? ' ' + ms(r.script) : '不到 5'}，排版绘制 ${ms(r.layout)}${r.forced > 1 ? `（脚本逼的 ${ms(r.forced)}）` : ''}${r.tail ? `，收尾 ${ms(r.tail)}` : ''}`); op.最久的脚本(r.script != null && r.top?.ms > 5 ? `${r.top.file ? r.top.file + ' 的 ' : ''}${r.top.who}` : ''); op['React 渲染'](r.commits ? `${r.part ? '至少 ' : ''}${num(r.rendered)} 个组件${r.most ? `，最多的是 ${r.most[0]} × ${num(r.most[1])}` : ''}` : '') }
  const R = rows.slice(at(rows, t - 1000, r => r.t)), m = k => mean(R, r => r[k])
  gt.显卡(R.length ? `${m('gpuMHz').toFixed(0)}${chip?.gpuMax ? ` / ${chip.gpuMax}` : ''} MHz，${m('gpuW').toFixed(2)} 瓦，${m('tempC').toFixed(0)}℃` : why); mt.处理器(R.length ? `${pct(m('cpu'))}，大核 ${(m('pMHz') / 1000).toFixed(1)} GHz，${m('cpuW').toFixed(1)} 瓦` : '')
  const sum = who && who.mine + who.sys + who.rest; shareBox.hidden = !sum; if (sum) [who.mine, who.sys, who.rest].forEach((v, i) => { share[i].hidden = !v; share[i].style.flexGrow = v / sum; put(shareKey[i][1], `${['本浏览器', '系统合成', '别的'][i]} ${(v / sum * 100).toFixed(0)}%${i === 2 && who.top && v ? `（${who.top}）` : ''}`) })
  mt.主线程(cdp ? `一秒里忙 ${ms(cdp.busy)} 毫秒：脚本 ${ms(cdp.script)}，样式 ${ms(cdp.style)}，排版 ${ms(cdp.layout)}` : `忙 ${pct(total(busy(t - 1000, t)) / 1000)}`)
  mt.内存(`JS ${((performance.memory?.usedJSHeapSize ?? 0) / 1048576).toFixed(0)} MB，元素 ${num(document.getElementsByTagName('*').length)} 个${cdp ? `，监听 ${num(cdp.listeners)} 个` : ''}`)
  mt.动画(playing ? `${num(playing)} 个在播` : '')
  const c = commits.slice(at(commits, t - 1000, x => x.t)), cl = c.filter(x => x.n !== null).at(-1); mt.React(c.length ? `一秒提交 ${c.length} 次，每次渲染 ${num(cl?.n ?? 0)} 个组件` : ''); base = Math.min(base, F.slice(-60).filter(f => !f.mark).map(f => f.end - f.start).sort((a, b) => a - b)[6] ?? base); mt.面板自己(`最多占主线程 ${pct((own - spent[0][1]) / Math.max(1, t - spent[0][0]) + (raf ? base / tick : 0))}`) // 自己的脚本，加上逼页面空跑一帧的钱；页面本来就在画的话，后一半不能怪它
  let ex = null; try { ex = window.__hudExtra?.() } catch {} moreBox.hidden = !ex?.length; if (ex?.length) { if (more.children.length !== ex.length * 2) more.replaceChildren(...ex.flatMap(() => [h('dt'), h('dd')])); ex.forEach(([k, v], i) => { put(more.children[i * 2], k); put(more.children[i * 2 + 1], v) }) }
})

// ---- 开关、拖动 ----
let clock = 0
const show = () => { host.setAttribute('at', saved.at); try { host.popover = 'manual'; host.showPopover() } catch {} } // 放进最上层，页面里别的东西盖不住
const run = () => { if (document.hidden || !on) return; clearInterval(clock); clock = setInterval(paint, 250); stir() }, halt = () => { nap(); clearInterval(clock) }
const EV = ['pointerdown', 'click', 'keydown', 'wheel', 'scroll'], start = () => { if (on) return; on = true; host.hidden = false; for (const e of EV) addEventListener(e, act, { capture: true, passive: true }); watch('long-animation-frame', {}, longFrame); watch('event', { durationThreshold: 16 }, timed); connect(); run() }
const stop = () => { on = false; host.hidden = true; halt(); for (const e of EV) removeEventListener(e, act, { capture: true }); for (const o of seen.splice(0)) o.disconnect(); es?.close(); es = null }
const open = v => { saved.open = v; panel.hidden = !v; pill.setAttribute('aria-expanded', v); note(); paint() }
document.addEventListener('visibilitychange', () => document.hidden ? halt() : run())
addEventListener('keydown', e => { if (e.altKey && e.code === 'KeyG') { e.preventDefault(); e.stopImmediatePropagation(); on ? stop() : start() } }, true)
let drag = null
pill.addEventListener('pointerdown', e => { drag = { x: e.clientX, y: e.clientY, moved: false }; pill.setPointerCapture(e.pointerId) })
pill.addEventListener('pointermove', e => { if (!drag) return; const x = e.clientX - drag.x, y = e.clientY - drag.y; if (drag.moved ||= Math.hypot(x, y) > 5) host.style.setProperty('translate', `${x}px ${y}px`, 'important') })
pill.addEventListener('pointerup', e => { if (drag?.moved) { saved.at = (e.clientY < innerHeight / 2 ? 't' : 'b') + (e.clientX < innerWidth / 2 ? 'l' : 'r'); host.setAttribute('at', saved.at); note() } host.style.removeProperty('translate'); setTimeout(() => { drag = null }) })
pill.addEventListener('click', () => { if (!drag?.moved) open(panel.hidden) })
root.addEventListener('keydown', e => { if (e.key === 'Escape') { open(false); pill.focus() } })
keep.addEventListener('click', async () => { const d = dump(); if (HOME) { let r; try { r = await (await fetch(HOME + '/save', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(d) })).json() } catch {} keep.textContent = r?.name ? '存好了' : '没存上' } else { mail = d; keep.textContent = '存好了' } setTimeout(() => { keep.textContent = '存下来' }, 1500) })

window.__hud = { feed, dump, report: () => ops.length ? report(ops.at(-1)) : null, open, get own() { return own }, get tick() { return tick }, get awake() { return !!raf }, get on() { return on } }
const ready = () => { document.documentElement.append(host); show(); panel.hidden = !saved.open; pill.setAttribute('aria-expanded', saved.open); start() }
document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', ready) : ready()
})()
