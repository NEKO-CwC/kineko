// 照手册从第一行装起：新建一个 Vite + React + TypeScript 项目，装上 npm pack 打的包，把“快速开始”一个字不改放进去，构建，再像人一样走一遍。开发服务器带着严格模式走一遍，正式构建的再走一遍
// 用法：HEADED=1 node test/fresh.mjs <目录> [包.tgz]。目录里没有项目就新建，要联网；有就接着用，包重装，例子重放
import { spawn, spawnSync } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url'
import { lab, sleep } from '../benchmarks/src/lab.mjs'
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), dir = path.resolve(process.argv[2]), given = process.argv[3], tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kineko-fresh-')); process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }))
const sh = (cmd, args, cwd = dir) => { const r = spawnSync(cmd, args, { cwd, encoding: 'utf8' }); if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} 退出码 ${r.status}\n${r.stdout}\n${r.stderr}`); return r.stdout }, put = (f, s) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), s) }

// ---- 装 ----
if (!fs.existsSync(path.join(dir, 'package.json'))) { fs.mkdirSync(path.dirname(dir), { recursive: true }); sh('npm', ['create', 'vite@latest', path.basename(dir), '--', '--template', 'react-ts', '--no-interactive'], path.dirname(dir)); sh('npm', ['install', '--no-audit', '--no-fund']) }
const pack = given ? path.resolve(given) : path.join(tmp, JSON.parse(sh('npm', ['pack', '--json', '--pack-destination', tmp], root))[0].filename)
sh('npm', ['install', '--no-audit', '--no-fund', pack, 'tailwindcss', '@tailwindcss/vite'])
put('vite.config.ts', `import tailwindcss from '@tailwindcss/vite'\nimport react from '@vitejs/plugin-react'\nimport { defineConfig } from 'vite'\n\nexport default defineConfig({ plugins: [react(), tailwindcss()] })\n`); put('src/index.css', '@import "tailwindcss";\n')
const doc = fs.readFileSync(path.join(dir, 'node_modules/kineko/docs/使用文档.md'), 'utf8'), start = doc.match(/^## 快速开始$[\s\S]*?^```tsx\n([\s\S]*?)^```$/m)[1]; put('src/App.tsx', start) // 照包里带的那一本
if (!/StrictMode/.test(fs.readFileSync(path.join(dir, 'src/main.tsx'), 'utf8'))) throw new Error('模板里没有严格模式了，自己加上再考')
const L = await lab({ alone: false }), bad = [], ok = (good, what, x) => { if (!good) { bad.push(what); console.log('  ✗ ' + what, x === undefined ? '' : JSON.stringify(x)) } return good }
{ const p = await L.browser.newPage(); await p.setViewport({ width: 960, height: 720 }); for (const [n, a, b] of [['noodles', '#d9a441', '#7a3b12'], ['tofu', '#e9dcc3', '#4d6b3a']]) { await p.setContent(`<body style="margin:0;height:100vh;background:radial-gradient(circle at 60% 40%,${a},${b})">`); put(`public/${n}.jpg`, await p.screenshot({ type: 'jpeg', quality: 80 })) } await p.close() }
console.log('装好了：' + sh('npm', ['ls', 'kineko', 'react', 'vite', 'typescript', 'tailwindcss', '--depth=0']).trim().split('\n').slice(1).map(l => l.replace(/^\S+ /, '').replace(/ .*/, '')).join('，')); console.log(sh('npm', ['run', 'build']).trim().split('\n').slice(-1)[0])

// ---- 走 ----
const FACE = name => { const n = [...document.querySelectorAll('h2')].filter(n => n.textContent === name && !n.closest('[inert]') && n.checkVisibility({ opacityProperty: true, visibilityProperty: true })).at(-1); if (!n) return null; const r = n.getBoundingClientRect(); return { box: [r.x, r.y, r.width, r.height].map(Math.round), size: getComputedStyle(n).fontSize, spot: !!n.closest('[data-spot]'), same: n === window.kept } }
const walk = async (what, url) => {
  const p = await L.browser.newPage(), said = [], face = n => p.evaluate(FACE, n), at = () => p.evaluate(() => location.pathname), text = s => p.evaluate(s => [...document.querySelectorAll('p')].some(n => n.textContent.includes(s) && !n.closest('[inert]') && n.checkVisibility({ opacityProperty: true, visibilityProperty: true })), s), back = async () => { await p.evaluate(() => history.back()); await sleep(1400) }
  p.on('pageerror', e => said.push(String(e))); p.on('console', m => { if (['error', 'warn', 'warning'].includes(m.type())) said.push(m.text()) }); const has = (c, s, x) => ok(c, `${what}：${s}`, x); await p.setViewport({ width: 1200, height: 860 })
  const keep = () => p.evaluate(() => { window.kept = [...document.querySelectorAll('h2')].find(n => n.textContent === '葱油拌面' && !n.closest('[inert]')) }), film = () => p.evaluate(() => { const l = window.reel = [], n = window.kept, go = () => { const r = n.getBoundingClientRect(); l.push([r.x, r.y].map(Math.round).join()); if (window.reel === l) requestAnimationFrame(go) }; go() }), cut = () => p.evaluate(() => { const l = window.reel; window.reel = null; return [...new Set(l)].length })
  const tap = async n => { const f = await face(n); if (has(f, '点不到 ' + n)) await p.mouse.click(f.box[0] + f.box[2] / 2, f.box[1] + f.box[3] / 2) }
  await p.goto(url); await sleep(900); await keep(); const home = await face('葱油拌面'); has(home?.size === '18px' && await face('家常豆腐'), '首页两张卡片', home)
  await film(); await tap('葱油拌面'); await sleep(1400); const seen = await cut(), page = await face('葱油拌面'); has(await at() === '/dishes/noodles' && page?.same && page.spot && page.size === '48px' && await text('小火把葱'), '点开：换了网址，坐进去的是同一个节点，换成大的样子', page); has(seen > 12, '点开是一路过去的', seen)
  await back(); const again = await face('葱油拌面'); has(await at() === '/' && again?.same && String(again.box) === String(home.box), '返回：收回原处', again)
  await tap('葱油拌面'); await sleep(120); await p.evaluate(() => history.back()); await sleep(60); await tap('家常豆腐'); await sleep(1500); has(await at() === '/dishes/tofu' && (await face('家常豆腐'))?.spot, '半路返回，马上点另一张：到的是后点的那张', await at())
  await p.reload(); await sleep(900); has(await at() === '/dishes/tofu' && await text('豆腐煎到'), '刷新：还是这一页'); await back(); has(await at() === '/' && await face('葱油拌面'), '刷新以后返回：回到首页', await at())
  await p.goto(url + '/dishes/noodles'); await sleep(900); has((await face('葱油拌面'))?.size === '48px' && await text('小火把葱'), '直接打开里面的网址')
  // 只用键盘
  await p.goto(url); await sleep(900); await p.keyboard.press('Tab'); const door = () => p.evaluate(() => document.activeElement?.getAttribute('href')); has(await door() === '/dishes/noodles', '按 Tab 走到第一张卡片', await door()); await p.keyboard.press('Enter'); await sleep(1400); has(await at() === '/dishes/noodles' && await p.evaluate(() => !document.activeElement.closest('[inert]') && document.activeElement !== document.body), '回车打开，焦点在新页里'); await back(); has(await door() === '/dishes/noodles', '返回以后，焦点回到那张卡片', await door()); await p.keyboard.press('Tab'); await p.keyboard.press('Enter'); await sleep(1400); has(await at() === '/dishes/tofu', '接着按 Tab，回车打开下一张', await at())
  // 系统开着“减少动态效果”
  await p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); await p.goto(url); await sleep(900); await keep(); await film(); await tap('葱油拌面'); await sleep(900); const still = await cut(), flat = await face('葱油拌面'); has(await at() === '/dishes/noodles' && flat?.size === '48px' && String(flat.box) === String(page.box), '减少动态效果：点开直接到位', flat); has(still <= 2, '减少动态效果：不一路过去', still); await back(); has(String((await face('葱油拌面'))?.box) === String(home.box), '减少动态效果：返回也在原处')
  has(!said.length, '控制台没有话说', said.slice(0, 3)); await p.close(); console.log(`${what}，走完了`)
}
const PORT = 5600 + process.pid % 200, up = async (args, port, f) => { const s = spawn('npx', ['vite', ...args, '--port', port, '--strictPort', '--host', '127.0.0.1'], { cwd: dir, stdio: 'ignore', detached: true }), url = `http://127.0.0.1:${port}`; try { for (let i = 0; i < 80; i++) { try { await fetch(url); break } catch { await sleep(100) } } await f(url) } finally { try { process.kill(-s.pid) } catch {} } }
try { await up([], PORT, url => walk('开发服务器，带严格模式', url)); await up(['preview'], PORT + 200, url => walk('正式构建', url)) } finally { await L.close() }
console.log(bad.length ? `没过 ${bad.length} 处` : '都过了'); process.exit(bad.length ? 1 : 0)
