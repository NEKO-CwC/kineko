// 内存快照：故意漏的页面必须报出来，还要说对是谁留着的；不漏的页面反复 20 次后回到起点附近
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { launch, sleep } from '../src/chrome.mjs'
import { snapshot, diff } from '../src/memory.mjs'

// 每点一次：做 1000 个脱离文档的节点和一个 1 MB 的数组。keep 决定留不留着
const html = keep => `<style>i{position:absolute;left:300px;width:200px;height:150px;background:linear-gradient(#f6a,#46f);will-change:transform}</style><button style="position:absolute;left:20px;top:20px;width:100px;height:40px">点</button><i></i><script>
  const kept = []; document.querySelector('button').onclick = () => { const l = Array.from({ length: 1000 }, () => document.createElement('div')), big = new Array(131072).fill(1.5); window.last = l.length + big.length; ${keep ? 'kept.push(l, big)' : ''} }</script>`
let chrome; const files = []; before(async () => { chrome = await launch({ headless: true, args: ['--force-device-scale-factor=2'] }) }); after(async () => { await chrome?.close(); for (const f of files) fs.rmSync(f, { force: true }) })
const loop = async (page, n) => { for (let i = 0; i < n; i++) { await page.mouse.click(60, 40); await sleep(20) } }
const run = async keep => { const page = await chrome.browser.newPage(); await page.setContent(html(keep)); await sleep(200); await loop(page, 3); const a = await snapshot(page); await loop(page, 20); const b = await snapshot(page); files.push(a.堆文件, b.堆文件); await page.close(); return { a, b, d: diff(a, b, { times: 20 }) } }

test('漏的页面：报得出来，数对得上，指得出是谁留着的', async t => {
  const { d } = await run(true); t.diagnostic(`堆 ${(d.堆.差 / 1048576).toFixed(1)} MB，节点 ${d.网页.节点.差} 个`)
  assert.equal(d.漏, true); assert.ok(Math.abs(d.网页.节点.差 - 20000) < 50, `节点多了 ${d.网页.节点.差} 个，应为 20000`); assert.ok(d.堆.差 > 20 * 1048576 && d.堆.差 < 26 * 1048576, `堆多了 ${d.堆.差} 字节，应在 20 到 26 MB`)
  const div = d.涨得最多.find(r => r.名 === 'Detached <div>'); assert.ok(div && Math.abs(div.多几个 - 20000) < 50, '没有列出脱离文档的 div'); assert.equal(d.涨得最多.length <= 10, true); assert.match(d.留下的.find(r => r.名 === 'Detached <div>').来路, /kept/)
})

test('不漏的页面：反复 20 次后回到起点附近', async t => {
  const { d } = await run(false); t.diagnostic(`堆 ${(d.堆.差 / 1024).toFixed(1)} KB，节点 ${d.网页.节点.差} 个`)
  assert.equal(d.漏, false); assert.ok(Math.abs(d.网页.节点.差) <= 20, `节点差 ${d.网页.节点.差} 个`); assert.ok(Math.abs(d.堆.差) < 200 * 1024, `堆差 ${d.堆.差} 字节`)
})

test('图层和显存：多两个 200×150 的图层，个数、像素、图块都跟着涨', async t => {
  const page = await chrome.browser.newPage(); await page.setContent(html(false)); await sleep(300); const a = await snapshot(page)
  await page.evaluate(() => { for (const y of [200, 400]) { const e = document.createElement('i'); e.style.top = y + 'px'; document.body.append(e) } }); await sleep(300); const b = await snapshot(page); files.push(a.堆文件, b.堆文件); const d = diff(a, b); t.diagnostic(JSON.stringify([d.图层, d.显存]))
  assert.equal(d.漏, null, '只做一遍，不该判漏没漏'); assert.equal(d.图层.有内容.差, 2); assert.equal(d.图层.像素.差, 2 * 400 * 300); assert.ok(d.显存.本页图块.差 >= 2 * 400 * 300 * 4, `图块多了 ${d.显存.本页图块?.差} 字节`)
  const s = JSON.parse(fs.readFileSync(a.堆文件, 'utf8')); assert.ok(s.snapshot.meta.node_fields.includes('self_size') && s.nodes.length > 1000, '堆快照文件不完整')
})
