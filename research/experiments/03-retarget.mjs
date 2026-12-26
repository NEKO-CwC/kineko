// 中途改向：几种接法，真正显示出来的画面跳多少。
// 重跑：node research/experiments/03-retarget.mjs          全部（7 次占位，每次约 20～30 秒）
//       node research/experiments/03-retarget.mjs 算        不开浏览器，用上次存下的逐帧位置重算（加“看”打印每一遍）
// 要独占机器：PERF_SLOTS=1，并确认别人都停了。机器忙的时候主线程会晚很多，跳得就大
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { lab, sleep, median } from '../../benchmarks/src/lab.mjs'
import { load } from '../../benchmarks/src/analyse.mjs'
import { record } from '../../benchmarks/src/trace.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(HERE, '../datasets/03-retarget.json'), RAW = path.join(HERE, '../datasets/03-retarget.frames.json'), RUNS = path.join(HERE, '../../benchmarks/runs')
const K = 14, D = 1000, GAP = 1000 / 60, AHEAD = 50, only = process.argv.slice(2), quick = only.includes('试'), QUICK = path.join(os.tmpdir(), '03-retarget.quick.json')

// —— 页面：每种接法都在同一个点击处理函数里算好、换上，再空转 B 毫秒
const html = `<style>html,body{margin:0;background:#000;overflow:hidden;height:100%}.w{will-change:transform;width:60px;height:60px}#L0{position:absolute;left:60px;top:300px}#box{width:60px;height:60px;background:#fff}</style>
<div id=L0 class=w><div id=L1 class=w><div id=L2 class=w><div id=L3 class=w><div id=box></div></div></div></div></div><button id=go style="opacity:0"></button>
<script>
const K=${K}, D=${D}, LEN=900, STEP=5, AHEAD=${AHEAD}, $=i=>document.getElementById(i), opt={duration:LEN,fill:'both'}, els=[0,1,2,3].map(i=>$('L'+i)), wait=ms=>new Promise(r=>setTimeout(r,ms)), spin=ms=>{const e=performance.now()+ms;while(performance.now()<e);}
const spring=(x0,v0,g,t)=>{const d=x0-g,c=v0+K*d,e=Math.exp(-K*t);return [g+(d+c*t)*e,(v0-K*c*t)*e]}
const frames=f=>Array.from({length:LEN/STEP+1},(_,i)=>({transform:'translateX('+f(i*STEP).toFixed(3)+'px)'}))
const one=(x,v,g)=>frames(t=>spring(x,v,g,t/1000)[0])
const t0=(s,n)=>s.t0??s.anim?.startTime??n
const at=(p,n)=>{ if(p.sum) return p.sum.reduce((o,s)=>{const t=(n-t0(s,n))/1000;const [x,v]=t>0?spring(0,0,s.to,t):[0,0];return [o[0]+x,o[1]+v]},[0,0]); let s=p.seq[0]; for(const q of p.seq) if(t0(q,n)<=n) s=q; return spring(s.x0,s.v0,s.g,Math.max(0,n-t0(s,n))/1000)}
let st
function turn(m){
  const n=document.timeline.currentTime, p=performance.now(), cur=st.plans.at(-1), g=st.g===D?0:D, by=g-st.g; st.g=g
  let plan, T=null
  if(m==='1'||m==='2'){ const [x,v]=at(cur,n), a=els[0].animate(one(x,v,g),opt); if(m==='2') a.startTime=n; cur.anim.cancel(); plan={seq:[{t0:m==='2'?n:null,x0:x,v0:v,g,anim:a}],anim:a} }
  if(m==='3'){ T=n+AHEAD; const [x,v]=at(cur,T), a=els[0].animate(one(x,v,g),{duration:LEN,fill:'forwards'}); a.startTime=T; setTimeout(()=>cur.anim.cancel(),T-p+50); plan={seq:[...cur.seq.filter(s=>t0(s,n)<T),{t0:T,x0:x,v0:v,g}],anim:a} }
  if(m==='3c'){ T=n+AHEAD; const [x,v]=at(cur,T), seq=[...cur.seq.filter(s=>t0(s,n)<T),{t0:T,x0:x,v0:v,g}], a=els[0].animate(frames(t=>at({seq},n+t)[0]),opt); a.startTime=n; cur.anim.cancel(); plan={seq,anim:a} }
  if(m==='4'||m==='5'||m==='5a'||m==='6'){ const o=cur.sum??[{t0:st.S,to:D}]; let a
    if(m==='4') a=els[++st.depth].animate(one(0,0,by),opt)
    else if(m==='6') a=els[0].animate(frames(t=>spring(0,0,by,t/1000)[0]).map(k=>({translate:k.transform.slice(11,-1)})),opt)
    else a=els[0].animate(one(0,0,by),{...opt,composite:m==='5'?'add':'accumulate'})
    plan={sum:[...o,{t0:null,to:by,anim:a}],anim:a} }
  plan.anim.id=m+'新'; st.live.push(plan.anim); st.plans.push(plan); const L={n,p,T,g,made:performance.now()}; st.log.push(L); requestAnimationFrame(()=>{L.raf=document.timeline.currentTime;L.rafAt=performance.now()})
}
$('go').onclick=()=>{ const {m,B}=st; st.clicks.push(performance.now()); if(m==='3r'){ requestAnimationFrame(()=>turn('3c')); spin(B) } else { turn(m); spin(B) } st.out.push(performance.now()) }
// 一遍：起步，到点改向（可以多次），看 200 毫秒，归位
async function rep(m,B,phase,times=[150],hog=0){
  const a=els[0].animate(one(0,0,D),opt); a.id=m+'旧'; await a.ready; const S=a.startTime
  st={m,B,S,g:D,depth:0,live:[a],plans:[{seq:[{t0:S,x0:0,v0:0,g:D}],anim:a}],log:[],clicks:[],out:[]}
  for(const t of times){ await wait(S+t+phase-performance.now()); $('go').click() }
  let held=null
  if(hog){ await wait(70); const h=performance.now(); spin(hog); held=[h,performance.now()] } else await wait(130)
  const end=performance.now(), un=n=>null, plans=st.plans.map(p=>p.sum?{sum:p.sum.map(s=>({t0:s.t0??s.anim?.startTime??null,to:s.to}))}:{seq:p.seq.map(s=>({t0:s.t0??s.anim?.startTime??null,x0:s.x0,v0:s.v0,g:s.g}))})
  for(const x of st.live) x.cancel(); await wait(40)
  return {method:m,block:B,phase,S,log:st.log,clicks:st.clicks,out:st.out,plans,end,held}
}
async function still(){ const out=[]; for(let x=0;x<=1000;x+=100){ els[0].style.transform='translateX('+(x+0.37*(x/100%3))+'px)'; out.push([performance.now(),x+0.37*(x/100%3)]); await wait(50) } els[0].style.transform=''; await wait(50); return out }
</script>`

