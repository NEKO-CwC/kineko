// 00 记得准：工具准不准、第一下为什么慢、录制本身多大开销。数写进 research/datasets/00-calibration.json
// 跑：node research/experiments/00-记得准.mjs [准|开销|冷热|对账|汇总]，不写就跑开销、冷热、对账再汇总。每个条件单独占一次台
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { lab, sleep, median } from '../../benchmarks/src/lab.mjs'
import { record } from '../../benchmarks/src/trace.mjs'
import { load } from '../../benchmarks/src/analyse.mjs'
import { sample, between } from '../../benchmarks/src/system.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url)), RUNS = path.join(HERE, '../../benchmarks/runs'), OUT = path.join(HERE, '../datasets/00-calibration.json'), TEST = path.join(HERE, '../../benchmarks/test')
const what = process.argv[2] ?? '全', want = k => what === '全' || what === k, keep = (n, d) => fs.writeFileSync(path.join(RUNS, n), JSON.stringify(d, null, 1)), got = n => { try { return JSON.parse(fs.readFileSync(path.join(RUNS, n))) } catch { return [] } }

const env = { date: '2026-12-24', machine: 'M4 MacBook Air，用电池', chrome: '159', mode: '无头 1280×800 @2x' }
function save() {
  fs.writeFileSync(OUT, JSON.stringify([...got('记得准.json').map(r => ({ part: '准', ...r })), ...(got('对账.json').rows ?? []).map(r => ({ part: '对账', ...r })), ...got('00-冷热-第一轮.json').map(r => ({ part: '冷热', round: 1, ...r })), ...got('00-冷热.json').map(r => ({ part: '冷热', round: 2, ...r })), ...got('00-开销.json').map(r => ({ part: '开销', ...r }))].map(r => ({ ...env, ...r })), null, 1))
}
const run = (...f) => spawnSync('node', ['--test', '--test-reporter=spec', ...f.map(n => path.join(TEST, n))], { stdio: 'inherit' })
if (what === '准') run('记得准.test.mjs') // 它自己占一次实验台；全跑的时候请单独先跑它

// ---- 录制开销：同一页、先跑热，录和不录交替，页面自己量 ----
const LOAD = `<style>#b{width:400px}#b p{margin:0}</style><div id=b>${'<p>一段要排的字，长一点好让它折行折行折行</p>'.repeat(1500)}</div><script>
let n=0;const box=document.getElementById('b'),next=()=>new Promise(r=>{const c=new MessageChannel();c.port1.onmessage=r;c.port2.postMessage(0)})
const jobs={ 纯计算(){let x=0;for(let i=0;i<2e7;i++)x=(x*31+i)|0;window.s=x}, 强制排版(){box.style.width=(300+(++n%7)*20)+'px';window.h=box.offsetHeight},
 async 两千个小任务(){for(let i=0;i<2000;i++)await next()}, 一帧画面(){return new Promise(done=>requestAnimationFrame(()=>{box.style.width=(300+(++n%7)*20)+'px';box.style.color='hsl('+n*40%360+' 50% 30%)';next().then(done)}))}}
window.once=async k=>{if(k==='一帧画面'){let t;await new Promise(r=>requestAnimationFrame(()=>{t=performance.now();box.style.width=(300+(++n%7)*20)+'px';box.style.color='hsl('+n*40%360+' 50% 30%)';next().then(r)}));return performance.now()-t}const t=performance.now();await jobs[k]();return performance.now()-t}</script>`
if (want('开销')) {
  const L = await lab(), kinds = ['纯计算', '强制排版', '两千个小任务', '一帧画面'], raw = []; try {
    const page = await L.browser.newPage(); await page.setContent(LOAD, { waitUntil: 'load' })
    const round = async (rec, reps) => { for (let i = 0; i < reps; i++) for (const k of kinds) { const ms = await page.evaluate(k => window.once(k), k); if (rec !== null) raw.push({ k, rec, ms }); await sleep(25) } }
    await round(null, 10); const file = path.join(RUNS, '开销-临时.json.gz')
    for (let b = 0; b < 4; b++) { await round(false, 2); await record(L.browser, file, async () => { await sleep(100); await round(true, 2) }) } fs.rmSync(file, { force: true })
  } finally { await L.close() }
  const rows = kinds.map(k => { const of = r => raw.filter(x => x.k === k && x.rec === r).map(x => x.ms), a = of(false), b = of(true), m = l => +median(l).toFixed(2); return { condition: '录制开销·' + k, reps: a.length, off_ms: m(a), off_min_ms: +Math.min(...a).toFixed(2), off_max_ms: +Math.max(...a).toFixed(2), on_ms: m(b), on_min_ms: +Math.min(...b).toFixed(2), on_max_ms: +Math.max(...b).toFixed(2), overhead_pct: +((median(b) / median(a) - 1) * 100).toFixed(1) } })
  console.table(rows); keep('00-开销.json', rows)
}
save()

