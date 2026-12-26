// 悬浮窗报的数对不对、自己拖慢多少。真值来自同一次操作的 trace、已知的卡、已知的组件数
// 跑：node --test benchmarks/test/悬浮窗.test.mjs   约 75 秒，只占一次实验台
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { launch } from '../src/chrome.mjs'
import { lab, median, sleep } from '../src/lab.mjs'
import { live } from '../src/live.mjs'
import { dress } from '../src/watch.mjs'

const here = path.dirname(fileURLToPath(import.meta.url)), PAGES = path.join(here, '../../research/experiments/26-four-way/pages'), RUNS = path.join(here, '../runs'), OUT = path.join(RUNS, '悬浮窗对账.json'), rows = []
let L, S, base; before(async () => { S = await live({ dir: PAGES, port: 0 }); base = `http://127.0.0.1:${S.port}/`; L = await lab() }); after(async () => { await L?.close(); S?.close(); fs.writeFileSync(OUT, JSON.stringify(rows, null, 1)); setTimeout(() => process.exit(), 500).unref() })
const report = page => page.evaluate(() => window.__hud.report()), ready = async page => { await page.waitForFunction('window.__hud'); await page.evaluate(() => window.__hud.open(true)); await sleep(500) }, tidy = r => fs.rmSync(r.dir, { recursive: true, force: true })
const alt = async page => { await page.keyboard.down('Alt'); await page.keyboard.press('KeyG'); await page.keyboard.up('Alt') }

// 掉几帧拿录制当真值，不拿“堵多久除以一格”：堵 30 毫秒，碰得巧一帧都不掉
test('主线程堵 30、60、100 毫秒：卡多久、掉几帧都对', { timeout: 30000 }, async () => {
  const got = [], holds = [30, 60, 100], r = await L.run('窗-堵', { url: base + 'gpu.html?n=0', warm: 1, reps: 3, setup: async page => { await ready(page); await page.evaluate(() => { document.body.insertAdjacentHTML('beforeend', '<button id=jam style="position:fixed;left:600px;top:400px;z-index:9">堵</button>'); let x = 0; const go = () => { document.querySelector('#jam').style.marginTop = (x = 1 - x) + 'px'; requestAnimationFrame(go) }; go(); document.querySelector('#jam').onclick = () => { const t = performance.now(); performance.mark('go:堵' + window.hold); while (performance.now() - t < window.hold); } }) },
    each: async (page, step, i) => { for (const h of holds) { await page.evaluate(h => { window.hold = h }, h); await page.click('#jam'); await sleep(350); await step('歇'); if (i >= 0) got.push({ h, ...await report(page) }); await sleep(100) } } })
  for (const h of holds) r.of('堵' + h).slice(-3).forEach((s, i) => { const g = got.filter(x => x.h === h)[i], lost = s.帧.丢 + s.帧.缺主线程; rows.push({ condition: '堵 ' + h, rep: i, longest: g.longest, lost: g.lost, trace_lost: lost, shown: g.shown }); assert.ok(Math.abs(g.longest - h) < 8, `堵 ${h}，面板说 ${g.longest.toFixed(1)}`); assert.ok(Math.abs(g.lost - lost) <= 1, `堵 ${h}，面板说掉 ${g.lost} 帧，录制说 ${lost}`) }); tidy(r)
})

test('四方对比的“边飞边搭”：和同一次点击的录制对得上', { timeout: 60000 }, async () => {
  for (const who of ['native', 'motion', 'ours', 'ours-tr']) {
    const got = [], r = await L.run('窗-' + who, { url: base + `fly-${who}.html`, warm: 1, reps: 2, setup: ready, each: async (page, step, i) => { await page.click('#go'); await sleep(800); await step('静'); if (i >= 0) got.push(await report(page)); await page.click('#again'); await sleep(350) } })
    r.of('点').slice(-2).forEach((s, i) => {
      const h = got[i], lost = s.帧.丢 + s.帧.缺主线程; rows.push({ condition: 'fly ' + who, rep: i, longest: h.longest, trace_longest: s.最长[0].长, shown: h.shown, trace_shown: s.到第一帧, lost: h.lost, trace_lost: lost, busy: h.busy, trace_main: s.主线程 })
      if (who === 'ours-tr') return assert.ok(h.longest < 17 && h.shown <= 24, `先动后搭不该卡：${JSON.stringify(h)}`)
      assert.ok(Math.abs(h.longest - s.最长[0].长) < 12, `${who} 最长：面板 ${h.longest.toFixed(1)}，录制 ${s.最长[0].长}`); assert.ok(Math.abs(h.shown - s.到第一帧) < 14, `${who} 出画面：面板 ${h.shown}，录制 ${s.到第一帧}`); assert.ok(Math.abs(h.lost - lost) <= 2, `${who} 掉帧：面板 ${h.lost}，录制 ${lost}`)
      const script = s.最长[0].分类.脚本 ?? 0; rows.at(-1).script = h.script; rows.at(-1).trace_script = script; rows.at(-1).forced = h.forced; assert.ok(Math.abs(h.script - script) < 5, `${who} 脚本：面板 ${h.script}，录制 ${script}`); assert.ok(who === 'ours' ? h.forced > 30 : h.forced < 3, `${who} 逼着当场排的版：${h.forced}`)
    }); tidy(r)
  }
})

