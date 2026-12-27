// 检查用的架子：把小应用打成一份，起一个服务器，开浏览器，一条条跑
// 看的都是画面上的位置（getBoundingClientRect），不看引擎自己的账
import fs from 'node:fs'; import http from 'node:http'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'
import { lab, sleep } from '../benchmarks/src/lab.mjs'
export { sleep }
const here = path.dirname(fileURLToPath(import.meta.url))
export const ok = (c, m, x) => { if (!c) throw new Error(m + ' ' + JSON.stringify(x)) }, eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m, [a, b])

// 不用仓库里的源码，换到一个装好了包的 Vite 项目里跑，照手册第一步新建的那种：PROJECT=<目录>，MODE=dev 走它的开发服务器，不写就用它正式构建一份
// files 写进项目的 src/check/。还 { head(url, 入口) 放进网页的那几行，give(请求, 回应, 网址) 归它管的就回掉，close }
export async function project(files, entries) {
  const dir = fs.realpathSync(process.env.PROJECT), at = path.join(dir, 'src/check'), vite = await import(pathToFileURL(path.join(dir, 'node_modules/vite/dist/node/index.js'))); fs.rmSync(at, { recursive: true, force: true }); fs.mkdirSync(at, { recursive: true }); for (const n in files) fs.writeFileSync(path.join(at, n), files[n]); const gone = () => fs.rmSync(at, { recursive: true, force: true })
  if (process.env.MODE === 'dev') { const v = await vite.createServer({ root: dir, appType: 'custom', logLevel: 'error', server: { middlewareMode: true, hmr: false } }); return { head: (url, e) => v.transformIndexHtml(url, `<script type="module" src="/src/check/${e}"></script>`), give: (q, s, u) => /^\/(@|src\/|node_modules\/)/.test(u.pathname) && (v.middlewares(q, s, () => { s.statusCode = 404; s.end() }), true), close: () => { v.close(); gone() } } }
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'kineko-built-')); await vite.build({ root: dir, logLevel: 'error', build: { outDir: out, emptyOutDir: true, rollupOptions: { input: Object.fromEntries(entries.map(e => [e.replace(/\.\w+$/, ''), path.join(at, e)])), output: { entryFileNames: '[name].js' } } } }); const css = fs.existsSync(path.join(out, 'assets')) ? fs.readdirSync(path.join(out, 'assets')).filter(f => f.endsWith('.css')) : []
  return { head: (url, e) => css.map(f => `<link rel="stylesheet" href="/assets/${f}">`).join('') + `<script type="module" src="/${e.replace(/\.\w+$/, '')}.js"></script>`, give: (q, s, u) => { const f = path.join(out, u.pathname); if (!/\.(js|css)$/.test(f) || !fs.existsSync(f)) return false; s.setHeader('content-type', f.endsWith('.css') ? 'text/css' : 'text/javascript'); s.end(fs.readFileSync(f)); return true }, close: () => { fs.rmSync(out, { recursive: true, force: true }); gone() } }
}
// app：用哪个小应用，test/<名字>.jsx 配 test/<名字>.css。环境变量 SRC 换一份引擎来跑（mutants.mjs 用）
export async function serve(NM, { dev = true, port = 0, app = 'app' } = {}) {
  const css = fs.readFileSync(path.join(here, app + '.css')), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kineko-')), P = process.env.PROJECT && await project({ [app + '.jsx']: fs.readFileSync(path.join(here, app + '.jsx')) }, [app + '.jsx']); let js
  if (!P) {
    const { build } = await import(pathToFileURL(path.join(path.resolve(NM), 'esbuild/lib/main.js'))); for (const [to, at] of [[here, 'test'], [process.env.SRC ?? path.join(here, '../src'), 'src'], [path.resolve(NM), 'node_modules']]) fs.symlinkSync(to, path.join(tmp, at), 'junction')
    await build({ entryPoints: [path.join(tmp, `test/${app}.jsx`)], absWorkingDir: tmp, preserveSymlinks: true, bundle: true, minify: !dev, format: 'esm', jsx: 'automatic', alias: { kineko: path.join(tmp, 'src/index.js') }, define: { 'process.env.NODE_ENV': dev ? '"development"' : '"production"' }, outfile: path.join(tmp, 'app.js') }); js = fs.readFileSync(path.join(tmp, 'app.js'))
  } fs.rmSync(tmp, { recursive: true, force: true })
  // 图：/img/<颜色>-<宽>x<高>.svg?ms=<晚多少毫秒>
  const srv = http.createServer(async (q, s) => {
    const u = new URL(q.url, 'http://x'), m = u.pathname.match(/^\/img\/(\w+)-(\d+)x(\d+)\.svg$/); if (+u.searchParams.get('ms') && m) await sleep(+u.searchParams.get('ms'))
    if (js && u.pathname === '/app.js') { s.setHeader('content-type', 'text/javascript'); return s.end(js) } if (m) { s.setHeader('content-type', 'image/svg+xml'); return s.end(`<svg xmlns="http://www.w3.org/2000/svg" width="${m[2]}" height="${m[3]}"><rect width="100%" height="100%" fill="${m[1]}"/><circle cx="50%" cy="50%" r="20%" fill="#fff8"/></svg>`) }
    if (P?.give(q, s, u)) return; s.setHeader('content-type', 'text/html'); s.end(`<!doctype html><meta charset="utf-8"><title>试</title><link rel="icon" href="data:,"><style>${css}</style><div id="root"></div>${P ? await P.head(q.url, app + '.jsx') : '<script type="module" src="/app.js"></script>'}`)
  })
  await new Promise((yes, no) => srv.once('error', no).listen(port, '127.0.0.1', yes)); srv.url = `http://127.0.0.1:${srv.address().port}`; const shut = srv.close.bind(srv); srv.close = () => { shut(); P?.close() }; return srv
}