// —— 录一份：截图按“预计上屏时刻 − 一格”换回这一帧用的动画时刻
async function take(L, name, jobs, { calib = false, warm = 5 } = {}) {
  const page = await L.browser.newPage(); await page.setContent(html, { waitUntil: 'load' }); await sleep(150)
  for (const j of jobs.filter((j, i) => jobs.findIndex(q => q[0] === j[0]) === i)) for (let i = 0; i < warm; i++) await page.evaluate((...a) => rep(...a), j[0], 0, 0, [60]) // 热身：新页面里头几遍脚本慢，主线程会晚得多
  const dir = path.join(RUNS, new Date(Date.now() + 288e5).toISOString().slice(0, 19).replace('T', '-').replace(/:/g, '') + '-03-' + name); fs.mkdirSync(dir, { recursive: true }); const file = path.join(dir, 'trace.json.gz')
  const { result } = await record({ target: () => page.target() }, file, async () => { // 截图只有从页面这一级开录才有
    await sleep(300); await page.evaluate(() => performance.mark('go:起')); const o = { still: calib ? await page.evaluate(() => still()) : [], reps: [] }
    for (const j of jobs) o.reps.push(await page.evaluate((...a) => rep(...a), ...j)); await sleep(80); return o
  }, { categories: ['blink.user_timing', 'blink.animations', 'devtools.timeline', 'disabled-by-default-devtools.timeline', 'disabled-by-default-devtools.timeline.frame', 'disabled-by-default-devtools.screenshot'] })
  const ev = load(file), m = ev.find(e => e.name === 'go:起'), o = m.ts - m.args.data.startTime * 1000, shots = ev.filter(e => e.name === 'Screenshot' && e.ts > m.ts)
  const pos = await page.evaluate(async list => { const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }), out = []
    for (const s of list) { const b = await createImageBitmap(new Blob([Uint8Array.from(atob(s), x => x.charCodeAt(0))], { type: 'image/jpeg' })), h = Math.round(b.height * 0.14), y = Math.round(b.height * 0.345); if (c.width !== b.width) { c.width = b.width; c.height = h } g.drawImage(b, 0, -y); const d = g.getImageData(0, 0, b.width, h).data; let w = 0, sx = 0; for (let i = 0; i < d.length; i += 4) { const l = Math.max(0, d[i] - 16); w += l; sx += l * ((i / 4) % b.width + 0.5) } out.push([sx / w, b.width, b.height]) } return out }, shots.map(e => e.args.snapshot))
  const fr = shots.map((e, i) => [+((e.args.expected_display_time - o) / 1000 - GAP).toFixed(3), pos[i][0], e.args.frame_sequence]).sort((a, b) => a[0] - b[0])
  const commits = ev.filter(e => e.name === 'Commit' && e.ph === 'X' && e.pid === m.pid).map(e => [+((e.ts - o) / 1000).toFixed(2), +((e.ts + (e.dur ?? 0) - o) / 1000).toFixed(2)]), active = ev.filter(e => e.name === 'ActivateLayerTree' && e.pid === m.pid).map(e => +((e.ts - o) / 1000).toFixed(2))
  const why = {}; const names = new Map(); for (const e of ev) if (e.name === 'Animation' && e.args?.data) { const k = e.id2?.local ?? e.id; if (e.ph === 'b') names.set(k, e.args.data.displayName || e.args.data.name || '?'); if (e.args.data.compositeFailed != null) { const q = names.get(k) + ''; (why[q] ??= {}); const c = e.args.data.compositeFailed + (e.args.data.unsupportedProperties?.length ? ':' + e.args.data.unsupportedProperties : ''); why[q][c] = (why[q][c] ?? 0) + 1 } }
  const env = await page.evaluate(() => navigator.userAgent.match(/Chrome\/[\d.]+/)?.[0]); await page.close()
  console.log(name, '截图', fr.length, '图', pos[0]?.slice(1).join('×'), env, JSON.stringify(why)); return { name, dir: path.basename(dir), env, image: pos[0]?.slice(1), still: result.still, reps: result.reps, frames: fr, commits, active, why }
}

