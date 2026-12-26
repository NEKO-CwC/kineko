// 问题：同一个元素同时挂三条规则（搬动、节拍、每帧改写的转角），能算的两条会不会被每帧改写的那条拖回主线程。空白页，不碰引擎。
// 判法一（block）：堵主线程 200 毫秒，数这段时间里还画出几帧新画面。判法二（film）：录下上屏的每一张，量圆的中心（搬动）和直径（节拍），逐张和该走的比
// 重跑：node research/experiments/07-three-rules.mjs    用电池时写进 datasets/07-three-rules.json，插着电写进 07-three-rules.plugged.json，两边不混着比
//   加“试”：不排队、不存。加“转 <block 的原始结果> <film 的原始结果>”：把最早那一次（用电池）换成英文字段，只换名字不改数
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { lab, sleep, median } from '../../benchmarks/src/lab.mjs'
import { load } from '../../benchmarks/src/analyse.mjs'
import { BASE, record } from '../../benchmarks/src/trace.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url)), args = process.argv.slice(2), DRY = args.includes('试')
const plugged = () => { try { return /AC Power/.test(execFileSync('/usr/bin/pmset', ['-g', 'batt']).toString()) } catch { return false } }
const out = name => path.join(HERE, '../datasets', name), save = (file, rows) => fs.writeFileSync(file, '[\n' + rows.map(r => JSON.stringify(r)).join(',\n') + '\n]\n')
const HOW = { 三条都挂: ['three_properties', '搬动和节拍算得出，转角每帧改写，分在三个属性上'], 只有能算的: ['computable_only', '只有搬动和节拍'], 只有现场的: ['live_only', '只有每帧改写的转角'], 同一属性两条: ['same_property_add', '搬动和另一条搬动挂在同一个属性上，用 composite: add'] }
// refreshes 刷新了几次；frames_full 更新全上了屏；frames_compositor_only 只有合成线程那份上了屏（也是新画面）；frames_dropped 该动没动
const block = o => ({ part: 'block', rules: HOW[o.how][0], what: HOW[o.how][1], block_ms: 200, refreshes: o.ticks, frames_full: o.drawn, frames_full_min: o.drawn_min, frames_compositor_only: o.partial, frames_dropped: o.dropped, reps: o.reps })
// 一张画面一行。step_err：这一张比上一张多走的，减去按两张的时刻差该走的（时刻差取整到格）
const film = (r, i) => r.时刻.map((t, j) => ({ part: 'film', rep: i + 1, frame: j + 1, at_ms: t, centre_px: r.中心[j], diameter_px: r.直径[j], move_step_err_px: j ? r.搬动每格差[j - 1] : null, beat_step_err_px: j ? r.节拍每格差[j - 1] : null, rep_frames: r.画面, rep_still_frames: r.停过几格 }))

if (args[0] === '转') { save(out('07-three-rules.json'), [...JSON.parse(fs.readFileSync(args[1], 'utf8')).map(block), ...JSON.parse(fs.readFileSync(args[2], 'utf8')).flatMap(film)]); process.exit(0) }

const page1 = `<!doctype html><meta charset=utf-8><style>body{margin:0}.b{position:absolute;left:40px;top:40px;width:120px;height:120px;border-radius:20px;background:#b5e;will-change:transform,translate,scale}</style><div id=w></div><script>
let raf=0,as=[];const w=document.querySelector('#w'),vol=t=>.5+.35*Math.sin(t/90);
window.go=how=>{stop();w.innerHTML='<div class=b></div>';const e=w.firstChild;
 if(how!=='只有现场的'){as.push(e.animate({translate:['0px 0px','600px 0px']},{duration:900,iterations:Infinity,direction:'alternate',easing:'ease-in-out'}));as.push(e.animate({scale:['1','.9']},{duration:400,iterations:Infinity,direction:'alternate'}))}
 if(how==='同一属性两条')as.push(e.animate({translate:['0px 0px','0px 200px']},{duration:700,iterations:Infinity,direction:'alternate',composite:'add'}));
 if(how!=='只有能算的'&&how!=='同一属性两条')raf=requestAnimationFrame(function f(t){e.style.transform='rotate('+20*vol(t)+'deg)';raf=requestAnimationFrame(f)})};
window.stop=()=>{cancelAnimationFrame(raf);for(const a of as)a.cancel();as=[]};window.block=ms=>{const t=performance.now();while(performance.now()-t<ms);};
</script>`
const page2 = `<!doctype html><meta charset=utf-8><style>body{margin:0;background:#000}.b{position:absolute;left:100px;top:200px;width:160px;height:160px;border-radius:50%;background:#e0207a;will-change:transform,translate,scale}</style><div id=w></div><script>
let raf=0,as=[];const w=document.querySelector('#w');window.stop=()=>{cancelAnimationFrame(raf);for(const a of as)a.cancel();as=[];w.innerHTML=''};
window.go=()=>{stop();w.innerHTML='<div class=b></div>';const e=w.firstChild;as.push(e.animate({translate:['0px 0px','700px 0px']},{duration:1200,easing:'linear',fill:'both'}));as.push(e.animate({scale:['1','.4']},{duration:1200,easing:'linear',fill:'both'}));raf=requestAnimationFrame(function f(t){e.style.transform='rotate('+30*Math.sin(t/90)+'deg)';raf=requestAnimationFrame(f)})};
window.block=ms=>{performance.mark('go:堵');const t=performance.now();while(performance.now()-t<ms);performance.mark('go:放')};
</script>`

