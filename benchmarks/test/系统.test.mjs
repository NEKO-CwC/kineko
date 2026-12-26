// 处理器和显卡采样：间隔准不准，忙和闲分不分得开，按进程的显卡用时对不对
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { launch, sleep, translated } from '../src/chrome.mjs'
import { sample, between, gpuTime, gpuPid, why, FASTEST } from '../src/system.mjs'
import { rankTest, judge } from '../src/compare.mjs'

const mac = { skip: why ?? false }, HEAVY = `<style>body{margin:0;background:conic-gradient(red,blue,lime,red)}i{position:absolute;inset:0;backdrop-filter:blur(40px);animation:a 1s infinite alternate}@keyframes a{to{transform:translateX(60px)}}</style>` + '<i></i>'.repeat(6)
let chrome, page; before(async () => { chrome = await launch({ headless: true, args: ['--force-device-scale-factor=2'] }); page = await chrome.browser.newPage() }); after(() => chrome?.close())

test('Chrome 是原生的，不是由系统翻译着跑的', async () => {
  assert.equal(translated(chrome.pid), false); const ms = await page.evaluate(() => { const f = new Function('a', 'return Object.keys({ ...a, y: +a.x.toFixed(2) }).map(k => `${k}`).filter(k => k > "a")'), t = performance.now(); f({ x: 1.234 }); return performance.now() - t }); assert.ok(ms < 8, `几个对象的小计算，头一回用了 ${ms} 毫秒`)
})

test('采样：约 100 毫秒一行，字段齐，停了就不再有', mac, async () => {
  const s = sample({ every: 1 }); assert.equal(await s.ready, true); await sleep(1500); const rows = s.stop(), n = rows.length, gaps = rows.slice(1).map((r, i) => r.t - rows[i].t).sort((a, b) => a - b), mid = gaps[gaps.length >> 1]
  assert.ok(n >= 8, `只有 ${n} 行`); assert.ok(mid >= FASTEST * .7 && mid <= FASTEST * 1.6, `中位间隔 ${mid} 毫秒`); assert.ok(Math.abs(rows.at(-1).t - Date.now()) < 1500, '时刻不是墙钟')
  for (const k of ['cpu', 'pMHz', 'eMHz', 'gpu', 'gpuMHz', 'gpuW', 'cpuW', 'tempC']) assert.ok(Number.isFinite(rows.at(-1)[k]), k + ' 没有数'); assert.ok(rows.every(r => r.cpu >= 0 && r.cpu <= 1 && r.gpu >= 0 && r.gpu <= 1)); await sleep(300); assert.equal(rows.length, n)
})

test('显卡用时：静止的页面几乎不涨，满屏模糊的页面涨得多，整机占用也跟着高', mac, async () => {
  const pid = await gpuPid(chrome.browser); assert.ok(pid > 0); const s = sample(); await s.ready
  const span = async html => { await page.setContent(html); await sleep(500); const a = Date.now(), g = (await gpuTime([pid]))[pid]; await sleep(1200); const z = Date.now(), h = (await gpuTime([pid]))[pid]; return { a, z, 占: (h - g) / (z - a) } }
  const still = await span('<p>静'), heavy = await span(HEAVY); await sleep(150); const rows = s.stop()
  assert.ok(still.占 < .05, `静止时占 ${still.占}`); assert.ok(heavy.占 > .15 && heavy.占 <= 1.1, `满屏模糊时占 ${heavy.占}`); assert.ok(between(rows, heavy.a, heavy.z).gpu > between(rows, still.a, still.z).gpu, '整机的显卡占用没有跟着高')
})

test('按时间取平均：按重合多少加权', () => { const rows = [{ t: 0, gpu: 9 }, { t: 100, gpu: .2 }, { t: 200, gpu: .6 }]; assert.equal(between(rows, 50, 200).gpu, +((.2 * 50 + .6 * 100) / 150).toFixed(4)); assert.equal(between(rows, 300, 400), null) })

test('比快慢：p 值和查表一致，该说分不出来的时候说分不出来', () => {
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-4, `${a} 应为 ${b}`), up = (n, k, d = 0) => Array.from({ length: n }, (_, i) => k + (i % 5) * .3 + i * .01 + d)
  near(rankTest([1, 2, 3, 4], [5, 6, 7, 8]), 2 / 70); near(rankTest([1, 2, 3, 4, 5], [6, 7, 8, 9, 10]), 2 / 252); near(rankTest([1, 3, 5, 7, 9], [2, 4, 6, 8, 10]), .6905)
  assert.equal(judge(up(10, 20), up(10, 14)).判, '变小'); assert.equal(judge(up(10, 14), up(10, 20)).判, '变大'); assert.equal(judge(up(10, 20), up(10, 20, .005)).判, '没变')
  assert.equal(judge([10, 30, 12, 28, 20], [11, 29, 15, 26, 18]).判, '分不出来'); assert.equal(judge([20, 20, 20, 20], [1, 1, 1, 1]).判, '遍数不够')
})
