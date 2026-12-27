// 实验 20：换页、重渲染、藏起再回来，东西还是不是同一个。
// node 20-identity.mjs <node_modules> <浏览器.mjs> [--trips 20] [--only kernel-dev,plain-dev] [--out 数据文件]
// 小检查：加 --part checks（残留、焦点选区、接头的代价）或 --part frames（每一帧的位置、谁能点；要刷新稳定，浏览器.mjs 换成 20-identity/lab-browser.mjs）
// --slow 毫秒：每一帧都晚这么多，看帧隔很长的时候对不对
// --dist 目录：打包好的存在这里，有就直接用，没装依赖的机器也能跑
//   node_modules：装了 react、react-dom、vite、@vitejs/plugin-react 的目录。浏览器.mjs：仓库里 docs/实测/ 的那个，起 Chrome、真的鼠标和键盘
// 每个条件一个页面，从头到尾不刷新，走 trips 趟；每趟一个随机种子。做完一趟就写一次文件，断了接着跑（已有的趟不重跑）。
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { at as source } from '../kernel/源.mjs'

const [modules, helper] = process.argv.slice(2), opt = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1] }
const here = import.meta.dirname, nm = path.resolve(modules), TRIPS = +opt('trips', 20), OUT = path.resolve(opt('out', path.join(here, '../datasets/20-identity' + (opt('part', 'trips') === 'trips' ? '' : '.checks') + '.json')))
const { cleanup, open, sleep, tap } = await import(pathToFileURL(path.resolve(helper))), PART = opt('part', 'trips')
const K = 14 / 1000, when = p => { let lo = 0, hi = 2000; for (let i = 0; i < 40; i++) { const t = (lo + hi) / 2; 1 - (1 + K * t) * Math.exp(-K * t) < p ? lo = t : hi = t } return lo } // 弹簧走到几成要多久
const rand = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
const SETTLE = 1300
const KERNEL = createHash('sha256').update(['motion', 'model', 'compile', 'run', 'idle', 'coordinate'].map(f => fs.readFileSync(source(f), 'utf8')).join('')).digest('hex').slice(0, 12) // 量的是哪一版内核
const CONNECTOR = createHash('sha256').update(fs.readFileSync(path.join(here, '20-identity/react.jsx'))).digest('hex').slice(0, 12)

// ---- 打包：两种构建，严格模式只在开发构建里跑两遍 ----
const DIST = opt('dist')
function build(dev) {
  const kept = DIST && path.join(path.resolve(DIST), dev ? 'dev' : 'prod'); if (kept && fs.existsSync(kept)) return serve(kept)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'identity-')), web = path.join(dir, 'experiments/20-identity')
  fs.cpSync(path.join(here, '20-identity'), web, { recursive: true }); for (const f of ['motion', 'model', 'compile', 'run', 'idle', 'coordinate']) { fs.mkdirSync(path.join(dir, 'kernel'), { recursive: true }); fs.copyFileSync(source(f), path.join(dir, 'kernel', f + '.js')) } fs.copyFileSync(path.join(here, '../kernel/package.json'), path.join(dir, 'kernel/package.json'))
  for (const name of ['react', 'react-dom', 'vite', '@vitejs/plugin-react']) { const to = path.join(dir, 'node_modules', name); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.symlinkSync(path.join(nm, name), to) }
  fs.writeFileSync(path.join(web, 'vite.config.mjs'), `import react from '@vitejs/plugin-react';export default{plugins:[react()],cacheDir:'.cache',build:{target:'esnext',minify:false,modulePreload:false}}`)
  execFileSync(process.execPath, [path.join(nm, 'vite/bin/vite.js'), 'build', '--mode', dev ? 'development' : 'production'], { cwd: web, env: { ...process.env, NODE_ENV: dev ? 'development' : 'production' }, stdio: ['ignore', 'pipe', 'inherit'] })
  if (kept) fs.cpSync(path.join(web, 'dist'), kept, { recursive: true }); const f = serve(path.join(web, 'dist')); fs.rmSync(dir, { recursive: true, force: true }); return f
}
function serve(dist) { // 全读进内存再给出去
  const files = new Map(fs.readdirSync(dist, { recursive: true }).filter(f => fs.statSync(path.join(dist, f)).isFile()).map(f => ['/' + f, fs.readFileSync(path.join(dist, f))])), types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html; charset=utf-8' }
  return (req, res) => { const p = new URL(req.url, 'http://x').pathname, f = files.has(p) ? p : '/index.html'; res.writeHead(200, { 'content-type': types[path.extname(f)] ?? 'application/octet-stream' }); res.end(files.get(f)) }
}