// 开一页，带上几样常用的手脚。quiet：这一条就是要看报错的，报了不算没过
export async function visit(L, url, at = '/', { size, quiet, before } = {}) {
  const p = await L.browser.newPage(), bad = [], said = [], run = (f, ...a) => p.evaluate(f, ...a); if (size) await p.setViewport({ width: size[0], height: size[1] }); await before?.(p)
  p.on('pageerror', e => bad.push(String(e.stack ?? e).slice(0, 400))); p.on('console', m => { if (['error', 'warn', 'warning'].includes(m.type())) { said.push(m.text().slice(0, 600)); if (!quiet) bad.push(m.text().slice(0, 400)) } })
  await p.goto(url + at); await p.waitForFunction('window.lab?.stage?.begun'); await sleep(200)
  await run(() => {
    const $ = q => typeof q === 'string' ? lab.stage.at.body?.querySelector(q) ?? document.querySelector(q) : q
    lab.box = q => { const r = $(q)?.getBoundingClientRect(); return r && { x: r.x, y: r.y, w: r.width, h: r.height } }
    lab.film = (...qs) => { const f = lab.reel = [], n = qs.map($), go = t => { f.push([t, ...n.map((n, i) => { n = n?.isConnected ? n : $(qs[i]); if (!n) return null; const r = n.getBoundingClientRect(); return [r.x, r.y, r.width, r.height, +getComputedStyle(n).opacity] })]); if (lab.reel === f) requestAnimationFrame(go) }; requestAnimationFrame(go) }
    lab.cut = () => { const f = lab.reel; lab.reel = null; return f }
    // 使用者的节点上不该留下什么：行内样式、我们的动画
    lab.left = () => ({ moving: lab.stage.flow.moving.size, anims: document.getAnimations().filter(a => !a.animationName && !a.transitionProperty).length, wins: document.querySelectorAll('[data-k-win]').length, copies: document.querySelectorAll('[data-k-ghost],[data-k-twin]').length })
  })
  const state = () => run(() => { const s = lab.stage; return { at: s.at.key, phase: s.at.phase, busy: [!!s.beat, !!s.R.raf, s.flow.moving.size, s.doors.busy], pages: [...s.pages.values()].map(P => P.key + ':' + P.phase), log: s.E.log.filter(l => l.broken || l.error).slice(-2) } })
  const still = async (ms = 6000) => { const t = Date.now(); await sleep(60); while (Date.now() - t < ms) { if (!(await run(() => lab.stage.beat || lab.stage.R.raf || lab.stage.doors.busy))) return true; await sleep(40) } return false }
  const rest = async ms => ok(await still(ms), '停不下来', await state())
  const tap = async (q, where = [.5, .5]) => { const at = await run((q, [x, y]) => { const n = lab.stage.at.body?.querySelector(q) ?? document.querySelector(q); if (!n) return null; const r = n.getBoundingClientRect(); return [r.x + r.width * x, r.y + r.height * y] }, q, where); ok(at, '找不到 ' + q, await state()); await p.mouse.click(...at) }
  return { p, bad, said, run, state, still, rest, tap, film: (...q) => run((...q) => lab.film(...q), ...q), cut: () => run(() => lab.cut()), go: (to, o) => run((to, o) => { navigation.navigate(to, o) }, to, o), back: () => run(() => { history.back() }), forward: () => run(() => { history.forward() }), box: q => run(q => lab.box(q), q), left: () => run(() => lab.left()) }
}
// 一段路上每一帧挪了多少（照 16.7 毫秒一帧折算，卡住漏掉的帧不算跳）；k 是片子里第几样
export const hops = (f, k = 1, axis = 1) => { const l = f.filter(x => x[k]); return l.slice(1).map((x, i) => (x[k][axis] - l[i][k][axis]) / Math.max(16, x[0] - l[i][0]) * 16.7) }
export const most = l => Math.max(0, ...l.map(Math.abs))