const ph = i => ((i + 0.5) / 5) * GAP, B4 = [0, 8, 20, 50], sets = []
const main = (l, n = 5) => l.flatMap(m => Array.from({ length: n }, (_, i) => B4.map(b => [m, b, ph(i)])).flat())
// 一份 trace 最多存 450 张截图，所以一份最多 20 遍；一次独占只放一种接法，不超过 20 秒
// 一份 trace 最多存 450 张截图，所以一份最多 20 遍；一次独占放两种接法，约 20 秒
const hog = [['线程', ['1', '2', '3', '3c', '4', '5', '5a', '6'].flatMap(m => [0, 1].map(i => [m, 0, ph(i * 2 + 1), [150], 200])), { warm: 1 }]]
const thrice = ms => ['连打' + ms.join('和'), ms.flatMap(m => Array.from({ length: 5 }, (_, i) => [m, 0, ph(i), [150, 195, 240]]))]
const plan = {
  甲: () => [['标定', [], { calib: true }], ['1', main(['1'])], ['2', main(['2'])]], 乙: () => [['3c', main(['3c'])], ['4', main(['4'])]], 丙: () => [['3', main(['3'])], ['5', main(['5'])]],
  丁: () => [['3r', main(['3r'])], ...hog], 戊: () => [thrice(['3c', '4']), thrice(['1', '3'])], 己: () => [['6', main(['6'])]],
  // 主线程晚到多久，“约在未来”的接法才失手
  庚: () => [['迟单条', [80, 100, 120, 150].flatMap(b => [0, 1, 3, 4].map(i => ['3c', b, ph(i)]))], ['迟其他', ['3r', '4', '6'].flatMap(m => [0, 1, 3, 4].map(i => [m, 150, ph(i)]))]],
}
if (!only.includes('算')) for (const [k, f] of Object.entries(plan)) {
  if (only.length && !quick && !only.includes(k)) continue
  const L = await lab({ alone: !quick }), t = Date.now()
  try { for (const [name, jobs, o] of f(L)) sets.push(await take(L, name, quick ? jobs.filter((_, i) => i % 5 === 0) : jobs, o)) } finally { await L.close() }
  console.log(k, '独占', ((Date.now() - t) / 1000).toFixed(1), '秒'); const old = fs.existsSync(RAW) ? JSON.parse(fs.readFileSync(RAW, 'utf8')) : []; if (!quick) fs.writeFileSync(RAW, JSON.stringify([...old.filter(s => !sets.some(q => q.name === s.name)), ...sets])); else fs.writeFileSync(QUICK, JSON.stringify(sets))
}

