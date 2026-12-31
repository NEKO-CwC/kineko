// 内框的裁切跟不跟得上画：录屏，逐帧量。截图时浏览器会把裁切和画对齐，照不出来，别换成截图
// 蓝点算出这一帧走到几成，推出紫块四条边该在哪，和录到的比。两头的样子取自停着的画面
import { mkdirSync, writeFileSync } from 'node:fs'
import { eq, ok, sleep } from './lab.mjs'
export const APP = 'crops', T = new Map()

const read = (v, shots) => v.run(async l => {
  const out = []
  for (const d of l) {
    const b = await createImageBitmap(await (await fetch('data:image/png;base64,' + d)).blob()), W = b.width, H = b.height
    const g = new OffscreenCanvas(W, H).getContext('2d')
    g.drawImage(b, 0, 0)
    const p = g.getImageData(0, 0, W, H).data, box = () => ({ l: 1e9, t: 1e9, r: -1, b: -1, n: 0 }), M = box(), B = box(), G = box(), Y = box()
    for (let i = 0; i < p.length; i += 4) {
      const [r, e, u] = [p[i], p[i + 1], p[i + 2]]
      // 紫块上的黄字、黄点也算紫块
      const k = (r > 190 && e < 90 && u > 190) || (r > 190 && e > 190 && u < 90) ? M : r < 70 && e < 70 && u > 200 ? B : r < 60 && e > 130 && u < 60 ? G : null
      if (!k) continue
      const x = (i / 4) % W, y = (i / 4 / W) | 0
      if (r > 190 && e > 190 && u < 90) {
        Y.l = Math.min(Y.l, x); Y.r = Math.max(Y.r, x); Y.t = Math.min(Y.t, y); Y.b = Math.max(Y.b, y); Y.n++
      }
      k.l = Math.min(k.l, x); k.r = Math.max(k.r, x); k.t = Math.min(k.t, y); k.b = Math.max(k.b, y); k.n++
    }
    out.push([M, B, G, Y])
  }
  return out
}, shots)

for (const key of ['thumb', 'big', 'art', 'border', 'words', 'cap', 'tilt', 'fixed']) T.set('内框裁切跟着画走 ' + key, [async open => {
  const v = await open('/?' + key, { size: [1100, 750], quiet: true })
  await v.rest()
  await v.p.waitForFunction(() => [...lab.stage.pages.values()].some(P => P.laid && P.url.pathname === '/view'))
  await v.p.mouse.move(200, 520)
  await sleep(300)
  const c = await v.p.createCDPSession()
  let shots = []
  c.on('Page.screencastFrame', e => { shots.push(e.data); c.send('Page.screencastFrameAck', { sessionId: e.sessionId }).catch(() => {}) })
  const film = async (part, act) => {
    shots = []
    await c.send('Page.startScreencast', { format: 'png', everyNthFrame: 1, maxWidth: 1100, maxHeight: 750 })
    await sleep(150); await act(); await v.rest(); await sleep(100)
    await c.send('Page.stopScreencast')
    const rows = await read(v, shots)
    if (process.env.CROPS_OUT) {
      const dir = `${process.env.CROPS_OUT}/${key}/${part}`
      mkdirSync(dir, { recursive: true })
      writeFileSync(dir + '/frames.json', JSON.stringify(rows))
      for (const [i, data] of shots.entries()) writeFileSync(dir + '/' + i + '.png', Buffer.from(data, 'base64'))
    }
    return rows
  }
  const click = () => v.p.mouse.click(200, 520)
  const go = await film('open', click), back = await film('back', () => v.back()), half = await film('turn', async () => { await click(); await sleep(130); await v.back() })
  // 只取左边缘会放大取整误差。这里用蓝点中心在起终点连线上的投影估计进度，紫块四条边独立核对。
  const [a, z] = [go[0], go.at(-1)]
  const cx = B => (B.l + B.r) / 2, cy = B => (B.t + B.b) / 2
  const x = cx(a[1]), y = cy(a[1]), dx = cx(z[1]) - x, dy = cy(z[1]) - y
  const distance2 = dx * dx + dy * dy
  ok(distance2 > 0, '蓝点起终点重合')
  const where = B => ((cx(B) - x) * dx + (cy(B) - y) * dy) / distance2
  for (const [name, rows] of [['点开', go], ['返回', back], ['半路', half]]) {
    let n = 0, bad = 0, most = 0, moving = 0
    for (const [M, B, , Y] of rows) {
      ok(B.n >= 60 && M.n > 0, `${name}时看不清蓝点或紫块`, { frame: n, B, M })
      const q = where(B), w = Math.max(...['l', 't', 'r', 'b'].map(k => Math.abs(M[k] - (a[0][k] + (z[0][k] - a[0][k]) * q))))
      if (key === 'fixed') {
        // 紫块铺满内框时，单看四条边看不出插图在框里移了位。
        ok(Y.n > 0 && Math.abs(cx(Y) - cx(M)) <= 4 && Math.abs(cy(Y) - cy(M)) <= 4,
          `${name}时插图偏离内框中心`, { frame: n, M, Y })
      }
      if (q > 0.03 && q < 0.97) moving++
      n++; most = Math.max(most, w); if (w > 4) bad++
    }
    ok(moving >= 3, `${name}没录到足够的运动帧`, moving)
    ok(n >= 12, `${name}录到的帧太少，白测`, n)
    ok(!bad, `${name}时裁切和画对不上`, { n, bad, most: Math.round(most) })
  }
  if (key === 'border') for (const rows of [go, back, half]) {
    const least = Math.min(...rows.map(x => x[2].n))
    ok(least > go[0][2].n / 2, '路上边框没了', { least, still: go[0][2].n })
  }
  eq((await v.left()).copies, 0, '留有替身')
}, 40000])

T.set('固定宽度的文字在转场中换掉，落地还是原节点', [async open => {
  const v = await open('/?price', { size: [1100, 750] })
  await v.rest()
  await v.p.waitForFunction(() => [...lab.stage.pages.values()].some(P => P.laid && P.url.pathname === '/view'))
  await v.run(() => { lab.price = lab.stage.at.body.querySelector('.price'); lab.stage.slow(8) })
  const ink = async () => {
    const [[m]] = await read(v, [await v.p.screenshot({ encoding: 'base64' })])
    return m
  }
  const first = await ink()
  await v.p.mouse.click(200, 520)
  await v.p.waitForFunction(() => document.querySelector('[data-k-win] [data-k-twin] .price'))
  await v.run(() => lab.price.update('WWW'))
  await v.p.waitForFunction(() => lab.price.textContent === 'WWW')
  await sleep(180)
  const mid = await ink()
  ok(await v.run(() => lab.stage.doors.busy), '已经落地，没测到途中')
  ok(first.n && first.r - first.l < 24 && mid.l > first.l && mid.r - mid.l > 100, '路上还显示旧字', { first, mid })
  await v.run(() => lab.stage.slow(1))
  await v.rest()
  ok(await v.run(() => lab.stage.at.body.querySelector('[data-k-spot] [data-k-box] .price') === lab.price), '换了节点')
  await v.back()
  await v.rest()
  eq((await v.left()).copies, 0, '返回以后还留有拷贝')
}, 20000])
