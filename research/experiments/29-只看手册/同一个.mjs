// 只查甲：点开前后是不是同一个节点、组件拆过没有。用法：HEADED=1 node 同一个.mjs <应用目录>，应用要先 npm run build
// 在首页那张卡片里的每个节点上做记号，点开、停稳，看整页里露着的那一份带不带记号；返回再看一遍。拆过重建的，节点是新的，记号就没了
import { spawn } from 'node:child_process'
import { lab, sleep } from '../../../benchmarks/src/lab.mjs'
const [, , dir] = process.argv, PORT = 5600 + process.pid % 200, URL0 = `http://localhost:${PORT}`, server = spawn('node', ['server/index.mjs', '--dist'], { cwd: dir, env: { ...process.env, PORT }, stdio: ['ignore', 'ignore', 'inherit'] }); process.on('exit', () => server.kill())
for (let i = 0; i < 60; i++) { try { await fetch(URL0); break } catch { await sleep(100) } }
const L = await lab({ size: [1200, 860] }); let bad = 0; const say = (ok, what) => { if (!ok) bad++; console.log(`${ok ? '✓' : '✗'} ${what}`) }
// 露着的那一个：没藏、没淡掉、不在 inert 里
const FIND = `window.find = (id, box) => [...document.querySelectorAll((box ? '[data-testid="' + box + '"] ' : '') + '[data-testid="' + id + '"]')].filter(n => !n.closest('[inert]') && n.checkVisibility({ opacityProperty: true, visibilityProperty: true })).at(-1)`
// 从哪一页、哪张卡片、里面盯哪一样、去哪一页
const WAYS = [['/', 'track-a', 'cover-a', 'track-a-page'], ['/', 'goods-lamp', 'photo-lamp', 'goods-lamp-page'], ['/', 'post', 'headline', 'post-page'], ['/', 'person', 'avatar', 'person-page'], ['/', 'rtl', 'mark', 'rtl-page'], ['/tracks/a', 'next-b', 'cover-b', 'track-b-page']]
try {
  for (const [at, card, id, to] of WAYS) {
    const p = await L.browser.newPage(); await p.goto(URL0 + at); await sleep(1200); await p.evaluate(FIND)
    const n = await p.evaluate((card, id) => { const c = find(card), n = find(id, card); if (!c || !n) return 0; c.scrollIntoView({ block: 'center' }); let i = 0; for (const m of [n, ...n.querySelectorAll('*')]) { m.__mark = ++i } window.kept = [n, ...n.querySelectorAll('*')]; return i }, card, id); if (!n) { say(false, `${card}：找不到 ${id}`); await p.close(); continue }
    await sleep(200); const box = await p.evaluate((id, card) => { const r = find(id, card).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] }, id, card); await p.mouse.click(...box); await sleep(2600)
    const see = where => p.evaluate((id, where) => { const n = find(id, where); return [n?.__mark === 1, window.kept.every(m => m.isConnected), !!n] }, id, where), open = await see(to); say(open[0] && open[1], `${at} 的 ${card} 点开：整页里的 ${id} ${open[0] ? '还是原来那个节点' : open[2] ? '是另一个节点' : '没找到'}`)
    await p.evaluate(() => history.back()); await sleep(2200); const home = await see(card); say(home[0] && home[1], `返回：卡片里的 ${id} ${home[0] ? '还是原来那个节点' : '是另一个节点'}`); await p.close()
  }
} finally { await L.close(); server.kill() }
console.log(bad ? `有 ${bad} 处换过节点` : '都是同一个节点'); process.exit(bad ? 1 : 0)