// —— 算：只用截图量到的位置，曲线参数用页面记下的
const spring = (x0, v0, g, t) => { const d = x0 - g, c = v0 + K * d, e = Math.exp(-K * t); return [g + (d + c * t) * e, (v0 - K * c * t) * e] } // 秒、像素每秒
const at = (p, n) => { if (p.sum) return p.sum.reduce((o, s) => { const t = s.t0 == null ? 0 : (n - s.t0) / 1000, [x, v] = t > 0 ? spring(0, 0, s.to, t) : [0, 0]; return [o[0] + x, o[1] + v] }, [0, 0]); let s = p.seq[0]; for (const q of p.seq) if (q.t0 != null && q.t0 <= n) s = q; return s.t0 == null ? [s.x0, s.v0] : spring(s.x0, s.v0, s.g, Math.max(0, n - s.t0) / 1000) }
const all = only.includes('试') ? JSON.parse(fs.readFileSync(QUICK, 'utf8')) : JSON.parse(fs.readFileSync(RAW, 'utf8'))
const r1 = (x, n = 1) => x == null || !isFinite(x) ? null : +x.toFixed(n), span = l => { const s = l.filter(x => x != null).sort((a, b) => a - b); return [r1(median(s)), r1(s[0]), r1(s.at(-1))] }

// 标定：11 个已知位置，拟合一条直线，剩下的就是误差
const cal = all.find(s => s.still.length), pts = cal.still.map(([t, x]) => { const f = cal.frames.filter(f => f[0] >= t - 17 && f[0] < t + 33).at(-1); return f && [f[1], x] }).filter(Boolean)
const mx = pts.reduce((a, p) => a + p[0], 0) / pts.length, my = pts.reduce((a, p) => a + p[1], 0) / pts.length, A = pts.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0) / pts.reduce((a, p) => a + (p[0] - mx) ** 2, 0), css = i => my + A * (i - mx)
const err = pts.map(p => css(p[0]) - p[1]); console.log(`标定：${pts.length} 点，1 图像素 = ${A.toFixed(4)} CSS 像素，最大误差 ${Math.max(...err.map(Math.abs)).toFixed(2)}，均方根 ${Math.sqrt(err.reduce((a, e) => a + e * e, 0) / err.length).toFixed(2)}`)

// 一帧用的动画时刻：改向之前那一程的曲线是已知的，由画面位置反推出时刻，和帧序号对上，整遍都按序号换算
// （预计上屏时刻会因为出图排队晚一格，不能直接拿来当动画时刻）
const shift = (s, S, till) => { const c = []; for (const f of s.frames) { const t = f[0], x = css(f[1]); if (t < S - GAP || t > till || x < 60 || x > 700) continue; let lo = 0, hi = 0.4; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; spring(0, 0, D, m)[0] < x ? lo = m : hi = m } c.push(S + lo * 1000 - f[2] * GAP) } return median(c) }