test('页面静止、它也睡着的时候点一下：照样数得到', { timeout: 20000 }, async () => {
  const page = await L.browser.newPage(); await page.goto(base + 'fly-native.html'); await ready(page); await sleep(3500); assert.equal(await page.evaluate(() => window.__hud.awake), false); await page.click('#go'); await sleep(1000); const h = await report(page); rows.push({ condition: '睡着时点', longest: h.longest, lost: h.lost, shown: h.shown })
  assert.ok(h.longest > 40 && h.script > 3, JSON.stringify(h)); assert.ok(Math.abs(h.lost - (h.longest / (1000 / 60) - 1)) <= 1.2, `卡了 ${h.longest.toFixed(0)} 毫秒，说掉 ${h.lost} 帧`); await page.close()
})

test('有程序在用辅助功能：画完以后多占的那一截，单独算成收尾', { timeout: 20000 }, async () => {
  const click = async browser => { const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 800 }); await page.goto(base + 'fly-native.html'); await ready(page); await page.click('#go'); await sleep(1000); const r = await report(page); await page.close(); return r }
  const off = await click(L.browser), B = await launch({ headless: true, args: ['--force-renderer-accessibility'] }); let on; try { on = await click(B.browser) } finally { await B.close() } rows.push({ condition: '辅助功能', off_tail: off.tail, on_tail: on.tail, off_longest: off.longest, on_longest: on.longest })
  assert.equal(off.tail, 0); assert.ok(on.tail > 15, JSON.stringify(on)); assert.ok(Math.abs(on.script + on.layout + on.tail - on.longest) < 1, '几份加起来就是最长那一口气')
})

test('React：渲染了几个组件，一个不差', { timeout: 20000 }, async () => {
  const page = await L.browser.newPage(); await page.goto(base + 'fly-react.html?n=50'); await ready(page); await page.click('#go'); await sleep(500); let r = await report(page); assert.equal(r.rendered, 102, '根、列表、50 张卡片和它们的内容'); assert.deepEqual(r.most[1], 50)
  const rate = async url => { await page.goto(base + url); await ready(page); await sleep(700); return page.evaluate(() => { const l = window.__hud.dump().提交, t = performance.now() - 500; return [l.filter(c => c.t > t).length, l.filter(c => c.n !== null).at(-1)?.n ?? 0] }) }
  const [all, n] = await rate('hot-react.html?n=20'); assert.ok(all > 20 && n === 43, `每帧都该重渲染 43 个，面板说 ${n} 个，半秒 ${all} 次`); const [, lean] = await rate('hot-react-lean.html?n=20'); assert.equal(lean, 2, '状态收小以后只剩两个'); const [ours] = await rate('hot-ours.html?n=20'); assert.equal(ours, 0, '我们的不经过 React'); await page.close()
})

test('显卡：越压越高，认得出是这个浏览器在用', { timeout: 30000 }, async () => {
  const page = await L.browser.newPage(), got = []; for (const n of [0, 6, 24]) { await page.goto(base + 'gpu.html?n=' + n); await ready(page); await sleep(3200); const d = await page.evaluate(() => { const d = window.__hud.dump(); return { rows: d.整机.slice(-15), who: d.谁在用显卡 } }), g = d.who; got.push({ gpu: median(d.rows.map(r => r.gpu)), mhz: median(d.rows.map(r => r.gpuMHz)), watt: median(d.rows.map(r => r.gpuW)), mine: g.mine / (g.mine + g.sys + g.rest) }); rows.push({ condition: `毛玻璃 ${n} 层`, ...got.at(-1) }) }
  const load = got.map(g => g.gpu * g.mhz); assert.ok(load[1] > load[0] * 2 && load[2] >= load[1] * .9, `负载该往上走：${JSON.stringify(got)}`); assert.ok(got[2].mine > .6 && got[2].mine > got[0].mine, `大头该是这个浏览器：${JSON.stringify(got)}`); await page.close()
})

