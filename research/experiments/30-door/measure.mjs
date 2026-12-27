// 30 逐帧量：录屏里每一帧，窗和图的四条边在哪，和引擎账上那一刻的比。由 ../30-door.mjs 的“量”调用
// 每一帧画的是哪一刻，读录像里那一帧的 BeginFrame，和动画是同一个钟。页面涂成黑白两色，一次只留一样，边取亮度过半的地方，不到一个像素的也认得出
import crypto from 'node:crypto'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url'
import { lab, median, sleep } from '../../../benchmarks/src/lab.mjs'
import { record } from '../../../benchmarks/src/trace.mjs'
import { load } from '../../../benchmarks/src/analyse.mjs'
import { sha as kernel } from '../../kernel/源.mjs'

const LAB = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'), OUT = path.join(LAB, 'datasets/30-door.json'), REPS = +(process.env.REPS ?? 3)
// 量的是哪一版：内核六个文件的指纹（算法见 kernel/版本.md），和 door.js、stage.js
const sha = f => crypto.createHash('sha256').update(fs.readFileSync(path.join(LAB, '../src/stage', f + '.js'))).digest('hex').slice(0, 8), VERSION = { kernel: kernel().slice(0, 8), door: sha('door'), stage: sha('stage') }
// who：量哪几样。win 是那扇窗，a、b 是那一首的图。at：在哪一页里点。size：窗口开多大。录像最长边只有 500 像素，窗口越小边认得越细；点 b 的要开大，卡片才露得出来
export const SCENES = {
  '点开': { size: [1000, 640], who: ['win', 'a'], do: [['tap', '/', 'a']] },
  '点开又收': { size: [1000, 640], who: ['win', 'a'], do: [['tap', '/', 'a'], ['wait', 140], ['back']] },
  '晚 300 毫秒搭好': { size: [1000, 640], at: '/?late', who: ['win', 'a'], do: [['tap', '/', 'a']] },
  '堵着主线程，位子又挪了': { size: [1000, 640], who: ['win', 'a'], do: [['tap', '/', 'a'], ['wait', 120], ['jam', 110]] }, // 同一个任务里先读一次时刻，堵 110 毫秒，再把位子往下推 96 像素：账和画面最容易对不上的一种
  '半路返回，接着堵主线程': { size: [1000, 640], who: ['win', 'a'], do: [['tap', '/', 'a'], ['wait', 140], ['backjam', 100]] }, // 返回那一下，引擎刚把改过的动画造好，主线程就堵 100 毫秒，浏览器晚这么久才拿到
  '连着改三次，最后一次堵着': { size: [1000, 640], who: ['a'], do: [['tap', '/', 'a'], ['wait', 300], ['back'], ['wait', 220], ['listjam', 0], ['wait', 130], ['listjam', 90]] }, // 返回以后列表又往下挪两回，后一回先堵 90 毫秒：两层盒子都占着，要把旧的并起来。乱走里主线程看着会跳的，就是这一种。只量图：卡片原来的位置留着一块空的白底，挪下去会从窗下面露出来，窗的边认不准
  '停稳以前点 b，半路返回': { size: [1240, 900], who: ['a', 'b'], do: [['tap', '/', 'a'], ['wait', 330], ['tap', '/songs/a', 'b'], ['wait', 220], ['back']] },
  ...Object.fromEntries([50, 200, 500].map(ms => [`点以前就堵着，还要堵 ${ms}`, { size: [1000, 640], who: ['win'], after: ms, do: [['blocked', '/', 'a', ms]] }])), // 鼠标早停在卡片上，主线程先堵住，过一会儿才点。点击要等它忙完才轮得到，看忙完以后多久才动
  '来回': { size: [1240, 900], who: ['a', 'b'], do: [['tap', '/', 'a'], ['wait', 330], ['tap', '/songs/a', 'b'], ['wait', 260], ['back'], ['wait', 160], ['forward'], ['wait', 200], ['back'], ['wait', 90], ['forward']] },
}