// 这一段里起的动画，有哪几条没交给合成线程：留在主线程上画的，晚一两帧，主线程一忙就停。数全的和没交出去的
// 看浏览器自己的记录。64：同一样东西上另有一条同属性的动画还没就绪；带 131072 的是两头一样、只为压住一个数的，不用交
export async function handed(v, act) {
  await v.p.tracing.start({ categories: ['-*', 'blink.animations'] }); await act(); const { traceEvents } = JSON.parse(Buffer.from(await v.p.tracing.stop()).toString()), by = new Map(), bad = []
  for (const e of traceEvents) if (e.name === 'Animation') { const id = e.id2?.local ?? e.id, d = e.args?.data ?? {}; if (d.nodeName) by.set(id, d.nodeName); if (d.compositeFailed & 64 && !(d.compositeFailed & 131072)) bad.push(by.get(id) ?? id) } return { all: by.size, bad }
}

export async function suite(tests, srv, only) {
  const t0 = Date.now(), queue = [...tests].filter(([n]) => !only || n.includes(only)).sort((a, b) => b[1][1] - a[1][1]), said = new Map(); let bad = 0
  await Promise.all(Array.from({ length: Math.min(+process.env.JOBS || 2, queue.length) }, async () => {
    const L = await lab({ alone: false }); try {
      for (let q; q = queue.shift();) {
        const [name, [f, ms]] = q, t = Date.now(), open = [], late = sleep(ms).then(() => { throw new Error('超时') }); late.catch(() => {})
        try { await Promise.race([f(async (at, o) => { const v = await visit(L, srv.url, at, o); open.push(v); return v }), late]); for (const v of open) ok(!v.bad.length, '页面报错', v.bad.slice(0, 2)); said.set(name, `✓ ${name} ${Date.now() - t}ms`) } catch (e) { bad++; said.set(name, `✗ ${name} ${String(e.message).slice(0, 1100)}`) }
        console.log(said.get(name)); for (const v of open) await v.p.close().catch(() => {})
      }
    } finally { await L.close() }
  })); console.log(`共 ${said.size}，没过 ${bad}，用 ${((Date.now() - t0) / 1000).toFixed(0)} 秒`); return bad
}