const rows = [], REPS = DRY ? 1 : 4, WARM = 5, power = plugged() ? 'ac' : 'battery', L = await lab({ alone: !DRY })
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rules-')); let shot = []
try {
  const r = await L.run('三条规则', { html: page1, reps: REPS, warm: WARM, each: async (page, step) => { for (const how of Object.keys(HOW)) { await page.evaluate(h => go(h), how); await sleep(300); await step(how); await page.evaluate(() => block(200)); await step('间'); await page.evaluate(() => stop()) } } })
  for (const how of Object.keys(HOW)) { const f = r.of(how).map(x => x.帧 ?? {}); rows.push(block({ how, ticks: median(f.map(x => x.共 ?? -1)), drawn: median(f.map(x => x.好 ?? -1)), drawn_min: Math.min(...f.map(x => x.好 ?? -1)), dropped: median(f.map(x => x.丢 ?? -1)), partial: median(f.map(x => x.缺主线程 ?? -1)), reps: f.length })) }

  const page = await L.browser.newPage(); await page.setContent(page2); await sleep(200)
  const once = async () => { await page.evaluate(() => go()); await sleep(350); await page.evaluate(() => block(200)); await sleep(150); await page.evaluate(() => stop()); await sleep(80) }
  for (let i = 0; i < WARM; i++) await once()
  await record({ target: () => page }, dir + '/trace.json.gz', async () => { await sleep(300); for (let i = 0; i < REPS; i++) await once() }, { categories: [...BASE, 'disabled-by-default-devtools.screenshot'] }); await page.close()
  const ev = load(dir + '/trace.json.gz'), m = ev.filter(e => e.cat?.includes('user_timing') && 'IiR'.includes(e.ph) && e.name.startsWith('go:')), shots = ev.filter(e => e.name === 'Screenshot').sort((a, b) => a.ts - b.ts)
  const p2 = await L.browser.newPage(); await p2.setContent('<canvas>')
  for (const a of m.filter(e => e.name === 'go:堵')) {
    const z = m.find(e => e.name === 'go:放' && e.ts > a.ts), l = shots.filter(s => s.ts > a.ts && s.ts < z.ts + 5000)
    const box = await p2.evaluate(async l => { const o = []; for (const b of l) { const im = await createImageBitmap(await (await fetch('data:image/jpeg;base64,' + b)).blob()), c = new OffscreenCanvas(im.width, im.height), g = c.getContext('2d'); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, im.width, im.height).data; let n = 0, sx = 0; for (let i = 0; i < d.length; i += 4) { const w = Math.min(1, Math.max(0, (d[i] - 20) / 204)); n += w; sx += w * ((i / 4) % im.width) } const s = 1280 / im.width; o.push([(sx / n) * s, 2 * Math.sqrt(n / Math.PI) * s]) } return o }, l.map(s => s.args.snapshot))
    shot.push({ 画面: l.length, 时刻: l.map(s => +((s.ts - a.ts) / 1000).toFixed(1)), 中心: box.map(b => +b[0].toFixed(1)), 直径: box.map(b => +b[1].toFixed(1)) })
  }
} finally { await L.close(); fs.rmSync(dir, { recursive: true, force: true }) }
// 每毫秒该走 700/1200 像素、缩 96/1200 像素
for (const r of shot) { const step = (l, v) => l.slice(1).map((x, i) => +(x - l[i] - v * Math.round((r.时刻[i + 1] - r.时刻[i]) / (1000 / 60)) * (1000 / 60)).toFixed(2)); r.搬动每格差 = step(r.中心, 700 / 1200); r.节拍每格差 = step(r.直径, -96 / 1200); r.停过几格 = r.中心.slice(1).filter((x, i) => Math.abs(x - r.中心[i]) < 1).length }
rows.push(...shot.flatMap(film))
if (!DRY) save(out('07-three-rules' + (power === 'ac' ? '.plugged' : '') + '.json'), rows)
console.table(rows.filter(r => r.part === 'block').map(({ what, ...r }) => r)); for (const r of shot) console.log(JSON.stringify(r)); process.exit(0)