// ---- 在页面里 ----
// 记账：每一帧、每次瞄的前后，把手里的动画记下来：放着的那条、另起的几截。几时开始的浏览器说了会补进同一个对象里，所以事后再算也对
const KEEP = () => {
  const s = lab.stage, D = s.doors, book = []; lab.clicks = []; addEventListener('click', e => { lab.clicks.push(e.timeStamp); performance.mark('go:点', { startTime: e.timeStamp }) }, true)
  const snap = (el, k) => { if (!el?.cells.has(k)) return null; const c = el.cell(k), l = s.R.slots.get(el.born + ':' + c.css); if (!l || c.path === 'loop') { const b = c.base; return T => b.at(T) } const main = l.anim ? l.film ?? (b => (n, T) => b.at(T))(c.base) : (w => () => w)(l.was?.[k] ?? c.y(s.E.now())), steps = [...l.steps]; return T => steps.reduce((x, p) => x + (T >= p.t0 + (p.lead ?? 0) - .5 * s.E.rate ? p.at(k, T) : 0), main(k, T)) }, xy = el => [snap(el, 'x'), snap(el, 'y')]
  const seat = (id, n, more) => { const c = n?.querySelector('.cover'), r = c?.getBoundingClientRect(), G = more?.within && D.faces.get(s.at), o = G?.slid && s.at.nest.getBoundingClientRect(); return r && getComputedStyle(c).opacity !== '0' ? [{ id, sat: o ? [r.x - o.x, r.y - o.y, r.right - o.x, r.bottom - o.y] : [r.x, r.y, r.right, r.bottom], slide: o ? xy(G.slide) : null, ...more }] : [] } // 装在窗里的页自己还在滑：记它相对那一页的位置，滑到哪另算
  const grab = () => {
    const l = [], held = new Set([...D.faces.values()].map(F => F.door)), P = s.at, G = D.faces.get(P); for (const n of P.body?.querySelectorAll('[data-k-door]') ?? []) if (!held.has(n)) l.push(...seat(n.dataset.kDoor, n, { within: G?.flying ? G.id : null, round: parseFloat(getComputedStyle(n).borderTopLeftRadius) - n.clientLeft }))
    for (const F of D.faces.values()) {
      if (F.flying && !F.placed) continue; if (!F.flying) { if (!F.P.sheet?.hasAttribute('data-k-off')) l.push(...seat(F.id, F.box)); continue }
      const pic = [...F.blocks.values()].find(b => b.pane)?.pane, bits = pic && [...F.blocks.values()].filter(b => b.pane === pic).map(b => xy(b.el)), n = bits?.length, o = { id: F.id, win: F.frame.slice(0, 2).map(b => xy(b.el)), face: xy(F.face), bits, out: pic && [n - 3, n - 2].map(i => +!!pic.bits[i].i.firstElementChild?.hasAttribute('data-k-bit')) }
      if (!pic) { const v = (F.S.ghost ?? F.box).querySelector('.cover').getBoundingClientRect(), p = (F.S.ghost?.parentNode ?? F.door).getBoundingClientRect(); o.off = [v.x - p.x, v.y - p.y, v.right - p.x, v.bottom - p.y] } l.push(o)
    } book.push({ t: s.E.now(), l })
  }
  const aim = s.aim; s.aim = function () { grab(); const r = aim.call(this); grab(); if (lab.jam) { const end = performance.now() + lab.jam; lab.jam = 0; while (performance.now() < end); } return r }; const loop = () => { grab(); requestAnimationFrame(loop) }; loop()
  // 某一刻该在哪。这一帧里页面是哪一次改完的样子，从外面分不出来：前两格到后两三次的账都拿来，一律算到这一刻，对得上一本就行；'none' 是那本账上没有它
  lab.where = (t, id, key) => {
    const T = s.E.tell(t), i = book.findLastIndex(b => b.t <= T), out = []; for (const b of book.slice(Math.max(0, book.findLastIndex(b => b.t <= T - 34 * s.E.rate)), i + 4)) { const l = b.l.filter(x => x.id === id), o = l.find(x => x.win) ?? l[0]; if (!o) { out.push('none'); continue }
      const at = c => c ? c(T) : 0, win = w => { const x = at(w[0][0]), y = at(w[0][1]); return [x, y, x + at(w[1][0]), y + at(w[1][1])] }; if (o.sat && key === 'win') continue
      // 坐着的：装着它的那扇窗还在开，就按那扇窗裁一刀。刚露头的几像素，左右两条边落在卡片自己的圆角里，录像上只有两三个点，认不准，只比上下
      if (o.sat) { const G = o.within && b.l.find(x => x.id === o.within && x.win); if (!G) { out.push(o.sat); continue } const w = win(G.win), m = o.slide?.map(at) ?? [0, 0], q = o.sat.map((x, i) => x + m[i % 2]), c = q.map((x, i) => i < 2 ? Math.max(x, w[i]) : Math.min(x, w[i])), tip = c[1] === q[1] && c[3] - q[1] < o.round; out.push(c[2] > c[0] && c[3] > c[1] + 1 ? tip ? [null, c[1], null, c[3]] : c : 'none'); continue }
      if (key === 'win') { out.push(win(o.win)); continue } const [fx, fy] = o.face.map(at); if (!o.bits) { out.push([fx + o.off[0], fy + o.off[1], fx + o.off[2], fy + o.off[3]]); continue }
      const n = o.bits.length, sum = (n, k) => o.bits.slice(0, n + 1).reduce((x, b) => x + at(b[k]), 0), [p, q] = o.out; out.push([fx + sum(n - 3, 0) + p, fy + sum(n - 3, 1) + p, fx + sum(n - 2, 0) + p - q, fy + sum(n - 2, 1) + p - q])
    } return out
  }
}
// 一张张截图里，深的（量窗时是浅的）那一块的四条边。边在这一帧最深处的一半那里算，淡进来一半的也认得准
const EDGES = async (l, dark) => {
  const out = [], c = new OffscreenCanvas(1, 1), g = c.getContext('2d', { willReadFrequently: true }); for (const d of l) {
    const b = await createImageBitmap(await (await fetch('data:image/jpeg;base64,' + d)).blob()); if (c.width !== b.width) { c.width = b.width; c.height = b.height } g.drawImage(b, 0, 0); const q = g.getImageData(0, 0, b.width, b.height).data, W = b.width, H = b.height, X = new Float32Array(W), Y = new Float32Array(H)
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) { const u = .299 * q[i] + .587 * q[i + 1] + .114 * q[i + 2], v = dark ? 255 - u : u; if (v > X[x]) X[x] = v; if (v > Y[y]) Y[y] = v }
    const edge = A => { const l = [...A], top = Math.max(...l), h = top / 2; if (top < 60) return null; const a = l.findIndex(v => v >= h), z = l.findLastIndex(v => v >= h); return [a ? a + .5 - (l[a] - h) / Math.max(1, l[a] - l[a - 1]) : 0, z < l.length - 1 ? z + .5 + (l[z] - h) / Math.max(1, l[z] - l[z + 1]) : l.length] }, x = edge(X), y = edge(Y); out.push([W, x && y ? [x[0], y[0], x[1], y[1]] : null])
  } return out
}
const JAM = ms => { void document.timeline.currentTime; const t = performance.now(); while (performance.now() - t < ms); const n = document.createElement('div'); n.style.height = '96px'; lab.stage.at.body.querySelector('.back').after(n); lab.stage.later() }
const CARD = (key, id) => { const r = lab.stage.pages.get(key).body.querySelector(`[data-k-door="${id}"]>[data-k-link]`).getBoundingClientRect(); return [r.x + r.width / 2, Math.min(r.y + 30, innerHeight - 6), r.y < innerHeight - 12] }
const r1 = x => x == null ? null : +x.toFixed(1), far = (a, b) => Math.max(...a.map((x, i) => x == null || b[i] == null ? 0 : Math.abs(x - b[i])))

