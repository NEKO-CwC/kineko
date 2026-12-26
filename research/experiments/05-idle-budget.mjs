// 05 idle-budget：闲时干活切多大、怎么让路；收尾怎么排。
// node 05-idle-budget.mjs [A] [C] [B] [layers]，不给参数就全跑。每个条件单独占一次实验台，都在 15 秒内
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { lab, sleep } from '../../benchmarks/src/lab.mjs'
import { load } from '../../benchmarks/src/analyse.mjs'
import { BASE } from '../../benchmarks/src/trace.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = process.env.OUT ?? path.join(HERE, '../datasets/05-idle-budget.json')
const args = process.argv.slice(2), parts = args.filter(a => /^(A|B|C|layers)$/.test(a)), only = args.filter(a => !parts.includes(a)), on = k => !parts.length || parts.includes(k), REPS = +(process.env.REPS ?? 4), WARM = +(process.env.WARM ?? 3) // 新页面里同一段代码头三四遍都慢：开录之前空跑 3 遍，开录之后再空跑 1 遍，都不算数
const put = (r, warm = WARM) => { r.warmup_passes = warm + 1; const all = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : [], i = all.findIndex(x => x.part === r.part && x.condition === r.condition && x.existing_elements === r.existing_elements && x.inserted_elements === r.inserted_elements); i < 0 ? all.push(r) : all[i] = r; fs.writeFileSync(OUT, '[\n' + all.map(x => JSON.stringify(x)).join(',\n') + '\n]\n'); return r }
const env = { date: new Date().toISOString().slice(0, 10), machine: 'M4 MacBook Air, battery', chrome: '159', mode: 'headless 1280x800@2x 60Hz' }
const q = (l, p) => { const s = l.filter(x => x != null).sort((a, b) => a - b); return !s.length ? null : p === .5 ? +((s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2).toFixed(2) : +s[Math.min(s.length - 1, Math.floor(s.length * p))].toFixed(2) }
const mmm = (k, l) => ({ [k + '_median']: q(l, .5), [k + '_min']: q(l, 0), [k + '_max']: q(l, 1) }), sum = l => l.reduce((a, b) => a + b, 0)
const alone_ = process.env.SHARE !== '1' // SHARE=1 不占台，只用来看页面对不对
const session = async f => { const L = await lab({ alone: alone_, args: ['--js-flags=--expose-gc'] }); try { await f(L) } finally { await L.close() } }

// 一张卡 5 个元素，600 张 = 3000 个元素。文字随机，免得字形缓存把排版变成白给的
const TEXT = +(process.env.TEXT ?? 110)
const COMMON = `
const TEXT=${TEXT}, now=()=>performance.now(), W='lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim minim veniam quis nostrud'.split(' ')
let seed=7; const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647, words=n=>{let s='';for(let i=0;i<n;i++)s+=W[rnd()*W.length|0]+(rnd()*1e7|0).toString(36)+' ';return s}
const el=(t,c,s)=>{const e=document.createElement(t);if(c)e.className=c;if(s)e.textContent=s;return e}
const card=()=>{const c=el('div','card');c.append(el('h3','',words(4)),el('p','',words(TEXT)),el('span','tag',words(1)),el('span','tag',words(2)));return c}
const frame=()=>new Promise(r=>requestAnimationFrame(r)), idle=ms=>new Promise(r=>setTimeout(r,ms))
`
const CSS = `body{margin:0;font:14px/1.4 -apple-system,sans-serif;background:#fff;overflow:hidden}
.card{display:flex;flex-wrap:wrap;gap:4px;margin:6px;padding:8px;border:1px solid #ccc;border-radius:8px;width:380px}.card h3{margin:0;flex:1 0 100%;font-size:16px}.card p{margin:0;flex:1 0 60%}.tag{padding:2px 6px;background:#eef;border-radius:4px}
.probe{position:absolute;left:10px;width:40px;height:40px;will-change:transform;z-index:9}#comp{top:10px;background:#36c}#main{top:60px;background:#c63}`
const PROBE = `
let probing=true, beats=[], lat=[]; const ca=comp.animate([{transform:'none'},{transform:'translateX(1100px)'}],{duration:900,iterations:Infinity,direction:'alternate'})
const beat=t=>{ if(!probing) return; main.style.transform='translateX('+((t*.6)%1100)+'px)'; beats.push(t); requestAnimationFrame(beat) }; requestAnimationFrame(beat)
const probe=v=>{ if(v===probing) return; probing=v; if(v){ca.play();requestAnimationFrame(beat)}else ca.pause() }
addEventListener('mousedown',e=>{ const n=now(); lat.push(n-e.timeStamp); dot.style.background=lat.length%2?'#0a0':'#a0a' })
`

// ——— A：闲时干活 ———
const pageA = `<style>${CSS}#next{position:absolute;inset:0;overflow:hidden;contain:strict;visibility:hidden}</style>
<div id=comp class=probe></div><div id=main class=probe></div><div id=dot class=probe style="top:120px"></div><div id=next></div><script>${COMMON}${PROBE}
const N=600; let made=0, slices=[], sizes=[]
const batch=(k,force=true)=>{ const f=document.createDocumentFragment(); let j=0; for(;j<k&&made<N;j++,made++) f.append(card()); next.append(f); if(force) void next.lastElementChild.offsetHeight; return j }
const slice=(ms,force)=>{ const t=now(); let n=0; do n+=batch(1,force); while(made<N&&now()-t<ms); slices.push(now()-t); sizes.push(n*5) }
const how={
  none:()=>idle(300),
  all:async()=>{ const t=now(); batch(N); slices.push(now()-t); sizes.push(N*5) },
  ric:()=>new Promise(r=>{ const go=d=>{ if(d.timeRemaining()>1){ const t=now(); let n=0; do n+=batch(1); while(made<N&&d.timeRemaining()>1); slices.push(now()-t); sizes.push(n*5) } made<N?requestIdleCallback(go):r() }; requestIdleCallback(go) }),
  post:(ms,force=true)=>scheduler.postTask(async()=>{ while(made<N){ slice(ms,force); await scheduler.yield() } },{priority:'background'}),
  budget:()=>new Promise(r=>{ const gap=1000/60, top=gap*.3; let b=top, last=0
    const f=t=>{ if(last) b=t-last>gap*1.5?Math.max(.5,b/2):Math.min(top,b*1.25); last=t
      scheduler.postTask(()=>{ const ms=Math.min(b,gap*.8-(now()-t)); if(ms>.3&&made<N) slice(ms); if(made>=N) r() },{priority:'background'}); if(made<N) requestAnimationFrame(f) }
    requestAnimationFrame(f) }),
}
const go=async(k,...a)=>{ made=0; slices=[]; sizes=[]; lat=[]; beats=[]; next.textContent=''; const t=now(); await how[k](...a); return {took:now()-t, slices, sizes} }
</script>`
const PLANS = [['0_no_work', 'none'], ['1_all_at_once', 'all'], ['2_requestIdleCallback', 'ric'], ['3_postTask_bg_4ms', 'post', 4], ['4_postTask_bg_1.5ms', 'post', 1.5], ['5_frame_budget_30pct', 'budget'], ['3b_postTask_4ms_layout_left_to_frame', 'post', 4, false]]
const heap = { A: {}, B: {}, R: {} } // 几次占台的结果攒在一起再算
async function A(L, plans, reps) {
  const input = {}, got = {}
  const r = await L.run('05A', { html: pageA, reps, warm: 1, settle: 200, categories: BASE,
    setup: async p => { input.cdp = await p.createCDPSession(); await p.evaluate(async (plans, warm) => { for (let i = 0; i < warm; i++) for (const [, k, ...a] of plans) if (k !== 'none') { await go(k, ...a); next.textContent = ''; gc(); await frame() } }, plans, WARM) },
    each: async (p, step, i) => { for (const [name, k, ...arg] of plans) {
      const tap = () => { for (const type of ['mousePressed', 'mouseReleased']) input.cdp.send('Input.dispatchMouseEvent', { type, x: 640, y: 700, button: 'left', clickCount: 1 }).catch(() => {}) }
      await step('干活|' + name); let fin = false; const done = p.evaluate((k, a) => go(k, ...a), k, arg).then(v => (fin = true, v))
      while (!fin) { await sleep(4 + Math.random() * 24); if (!fin) tap() }
      const v = await done; await sleep(40); const w = await p.evaluate(() => ({ lat, miss: beats.slice(1).reduce((s, t, i) => s + Math.max(0, Math.round((t - beats[i]) / (1000 / 60)) - 1), 0) })); await step('歇'); if (i >= 0) (got[name] ??= []).push({ ...v, ...w })
      await p.evaluate(() => { next.textContent = ''; gc() }); await sleep(70)
    } } })
  for (const [name] of plans) { const h = heap.A[name] ??= { seg: [], passes: [], fr: [], err: 0, dirs: [], beside: [] }, seg = r.of('干活|' + name); h.beside.push(r.同时还有几个在量); h.seg.push(...seg); h.passes.push(...(got[name] ?? [])); h.fr.push(...seg.map(s => r.帧.filter(f => f.t >= s.t && f.t < s.t + s.长))); h.err += r.页面报错.length; h.dirs.push(path.basename(r.dir)) }
  if (r.页面报错.length || r.丢数据) console.log('页面报错', r.页面报错.slice(0, 2), '丢数据', r.丢数据)
}
function tableA() { for (const [name, { seg, passes, fr, err, dirs, beside }] of Object.entries(heap.A)) {
  const lat = passes.flatMap(x => x.lat), sl = passes.flatMap(x => x.slices)
  const x = put({ part: 'A', condition: name, ...env, reps: seg.length, elements: 3000,
    ...mmm('main_anim_dropped_frames', seg.map(s => s.帧.丢 + s.帧.缺主线程)), ...mmm('compositor_anim_dropped_frames', seg.map(s => s.帧.丢)), ...mmm('raf_missed_beats', passes.map(x => x.miss)), frames_in_window_median: q(seg.map(s => s.帧.共), .5),
    clicks: lat.length, ...mmm('click_to_handler_ms', lat), click_to_handler_ms_p90: q(lat, .9), ...mmm('finish_ms', passes.map(x => x.took)),
    slices_median: q(passes.map(x => x.slices.length), .5), ...mmm('slice_ms', sl), slice_ms_p95: q(sl, .95), elements_per_slice_median: q(passes.flatMap(x => x.sizes), .5),
    main_thread_total_ms_median: q(seg.map(s => s.主线程), .5), script_ms_median: q(seg.map(s => s.分类.脚本 ?? 0), .5), style_ms_median: q(seg.map(s => s.分类.样式 ?? 0), .5), layout_ms_median: q(seg.map(s => s.分类.排版 ?? 0), .5),
    longest_task_ms_median: q(seg.map(s => s.最长[0]?.长 ?? 0), .5), longest_task_ms_max: q(seg.map(s => s.最长[0]?.长 ?? 0), 1), worst_frame_main_ms_median: q(fr.map(l => Math.max(0, ...l.map(f => sum(Object.values(f.主线程))))), .5),
    page_errors: err, other_benches_running: Math.max(...beside), run_dirs: dirs.join(' ') })
  console.log('A', name, x.reps + '遍', '| 主丢', x.main_anim_dropped_frames_median, `(${x.main_anim_dropped_frames_min}–${x.main_anim_dropped_frames_max})`, 'rAF缺拍', x.raf_missed_beats_median, `(${x.raf_missed_beats_min}–${x.raf_missed_beats_max})`, '合丢', x.compositor_anim_dropped_frames_median, `(${x.compositor_anim_dropped_frames_min}–${x.compositor_anim_dropped_frames_max})`, '共帧', x.frames_in_window_median, '| 点', x.clicks, '次 中', x.click_to_handler_ms_median, 'p90', x.click_to_handler_ms_p90, '大', x.click_to_handler_ms_max, '| 完', x.finish_ms_median, `(${x.finish_ms_min}–${x.finish_ms_max})`, '| 片', x.slices_median, '中', x.slice_ms_median, 'p95', x.slice_ms_p95, '大', x.slice_ms_max, '每片元素', x.elements_per_slice_median, '| 主线程', x.main_thread_total_ms_median, '脚/样/排', x.script_ms_median, x.style_ms_median, x.layout_ms_median, '最长任务', x.longest_task_ms_median, x.longest_task_ms_max)
} }

// ——— C：一次插多少、排版要多少毫秒；藏着的容器能不能只排自己 ———
const BOX = { in_flow: 'visibility:hidden', absolute: 'position:absolute;inset:0;visibility:hidden', absolute_strict: 'position:absolute;inset:0;contain:strict;visibility:hidden', cv_hidden_forced: 'position:absolute;inset:0;content-visibility:hidden', cv_hidden_unforced: 'position:absolute;inset:0;content-visibility:hidden' }
const NS = [1, 5, 10, 20, 50, 100, 600]
const pageC = `<style>${CSS}#cur{column-count:3}</style><div id=cur></div><div id=host></div><script>${COMMON}
for(let i=0;i<300;i++) cur.append(card())
const cell=async(key,box,n,forced)=>{ await frame(); await idle(0); performance.mark('go:'+key); const f=document.createDocumentFragment(); for(let i=0;i<n;i++) f.append(card()); box.append(f); const x=box.lastElementChild; if(forced){ void getComputedStyle(x).color; void x.offsetHeight } else void box.offsetHeight; performance.mark('go:歇'); for(let i=0;i<n;i++) box.lastElementChild.remove(); void document.body.offsetHeight; if(n>=100) gc() }
const sweep=async(name,css,ns,reps)=>{ for(const have of [0,600]) { const box=el('div'); box.style.cssText=css; host.append(box); for(let i=0;i<have;i++) box.append(card()); void (box.lastElementChild??box).offsetHeight; await frame(); await frame()
  for(const n of ns) if(!(have&&n>200)) for(let r=-1;r<reps;r++) await cell((r<0?'热身 ':'')+[name,have,n].join('|'),box,n,name!=='cv_hidden_unforced')
  box.remove(); await frame() } }
const warmup=async(w,css)=>{ for(let i=0;i<w;i++){ const box=el('div'); box.style.cssText=css; host.append(box); for(let j=0;j<600;j++) box.append(card()); void getComputedStyle(box.lastElementChild).color; void box.lastElementChild.offsetHeight; await frame(); box.remove(); gc(); await frame() } }
const show=async(kind,css,forced,to,wait=60)=>{ const box=el('div'); box.style.cssText=css; host.append(box); for(let i=0;i<600;i++) box.append(card()); void (forced?box.lastElementChild:box).offsetHeight; await frame(); await idle(wait); performance.mark('go:亮|'+kind); Object.assign(box.style,to); void box.lastElementChild.offsetHeight; await frame(); await idle(wait); performance.mark('go:歇'); box.remove(); gc(); await frame(); await idle(wait/2) }
</script>`
async function C(L, boxes, reps) {
  const r = await L.run('05C', { html: pageC, reps: 1, warm: 0, settle: 200, categories: BASE, setup: p => p.evaluate((w, css) => warmup(w, css), WARM, BOX.absolute_strict), each: async p => { for (const box of boxes) await p.evaluate((n, b, ns, r) => sweep(n, b, ns, r), box, BOX[box], box === 'cv_hidden_unforced' ? [20, 600] : NS, reps) } })
  const ev = load(path.join(r.dir, 'trace.json.gz')), marks = ev.filter(e => e.name.startsWith('go:') && 'IiR'.includes(e.ph)), lay = ev.filter(e => e.name === 'Layout' && e.ph === 'X' && e.pid === marks[0].pid), objs = {}
  marks.forEach((m, i) => { const z = marks[i + 1]?.ts ?? Infinity; for (const e of lay) if (e.ts >= m.ts && e.ts < z) (objs[m.name.slice(3)] ??= []).push([e.args.beginData?.dirtyObjects ?? 0, e.args.beginData?.totalObjects ?? 0]) })
  for (const box of boxes) for (const have of [0, 600]) for (const n of NS) { const key = [box, have, n].join('|'), s = r.of(key); if (!s.length) continue
    const x = put({ part: 'C', condition: box, ...env, other_benches_running: r.同时还有几个在量, reps: s.length, existing_elements: have * 5, inserted_elements: n * 5, ...mmm('layout_ms', s.map(x => x.次数.排版[1])), ...mmm('style_ms', s.map(x => x.次数.样式[1])), ...mmm('create_ms', s.map(x => x.主线程 - x.次数.排版[1] - x.次数.样式[1])), ...mmm('total_ms', s.map(x => x.主线程)), layout_dirty_objects_max: Math.max(0, ...(objs[key] ?? []).map(o => o[0])), layout_total_objects_max: Math.max(0, ...(objs[key] ?? []).map(o => o[1])) })
    console.log('C', box, '已有', x.existing_elements, '插', x.inserted_elements, '| 建', x.create_ms_median, '样式', x.style_ms_median, '排版', x.layout_ms_median, `(${x.layout_ms_min}–${x.layout_ms_max})`, '合计', x.total_ms_median, `(${x.total_ms_min}–${x.total_ms_max})`, '脏/全', x.layout_dirty_objects_max, x.layout_total_objects_max) }
  if (r.页面报错.length || r.丢数据) console.log(r.页面报错, r.丢数据)
}
async function reveal(L, reps) {
  const S = 'position:absolute;inset:0;overflow:hidden;background:#fff;', K = [['strict', S + 'contain:strict;visibility:hidden', true, { visibility: 'visible' }], ['cv_forced', S + 'content-visibility:hidden', true, { contentVisibility: 'visible' }], ['cv_unforced', S + 'content-visibility:hidden', false, { contentVisibility: 'visible' }]]
  const r = await L.run('05C-reveal', { html: pageC, reps, warm: 1, settle: 200, categories: BASE, setup: p => p.evaluate(async (K, w) => { for (let i = 0; i < w; i++) for (const [k, c, f, t] of K) await show('热身 ' + k, c, f, t, 0) }, K, WARM), each: async (p, step, i) => { for (const [k, css, f, to] of K) await p.evaluate((k, c, f, t) => show(k, c, f, t), k + (i < 0 ? 'w' : ''), css, f, to) } })
  for (const [k] of K) { const s = r.of('亮|' + k), x = put({ part: 'C', condition: 'reveal_' + k, ...env, other_benches_running: r.同时还有几个在量, reps: s.length, existing_elements: 3000, inserted_elements: 0, ...mmm('layout_ms', s.map(x => x.次数.排版[1])), ...mmm('style_ms', s.map(x => x.次数.样式[1])), ...mmm('total_ms', s.map(x => x.主线程)), ...mmm('to_first_frame_ms', s.map(x => x.到第一帧)) }); console.log('亮', k, x.reps, '遍 样式', x.style_ms_median, '排版', x.layout_ms_median, '主线程', x.total_ms_median, '到第一帧', x.to_first_frame_ms_median, r.页面报错.slice(0, 1).join()) }
}

// ——— B：收尾 ———
const pageB = `<style>${CSS}.page{position:absolute;inset:0;overflow:hidden}#old{background:#f4f1ea;column-count:3}#new{display:grid;grid-template-columns:repeat(8,1fr);grid-auto-rows:150px;gap:8px;padding:100px 8px 0;box-sizing:border-box}
#new>div,.tmp{border-radius:10px;background:linear-gradient(135deg,#dfe9ff,#ffe9df);padding:8px;font-size:12px;overflow:hidden;box-shadow:0 2px 8px #0003}.tmp{position:absolute;width:130px;height:120px}</style>
<div id=old class=page></div><div id=new class=page></div><div id=tmps class=page style="pointer-events:none"></div><div id=comp class=probe></div><div id=main class=probe></div><div id=dot class=probe style="left:60px;top:60px"></div>
<script>${COMMON}${PROBE}
const old_=document.getElementById('old'), neu=document.getElementById('new'); for(let i=0;i<60;i++) old_.append(card()); for(let i=0;i<39;i++) neu.append(el('div','',words(12)))
const cards=[...neu.children], movers=[...cards,old_]; let anims=[], tmp=[], kept=false, quick=false
const arm=async keep=>{ lat=[]; probe(true); const o={duration:quick===20?16:120,easing:'cubic-bezier(.2,.8,.2,1)',fill:'both'}
  if(keep&&kept){ tmp.forEach(t=>t.style.opacity=1); anims.forEach(a=>{a.currentTime=0;a.play()}) }
  else { old_.style.display=''; movers.forEach(m=>m.style.willChange=m===old_?'opacity':'transform'); anims=movers.map((m,i)=>m.animate(m===old_?[{opacity:1},{opacity:0}]:[{transform:'translate('+(i%7*30-90)+'px,300px) scale(.6)'},{transform:'none'}],o))
    tmp=[]; for(let i=0;i<30;i++){ const t=el('div','tmp',words(8)); t.style.cssText='left:'+(i%8*158+14)+'px;top:'+((i>>3)*158+112)+'px;will-change:transform,opacity'; tmps.append(t); tmp.push(t) } kept=keep }
  await Promise.all(anims.map(a=>a.finished)) }
const OPS=pick=>{ const l=[]; if(pick.includes('c')) anims.forEach(a=>l.push(()=>a.cancel())); if(pick.includes('w')) movers.forEach(m=>l.push(()=>{m.style.willChange=''})); if(pick.includes('r')) tmp.forEach(t=>l.push(()=>t.remove())); if(pick.includes('h')) l.push(()=>{old_.style.display='none'}); return l }
const blast=l=>l.forEach(f=>f())
const step=async(l,more)=>{ const n=l.length; let i=0,frames=0; while(i<n){ await frame(); frames++; const t=now(); let j=0; while(i<n&&more(now()-t,j)){ l[i++](); j++ } } return frames }
const tidy={ none:async()=>{}, atonce:async pick=>blast(OPS(pick)), time:(pick,ms)=>step(OPS(pick),t=>t<ms), count:(pick,k)=>step(OPS(pick),(t,j)=>j<k),
  idle:pick=>scheduler.postTask(()=>blast(OPS(pick)),{priority:'background'}), keep:async()=>{ tmp.forEach(t=>{ t.style.opacity=0 }) } }
const go=async(name,how,...a)=>{ last=how; await arm(how==='keep'); performance.mark('go:收尾|'+name); const t=now(); const frames=await tidy[how](...a)??1; const took=now()-t; const end=now(); await idle(quick||120); return {took,frames,lat:taps.filter(x=>x[0]>=t-1&&x[0]<=end+17).map(x=>x[1])} }
let last='', taps=[]; addEventListener('mousedown',e=>taps.push([e.timeStamp,now()-e.timeStamp])); const reset=()=>{ kept=false; anims.forEach(a=>a.cancel()); movers.forEach(m=>m.style.willChange=''); tmp.forEach(t=>t.remove()); old_.style.display='none'; gc() }
</script>`
const TIDY = [['0_nothing_to_clean', 'none'], ['1_all_at_once', 'atonce', 'cwrh'], ['2_per_frame_1.5ms', 'time', 'cwrh', 1.5], ['2b_per_frame_8_ops', 'count', 'cwrh', 8], ['3_postTask_background', 'idle', 'cwrh'], ['4_keep_layers', 'keep'],
  ['x_cancel_animations_only', 'atonce', 'c'], ['x_cancel_and_drop_will_change', 'atonce', 'cw'], ['x_remove_temp_nodes_only', 'atonce', 'r'], ['x_hide_old_page_only', 'atonce', 'h']]
async function B(L, plans, reps, tapping = true) {
  const input = {}, got = {}, late = {}
  const r = await L.run('05B', { html: pageB, reps, warm: 1, settle: 200, categories: BASE,
    setup: async p => { input.cdp = await p.createCDPSession(); await p.evaluate(async (plans, warm) => { quick = 20; for (let i = 0; i < warm; i++) for (const [n, h, ...a] of plans) { await go('热身 ' + n, h, ...a); reset(); await frame() } quick = false }, plans, WARM)
      // 点击单独量，不录制：从动画快停到收尾做完，随机地一直点；只算落在收尾那一段里的
      const tap = () => { for (const type of ['mousePressed', 'mouseReleased']) input.cdp.send('Input.dispatchMouseEvent', { type, x: 640, y: 30, button: 'left', clickCount: 1 }).catch(() => {}) }
      if (tapping) { await p.evaluate(() => { quick = 40 }); for (let i = 0; i < reps; i++) for (const [name, how, ...arg] of plans) { let fin = false; const done = p.evaluate((n, h, a) => go('点 ' + n, h, ...a), name, how, arg).then(v => (fin = true, v)); await sleep(100); while (!fin) { tap(); await sleep(1 + Math.random() * 4) } (late[name] ??= []).push(...(await done).lat); await p.evaluate(() => { reset(); taps = [] }) } await p.evaluate(() => { quick = false }) } },
    each: async (p, step, i) => { for (const [name, how, ...arg] of plans) { await step('动'); const v = await p.evaluate((n, h, a) => go(n, h, ...a), (i < 0 ? '热身 ' : '') + name, how, arg); await p.evaluate(() => probe(false)); await sleep(40); await step('静|' + name); await sleep(100); await step('还原'); await p.evaluate(() => reset()); await sleep(30); if (i >= 0) (got[name] ??= []).push(v) } } })
  for (const [name] of plans) { const h = heap.B[name] ??= { seg: [], calm: [], passes: [], near: [], late: [], err: 0, dirs: [], beside: [] }, seg = r.of('收尾|' + name); h.seg.push(...seg); h.calm.push(...r.of('静|' + name)); h.passes.push(...(got[name] ?? [])); h.late.push(...(late[name] ?? [])); h.near.push(...seg.map(s => r.帧.filter(f => f.t >= s.t - 17 && f.t < s.t + 120))); h.err += r.页面报错.length; h.dirs.push(path.basename(r.dir)); h.beside.push(r.同时还有几个在量) }
  if (r.页面报错.length || r.丢数据) console.log('页面报错', r.页面报错.slice(0, 2), '丢数据', r.丢数据)
}
function tableB() { for (const [name, { seg, calm, passes, near, late: lat, err, dirs, beside }] of Object.entries(heap.B)) {
  const mainOf = f => +sum(Object.values(f.主线程)).toFixed(2)
  const x = put({ part: 'B', condition: name, ...env, reps: seg.length, animations: 40, will_change_elements: 40, temp_nodes: 30,
    ...mmm('worst_frame_main_ms', near.map(l => Math.max(0, ...l.map(mainOf)))), main_ms_by_frame: (near[near.length >> 1] ?? []).slice(0, 16).map(mainOf).join(' '),
    ...mmm('main_thread_ms', seg.map(s => s.主线程)), ...mmm('raster_tiles', seg.map(s => s.次数.图块[0])), ...mmm('raster_ms', seg.map(s => s.次数.图块[1])), ...mmm('gpu_process_ms', seg.map(s => s.GPU进程)),
    ...mmm('main_anim_dropped_frames', seg.map(s => s.帧.丢 + s.帧.缺主线程)), ...mmm('compositor_anim_dropped_frames', seg.map(s => s.帧.丢)), longest_task_ms_max: q(seg.map(s => s.最长[0]?.长 ?? 0), 1),
    clicks: lat.length, ...mmm('click_to_handler_ms', lat), ...mmm('cleanup_took_ms', passes.map(x => x.took)), cleanup_frames_median: q(passes.map(x => x.frames), .5),
    still_frames_presented_median: q(calm.map(s => s.帧.好 + s.帧.缺主线程), .5), still_frames_presented_max: q(calm.map(s => s.帧.好 + s.帧.缺主线程), 1), still_main_thread_ms_median: q(calm.map(s => s.主线程), .5), still_gpu_process_ms_median: q(calm.map(s => s.GPU进程), .5),
    page_errors: err, other_benches_running: Math.max(...beside), run_dirs: dirs.join(' ') })
  console.log('B', name, x.reps + '遍', '| 最重一帧', x.worst_frame_main_ms_median, `(${x.worst_frame_main_ms_min}–${x.worst_frame_main_ms_max})`, '主线程共', x.main_thread_ms_median, '逐帧', x.main_ms_by_frame, '| 图块', x.raster_tiles_median, `(${x.raster_tiles_min}–${x.raster_tiles_max})`, x.raster_ms_median, 'ms GPU', x.gpu_process_ms_median, `(${x.gpu_process_ms_min}–${x.gpu_process_ms_max})`, '| 主丢', x.main_anim_dropped_frames_median, x.main_anim_dropped_frames_max, '合丢', x.compositor_anim_dropped_frames_median, x.compositor_anim_dropped_frames_max, '| 点', lat.length, '次', x.click_to_handler_ms_median, `(${x.click_to_handler_ms_min}–${x.click_to_handler_ms_max})`, '| 用时', x.cleanup_took_ms_median, '帧', x.cleanup_frames_median, '| 静出帧', x.still_frames_presented_median, x.still_frames_presented_max, 'GPU', x.still_gpu_process_ms_median)
} }
// 图层数：不录 trace，单开一页
async function layers(L) {
  for (const [name, how, ...arg] of TIDY.slice(0, 6)) {
    const p = await L.browser.newPage(); await p.setContent(pageB, { waitUntil: 'load' }); const cdp = await p.createCDPSession(); let n = 0, mb = 0, top = [0, 0]
    cdp.on('LayerTree.layerTreeDidChange', e => { if (e.layers) { const l = e.layers.filter(x => x.drawsContent); n = l.length; mb = sum(l.map(x => x.width * x.height * 16)) / 1048576; if (n > top[0]) top = [n, mb] } }); await cdp.send('LayerTree.enable')
    const during = p.evaluate((n, h, a) => go(n, h, ...a), name, how, arg); await during; await sleep(200); const a = top
    put({ part: 'layers', condition: name, ...env, layers_during_animation: a[0], layers_after_cleanup: n, layer_area_mb_during: +a[1].toFixed(1), layer_area_mb_after: +mb.toFixed(1) }); console.log('图层', name, a[0], '→', n, '面积折算 MB', a[1].toFixed(1), '→', mb.toFixed(1)); await p.close()
  }
}
const picked = l => l.filter(x => !only.length || only.some(o => x[0].startsWith(o)))
const t0 = Date.now(), clock = n => console.log(n, '到这里用了', ((Date.now() - t0) / 1000).toFixed(0), '秒')
if (on('A')) { await session(L => A(L, picked(PLANS), REPS)); tableA(); clock('A') }
if (on('C')) { await session(L => C(L, Object.keys(BOX).filter(b => b !== 'absolute'), REPS)); clock('C') }
if (on('B')) { const l = picked(TIDY.slice(0, 6)); if (l.length) await session(L => B(L, l, REPS)); tableB(); clock('B') }
if (on('C')) { await session(L => reveal(L, REPS)); clock('点亮') }
if (on('B')) { const l = picked(TIDY.slice(6)); heap.B = {}; if (l.length) await session(L => B(L, l, REPS, false)); tableB(); clock('B 拆开') }
if (on('layers')) await session(layers)
process.exit(0)
