// 和 docs/实测/浏览器.mjs 同样的用法，浏览器换成实验台起的：刷新稳定在 60 赫兹，一次只让一个实验在跑
import http from 'node:http'
import { lab, sleep } from '../../../benchmarks/src/lab.mjs'
export const cleanup = []
export async function open(routes) {
  for (const f of cleanup.splice(0)) await f() // 上一个先关掉、放锁，不然会等自己
  const L = await lab({ size: [1200, 900], dpr: 1 }), server = http.createServer(routes['*']), events = new Set(); await new Promise(r => server.listen(0, '127.0.0.1', r)); cleanup.push(async () => { await L.close(); server.close() })
  const page = async url => {
    const page = await L.browser.newPage(), s = await page.createCDPSession(); page.on('pageerror', e => console.log('页面报错', String(e.stack ?? e).slice(0, 600)))
    const cdp = async (m, q) => ({ result: await s.send(m, q) }); await page.goto(`http://127.0.0.1:${server.address().port}${url}`)
    const run = async expression => { const { result } = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description); return result.result.value }
    return { cdp, run, close: () => page.close() }
  }
  return { page, events }
}
export const tap = (p, x, y) => Promise.all(['mouseMoved', 'mousePressed', 'mouseReleased'].map(type => p.cdp('Input.dispatchMouseEvent', { type, x, y, ...(type === 'mouseMoved' ? {} : { button: 'left', clickCount: 1 }) })))
export { sleep }
