// 往空白页塞已知的卡，看工具记不记得对。真值都是页面自己用 performance.now() 量的，不来自工具
// 跑：node --test benchmarks/test/记得准.test.mjs benchmarks/test/对账.test.mjs   这个文件只占一次实验台，约 20 秒；排队的时间不算在时限里
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { lab, sleep } from '../src/lab.mjs'

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../runs/记得准.json'), rows = [] // 每次比对留一行，实验记录从这里取数
const near = (condition, i, got, want) => { const room = Math.max(1, want * .1); rows.push({ condition, rep: i, truth_ms: +want.toFixed(2), tool_ms: +got.toFixed(2), diff_ms: +(got - want).toFixed(2), room_ms: +room.toFixed(2) }); assert.ok(Math.abs(got - want) <= room, `${condition} 第 ${i + 1} 遍：工具记 ${got.toFixed(2)} 毫秒，页面自己量 ${want.toFixed(2)}，差超过 ${room.toFixed(2)}`) }
const framesRow = (condition, i, s, more) => rows.push({ condition, rep: i, frames: s.帧.共, good: s.帧.好, no_main: s.帧.缺主线程, dropped: s.帧.丢, blame: s.帧.谁, ...more })
const sum = (o, ...k) => k.reduce((s, x) => s + (o[x] ?? 0), 0), total = (l, f) => l.reduce((s, x) => s + f(x), 0)
const press = async (page, wait) => { await page.mouse.move(640, 780); await page.mouse.down(); await page.mouse.up(); await sleep(wait) }
let L; before(async () => { L = await lab() }); after(async () => { await L?.close(); fs.writeFileSync(OUT, JSON.stringify(rows, null, 1)) })

const FOUR = `<style>body{margin:0;font:13px/1.4 sans-serif}#many{width:900px;height:300px;overflow:hidden}#many b{display:inline-block;width:9%;padding:1px 3px}
.s1 b:nth-child(odd){color:#123}.s1 b:nth-child(3n)+b{color:#345}.s2 b:nth-child(even){color:#321}.s2 b:nth-child(5n)+b{color:#543}
#ink{position:absolute;top:320px;left:20px;width:1240px;height:440px;overflow:hidden}#ink u{float:left;width:36px;height:14px;margin:6px 8px;text-decoration:none;background:linear-gradient(90deg,#fff,hsl(var(--h) 80% 70%));box-shadow:0 0 14px 5px hsl(var(--h) 80% 60%)}</style>
<div id=many class=s1>${'<b>这一格要重新折行</b>'.repeat(8000)}</div><div id=ink style="--h:10">${'<u>重画</u>'.repeat(380)}</div><script>
const many=document.getElementById('many'),ink=document.getElementById('ink'),truth=window.truth={脚本:[],样式:[],排版:[],重画:[]};let n=0
const jobs={
 脚本(){const t=performance.now();while(performance.now()-t<12);truth.脚本.push(performance.now()-t)},
 样式(){many.className=many.className==='s1'?'s2':'s1';const t=performance.now();window.x=getComputedStyle(many.lastChild).color;truth.样式.push(performance.now()-t)},
 排版(){many.style.width=(700+(++n%5)*40)+'px';const t=performance.now();window.x=many.offsetHeight;truth.排版.push(performance.now()-t)},
 重画(){requestAnimationFrame(()=>{ink.style.setProperty('--h',++n*47%360)
  const c=new MessageChannel();c.port1.onmessage=()=>{truth.重画.push(performance.now()-t);performance.mark('go:重画之后')};const t=performance.now();performance.mark('go:重画');c.port2.postMessage(0)})}}
addEventListener('mousedown',()=>jobs[window.job]())</script>`