// 一遍：每帧认出它正按哪条轨迹走（plans[k]），接点就是换轨迹的那一帧
function one(set, r) {
  const d = r.shift ?? shift(set, r.S, r.log[0].n + GAP), f = set.frames.filter(f => isFinite(f[1])).map(([e, i, q]) => ({ t: d + q * GAP, x: css(i), q, shown: e + GAP, queue: Math.round((e - d - q * GAP) / GAP) })).filter(f => f.t >= r.S - 1 && f.shown <= r.end + 1), P = r.plans, c0 = r.log[0].p; let k = 0
  // 叠加的，最后一份计划里有全部几段，没开始的那段是 0，所以整遍都拿它比；从前往后猜第几份，两次改向只隔两格时会猜错，凭空报出 30 像素的跳
  if (P.at(-1).sum && !r.method.startsWith('5')) k = P.length - 1 // 第 5 种跑在主线程上，会停住再追，照旧从前往后认
  for (const a of f) { let best = null; for (let j = k; j < P.length; j++) for (const lag of [0, 1, 2]) { const [x, v] = at(P[j], a.t - lag * GAP), e = Math.abs(a.x - x) + lag * 1.5 + (j - k) * 1.5; if (!best || e < best.e) best = { e, j, lag, x, v } } k = best.j; Object.assign(a, { k, lag: best.lag, px: best.x, v: best.v, res: a.x - best.x }) }
  // 真跳：上一帧的位置和速度，在这一格里任何时刻改向都到不了的那部分
  const jumps = []; for (let i = 1; i < f.length; i++) { const a = f[i - 1], b = f[i], dt = (b.t - a.t) / 1000; if (b.t < r.log[0].n - 1) continue; const e = [spring(a.px, a.v, 0, dt)[0], spring(a.px, a.v, D, dt)[0]], lo = Math.min(...e), hi = Math.max(...e); jumps.push({ t: b.t, j: b.x < lo ? b.x - lo : b.x > hi ? b.x - hi : 0, step: b.x - a.x, dt: dt * 1000, lo: lo - a.px, hi: hi - a.px }) }
  const worst = jumps.reduce((m, x) => Math.abs(x.j) > Math.abs(m.j) ? x : m, { j: 0 })
  const i = f.findIndex(a => a.t >= r.log[0].n - 1 && Math.abs(a.x - at(P[0], a.t)[0]) > 3), a = f[i - 1], b = f[i], c = f[i + 1], z = f[i - 2]
  const seen = f.filter((x, i) => !i || Math.abs(x.x - f[i - 1].x) > 0.4), hold = Math.max(...seen.slice(1).map((x, i) => x.shown - seen[i].shown))
  const out = { method: r.method, block: r.block, cut: set.frames.length >= 448 && r.end > set.frames.at(-1)[0] - GAP, frames: f.length, fit: Math.max(...f.map(a => Math.abs(a.res))), lagged: f.filter(a => a.lag).length, jump: worst.j, hold, end: f.at(-1)?.x }
  // 晚到：第一张新画面离“本该交接的时刻”多久。第 1、2 种是读位置的那一刻，第 3 种是 T，叠加的是浏览器给的起点
  if (i > 1 && c) { const n = r.log[0].n, t0 = r.plans[1].sum ? r.plans[1].sum[1].t0 : null, late = r.method === '1' ? (r.plans[1].seq[0].t0 == null ? null : r.plans[1].seq[0].t0 - n) : b.t - (r.log[0].T ?? t0 ?? n), old = at(P[0], b.t)[0]; Object.assign(out, { late, off: b.x - old, resp: b.shown - r.clicks[0], wait: b.t - n, queue: f.filter(a => a.queue).length, before: (a.x - z.x) / (a.t - z.t), join: (b.x - a.x) / (b.t - a.t), after: (c.x - b.x) / (c.t - b.t), step: b.x - a.x, v: at(P[0], n)[1] / 1000,
    theory: at(P[1], b.t)[0] - old, simple: r.method === '1' ? -at(P[0], n)[1] / 1000 * late : -0.5 * K * K * D * (Math.max(0, late) / 1000) ** 2 }) }
  if (out.off != null) { const g = r.plans[1].sum ? 0 : r.plans[1].seq.at(-1).g, hand = h => { const [x, v] = at(P[0], h), q = t => t <= h ? at(P[0], t)[0] : spring(x, v, g, (t - h) / 1000)[0]; return (q(c.t) - q(b.t)) / (c.t - b.t) }, e = [hand(a.t), hand(b.t)], lo = Math.min(...e), hi = Math.max(...e); out.kink = out.after < lo ? out.after - lo : out.after > hi ? out.after - hi : 0 }
  if (r.held) { const [h, e] = r.held, g = f.filter(a => a.t > h + GAP && a.t < e - GAP), s = g.filter((a, i) => !i || Math.abs(a.x - g[i - 1].x) > 0.4); out.moving = s.length; out.could = Math.round((e - h) / GAP) - 2 }
  return Object.assign(out, { f })
}
if (only.includes('看')) for (const s of all) for (const r of s.reps) { const o = one(s, r); console.log(s.name, r.method, r.block, '帧', o.frames, '拟合差', r1(o.fit), '排队', o.queue, '晚到', r1(o.late), '与旧轨迹差', r1(o.off), '理论', r1(o.theory), r1(o.simple), '真跳', r1(o.jump), '响应', r1(o.resp), '停', r1(o.hold), '速度', r1(o.before, 2), r1(o.join, 2), r1(o.after, 2), '突变', r1(o.kink, 2), o.moving != null ? `堵时动 ${o.moving}/${o.could}` : '') }