// 按下、松开一口气送出去，不等页面回话：等它回话，松开就排到忙完以后了。点的时刻是浏览器收到松开的那一刻；忙到几时记在 lab.freed 里
async function blocked(p, key, id, ms) {
  const [x, y] = await p.evaluate(CARD, key, id), c = await p.createCDPSession(), send = (type, more) => c.send('Input.dispatchMouseEvent', { type, x, y, ...more }), press = { button: 'left', clickCount: 1 }; await send('mouseMoved'); await sleep(500)
  await p.evaluate(ms => { setTimeout(() => { const t = performance.now(); while (performance.now() - t < ms + 60); lab.freed = performance.now() }, 30) }, ms); await sleep(80); await Promise.all([send('mousePressed', { ...press, buttons: 1 }), send('mouseReleased', press)])
}

// ---- 录一遍 ----
// 录屏一次最多存 450 张，满帧时是 7.5 秒，后面的会悄悄丢掉。放慢以后录不下的走两遍：头一遍从点下去以前录到存满，第二遍从半路录到停稳。from 是从第几步起开始录，0 是从头
const FULL = 450, tail = c => c.at ? 1400 : 1000, left = (c, i, slow) => (c.do.slice(i).reduce((n, [w, ms]) => n + (w === 'wait' ? ms : 0), 0) + tail(c)) * slow
export const passes = (c, slow) => left(c, 0, slow) < 7100 ? [[0, true]] : [[0, false], [c.do.findIndex(([w], i) => w === 'wait' && left(c, i, slow) < 6700), true]]
export async function once(L, srv, c, who, slow, from = 0, end = true) {
  const p = await L.browser.newPage(), bad = []; p.on('pageerror', e => bad.push(String(e.stack ?? e).slice(0, 300))); await p.goto(srv.url + (c.at ?? '/')); await p.bringToFront(); await p.waitForFunction('window.lab?.stage?.begun'); await p.evaluate(KEEP); await sleep(900); if (slow > 1) await p.evaluate(n => lab.slow(n), slow)
  const file = path.join(os.tmpdir(), `30-${process.pid}.json.gz`); let due = null; const act = async ([what, ...a]) => { if (what === 'wait') { due = (due ?? performance.now()) + a[0] * slow; await sleep(Math.max(0, due - performance.now())); return } due = performance.now(); if (what === 'tap') { const [x, y, seen] = await p.evaluate(CARD, ...a); if (!seen) bad.push('点不到 ' + a); await p.mouse.click(x, y) } else if (what === 'blocked') await blocked(p, ...a); else if (what === 'jam') await p.evaluate(JAM, ...a); else if (what === 'listjam') await p.evaluate(ms => { void document.timeline.currentTime; const t = performance.now(); while (performance.now() - t < ms); const n = document.createElement('div'); n.style.height = '48px'; lab.stage.at.body.querySelector('.grid').before(n); lab.stage.later() }, ...a); else if (what === 'backjam') await p.evaluate(ms => { lab.jam = ms; history.back() }, ...a); else await p.evaluate(w => { history[w]() }, what) }
  for (const a of c.do.slice(0, from)) await act(a); await record({ target: () => p }, file, async () => { await p.evaluate(() => { performance.mark('go:对钟') }); if (!from) await sleep(120); for (const a of c.do.slice(from)) await act(a); await sleep(tail(c) * slow) }, { categories: ['blink.user_timing', 'devtools.timeline', 'disabled-by-default-devtools.timeline.frame', 'disabled-by-default-devtools.screenshot'] }); const ev = load(file); fs.rmSync(file)
  const m0 = ev.find(e => e.name === 'go:对钟' && e.args?.data?.startTime != null), ms = t => (t - m0.ts) / 1000 + m0.args.data.startTime, shots = ev.filter(e => e.name === 'Screenshot'), begin = new Map(ev.filter(e => e.name === 'BeginFrame').map(e => [e.args.frameSeqId, ms(e.ts)])); if (end && shots.length >= FULL) bad.push('录像存满了，后面的没量到')
  const pos = []; for (let i = 0; i < shots.length; i += 60) pos.push(...await p.evaluate(EDGES, shots.slice(i, i + 60).map(e => e.args.snapshot), who !== 'win')); const { view, t0, freed } = await p.evaluate(() => ({ view: [innerWidth, innerHeight], t0: lab.clicks[0], freed: lab.freed }))
  const all = shots.map((e, i) => ({ t: ms(e.args.expected_display_time ?? e.ts), b: begin.get(e.args.frame_sequence) ?? null, v: pos[i][1]?.map(x => x * view[0] / pos[i][0]) })).sort((a, b) => a.t - b.t), late = median(all.filter(f => f.b != null).map(f => f.t - f.b)), T = f => f.b ?? f.t - late, fr = all.filter(f => f.t >= t0), rest = all.filter(f => f.t < t0).at(-1) ?? fr[0]
  const want = await p.evaluate((T, id, key) => T.map(t => lab.where(t, id, key)), [rest, ...fr].map(T), who === 'win' ? 'a' : who, who === 'win' ? 'win' : 'pic'); await p.close(); return { view, t0, freed: freed && freed - t0, bad, rest, want, head: !from, end, fr: fr.map(f => ({ T: T(f) - t0, t: f.t - t0, v: f.v, known: f.b != null })) }
}
// ---- 算 ----
export function read({ view, bad, rest, want, fr, freed, head = true, end = true }, who) {
  const cut = r => r.map((x, i) => x == null ? x : Math.min(Math.max(x, 0), view[i % 2])), real = l => l.filter(x => x !== 'none').map(cut), w0 = real(want[0])[0], w1 = real(want.at(-1))[0], b0 = head && rest.v && w0 ? rest.v.map((x, i) => x - w0[i]) : null, last = fr.at(-1).v, b1 = end && last && w1 ? last.map((x, i) => x - w1[i]) : null, A = b0 ?? b1 ?? [0, 0, 0, 0], Z = b1 ?? A
  const fix = v => { if (!w0 || !w1) return v.map((x, i) => x - Z[i]); const d = far(w0, w1), u = d < 2 ? 0 : Math.min(1, far(v, w0) / d); return v.map((x, i) => x - A[i] * (1 - u) - Z[i] * u) } // 量具在静止时的偏差：头尾各校一次，中间照走了多少匀着扣；只录到一头的，拿那一头的扣
  let worst = [0], gone = 0, stop = 0, was = null, first = head ? null : 0, began = false, skip = null; const off = [], over = []; fr.forEach((f, i) => {
    const c = real(want[i + 1]); if (!f.v) { if (c.length && c.length === want[i + 1].length && (began || who !== 'b')) gone++; return } began = true; const got = fix(f.v), blind = !head && !i && !f.known // 从半路录起的，头一帧常常没记到它几时开始画，只能照平均估，会估差一格：不比
    if (c.length) { const best = c.sort((p, q) => far(got, p) - far(got, q))[0], d = far(got, best); if (blind) skip = d; else { off.push(d); if (d > worst[0]) worst = [d, f.T]; if (d > 2) over.push([r1(f.T), r1(d), got.map(r1), best.map(r1)]) } }
    if (rest.v && first === null && far(f.v, rest.v) > 2) first = f.t; if (first === null && rest.v) return // 停顿：账上走了 1.5 像素以上、画面没动，才算
    if (!was || far(f.v, was.v) > .6) was = { v: f.v, t: f.t, i }; else { const a = real(want[was.i + 1]); if (c.length && a.length && Math.min(...a.flatMap(p => c.map(q => far(p, q)))) > 1.5) stop = Math.max(stop, f.t - was.t) }
  }); return { off_px: worst[0], off_mid_px: median(off), off_at: worst[1], gone_frames: gone, first_ms: head ? first : null, freed_ms: freed, then_ms: freed && first !== null ? first - freed : null, stop_ms: stop, frames: fr.length, over, bad, skip }
}