test('主线程：脚本、样式、排版、重画各归各类，长短对得上', { timeout: 40000 }, async () => {
  const reps = 4; let truth
  const r = await L.run('准-主线程', { html: FOUR, reps, each: async (page, step, i) => {
    for (const k of ['脚本', '样式', '排版', '重画']) { await page.evaluate(k => { window.job = k }, k); await step('按' + k); await press(page, 110) }
    if (i === reps - 1) truth = await page.evaluate(() => window.truth)
  } })
  assert.equal(r.丢数据, false); assert.deepEqual(r.页面报错, [])
  const t = k => truth[k].slice(-reps)
  r.of('按脚本').forEach((s, i) => { near('脚本：空转 12 毫秒', i, s.分类.脚本, t('脚本')[i]); assert.equal(s.到第一帧, null, '没改画面的一段，不该有“到第一帧”') })
  r.of('按样式').forEach((s, i) => { near('样式：八千个元素换规则', i, s.分类.样式, t('样式')[i]); assert.ok(sum(s.分类, '排版') < 1, '只改颜色，不该有排版') })
  r.of('按排版').forEach((s, i) => { near('样式＋排版：八千个元素改宽度', i, sum(s.分类, '样式', '排版'), t('排版')[i]); assert.ok(s.分类.排版 > sum(s.分类, '样式'), '大头该在排版') })
  r.of('重画').slice(-reps).forEach((s, i) => { near('重画：主线程合计', i, s.主线程, t('重画')[i]); assert.ok(sum(s.分类, '排版') < .3, `重画记到了排版头上：${s.分类.排版}`); assert.ok(s.分类.绘制 > .3, '绘制该有明显的一份') })
  r.of('重画之后').slice(-reps).forEach((s, i) => { rows.push({ condition: '重画之后：光栅化和 GPU 进程', rep: i, raster_ms: s.光栅化, gpu_process_ms: s.GPU进程, tiles: s.次数.图块[0], layout_ms: sum(s.分类, '排版') }); assert.ok(s.次数.图块[0] > 0 && s.光栅化 + s.GPU进程 > 1, '重画之后该有图块重新光栅化') })
})

const JAM = `<style>body{margin:0}i{position:absolute;top:100px;left:0;width:200px;height:200px;background:#46f}</style><i id=a style="will-change:transform"></i><i id=b style="top:400px"></i><script>
const a=document.getElementById('a'),b=document.getElementById('b');let anim=null,on=0
window.mode=m=>{anim?.cancel();anim=null;on=m==='主线程';if(m==='合成线程')anim=a.animate([{transform:'none'},{transform:'translateX(900px)'}],{duration:900,iterations:1e9,direction:'alternate'});else{const go=t=>{if(!on)return;b.style.left=(450+450*Math.sin(t/300))+'px';requestAnimationFrame(go)};requestAnimationFrame(go)}}
addEventListener('mousedown',()=>{const t=performance.now();performance.mark('go:'+window.tag);while(performance.now()-t<100);performance.mark('go:堵完')})</script>`

test('主线程堵 100 毫秒：合成线程的动画不丢帧，主线程的动画丢约 6 帧，都怪主线程', { timeout: 30000 }, async () => {
  const reps = 3, r = await L.run('准-堵主线程', { html: JAM, reps, warm: 2, each: async (page, step) => { for (const m of ['合成线程', '主线程']) { await page.evaluate(m => { window.tag = '堵·' + m; window.mode(m) }, m); await sleep(150); await press(page, 220) } await step('歇') } })
  const comp = r.of('堵·合成线程').slice(-reps), main = r.of('堵·主线程').slice(-reps)
  comp.forEach((s, i) => framesRow('堵 100 毫秒·合成线程的动画', i, s)); main.forEach((s, i) => framesRow('堵 100 毫秒·主线程的动画', i, s))
  for (const s of comp) { assert.equal(s.帧.丢, 0, '合成线程的动画没丢帧，却记成丢'); assert.ok(s.帧.好 + s.帧.缺主线程 >= 5, `100 毫秒该有约 6 帧，只记到 ${s.帧.好 + s.帧.缺主线程}`) }
  for (const s of main) { const bad = s.帧.丢 + s.帧.缺主线程; assert.ok(bad >= 5 && bad <= 7, `该丢约 6 帧，记了 ${bad}`); assert.ok(Object.keys(s.帧.谁).every(k => k.startsWith('主线程')), `怪错了：${JSON.stringify(s.帧.谁)}`) }
})