if (want('对账')) { run('对账.test.mjs'); save() }

// ---- 第一下为什么慢：同一个页面、同样的按法，只换“之前发生过什么” ----
const COLD = `<style>i{position:absolute;width:100px;height:100px;background:#46f;will-change:transform}#b{width:400px}#b p{margin:0}</style><i></i><div id=b>${'<p>一段要排的字</p>'.repeat(400)}</div><script>
document.querySelector('i').animate([{transform:'none'},{transform:'translateX(600px)'}],{duration:800,iterations:1e9,direction:'alternate'})
window.log=[];let n=0;const box=document.getElementById('b')
function work(k){let x=0;for(let i=0;i<k;i++)x=(x*31+i)|0;return x}
function burn(){const a=performance.now();window.s=work(3e6);const b=performance.now();while(performance.now()-b<12);const c=performance.now();box.style.width=(400+(++n%7)*10)+'px';window.h=box.offsetHeight;const d=performance.now();log.push([b-a,c-b,d-c,performance.timeOrigin+a])}
addEventListener('mousedown',burn)</script>`
const press = async (page, n) => { for (let i = 0; i < n; i++) { await page.mouse.move(700, 500); await page.mouse.down(); await sleep(150); await page.mouse.up(); await sleep(100) } }
const COND = { '不录，页面刚开就按': { settle: 100, n: 16 }, '不录，等 5 秒再按': { settle: 5000 }, '开录，等 0.1 秒': { trace: 1, settle: 100, n: 16 }, '开录，等 1.8 秒（原默认）': { trace: 1, settle: 1800 }, '开录，等 5 秒': { trace: 1, settle: 5000 }, '浏览器先开 8 秒，开录': { age: 8000, trace: 1, settle: 100 }, '函数先自己跑 30 遍，开录': { jit: 30, trace: 1, settle: 100 }, '先按 10 下，再开录': { pre: 10, trace: 1, settle: 100 } }
const KEY = ['不录，页面刚开就按', '开录，等 0.1 秒', '先按 10 下，再开录'] // 平时只跑这三个；写明“全部”才八个都跑
async function cold(name, c) {
  const L = await lab(), mac = sample(); try {
    await mac.ready; await sleep(c.age ?? 0); const page = await L.browser.newPage(); await page.setContent(COLD, { waitUntil: 'load' }); await sleep(200)
    if (c.jit) await page.evaluate(k => { for (let i = 0; i < k; i++) burn(); log.length = 0 }, c.jit)
    if (c.pre) { await press(page, c.pre); await page.evaluate(() => { log.length = 0 }) }
    const file = path.join(RUNS, '冷热-临时.json.gz'), go = async () => { await sleep(c.settle); await press(page, c.n ?? 8) }
    if (c.trace) await record(L.browser, file, go); else await go()
    const log = await page.evaluate(() => log); await sleep(150); const rows = mac.stop()
    const cpu = c.trace ? load(file).filter(e => e.ph === 'X' && e.name === 'FunctionCall' && e.args?.data?.functionName === 'burn').map(e => [e.dur / 1000, e.tdur * 125 / 3 / 1000]) : []; if (c.trace) fs.rmSync(file, { force: true })
    return log.map((x, i) => { const f = between(rows, x[3] - 20, x[3] + x[0] + x[1] + x[2]); return { condition: name, press: i + 1, fixed_work_ms: +x[0].toFixed(2), spin12_ms: +x[1].toFixed(2), layout_ms: +x[2].toFixed(2), handler_wall_ms: cpu[i] && +cpu[i][0].toFixed(2), handler_cpu_ms: cpu[i] && +cpu[i][1].toFixed(2), p_core_mhz: f?.pMHz && Math.round(f.pMHz), e_core_mhz: f?.eMHz && Math.round(f.eMHz) } })
  } finally { mac.stop(); await L.close() }
}
if (want('冷热')) { const only = process.argv[3], old = got('00-冷热.json'), out = []; for (const [n, c] of Object.entries(COND)) if (only === '全部' || (only ? n.includes(only) : KEY.includes(n))) { const r = await cold(n, c); out.push(...r); console.log(n, '| 固定活', r.map(x => x.fixed_work_ms).join(' '), '| 大核 MHz', r.map(x => x.p_core_mhz).join(' '), '| 小核', r.map(x => x.e_core_mhz).join(' ')) } keep('00-冷热.json', only && only !== '全部' ? [...old.filter(o => !out.some(n => n.condition === o.condition)), ...out] : out) }
save(); console.log('写好', OUT)