// 这里开着录制，录制把占用撑大了两倍左右；不录制的数在 README 里
test('页面静止时它也睡着；收起来什么都不做；醒着只占一点', { timeout: 40000 }, async () => {
  const still = page => page.evaluate(() => document.getAnimations().forEach(a => a.cancel())), state = page => page.evaluate(() => [window.__hud.on, window.__hud.awake])
  const r = await L.run('窗-自己', { url: base + 'gpu.html?n=0', warm: 0, reps: 1, setup: ready, each: async (page, step) => {
    await sleep(500); await step('醒着'); await sleep(1500); await step('停'); assert.deepEqual(await state(page), [true, true]); await still(page); await sleep(3200); assert.deepEqual(await state(page), [true, false], '页面不动了，它该睡')
    await step('睡着展开'); await sleep(1500); await step('收'); await page.evaluate(() => window.__hud.open(false)); await sleep(300); await step('睡着收着'); await sleep(1500); await step('藏'); await alt(page); await sleep(300); await step('藏好'); await sleep(1500); await step('叫'); assert.deepEqual(await state(page), [false, false])
    await alt(page); await sleep(100); assert.deepEqual(await state(page), [true, true]); await sleep(3000); assert.equal((await state(page))[1], false); await page.mouse.click(700, 300); assert.equal((await state(page))[1], true, '点一下就醒') } })
  const by = Object.fromEntries(['醒着', '睡着展开', '睡着收着', '藏好'].map(n => { const s = r.of(n)[0], v = { share: +(s.主线程 / s.长).toFixed(4), commits: s.次数.提交[0], gpu_process_ms: s.GPU进程 }; rows.push({ condition: '面板自己：' + n, ...v }); return [n, v] }))
  assert.equal(by.藏好.commits, 0, '藏起来以后还在逼页面出帧'); assert.ok(by.藏好.share < .002 && by.睡着收着.share < .01 && by.睡着展开.share < .02 && by.醒着.share < .08, JSON.stringify(by)); tidy(r)
})

test('安全规则最严的网页也挂得上；拖、收、存都能用', { timeout: 30000 }, async () => {
  const srv = http.createServer((q, s) => { s.setHeader('content-security-policy', "default-src 'none'; script-src 'none'; style-src 'none'; require-trusted-types-for 'script'; trusted-types 'none'"); s.setHeader('content-type', 'text/html; charset=utf-8'); s.end('<!doctype html><title>严的一页</title><h1>一句脚本都不许跑</h1>') }).listen(0, '127.0.0.1'); await new Promise(r => srv.once('listening', r)); const kept = [], stop = await dress(L.browser, { saved: n => kept.push(n) }), page = await L.browser.newPage(), bad = []
  try {
    await sleep(200); page.on('console', m => bad.push(m.text())); page.on('pageerror', e => bad.push(String(e))); await page.setViewport({ width: 1000, height: 700 }); await page.goto(`http://127.0.0.1:${srv.address().port}/`); await sleep(2500); assert.deepEqual(bad.filter(t => !/favicon/.test(t)), [])
    const box = () => page.evaluate(() => { const r = document.querySelector('perf-hud').shadowRoot, b = e => { const { left, top, right, bottom } = r.querySelector(e).getBoundingClientRect(); return { left, top, right, bottom } }; return { pill: b('.pill'), panel: b('.panel'), text: r.querySelector('.panel').innerText, at: document.querySelector('perf-hud').getAttribute('at') } })
    let b = await box(); assert.equal(b.pill.left, 12); assert.equal(b.pill.bottom, 688); await page.mouse.click(40, 670); await sleep(1300); b = await box(); assert.ok(b.panel.right > b.panel.left && b.panel.top >= 12 && b.panel.bottom <= b.pill.top, '面板往上展开，不出屏幕'); assert.match(b.text, /MHz/); assert.match(b.text, /一秒里忙/)
    await page.mouse.move(40, 670); await page.mouse.down(); await page.mouse.move(500, 300, { steps: 5 }); await page.mouse.move(900, 60, { steps: 5 }); await page.mouse.up(); await sleep(200); b = await box(); assert.equal(b.at, 'tr'); assert.equal(b.pill.right, 988); assert.equal(b.pill.top, 12); assert.ok(b.panel.top >= b.pill.bottom && b.panel.bottom <= 700, '拖到右上角，往下展开')
    await page.evaluate(() => [...document.querySelector('perf-hud').shadowRoot.querySelectorAll('button')].find(x => x.textContent === '存下来').click()); await sleep(700); assert.equal(kept.length, 1); const file = path.join(RUNS, kept[0], 'hud.json'), d = JSON.parse(fs.readFileSync(file)); assert.ok(d.帧.length > 100 && d.整机.length > 10 && d.标题 === '严的一页'); fs.rmSync(path.dirname(file), { recursive: true })
  } finally { stop(); await page.close(); srv.close() }
})

test('采样程序只给本机的网页用', async () => {
  const get = (p, headers = {}) => new Promise((done, fail) => http.get({ host: '127.0.0.1', port: S.port, path: p, headers }, r => { r.destroy(); done(r.statusCode) }).on('error', fail))
  assert.equal(await get('/hud.js'), 200); assert.equal(await get('/live', { origin: 'https://example.com' }), 403); assert.equal(await get('/hud.js', { host: 'example.com' }), 403); assert.equal(await get('/hud.js', { origin: 'http://localhost:5173' }), 200); assert.equal(await get('/..%2f..%2f..%2f26-four-way.mjs'), 404); assert.equal(await get('/fly-react.html'), 200)
})