export async function measure(srv, only, slow = 1) {
  const rows = [], todo = Object.entries(SCENES).filter(([name]) => !only || only === '全部' || name.includes(only)); let failed = 0
  for (const size of new Set(todo.map(([, c]) => String(c.size)))) {
    const L = await lab({ size: size.split(',').map(Number) }); try { for (const [name, c] of todo) if (String(c.size) === size) for (const who of c.who) {
      if (process.env.WHO && process.env.WHO !== who) continue; srv.solid = who; const l = []; const ps = passes(c, +slow); for (let n = 0; n < REPS; n++) for (const [from, end] of ps) l.push(read(await once(L, srv, c, who, +slow, from, end), who)); const nums = ['off_px', 'off_mid_px', 'first_ms', 'freed_ms', 'then_ms', 'stop_ms', 'gone_frames'], over = [...l.some(o => o.off_px > 2) ? ['差太多'] : [], ...l.some(o => o.gone_frames) ? ['找不到'] : [], ...c.at && who === 'win' && l.some(o => o.first_ms > 50 * +slow) ? ['动得晚'] : [], ...l.some(o => o.bad.length) ? ['报错'] : []]
      const row = { scene: name, who, slow: +slow, reps: REPS, ...(ps.length > 1 ? { passes: ps.length } : {}), pass: !over.length, over, ...Object.fromEntries(nums.flatMap(k => { const v = l.map(o => o[k]).filter(x => x != null); return v.length ? [[k, r1(median(v))], [k + '_worst', r1(Math.max(...v))]] : [] })), ...(over.length ? { worst_frames: l.flatMap(o => o.over).slice(0, 6), errors: l.flatMap(o => o.bad).slice(0, 2) } : {}), date: new Date().toLocaleDateString('sv'), machine: os.cpus()[0].model, ...VERSION }
      rows.push(row); failed += +!row.pass; console.log(`${row.pass ? '✓' : '✗'} ${name} ${who}${+slow > 1 ? ` 慢 ${slow}` : ''} ${over.join('、')} 差 ${row.off_px}(${row.off_px_worst}) 平常 ${row.off_mid_px} 看见动 ${row.first_ms ?? '—'}(${row.first_ms_worst ?? '—'})${row.then_ms == null ? '' : ` 其中还堵着 ${row.freed_ms}，忙完以后 ${row.then_ms}(${row.then_ms_worst})`} 停顿 ${row.stop_ms}(${row.stop_ms_worst}) 找不到 ${row.gone_frames_worst}`, row.worst_frames ? JSON.stringify(row.worst_frames) : '')
    } } finally { srv.solid = null; await L.close() }
  }
  if (!process.env.DRY) { const key = r => [r.scene, r.who, r.slow, r.machine].join(), had = new Set(rows.map(key)), old = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT)) : []; fs.writeFileSync(OUT, '[\n' + [...old.filter(r => !had.has(key(r))), ...rows].map(r => JSON.stringify(r)).join(',\n') + '\n]\n') } return failed
}
