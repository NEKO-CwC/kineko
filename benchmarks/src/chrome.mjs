// 起一个独立的 Chrome：有头（才有屏幕给的真实刷新信号）、临时配置，不碰使用者自己的浏览器数据
import puppeteer from 'puppeteer-core'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

export const CHROME = process.env.CHROME ?? {
  darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  win32: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  linux: '/usr/bin/google-chrome',
}[process.platform]

// 苹果芯片上，Intel 版的 Node 会把 Chrome 也带成 Intel 版，由系统一边翻译一边跑：每段代码头一回执行都慢几十倍，歇几秒又得重来。
// 2026-12-24 这样量了一整天才发现。所以这里点名要原生的，起来以后再核一遍，不是就不量。TRANSLATED=1 只用来做对照
const run = (cmd, ...a) => { try { return execFileSync(cmd, a, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim() } catch { return '' } }
const silicon = process.platform === 'darwin' && run('/usr/sbin/sysctl', '-n', 'hw.optional.arm64') === '1', want = !process.env.TRANSLATED
export const translated = pid => silicon && (parseInt(run('/bin/ps', '-o', 'flags=', '-p', String(pid)), 16) & 0x20000) !== 0

export async function launch({ headless = false, size = [1280, 800], at = [40, 60], args = [] } = {}) {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'perf-base-'))
  const own = [`--window-size=${size[0]},${size[1] + 87}`, `--window-position=${at[0]},${at[1]}`, ...args], base = { headless, userDataDir: profile, defaultViewport: null, pipe: true, protocolTimeout: 120000 }
  const browser = await puppeteer.launch(silicon && want
    ? { ...base, executablePath: '/usr/bin/arch', ignoreDefaultArgs: true, args: ['-arm64', CHROME, ...(await puppeteer.defaultArgs({ ...base, args: own })).filter(a => a !== '--enable-automation')] }
    : { ...base, executablePath: CHROME, ignoreDefaultArgs: ['--enable-automation'], args: own })
  const close = async () => {
    await browser.close().catch(() => {})
    for (let i = 0; i < 20; i++) try { return fs.rmSync(profile, { recursive: true, force: true }) } catch { await sleep(200) }
  }
  const pid = browser.process()?.pid; if (want && translated(pid)) { await close(); throw new Error('Chrome 是翻译着跑的，量出来的数不能用') }
  if (!headless) await dodge(browser, size, at)
  return { browser, close, pid, arch: silicon ? (want ? 'arm64' : 'x86_64 翻译') : process.arch }
}

// 真窗口会弹在使用者的鼠标底下，停着不动的鼠标也算悬停：卡片变样，指着的链接被提前渲染，检查就误报（2026-12-27，实验 28 有两条这样报错）。
// 鼠标在窗口里，就把窗口推开，一部分推到屏幕外也照样满 60 帧。跑的时候动鼠标，还是会碰到
async function dodge(browser, [w, h], at) {
  const out = process.platform === 'darwin' && run('/usr/bin/osascript', '-l', 'JavaScript', '-e', 'ObjC.import("AppKit"); const p = $.NSEvent.mouseLocation, s = $.NSScreen.mainScreen.frame.size; [p.x, s.height - p.y, s.width].join()'); if (!out) return
  const [x, y, wide] = out.split(',').map(Number), c = await (await browser.pages())[0].createCDPSession(), { windowId, bounds: b } = await c.send('Browser.getWindowForTarget')
  if (x >= b.left - 20 && x <= b.left + w + 20 && y >= b.top - 20 && y <= b.top + h + 107) await c.send('Browser.setWindowBounds', { windowId, bounds: { left: Math.round(wide - x > x ? x + 40 : x - 40 - w), top: at[1] } })
  await c.detach()
}

export const sleep = ms => new Promise(r => setTimeout(r, ms))