const HEAVY = `<style>body{margin:0;overflow:hidden;background:conic-gradient(red,gold,lime,cyan,blue,magenta,red)}i,u{position:absolute;inset:0;will-change:transform}i{inset:auto;top:80px;width:300px;height:300px;background:#fff}u{backdrop-filter:blur(60px) saturate(1.4);background:#fff1}</style><i></i><div id=box></div><script>
document.querySelector('i').animate([{transform:'none'},{transform:'translateX(900px)'}],{duration:900,iterations:1e9,direction:'alternate'})
window.stack=n=>{box.innerHTML='<u></u>'.repeat(n);[...box.children].forEach((e,k)=>e.animate([{transform:'none'},{transform:'translate('+(k%7+3)+'px,'+(k%5+3)+'px)'}],{duration:500+k*13,iterations:1e9,direction:'alternate'}))}</script>`

test('显卡压垮：掉的帧怪显卡一侧，不怪主线程；不压时不掉', { timeout: 30000 }, async () => {
  const loads = [0, 12, 40], r = await L.run('准-压显卡', { html: HEAVY, reps: 1, warm: 0, each: async (page, step) => { for (const n of loads) { await page.evaluate(n => window.stack(n), n); await step('换'); await sleep(350); await step(n + ' 层'); await sleep(650) } } })
  for (const n of loads) { const s = r.of(n + ' 层')[0]; framesRow(`全屏毛玻璃 ${n} 层`, 0, s, { main_ms: s.主线程, gpu_process_ms: s.GPU进程, wait_gpu_ms: s.等显卡 }) }
  assert.equal(r.of('0 层')[0].帧.丢, 0, '没压的时候不该丢帧')
  const hard = loads.map(n => r.of(n + ' 层')[0]).filter(s => s.帧.丢 + s.帧.缺主线程 > 3); assert.ok(hard.length, '这台机器没压垮，见记录里压到了多少层')
  for (const s of hard) { const w = Object.entries(s.帧.谁), all = total(w, ([, v]) => v), gpu = total(w.filter(([k]) => /显卡|GPU/.test(k)), ([, v]) => v); assert.ok(gpu / all > .8, `大头该怪显卡：${JSON.stringify(s.帧.谁)}`) }
  // 压得狠时主线程偶尔也真的慢一帧，怪它可以，但那一格里它得真的忙了大半格，不能是冤枉
  for (const f of r.帧.filter(f => f.谁.startsWith('主线程'))) assert.ok(total(Object.values(f.主线程), x => x) > r.一格 / 2, `冤枉主线程：${JSON.stringify(f)}`)
})

test('静止页面：一帧都不画', { timeout: 20000 }, async () => {
  const r = await L.run('准-静止', { html: `<body style="font:20px sans-serif">静止的一页<script>addEventListener('mousedown',()=>{document.body.style.background='#'+Math.random().toString(16).slice(2,8)})</script>`, reps: 3, warm: 1, each: async (page, step) => { await step('动一下'); await press(page, 150); await step('静'); await sleep(400) } })
  assert.ok(r.of('动一下').every(s => s.帧.好 >= 1), '换底色那一下该有帧，不然下面的“没有帧”不说明问题')
  r.of('静').forEach((s, i) => { framesRow('静止 400 毫秒', i, s, { commits: s.次数.提交[0], tiles: s.次数.图块[0] }); assert.equal(s.帧.好 + s.帧.缺主线程 + s.帧.丢, 0); assert.equal(s.次数.提交[0], 0); assert.equal(s.次数.图块[0], 0) })
})