// —— 汇总：一行一个条件
const NAME = { 1: 'now_auto_start', 2: 'now_explicit_start', 3: 'future_T_second_animation', '3c': 'future_T_single_animation', '3r': 'future_T_single_animation_in_raf', 4: 'nested_sum', 5: 'composite_add', '5a': 'composite_accumulate', 6: 'translate_plus_transform_sum' }
const checks = {}; for (const r of all.find(s => s.name === '线程')?.reps ?? []) { const o = one(all.find(s => s.name === '线程'), r); if (!o.cut) (checks[r.method] ??= []).push(o) }
const why = m => { const w = Object.assign({}, ...Object.values(all.find(s => s.name === m)?.why ?? {})); return Object.keys(w).join(' ') || null }, base = { date: new Date(fs.statSync(RAW).mtimeMs + 288e5).toISOString().slice(0, 10), chrome: all[0].env, machine: 'M4 MacBook Air, battery', headless: true, window: '1280x800@2x', refresh_hz: 60, distance_px: D, k_per_s: K }
const rows = [], LOAD = { exclusive: 'only this experiment running (04:16-04:19)', overload: 'three experiments at once, machine overloaded: yes/no answers only', calib: 'bench held by this experiment (04:21:58), positions only', trial: 'trial run, bench not exclusive, one repetition' }
for (const s of all) { if (s.name === '标定' || s.name === '线程') continue
  const cells = new Map(); for (const r of s.reps) { const k = r.method + '|' + r.block; (cells.get(k) ?? cells.set(k, []).get(k)).push(one(s, r)) }
  for (const [k, l] of cells) { const full = l.filter(o => !o.cut); full.length ? cells.set(k, full) : cells.delete(k) }
  for (const l of cells.values()) { const g = f => span(l.map(f)), [m, b] = [l[0].method, l[0].block], put = (k, f, n = 1) => { const v = l.map(f).filter(x => x != null).sort((x, y) => x - y); return { [k + '_median']: r1(median(v), n), [k + '_min']: r1(v[0], n), [k + '_max']: r1(v.at(-1), n) } }
    rows.push({ ...base, load: LOAD[s.batch] ?? s.batch ?? null, scenario: s.name.startsWith('连打') ? 'three_retargets_in_90ms' : 'one_retarget', method: m, method_name: NAME[m], block_ms: b, reps: l.length, ...put('late_ms', o => o.late), ...put('offset_from_old_px', o => o.off), offset_theory_px_median: r1(median(l.map(o => o.theory))), offset_simple_formula_px_median: r1(median(l.map(o => o.simple))), offset_vs_theory_error_px_max: r1(Math.max(...l.map(o => Math.abs(o.off - o.theory)))),
      ...put('jump_px', o => o.jump), reps_with_jump_over_2px: l.filter(o => Math.abs(o.jump) > 2).length, ...put('velocity_before_px_per_ms', o => o.before, 2), ...put('velocity_join_px_per_ms', o => o.join, 2), ...put('velocity_after_px_per_ms', o => o.after, 2), ...put('velocity_break_px_per_ms', o => o.kink, 2), ...put('response_ms', o => o.resp), longest_hold_ms_max: r1(Math.max(...l.map(o => o.hold))), curve_error_px_max: r1(Math.max(...l.map(o => o.fit))),
      on_compositor: checks[m] ? checks[m].every(o => o.moving >= o.could - 1) : m === '3r' ? checks['3c']?.every(o => o.moving >= o.could - 1) : null, composite_failed_code: why(m) }) } }
