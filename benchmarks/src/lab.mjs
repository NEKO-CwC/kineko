// 实验台：起浏览器、录、解析、存。一次只让一个实验在量，免得互相抢处理器和显卡
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { launch, sleep } from './chrome.mjs'
import { record } from './trace.mjs'
import { analyse, load } from './analyse.mjs'

const RUNS = path.join(path.dirname(fileURLToPath(import.meta.url)), '../runs'), LOCK = '/tmp/perf-base.lock', TURN = '/tmp/perf-base.turn'
// 一次只让一个实验在量：两个以上同时跑，处理器会满载发烫，数就不能用了（2026-12-24 实测过）。
// 有好几个实验排队时，TURN 里写着轮到谁（脚本名开头两个字），没有这个文件就先到先得
const me = path.basename(process.argv[1] ?? '').slice(0, 2), mine = () => { try { const t = fs.readFileSync(TURN, 'utf8').trim(); return !t || t.split(',').includes(me) } catch { return true } }
const held = () => { try { process.kill(+fs.readFileSync(LOCK + '/pid', 'utf8'), 0); return true } catch (e) { return e.code === 'EPERM' } }
const lock = async () => { for (;;) { if (mine()) { try { fs.mkdirSync(LOCK); fs.writeFileSync(LOCK + '/pid', String(process.pid)); return 0 } catch { let old = 0; try { old = Date.now() - fs.statSync(LOCK).mtimeMs } catch {} if (old > 2000 && !held()) fs.rmSync(LOCK, { recursive: true, force: true }) } } await sleep(100 + Math.random() * 100) } }
const unlock = () => { try { if (+fs.readFileSync(LOCK + '/pid', 'utf8') === process.pid) fs.rmSync(LOCK, { recursive: true, force: true }) } catch {} } // 只放自己占的
const others = () => 0

// HEADED=1 开真窗口：有的机器无头时一秒只画十来帧（2026-12-26 在一台 Mac mini 上量的），逐帧看的检查会误报，真窗口是满的 60 帧
export async function lab({ headless = !process.env.HEADED, size = [1280, 800], dpr = 2, args = [], alone = true } = {}) {
  const slot = alone ? await lock() : -1 // 量时间的要占一个位子；只看对不对的可以 alone: false
  const { browser, close: shut, pid, arch } = await launch({ headless, size, args: [...(headless ? [`--force-device-scale-factor=${dpr}`] : []), ...args] })
  // spec: { html 或 url, reps, setup(page), each(page, step, i), settle }。each 里用 await step('名字') 打记号，记号到下一个记号是一段
  const run = async (name, { html, url, reps = 5, warm = 5, setup, each, settle = 300, categories, keep = true }) => {
    const page = await browser.newPage(), errors = []; page.on('pageerror', e => errors.push(String(e.stack ?? e).slice(0, 300)))
    if (url) await page.goto(url, { waitUntil: 'load' }); else await page.setContent(html, { waitUntil: 'load' })
    await setup?.(page); await sleep(200)
    const dir = path.join(RUNS, new Date(Date.now() + 288e5).toISOString().slice(0, 19).replace('T', '-').replace(/:/g, '') + '-' + name.replace(/[\/\s]+/g, '_')); fs.mkdirSync(dir, { recursive: true })
    const step = (n, wait = 0) => page.evaluate(n => { performance.mark('go:' + n) }, n).then(() => wait ? sleep(wait) : 0)
    const file = path.join(dir, 'trace.json.gz')
    const one = i => each(page, n => step((i < 0 ? '热身 ' : '') + n), i); for (let i = -warm; i < -1; i++) await one(i) // 热身在开录之前做：开着录制热身，代码热得慢，数会偏大
    const heap = await page.createCDPSession(); await heap.send('HeapProfiler.collectGarbage'); await heap.detach() // 先回收干净：不然录制中途会冒出一次一两百毫秒的大回收，混进正在量的那一段
    const near = others(), { lost } = await record(browser, file, async () => { await sleep(settle); for (let i = warm ? -1 : 0; i < reps; i++) await one(i); await step('完'); await sleep(100) }, { categories })
    const env = { ...await page.evaluate(() => ({ 窗口: [innerWidth, innerHeight, devicePixelRatio], 浏览器: navigator.userAgent.match(/Chrome\/[\d.]+/)?.[0] })), 架构: arch }
    await page.close(); const data = analyse(load(file))
    const out = { 名: name, 时间: new Date(Date.now() + 288e5).toISOString().slice(0, 19), 有头: !headless, 同时还有几个在量: near, 环境: env, 丢数据: lost, 页面报错: errors, ...data }
    fs.writeFileSync(path.join(dir, 'result.json'), JSON.stringify(out)); if (!keep) fs.rmSync(file, { force: true })
    return { ...out, dir, of: (n, f) => data.段.filter(s => s.名 === n).map(f ?? (s => s)) }
  }
  const close = async () => { await shut(); if (slot >= 0) unlock(slot) }
  if (slot >= 0) process.on('exit', () => unlock(slot))
  return { run, close, browser, pid, arch }
}
export { sleep }
export const median = l => { const s = l.filter(x => x != null).sort((a, b) => a - b); return s.length ? +((s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2).toFixed(4) : null } // 偶数个取中间两个的平均
export const row = l => l.map(x => x == null ? '—' : typeof x === 'number' ? +x.toFixed(2) : x).join('  ')