// ---- 一个条件 ----
const CONDITIONS = { 'kernel-dev': 'app=kernel', 'plain-dev': 'app=plain', 'insert-dev': 'app=kernel&move=insert', 'kernel-prod': 'app=kernel', 'plain-prod': 'app=plain' }
const rows = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : [], save = row => { rows.push(row); fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(rows, null, 1)) }

async function session(name, b) {
  const p = await b.page('/?' + CONDITIONS[name], 1, true), js = p.run, kernel = !name.startsWith('plain')
  await p.cdp('Emulation.setDeviceMetricsOverride', { width: 1200, height: 800, deviceScaleFactor: 1, mobile: false }); const SLOW = +opt('slow', 0); if (SLOW) await p.cdp('Page.enable'), await p.cdp('Page.addScriptToEvaluateOnNewDocument', { source: `{const real=requestAnimationFrame;window.requestAnimationFrame=f=>setTimeout(()=>real(f),${SLOW})}` }) // 每一帧都晚这么多毫秒：看帧隔很长的时候对不对
  await p.cdp('Page.reload')
  for (let i = 0; i < 100 && !(await js('!!window.probe && !!document.querySelector("[data-me=disc]")').catch(() => false)); i++) await sleep(50)
  await sleep(800)
  const at = sel => js(`(()=>{const r=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2]})()`)
  const nav = {}; for (const k of ['A', 'B', 'C', 'shuffle', 'drop', 'restore', 'hide', 'show', 'render']) nav[k] = await at(`[data-do=${k}]`)
  const press = async sel => tap(p, ...await at(sel)), go = k => tap(p, ...nav[k])
  const type = async text => { for (const c of text) { await p.cdp('Input.dispatchKeyEvent', { type: 'keyDown', text: c, unmodifiedText: c, key: c }); await p.cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: c }) } }
  const key = async (k, code, modifiers = 0) => { await p.cdp('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: k, code: k, windowsVirtualKeyCode: code, modifiers }); await p.cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code: k, windowsVirtualKeyCode: code, modifiers }) }
  const look = label => js(`probe.look(${JSON.stringify(label)})`)
  const expect = {}

  // 值变 200 次：先停掉自己走的计时，数出来的提交就只能是值引起的；再开着计时来一遍
  async function values() {
    await js('window.freeze=true;0'); await sleep(200); const still = await js('probe.values(200)'); await js('window.freeze=false;0'); const ticking = await js('probe.values(200)')
    for (const [clock, r] of [['paused', still], ['running', ticking]]) save({ kind: 'values', condition: name, kernel_sha: KERNEL, connector_sha: CONNECTOR, clock, ...r })
  }

  async function trip(n) {
    const seed = 1000 + n, r = rand(seed), some = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1)), part = () => sleep(when(.1 + r() * .8) - 4) // 走到一到九成的某处
    const looks = []; const see = async label => { looks.push(await look(label)) }
    await js(`probe.seed(${seed});probe.expect=${JSON.stringify(expect)};0`)
    // 点几下，打一半的字
    const card = 'card3', word = 'half' + n, missed = []
    for (const id of ['disc', card]) {
      const e = expect[id] ??= { text: '', clicks: 0 }, times = some(1, 3); for (let i = 0; i < times; i++) await press(`[data-me=${id}] button`); e.clicks += times
      await press(`[data-me=${id}] input`); await key('End', 35); if (e.text.length > 24) { while (e.text) { await key('Backspace', 8); e.text = e.text.slice(0, -1) } } await type(word); e.text += word
      const got = await js(`(()=>{const s=probe.state('${id}');return[s.text,s.clicks]})()`); if (kernel && (got[0] !== e.text || got[1] !== e.clicks)) missed.push(`${id}: ${e.text}/${e.clicks} -> ${got}`) // 当场就没收到的，是没点上，不是丢了；单独记
      e.text = got[0]; e.clicks = got[1] // 平常的写法前一趟的已经丢了，从眼下重新算
    }
    for (let i = 0; i < 2; i++) await key('ArrowLeft', 37); for (let i = 0; i < 2; i++) await key('ArrowLeft', 37, 8) // 光标停在中间，选中两个字
    await js(`probe.expect=${JSON.stringify(expect)};0`); await see('typed')
    // 来回换页，每次都在半路打断
    for (const to of ['B', 'C', 'A', 'C', 'B', 'A']) { await go(to); await part(); await see(to) }
    await sleep(SETTLE); await see('A settled')
    // 展开 B 到一半退回，马上开 C；B 的内容最后才到
    await js('probe.waiting.length=0;0'); await go('B'); await sleep(when(.5)); await go('A'); await go('C'); await sleep(SETTLE); await see('C settled')
    const late = await js(`(async()=>{const log=probe.engine?.log.length??0,had=document.querySelector('article')?.textContent??null,y=probe.stage?.all.get('disc').el.cell('y').base.to;for(const f of probe.waiting.splice(0))f({text:'stale',top:300});await new Promise(r=>setTimeout(r,200));return{had,has:document.querySelector('article')?.textContent??null,in_page:document.body.innerText.includes('stale'),moved:probe.stage?probe.stage.all.get('disc').el.cell('y').base.to!==y:null,logged:probe.engine?probe.engine.log.slice(log).filter(x=>x.dropped==='迟到的内容').length:null}})()`)
    await go('A'); await sleep(SETTLE)
    // 再来一次：第一次打开的内容，在第二次打开的内容之后才到
    await go('B'); await sleep(when(.5)); await go('A'); await part(); const first = await js('probe.waiting.length'); await go('B'); await sleep(300)
    const race = await js(`(async()=>{const all=probe.waiting.splice(0),old=all.slice(0,${first}),now=all.slice(${first});for(const f of now)f({text:'second',top:40});await new Promise(r=>setTimeout(r,100));for(const f of old)f({text:'stale',top:300});await new Promise(r=>setTimeout(r,200));return document.querySelector('article')?.textContent??null})()`)
    await sleep(SETTLE); await see('B settled'); await go('A'); await part()
    // 打乱、删一条再加回来、藏起再回来、重渲染
    await go('shuffle'); await part(); await see('shuffled'); await go('shuffle'); await sleep(SETTLE); await see('shuffled again')
    await go('drop'); await part(); await go('restore'); await part(); await see('restored half way'); await sleep(SETTLE); await go('drop'); await sleep(SETTLE); await go('restore'); await sleep(SETTLE); await see('restored')
    await go('hide'); await part(); await go('show'); await sleep(SETTLE); await see('shown half way'); await go('hide'); await sleep(SETTLE); await go('show'); await sleep(SETTLE); await see('shown')
    await go('B'); await part(); await go('render'); await part(); await see('rendered'); await go('A'); await sleep(SETTLE); await see('end')
    const c = await js('({...probe.count,steps:probe.steps})'), cut = c.steps.slice(1).filter(s => s.progress > .05 && s.progress < .95).map(s => s.progress)
    save({ kind: 'trip', condition: name, trip: n, seed, kernel_sha: KERNEL, connector_sha: CONNECTOR, looks: c.looks, components_seen: c.seen, disc_instance_swaps: c.instance_swaps.disc, card_instance_swaps: c.instance_swaps.card, disc_node_swaps: c.node_swaps.disc, card_node_swaps: c.node_swaps.card, disc_text_lost: c.text_lost.disc, card_text_lost: c.text_lost.card, disc_count_lost: c.count_lost.disc, card_count_lost: c.count_lost.card, clock_reset: c.clock_reset, css_animation_restarted: c.spin_restarted, late_applied: +(late.in_page || late.moved === true), late_drops_logged: late.logged, race_shows: race, input_missed: missed.join('; '), interruptions: cut.length, immediate_reopens: c.steps.slice(1).filter(s => s.progress <= .05).length, interrupted_at_min: Math.min(...cut), interrupted_at_max: Math.max(...cut) })
    return looks
  }

  if (PART !== 'trips') { const { checks } = await import('./20-identity/checks.mjs'); await checks({ part: PART, name, p, js, at, go, press, key, type, sleep, tap, when, rand, save: row => { save({ ...row, frame_delay_ms: SLOW, kernel_sha: KERNEL, connector_sha: CONNECTOR }); console.log(JSON.stringify(row)) } }); return p.close() }
  for (let n = 1; n <= TRIPS; n++) if (!rows.some(r => r.kind === 'trip' && r.condition === name && r.trip === n)) { const t = Date.now(), looks = await trip(n); console.log(name, n, ((Date.now() - t) / 1000).toFixed(1) + 's', JSON.stringify(rows.at(-1))); if (process.env.VERBOSE) console.log(JSON.stringify(await js('probe.count.spin_at')), looks.map(l => l.label + ' ' + JSON.stringify([l.disc, l.card3])).join('\n')) }
  if (!rows.some(r => r.kind === 'values' && r.condition === name)) { await values(); console.log(JSON.stringify(rows.slice(-2))) }
  await p.close()
}

const names = opt('only', Object.keys(CONDITIONS).join()).split(',')
try {
  for (const dev of [true, false]) {
    const mine = names.filter(n => n.endsWith(dev ? '-dev' : '-prod')); if (!mine.length) continue
    const b = await open({ '*': build(dev) }, ['--window-size=1200,900'])
    b.events.add(d => { if (d.method === 'Runtime.exceptionThrown') console.log('页面报错', d.params.exceptionDetails.exception?.description?.slice(0, 600)) })
    for (const n of mine) await session(n, b)
  }
} finally { for (const f of cleanup) await f() }
process.exit(0)
