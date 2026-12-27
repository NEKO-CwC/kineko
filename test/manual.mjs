// 使用文档里的例子，是不是真的能用。代码块一个字不改地取出来，先过类型，再打成一个个小应用，逐句看说的对不对。
// 用法：HEADED=1 node test/manual.mjs <node_modules> [只跑名字里有这几个字的]。DOC 换一份文档；PROJECT、MODE 换到装好了包的 Vite 项目里跑，带严格模式（lab.mjs 的 project）
// <node_modules> 里要有 react、react-dom、esbuild、tailwindcss、typescript 和 @types/react、@types/react-dom
import { spawnSync } from 'node:child_process'; import fs from 'node:fs'; import http from 'node:http'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'
import { eq, ok, project, sleep, suite } from './lab.mjs'
import { MANNERS } from '../src/stage/stage.js'
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '..'), NM = path.resolve(process.argv[2]), only = process.argv[3], doc = fs.readFileSync(process.env.DOC ?? path.join(root, 'docs/使用文档.md'), 'utf8')

// ---- 取出来 ----
const blocks = []; let title = ''; for (const m of doc.matchAll(/^#+ (.+)$|^```(\w+)\n([\s\S]*?)^```$/gm)) if (m[1]) title = m[1]; else blocks.push({ title, lang: m[2], code: m[3], used: false })
const of = (t, n = 0, lang = 'tsx') => { const b = blocks.filter(b => b.title === t && b.lang === lang)[n]; if (!b) throw new Error(`文档里找不到“${t}”第 ${n + 1} 段 ${lang}`); b.used = true; return b.code }
const start = of('快速开始'), kit = start.replace(/^(type|const|function) /gm, 'export $1 ')
const KIT = `import { type Dish, dishes, DishFace } from "./kit"\n`, main = (name, App = 'App') => `import { createRoot } from "react-dom/client"\nimport { ${App === 'App' ? 'default as App' : App} } from "./${name}"\ncreateRoot(document.getElementById("root")!).render(<${App} />)\n`
const page = (name, body, more = '') => `function ${name}() { return <main className="p-10">${body}</main> }\n${more}`, back = '<a id="home" href="/">回</a>'

// 每个小应用：例子原样放在中间，前后补上它当作已经有的东西
const APPS = {
  快速开始: start,
  两种样子: `${KIT}import { Door, Spot, Stage } from "kineko"
const Face = ({ dish }: { dish: Dish }) => <div className="dish"><h2>{dish.name}</h2></div>
${page('Home', '<Door id="noodles" href="/dishes/noodles" className="w-60 border"><Face dish={dishes[0]} /></Door>')}
${page('Large', `<Spot of="noodles"><Face dish={dishes[0]} /></Spot>${back}`)}
const view = (url: URL) => url.pathname === "/" ? <Home /> : <Large />
export default function App() { return <Stage view={view} /> }`,
  大图: `import { Door, Spot, Stage } from "kineko"
${of('只在整页里才要的内容')}
const Face = () => <Photo small="/small.jpg" large="/large.jpg" />
${page('Home', '<Door id="a" href="/a" className="w-60 border"><Face /></Door>')}
${page('Large', `<Spot of="a" className="w-120"><Face /></Spot>${back}`)}
const view = (url: URL) => url.pathname === "/" ? <Home /> : <Large />
export default function App() { return <Stage view={view} /> }`,
  计时器: `${KIT}const view = (url: URL) => url.pathname === "/" ? <><Home /><a id="go" href="/dishes/tofu" className="fixed top-0 right-0">去</a></> : url.pathname === "/none" ? <main>没有它</main> : <><DishPage dish={dishes[1]} />${back}</>
${of('每一页都在的东西')}`,
  罐子: `import { Spot, Stage, Thing } from "kineko"
type Jar = { id: string; name: string; photo: string }
const jars: Jar[] = [{ id: "plum", name: "梅子", photo: "/plum.jpg" }, { id: "chili", name: "辣酱", photo: "/chili.jpg" }]
${of('飞到下一页的一样东西')}
const view = (url: URL) => url.pathname === "/" ? <main className="p-12"><Shelf /></main> : <><JarPage jar={jars.find(jar => url.pathname.endsWith(jar.id))!} />${back}</>
export default function App() { return <Stage view={view} /> }`,
  侧栏: `import { Door, Spot, Stage } from "kineko"
${page('Home', '<Door id="a" href="/a" className="h-40 w-60 border bg-white"><h2>一道菜</h2></Door>')}
${page('Large', '<Spot of="a"><h2>一道菜</h2></Spot>')}
const view = (url: URL) => url.pathname === "/" ? <Home /> : <Large />
${of('顶栏和侧栏')}${of('顶栏和侧栏', 1)}`,
  页签: `${KIT}import { Stage } from "kineko"
const Steps = ({ dish }: { dish: Dish }) => <div id="steps" className="h-60">{dish.steps}<input id="note" /></div>, Tips = ({ dish }: { dish: Dish }) => <div id="tips" className="h-20">{dish.name}的窍门</div>
${of('切换和开合')}
const view = () => <main className="p-10"><Method dish={dishes[0]} /><p id="below">下面的</p></main>
export default function App() { return <Stage view={view} /> }`,
  选中的线: `import { useState } from "react"
import { Stage } from "kineko"
${of('页里的内容换了地方')}
function Page() { const [tab, set] = useState("steps"); return <main className="p-10"><TabBar tab={tab} onPick={set} /></main> }
const view = () => <Page />
export default function App() { return <Stage view={view} /> }`,
  晚到: `${KIT}import { useEffect, useState } from "react"
import { Door, Spot, Stage } from "kineko"
function useDish(id: string) { const [dish, set] = useState<Dish>(); useEffect(() => { const t = setTimeout(() => set(dishes.find(dish => dish.id === id)), 400); return () => clearTimeout(t) }, [id]); return dish }
${page('Home', '{dishes.map(dish => <Door key={dish.id} id={dish.id} href={`/${dish.id}`} className="w-60 border"><DishFace dish={dish} /></Door>)}')}
${of('晚到的内容')}
const view = (url: URL) => url.pathname === "/" ? <Home /> : <DishPage id={url.pathname.slice(1)} />
export default function App() { return <Stage view={view} ahead={false} /> }`,
  共用: `${KIT}import { Stage } from "kineko"
const view = () => <main className="p-10"><WantButton dish={dishes[0]} /><section><WantButton dish={dishes[0]} /></section><WantButton dish={dishes[1]} /></main>
${of('几处共用的状态')}`,
  重活: `${KIT}import { Spot, Stage, Thing } from "kineko"
declare global { interface Window { saved?: [string, number, number] } }
const saveHistory = (dish: Dish) => { window.saved = [dish.id + location.pathname, performance.now(), document.getAnimations().filter(a => !(a instanceof CSSTransition)).length]; const t = performance.now(); while (performance.now() - t < 200); }
${of('写法的规矩')}
${page('Home', '<Spot of="pan" className="size-20" /><CookButton dish={dishes[0]} />')}
${page('Cook', `<Spot of="pan" className="mt-60 size-20" />${back}`)}
const view = (url: URL) => url.pathname === "/" ? <Home /> : <Cook />
export default function App() { return <Stage view={view}><Thing id="pan"><div id="pan" className="size-20 bg-black" /></Thing></Stage> }`,
  回到眼前: `${KIT}import { Door, Spot, Stage } from "kineko"
declare global { interface Window { asked: string[] } }
window.asked = []
const fetchStock = async (id: string) => ["没有", "一把", "两把", "三把", "四把"][window.asked.push(id)]
${of('写法的规矩', 1)}
const Card = ({ dish }: { dish: Dish }) => <Door id={dish.id} href={"/dishes/" + dish.id} className="w-60 border bg-white"><DishFace dish={dish} /></Door>
${page('Home', '{dishes.map(dish => <Card key={dish.id} dish={dish} />)}')}
const Large = ({ dish }: { dish: Dish }) => <main className="p-10"><Spot of={dish.id}><DishFace dish={dish} /></Spot><Stock dish={dish} />{dishes.filter(d => d !== dish).map(d => <Card key={d.id} dish={d} />)}</main>
const view = (url: URL) => { const dish = dishes.find(dish => url.pathname === "/dishes/" + dish.id); return dish ? <Large dish={dish} /> : <Home /> }
export default function App() { return <Stage view={view} /> }`,
  放慢: `import { Door, Spot, Stage } from "kineko"
${page('Home', '<Door id="a" href="/a" className="h-40 w-60 border bg-white"><h2>一道菜</h2></Door>')}
${page('Large', '<Spot of="a"><h2>一道菜</h2></Spot>')}
const view = (url: URL) => url.pathname === "/" ? <Home /> : <Large />
export default function App() { return (
${of('放慢和减少动态效果')}) }`,
  样子: `import { Door, Spot, Stage } from "kineko"
${page('Home', '<Door id="a" href="/a" className="h-40 w-60 border bg-white"><h2>一道菜</h2></Door>')}
${page('Large', '<Spot of="a"><h2>一道菜</h2></Spot>')}
const view = (url: URL) => url.pathname === "/" ? <Home /> : <Large />
export default function App() { return (
${of('换成自己的样子')}) }`,
  起伏: `import { Spot, Stage, Thing } from "kineko"
${of('跟着别的值动')}
const view = () => <main className="p-10"><Spot of="timer" className="size-40" /></main>
export default function App() { return <Stage view={view}><Pulse /><Thing id="timer"><div id="timer" className="size-40 bg-amber-300" /></Thing></Stage> }`,
}
const CSS = [of('两种样子', 0, 'css'), of('晚到的内容', 0, 'css')]

// ---- 过类型，打包 ----
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'kineko-manual-'))), put = (f, s) => fs.writeFileSync(path.join(tmp, f), s), { build } = await import(pathToFileURL(path.join(NM, 'esbuild/lib/main.js'))), names = Object.keys(APPS)
let srv, at; try {
  for (const [to, at] of [[path.join(root, 'src'), 'src'], [NM, 'node_modules']]) fs.symlinkSync(to, path.join(tmp, at), 'junction'); put('kit.tsx', kit); names.forEach((n, i) => { put(`a${i}.tsx`, APPS[n]); put(`main${i}.tsx`, main('a' + i)) })
  put('tsconfig.json', JSON.stringify({ compilerOptions: { strict: true, noEmit: true, target: 'es2024', module: 'esnext', moduleResolution: 'bundler', jsx: 'react-jsx', types: [], paths: { kineko: ['./src/index.d.ts'] } }, include: ['*.tsx'] }))
  const tsc = spawnSync(path.join(NM, '.bin/tsc'), ['-p', tmp], { encoding: 'utf8' }), says = (tsc.stdout + tsc.stderr).replace(/a(\d+)\.tsx/g, (_, i) => names[i]); console.log(tsc.status ? '✗ 类型不对\n' + says : `✓ ${names.length} 个小应用的类型都对`); let bad = tsc.status ? 1 : 0

  // 舞台露出来给检查用，别的原样
  const lab = from => `import { createElement as h } from 'react'\nimport { Stage as Core, useStage } from '${from}'\nexport * from '${from}'\nconst Grab = () => { window.lab = { stage: useStage() }; return null }\nexport function Stage({ children, ...rest }) { return h(Core, rest, h(Grab), children) }`, entry = i => `main${i}.tsx`, P = process.env.PROJECT && await project({ 'lab.js': lab('kineko'), 'extra.css': CSS.join('\n'), 'kit.tsx': kit, ...Object.fromEntries(names.flatMap((n, i) => [[`a${i}.tsx`, APPS[n].replaceAll('from "kineko"', 'from "./lab"')], [entry(i), `import { StrictMode } from "react"\nimport "../index.css"\nimport "./extra.css"\n` + main('a' + i).replace('<App />', '<StrictMode><App /></StrictMode>')]])) }, names.map((n, i) => entry(i))); at = P; let css = ''
  if (!P) {
  put('kineko.js', lab('./src/index.js'))
  await build({ entryPoints: names.map((n, i) => path.join(tmp, `main${i}.tsx`)), absWorkingDir: tmp, preserveSymlinks: true, bundle: true, format: 'esm', jsx: 'automatic', alias: { kineko: path.join(tmp, 'kineko.js') }, define: { 'process.env.NODE_ENV': '"development"' }, outdir: path.join(tmp, 'out'), logLevel: 'error' })
  const { compile } = await import(pathToFileURL(path.join(NM, 'tailwindcss/dist/lib.mjs'))), tw = await compile('@import "tailwindcss";', { base: tmp, loadStylesheet: async () => ({ path: 'index.css', base: tmp, content: fs.readFileSync(path.join(NM, 'tailwindcss/index.css'), 'utf8') }) }); css = tw.build([...new Set([kit, ...Object.values(APPS)].join('\n').split(/[\s"'`{}]+/))]) + CSS.join('\n')
  }
  srv = http.createServer(async (q, s) => {
    const u = new URL(q.url, 'http://x'), name = decodeURIComponent(q.headers.cookie?.match(/app=([^;]+)/)?.[1] ?? '0'); if (u.pathname === '/main.js') { s.setHeader('content-type', 'text/javascript'); return s.end(fs.readFileSync(path.join(tmp, `out/main${name}.js`))) }
    if (u.pathname.endsWith('.jpg')) { srv.asked.push(u.pathname); s.setHeader('content-type', 'image/svg+xml'); return s.end(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="teal"/></svg>`) } if (P?.give(q, s, u)) return
    s.setHeader('content-type', 'text/html'); s.end(`<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><style>${css}</style><div id="root"></div>${P ? await P.head(q.url, entry(name)) : '<script type="module" src="/main.js"></script>'}`)
  }); srv.asked = []; await new Promise(r => srv.listen(0, '127.0.0.1', r)); srv.url = `http://127.0.0.1:${srv.address().port}`

  // ---- 逐句看 ----
  const T = new Map(), test = (app, name, f, ms = 20000) => T.set(`${app}：${name}`, [open => f((at, o = {}) => open(at, { size: [1200, 800], ...o, before: p => p.setExtraHTTPHeaders({ cookie: `app=${names.indexOf(app)}` }) })), ms]), door = id => `[data-k-door=${id}]>[data-k-link]`, font = q => [q => getComputedStyle(document.querySelector(q)).fontSize, q]
  const same = v => v.run(() => document.querySelector('[data-k-spot] h2, [data-k-spot] .dish')?.mark ?? null)

  test('快速开始', '点开、返回、直接打开、不认识的网址', async open => {
    const v = await open('/'); eq(await v.run(() => [document.querySelectorAll('[data-door]').length, getComputedStyle(document.querySelector('h2')).fontSize]), [2, '18px'], '首页不对'); const from = await v.box('[data-k-door=noodles]'); await v.run(() => { document.querySelector('h2').mark = 1 })
    await v.film('[data-k-door=noodles] h2'); await v.tap(door('noodles')); await v.rest(); await v.cut(); eq(await v.run(() => { const h = document.querySelector('[data-k-spot] [data-k-box] h2, [data-k-spot] h2'); return [location.pathname, getComputedStyle(h).fontSize, lab.stage.at.body.innerText.includes('小火把葱炸到焦黄'), [...document.querySelectorAll('[data-k-spot] img')].map(n => n.getBoundingClientRect().width).find(Boolean)] }), ['/dishes/noodles', '48px', true, 320], '整页不对'); eq(await v.run(() => [...document.querySelectorAll('h2')].filter(h => h.mark && h.checkVisibility()).length), 1, '不是同一个组件')
    await v.back(); await sleep(60); const mid = await v.run(() => document.querySelectorAll('[data-k-win]').length); await v.rest(); const back = await v.box('[data-k-door=noodles]'); ok(mid === 1 && Math.abs(back.x - from.x) < 1 && Math.abs(back.w - from.w) < 1, '没收回原处', [mid, from, back]); eq(await v.run(() => [location.pathname, document.querySelector('[data-k-door=noodles] h2').mark]), ['/', 1], '回来的不是原来那个')
    const w = await open('/dishes/tofu'); eq(await w.run(() => [lab.stage.at.body.querySelector('h2').innerText, getComputedStyle(lab.stage.at.body.querySelector('h2')).fontSize]), ['家常豆腐', '48px'], '直接打开不对'); const x = await open('/nothing'); eq(await x.run(() => lab.stage.at.body.innerText.trim()), '找不到这道菜', '不认识的网址不对')
  })
  test('两种样子', '普通 CSS 照 data-spot 写，大的样子生效，收回去又变小', async open => {
    const v = await open('/'); eq(await v.run(...font('.dish h2')), '16px', '小的不对'); await v.tap(door('noodles')); await v.rest(); eq(await v.run(...font('[data-k-spot] .dish h2')), '48px', '大的没生效'); await v.back(); await v.rest(); eq(await v.run(...font('[data-k-door] .dish h2')), '16px', '收回去没变小')
  })
  test('大图', '点开以后才开始下载，收回原处以后拿掉', async open => {
    srv.asked.length = 0; const v = await open('/'), n = () => v.run(() => [...document.querySelectorAll('img[src="/large.jpg"]')].filter(i => i.checkVisibility()).length); await v.rest(); await sleep(900); eq([await n(), srv.asked.includes('/large.jpg')], [0, false], '没点就下载了'); await v.tap(door('a')); await v.rest(); eq([await n(), srv.asked.includes('/large.jpg')], [1, true], '点开以后没有'); await v.back(); await sleep(120); ok(await n() > 0, '还没到家就拿掉了'); await v.rest(); await sleep(100); eq(await n(), 0, '收回以后还在')
  })
  test('计时器', '各页位置大小不同，一直是同一个，没有它的页上淡掉，回来还是它', async open => {
    const clock = '[data-k-box] .rounded-3xl', v = await open('/'), a = await v.box(clock), mark = () => v.run(q => [document.querySelectorAll(q).length, document.querySelector(q).mark, document.querySelector(q).innerText], clock); ok(Math.abs(a.x - 32) < 1 && Math.abs(a.y - (800 - 32 - 160)) < 1 && Math.abs(a.w - 160) < 1, '首页的地方不对', a); await v.run(q => { document.querySelector(q).mark = 1 }, clock); await v.film(clock); await v.tap('#go'); await v.rest(); const f = await v.cut(), b = await v.box(clock); ok(Math.abs(b.w - 96) < 1 && b.x > 1000, '那一页的地方不对', b); ok(f.filter(x => x[1][0] > a.x + 20 && x[1][0] < b.x - 20).length > 4, '不是动过去的', f.length); eq(await mark(), [1, 1, '05:00'], '不是同一个')
    await v.go('/none'); await v.rest(); eq(await v.run(q => document.querySelector(q).checkVisibility({ visibilityProperty: true, opacityProperty: true }), clock), false, '没有位子的页上还看得见'); await v.go('/'); await v.rest(); eq(await mark(), [1, 1, '05:00'], '回来不是同一个')
  })
  test('罐子', '点它就飞过去，原处留着一样大的空，返回时回来；用回车点也一样；飞过去的身上没有链接', async open => {
    const v = await open('/'), plum = 'a[href="/jars/plum"]'; await v.rest(); const a = await v.box(plum), b0 = await v.box('a[href="/jars/chili"]'), seat = () => v.run(() => { const n = document.querySelector('[data-k-spot] [data-k-tray] img'); return [n?.mark, Math.round(n?.getBoundingClientRect().width), !!n?.closest('a')] }); await v.run(q => { document.querySelector(q + ' img').mark = 1 }, plum)
    const back = async () => { await v.tap('#home'); await v.rest(); const c = await v.box(plum + ' img'); ok(Math.abs(c.x - a.x) < 1 && Math.abs(c.w - a.w) < 1, '没回来', [a, c]) }
    await v.tap(plum); await sleep(60); ok(Math.abs((await v.box('a[href="/jars/chili"]')).x - b0.x) < 1, '原处没留空'); await v.rest(); eq(await seat(), [1, 384, false], '没飞到'); await back()
    await v.run(q => { document.querySelector(q).focus() }, plum); await v.film('[data-k-air] img'); await v.p.keyboard.press('Enter'); await v.rest(); const f = (await v.cut()).filter(x => x[1]); ok(f.length > 8, '按回车，它没有飞', f.length); eq(await seat(), [1, 384, false], '按回车，没飞到'); await back()
  })
  test('侧栏', '卡片长成整页占满的是 Stage，不盖住侧栏；useUrl 跟着换', async open => {
    const v = await open('/'); const cur = () => v.run(() => document.querySelector('nav a').getAttribute('aria-current')); eq(await cur(), 'page', '首页没标出来'); await v.film('[data-k-win] [data-k-pane=br]'); await v.tap(door('a')); await sleep(30); const hit = []; for (let i = 0; i < 6; i++) { hit.push(await v.run(() => !!document.elementFromPoint(110, 300)?.closest('nav'))); await sleep(50) } await v.rest(); ok(hit.every(Boolean), '盖住了侧栏', hit); eq(await cur(), null, '换了页还标着'); eq(Math.round((await v.box('[data-k-root]')).x), 220, 'Stage 的地方不对')
  })
  test('页签', '一个从左一个从右，别的内容滑开，写的字留着，切到一半能切回来', async open => {
    const v = await open('/'); await v.tap('#note'); await v.p.keyboard.type('少放盐'); const y = (await v.box('#below')).y, tips = '[aria-pressed]:nth-of-type(2)', steps = '[aria-pressed]:nth-of-type(1)'; await v.film('#tips', '#below'); await v.tap(tips); await v.rest(); const f = (await v.cut()).filter(x => x[1]?.[2]); ok(f[0][1][0] > f.at(-1)[1][0] + 4, '窍门不是从右边来', f.slice(0, 3).map(x => x[1])); const l = f.map(x => x[2][1]); ok(l.at(-1) < y - 100 && l.some(a => a < y - 20 && a > l.at(-1) + 20), '下面的不是滑过去', [y, l.at(-1), l.length])
    await v.tap(steps); await sleep(80); await v.tap(tips); await v.rest(); eq(await v.run(() => [document.querySelector('#tips').checkVisibility(), document.querySelector('#steps').checkVisibility(), document.querySelector('#note').value]), [true, false, '少放盐'], '切回来不对')
  })
  test('选中的线', '只用 CSS 换一格，自己滑过去', async open => {
    const v = await open('/'); await sleep(300); const a = await v.box('i'); await v.film('i'); await sleep(40); await v.tap('button:nth-of-type(2)'); await v.rest(); const f = await v.cut(), x = f.map(f => f[1][0]), d = (await v.box('i')).x - a.x; ok(d > 30, '没换过去', d); ok(x.filter(v => v > a.x + 2 && v < a.x + d - 2).length > 5, '一下子就过去了', x)
  })
  test('晚到', '数据晚 400 毫秒：卡片马上长大，位子到了内容再走过去，坐进去还是同一个', async open => {
    const v = await open('/'); await v.rest(); await v.run(() => { document.querySelector('[data-k-door=tofu] h2').mark = 1 }); await v.film('[data-k-win]>[data-k-pane=tl], [data-k-win] [data-k-pane=tl]'); await v.tap(door('tofu')); await sleep(120); eq(await v.run(() => [document.querySelectorAll('[data-k-win]').length, !!document.querySelector('[aria-busy=true]')]), [1, true], '没有马上长大，或者没在等'); await sleep(500); await v.rest(); await v.cut(); eq(await v.run(() => { const h = [...lab.stage.at.body.querySelectorAll('[data-k-spot] h2')].find(h => h.checkVisibility({ visibilityProperty: true })); return [h?.mark, getComputedStyle(h).fontSize, lab.stage.at.body.innerText.includes('豆腐煎到两面发黄')] }), [1, '48px', true], '坐进去的不对')
  })
  test('共用', '点一处，处处都变，别的菜不变', async open => { const v = await open('/'), read = () => v.run(() => [...document.querySelectorAll('button')].map(b => b.innerText)); eq(await read(), ['加进想做', '加进想做', '加进想做'], '本来就不对'); await v.tap('section button'); await sleep(60); eq(await read(), ['想做', '想做', '加进想做'], '没有一起变') })
  test('重活', '先动起来，重活后做', async open => {
    const v = await open('/', { quiet: true }); await v.rest(); await sleep(500); const t = await v.run(async () => { let frames = 0; const t0 = performance.now(); requestAnimationFrame(() => frames++); [...document.querySelectorAll('button')].find(b => b.innerText === '开始做').click(); const early = !!window.saved; while (!window.saved) await new Promise(r => setTimeout(r, 1)); return [early, window.saved, window.saved[1] - t0, frames] }); ok(!t[0] && t[1][2] > 0 && t[2] < 80 && t[3] === 1, '重活跑在前面了', t); eq(t[1][0], 'noodles/dishes/noodles/cook', '网址还没换'); ok(!v.said.some(s => s.includes('才跳转')), '照着写还报了', v.said)
  })
  test('回到眼前', '每次回到眼前都重新取一次，不多取；提前渲染的时候不取', async open => {
    const v = await open('/'), got = []; await v.rest(); await sleep(900); const see = async () => { await v.rest(); await sleep(60); got.push([await v.run(() => window.asked.length), await v.run(() => lab.stage.at.body.innerText.match(/家里还有：(\S*)/)?.[1] ?? '')]) }
    await see(); await v.tap(door('noodles')); await see(); await v.tap('main ' + door('tofu')); await see(); await v.back(); await see(); await v.back(); await see(); await v.tap(door('noodles')); await see(); const twice = process.env.PROJECT && process.env.MODE === 'dev' // 严格模式在开发时把 effect 多跑一遍，只看取没取
    eq(twice ? got.map(([n, s], i) => [n > (got[i - 1]?.[0] ?? 0), !!s]) : got, twice ? [[false, false], [true, true], [true, true], [true, true], [false, false], [true, true]] : [[0, ''], [1, '一把'], [2, '两把'], [3, '三把'], [3, ''], [4, '四把']], '取的次数不对')
  })
  test('放慢', '全都慢 3 倍', async open => { const v = await open('/'); const t0 = Date.now(); await v.tap(door('a')); await v.rest(9000); const t = Date.now() - t0; ok(t > 1500, '没慢下来', t); eq(await v.run(() => lab.stage.E.rate), 1 / 3, '倍数不对') })
  test('样子', '按下去不缩', async open => { const v = await open('/'), b = await v.box('[data-k-door=a]'); await v.p.mouse.move(b.x + 20, b.y + 20); await v.p.mouse.down(); await sleep(250); const c = await v.box('[data-k-door=a]'); await v.p.mouse.move(900, 700); await v.p.mouse.up(); ok(Math.abs(b.w - c.w) < .5, '缩了', [b, c]); eq(await v.run(() => lab.stage.manners.page), 24, 'page 没传进去') })
  test('起伏', '每 500 毫秒一起一伏，不重新渲染', async open => { const v = await open('/'); await v.film('#timer'); await sleep(1500); const w = (await v.cut()).map(x => x[1][2]); ok(Math.max(...w) > 161.5 && Math.min(...w) < 158.5 && Math.max(...w) < 164, '没有起伏', [Math.min(...w), Math.max(...w)]) })

  // ---- 表和代码对得上 ----
  const judge = (good, what, more) => { if (!good) bad++; if (!good || !only) console.log(`${good ? '✓' : '✗'} ${what}${good ? '' : ' ' + JSON.stringify(more)}`) }, api = doc.slice(doc.indexOf('\n## API')), table = n => api.split(`\n### ${n}\n`)[1]?.split('\n### ')[0] ?? ''
  const index = fs.readFileSync(path.join(root, 'src/index.js'), 'utf8'), given = [...index.matchAll(/export \{([^}]+)\}/g)].flatMap(m => m[1].split(',').map(s => s.trim())), dts = fs.readFileSync(path.join(root, 'src/index.d.ts'), 'utf8')
  judge(given.every(n => new RegExp('\\b' + n + '\\b').test(blocks.map(b => b.code).join('\n') + api)), '给出来的每一样，文档都讲到了', given.filter(n => !new RegExp('\\b' + n + '\\b').test(blocks.map(b => b.code).join('\n') + api))); judge(given.every(n => new RegExp(`export function ${n}\\b`).test(dts)), '给出来的每一样都有类型', given)
  for (const n of ['Stage', 'Door', 'Spot', 'Thing', 'Panel']) { const has = [...dts.match(new RegExp(`interface ${n}Props[^{]*\\{([\\s\\S]*?)\\n\\}`))[1].matchAll(/^ {2}'?([\w-]+)'?\??:/gm)].map(m => m[1]), told = [...table(n).matchAll(/^\| `([\w-]+)`/gm)].map(m => m[1]); eq(told.filter(k => !has.includes(k)), [], `${n} 的表里多写了`); judge(has.every(k => told.includes(k)), `${n} 的每个属性，表里都有`, has.filter(k => !told.includes(k))) }
  const manners = Object.fromEntries([...doc.matchAll(/^\| `(\w+)` \| `([\d.]+)` \|/gm)].map(m => [m[1], +m[2]]).filter(([k]) => k in MANNERS)); judge(JSON.stringify(Object.entries(manners).sort()) === JSON.stringify(Object.entries(MANNERS).sort()), 'manners 的默认值和代码一样', [manners, MANNERS])
  const left = blocks.filter(b => !b.used && b.lang !== 'bash'); judge(!left.length, '每一段代码都试过', left.map(b => b.title))

  bad += await suite(T, srv, only); process.exitCode = bad ? 1 : 0
} finally { srv?.close(); at?.close(); fs.rmSync(tmp, { recursive: true, force: true }) }
process.exit()
