// 问题：现场才知道的值（音量这类）每帧变一次，带着一片元素动，哪种接法最省主线程。空白页，不碰引擎。
// 重跑：node research/experiments/06-live-value.mjs    用电池时写进 datasets/06-live-value.json，插着电写进 06-live-value.plugged.json，两边不混着比
//   加“试”：不排队、不存。加“转”：把最早那一次（用电池）的原始结果换成英文字段，只换名字不改数
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { lab, sleep, median } from '../../benchmarks/src/lab.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url)), args = process.argv.slice(2), DRY = args.includes('试')
const plugged = () => { try { return /AC Power/.test(execFileSync('/usr/bin/pmset', ['-g', 'batt']).toString()) } catch { return false } }
const out = name => path.join(HERE, '../datasets', name), save = (file, rows) => fs.writeFileSync(file, '[\n' + rows.map(r => JSON.stringify(r)).join(',\n') + '\n]\n')
// 页面里的叫法 → 数据里的叫法
const HOW = { 不动: ['idle', '什么都不动'], 能算的: ['composited', '提前算得出来的，交给合成线程'], 逐个写: ['write_each', '每帧逐个写 transform'], 变量: ['css_variable', '每帧改一个继承的变量，元素用 calc 接'], 拨动画: ['seek_animations', '每帧拨每条暂停动画的 currentTime'], 滚动条: ['scroll_timeline', '每帧改一次 scrollTop，元素绑滚动时间轴'] }
const row = o => ({ elements: o.n, method: HOW[o.how][0], what: HOW[o.how][1], main_ms_per_frame: o.main_ms_per_frame, main_min_ms_per_frame: o.min, main_max_ms_per_frame: o.max, script_ms_per_frame: o.script_ms_per_frame, frames_presented: o.drawn, frames_dropped: o.dropped, reps: o.reps })

if (args[0] === '转') { save(out('06-live-value.json'), JSON.parse(fs.readFileSync(args[1], 'utf8')).map(row)); process.exit(0) }

const html = `<!doctype html><meta charset=utf-8><style>
@property --v{syntax:'<number>';inherits:true;initial-value:0}
body{margin:0;font:14px system-ui}#box{display:flex;flex-wrap:wrap;gap:6px;padding:10px}
.b{width:26px;height:26px;border-radius:6px;background:#6b5;will-change:transform}
.css .b{transform:scale(calc(1 + .3*var(--v)))}
#s{position:fixed;left:-50px;top:0;width:10px;height:100px;overflow:scroll;scrollbar-width:none}#s i{display:block;height:1100px}
</style><div id=s><i></i></div><div id=box></div><p>${'这是一段平常的正文。'.repeat(120)}</p><script>
let raf=0,made=[],els=[];const box=document.querySelector('#box'),s=document.querySelector('#s');
const K=[{transform:'scale(1)'},{transform:'scale(1.3)'}],vol=t=>.5+.35*Math.sin(t/90)+.15*Math.sin(t/23);
window.go=(how,n)=>{stop();box.className=how==='变量'?'css':'';box.innerHTML='<div class=b></div>'.repeat(n);els=[...box.children];
 if(how==='滚动条'){const timeline=new ScrollTimeline({source:s,axis:'block'});made=els.map(e=>e.animate(K,{timeline,fill:'both',easing:'linear'}))}
 if(how==='拨动画')made=els.map(e=>{const a=e.animate(K,{duration:1000,fill:'both'});a.pause();return a});
 if(how==='能算的')made=els.map(e=>e.animate(K,{duration:400,iterations:Infinity,direction:'alternate',easing:'ease-in-out'}));
 if(how==='能算的'||how==='不动')return;
 raf=requestAnimationFrame(function f(t){const v=vol(t);
  if(how==='逐个写')for(const e of els)e.style.transform='scale('+(1+.3*v)+')';
  else if(how==='变量')box.style.setProperty('--v',v);
  else if(how==='滚动条')s.scrollTop=v*1000;
  else if(how==='拨动画')for(const a of made)a.currentTime=v*1000;
  raf=requestAnimationFrame(f)})};
window.stop=()=>{cancelAnimationFrame(raf);for(const a of made)a.cancel();made=[]};
</script>`

const MS = 700, FRAMES = MS / 1000 * 60, rows = [], power = plugged() ? 'ac' : 'battery'
for (const n of [30, 300]) {
  const L = await lab({ alone: !DRY }); let r
  try { r = await L.run('一个值带' + n, { html, reps: DRY ? 1 : 3, warm: DRY ? 1 : 6, each: async (page, step, i) => { for (const how of Object.keys(HOW)) { await page.evaluate((h, k) => go(h, k), how, n); await sleep(150); await step(how); await sleep(i < -1 ? 150 : MS); await step('间'); await page.evaluate(() => stop()) } } }) } finally { await L.close() }
  if (r.页面报错.length) console.log(r.页面报错)
  for (const how of Object.keys(HOW)) { const a = r.of(how), per = a.map(x => x.主线程 / FRAMES), js = a.map(x => (x.分类?.脚本 ?? 0) / FRAMES); rows.push(row({ n, how, main_ms_per_frame: +median(per).toFixed(2), min: +Math.min(...per).toFixed(2), max: +Math.max(...per).toFixed(2), script_ms_per_frame: +median(js).toFixed(2), drawn: median(a.map(x => x.帧?.好 ?? -1)), dropped: median(a.map(x => x.帧?.丢 ?? -1)), reps: a.length })) }
}
if (!DRY) save(out('06-live-value' + (power === 'ac' ? '.plugged' : '') + '.json'), rows); console.table(rows.map(({ what, ...r }) => r)); process.exit(0)
