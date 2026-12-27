// 30 卡片展开成整页：四首歌的卡片，点开是整页，整页里还有卡片
// 用法：node 30-door.mjs <node_modules> 对不对 [只跑名字里有这几个字的]     40 条行为检查（30-door/check.mjs），约两分钟
//       node 30-door.mjs <node_modules> 乱走 [几个种子，默认 20] [从几号起]   随机检查（30-door/walk.mjs）
//       node 30-door.mjs <node_modules> 量 [场面里的几个字，默认全部] [放慢几倍] 逐帧量，换掉 datasets/30-door.json 里同一台机器、同一场面的行
//       node 30-door.mjs <node_modules> 看 [端口，默认 4190]                 自己打开来点
// <node_modules> 里要有 react、react-dom、esbuild。有的机器无头时画不满 60 帧，要带 HEADED=1
// 过关线写在开跑以前，每一遍都要过：
//   一、每一帧，窗和图的四条边，和按引擎的账算出来的差 ≤ 2 像素；没有一帧找不到它
//   二、停稳后离位子 ≤ 1 像素；从头到尾是同一个节点，React 不卸载它（对不对）
//   三、整页晚 300 毫秒才搭好的，点下去 50 毫秒以内窗就在变大
import fs from 'node:fs'; import http from 'node:http'; import os from 'node:os'; import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url)), [, , NM, what = '对不对', only, more] = process.argv
// 封面：两个渐变一个圆，大小 900 × 900。量的时候换成纯色
const cover = id => { const [a, b] = { a: ['#0f4c81', '#f6b352'], b: ['#2f6f5e', '#f4e8c1'], c: ['#6b3fa0', '#ffb3c6'], d: ['#c8553d', '#ffe0b5'] }[id] ?? ['#888', '#ccc']; return `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="900"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="900" height="900" fill="url(#g)"/><circle cx="560" cy="380" r="210" fill="${b}" opacity=".8"/></svg>` }
// 一次只留一样，黑白两色，好在录像里认边：win 窗是白的、别处全黑；a、b 那一首的图是黑的、别处全白
const BASE = '::-webkit-scrollbar{display:none}main{max-width:none!important}.song *:not(.cover),.words,h1,h3,.back,.notice{color:transparent!important;border-color:transparent!important;background:none!important;-webkit-text-fill-color:transparent!important}.card{border-color:#fff!important;box-shadow:none!important}.disc{opacity:0!important}'
const CLEAR = 'body{background:#fff!important}.card,[data-k-sheet]{background:transparent!important}', PAINT = {
  win: BASE + 'body{background:#000!important}.page{background:#fff!important;min-height:100%}.home .card:not([data-k-door=a]){opacity:0!important}',
  a: BASE + CLEAR + '.page .grid [data-k-door=a] .cover{opacity:0!important}', b: BASE + CLEAR + '.home [data-k-door=b] .cover{opacity:0!important}' }

export async function serve(NM, { dev = false, port = 0 } = {}) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), '30-')), { build } = await import(pathToFileURL(path.join(path.resolve(NM), 'esbuild/lib/main.js'))), links = [[path.join(here, '..'), path.join(tmp, 'research')], [process.env.SRC ?? path.join(here, '../../src'), path.join(tmp, 'src')], [path.resolve(NM), path.join(tmp, 'node_modules')]]; for (const [to, at] of links) fs.symlinkSync(to, at, 'junction')
  await build({ entryPoints: [path.join(tmp, 'research/experiments/30-door/app.jsx')], absWorkingDir: tmp, preserveSymlinks: true, bundle: true, minify: !dev, format: 'esm', jsx: 'automatic', define: { 'process.env.NODE_ENV': dev ? '"development"' : '"production"' }, outfile: path.join(tmp, 'app.js') })
  const js = fs.readFileSync(path.join(tmp, 'app.js')), css = fs.readFileSync(path.join(here, '30-door/style.css')); fs.rmSync(tmp, { recursive: true, force: true })
  const srv = http.createServer((q, s) => {
    const p = new URL(q.url, 'http://x').pathname, m = p.match(/^\/covers\/(\w)\.svg$/), solid = srv.solid
    if (p === '/app.js') { s.setHeader('content-type', 'text/javascript'); return s.end(js) }
    if (m) { s.setHeader('content-type', 'image/svg+xml'); return s.end(solid ? `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="900"><rect width="900" height="900" fill="${m[1] === solid ? '#000' : solid === 'win' ? '#fff' : 'none'}"/></svg>` : cover(m[1])) }
    s.setHeader('content-type', 'text/html'); s.end(`<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><style>${css}${solid ? PAINT[solid] : ''}</style><div id="root"></div><script type="module" src="/app.js"></script>`)
  })
  await new Promise((ok, no) => srv.once('error', no).listen(port, '127.0.0.1', ok)); srv.url = `http://127.0.0.1:${srv.address().port}`; return srv
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { [{ 对不对: 'check', 乱走: 'walk', 量: 'measure' }[what] ?? 'look']: run } = what === '看' ? { look: () => new Promise(() => {}) } : await import({ 对不对: './30-door/check.mjs', 乱走: './30-door/walk.mjs', 量: './30-door/measure.mjs' }[what])
  const srv = await serve(NM, { dev: what === '对不对', port: what === '看' ? +(only ?? 4190) : 0 }); if (what === '看') console.log('打开 ' + srv.url); let bad = 1; try { bad = await run(srv, only, more) } catch (e) { console.error(e) } finally { srv.close(); process.exit(bad ? 1 : 0) }
}