for (const [m, l] of Object.entries(checks)) rows.push({ ...base, load: LOAD[all.find(s => s.name === '线程').batch] ?? null, scenario: 'main_thread_blocked_200ms', method: m, method_name: NAME[m], block_ms: 200, reps: l.length, frames_moving: median(l.map(o => o.moving)), frames_moving_min: Math.min(...l.map(o => o.moving)), frames_possible: Math.min(...l.map(o => o.could)), on_compositor: l.every(o => o.moving >= o.could - 1) })
// 按实际晚到几格归类，和理论式对账
for (const m of ['1', '2']) { const by = new Map(); for (const r of all.find(s => s.name === m)?.reps ?? []) { const o = one(all.find(s => s.name === m), r); if (o.off == null) continue; const k = Math.round(o.late / GAP); (by.get(k) ?? by.set(k, []).get(k)).push(o) }
  for (const [k, l] of [...by].sort((a, b) => a[0] - b[0])) rows.push({ ...base, load: LOAD[all.find(s => s.name === m).batch] ?? null, scenario: 'theory_check', method: m, method_name: NAME[m], late_frames: k, late_ms: r1(k * GAP), reps: l.length, offset_measured_px: r1(median(l.map(o => o.off))), offset_exact_px: r1(median(l.map(o => o.theory))), offset_simple_px: r1(median(l.map(o => o.simple))), error_px_max: r1(Math.max(...l.map(o => Math.abs(o.off - o.theory)))), jump_px: r1(median(l.map(o => o.jump))) }) }
rows.push({ ...base, load: LOAD[cal.batch] ?? null, scenario: 'calibration', points: pts.length, css_px_per_image_px: r1(A, 4), position_error_px_max: r1(Math.max(...err.map(Math.abs)), 2), position_error_px_rms: r1(Math.sqrt(err.reduce((a, e) => a + e * e, 0) / err.length), 2) })
if (!only.includes('试')) fs.writeFileSync(OUT, '[\n' + rows.map(r => JSON.stringify(r)).join(',\n') + '\n]\n')
for (const r of rows.filter(r => r.jump_px_median != null)) console.log([r.scenario === 'one_retarget' ? '一次' : '连打', r.method, r.block_ms, '晚到', r.late_ms_median + '(' + r.late_ms_min + '~' + r.late_ms_max + ')', '差', r.offset_from_old_px_median, '理论', r.offset_theory_px_median, '简式', r.offset_simple_formula_px_median, '误差≤', r.offset_vs_theory_error_px_max, '真跳', r.jump_px_median + '(' + r.jump_px_min + '~' + r.jump_px_max + ')', r.reps_with_jump_over_2px + '/' + r.reps, '突变', r.velocity_break_px_per_ms_median + '(' + r.velocity_break_px_per_ms_min + '~' + r.velocity_break_px_per_ms_max + ')', '响应', r.response_ms_median + '(' + r.response_ms_min + '~' + r.response_ms_max + ')', '停', r.longest_hold_ms_max, '曲线', r.curve_error_px_max, '合成', r.on_compositor, r.composite_failed_code].join(' '))
for (const r of rows.filter(r => r.frames_possible)) console.log('堵 200', r.method, r.frames_moving + '/' + r.frames_possible, r.on_compositor)
for (const r of rows.filter(r => r.scenario === 'theory_check')) console.log('对账', r.method, '晚', r.late_frames, '格', r.reps, '遍：实测', r.offset_measured_px, '精确式', r.offset_exact_px, '简式', r.offset_simple_px, '最大差', r.error_px_max, '真跳', r.jump_px)
