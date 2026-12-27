// 把四方对比的每一格拆成一个单独的网页，放进 pages/，左下角带性能悬浮窗。
//   node research/experiments/26-four-way/build.mjs <node_modules>     里面要有 react、react-dom、motion、esbuild
//   node benchmarks/src/live.mjs research/experiments/26-four-way/pages  发出来，打开 http://127.0.0.1:4180/
// 场景的代码和实验 26 是同一份 app.jsx，这里只在外面加一条标题栏。构建不压缩名字，悬浮窗才说得出是哪个函数、哪个组件
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'
const here = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(here, 'pages'), NM = path.resolve(process.argv[2] ?? ''), { build } = await import(pathToFileURL(path.join(NM, 'esbuild/lib/main.js')))
const version = JSON.parse(fs.readFileSync(path.join(NM, 'motion/package.json'))).version, NAME = { native: '原生', react: 'React', motion: 'Motion ' + version.split('.')[0], ours: '我们', 'react-tr-own': 'React 细心写', 'ours-tr': '我们，先动后搭', 'react-lean': 'React，状态收小', 'ours-loop': '我们，自己逐帧画' }
const FOUR = ['native', 'react', 'motion', 'ours'], SCENES = [
  { id: 'fly', name: '边飞边搭', n: 3000, unit: '张卡片', who: [...FOUR, 'react-tr-own', 'ours-tr'], reset: true, do: '点「选歌」：圆盘飞到右下角，同时搭 3000 张卡片' },
  { id: 'turn', name: '连着掉头', n: 1000, unit: '个方块', who: [...FOUR, 'ours-loop'], do: '点「开始」：1000 个一起飞，每 120 毫秒全体掉头，共 8 次' },
  { id: 'enter', name: '一起出场', n: 1000, unit: '张卡片', who: FOUR, reset: true, do: '点「开始」：1000 张同时淡入、上移' },
  { id: 'move', name: '换页', n: 300, unit: '个组件', who: FOUR, do: '点「换页」：300 个带输入框的组件从一页搬到另一页' },
  { id: 'hot', name: '冷热', n: 5000, unit: '张不动的', who: ['native', 'react', 'react-lean', 'motion', 'ours'], do: '不用点：50 个每帧都在变，旁边 5000 张不动' },
]
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), '26-')), links = [[path.join(here, '../..'), path.join(tmp, 'research')], [path.join(here, '../../../src'), path.join(tmp, 'src')], [NM, path.join(tmp, 'node_modules')]]; for (const [to, at] of links) fs.symlinkSync(to, at) // 理由见 26-four-way.mjs
await build({ entryPoints: [path.join(tmp, 'research/experiments/26-four-way/app.jsx')], absWorkingDir: tmp, preserveSymlinks: true, bundle: true, minifySyntax: true, minifyWhitespace: true, format: 'esm', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, outfile: path.join(OUT, 'app.js'), logLevel: 'error' }).finally(() => { for (const [, at] of links) fs.unlinkSync(at); fs.rmdirSync(tmp) })
fs.copyFileSync(path.join(here, 'style.css'), path.join(OUT, 'app.css'))

fs.writeFileSync(path.join(OUT, 'bar.css'), `#home { left: 440px } #home button:not(#go) { display: none } body.done #go { pointer-events: none; opacity: .4 }
#bar { position: fixed; right: 12px; bottom: 12px; z-index: 99; display: flex; align-items: center; gap: 8px; height: 36px; padding: 0 6px 0 14px; border-radius: 18px; background: #fff; box-shadow: 0 0 0 1px #0002, 0 4px 16px #0002; white-space: nowrap }
#bar input { width: 72px; font: inherit; text-align: right; border: 1px solid #ccc; border-radius: 6px; padding: 1px 4px } #bar button { height: 28px; padding: 0 12px; border: 0; border-radius: 14px; background: #222; color: #fff; cursor: pointer } #bar b { font-weight: 600 } #bar :last-child:not(button) { margin-right: 8px }
`)
const head = title => `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<link rel="icon" href="data:,">
<script src="/hud.js"></script>
`
const bar = (title, n, unit, reset) => `<form id="bar"><b>${title}</b><input name="n" type="number" min="0" value="${n}" aria-label="个数，改了按回车"><span>${unit}</span>${reset ? '<button type="button" id="again">重来</button>' : ''}</form>`
for (const s of SCENES) for (const who of s.who) fs.writeFileSync(path.join(OUT, `${s.id}-${who}.html`), `${head(`${s.name} · ${NAME[who]}`)}<link rel="stylesheet" href="app.css">
<link rel="stylesheet" href="bar.css">
</head>
<body>
<div id="root"></div>
${bar(`${s.name} · ${NAME[who]}`, s.n, s.unit, s.reset)}
<script type="module">
import './app.js'
const n = new URLSearchParams(location.search).get('n') ?? ${s.n}, $ = q => document.querySelector(q); $('#bar input').value = n
window.start('${s.id}', '${who}', +n)
${s.reset ? `$('#again').onclick = () => { document.body.classList.remove('done'); window.api.reset() }
addEventListener('click', e => { if (e.target.id === 'go') document.body.classList.add('done') })
` : ''}${who.startsWith('ours') ? `// 引擎眼下在干什么，交给悬浮窗一起显示
window.__hudExtra = () => { const k = window.api.kernel; if (!k) return; let comp = 0, loop = 0; for (const g of k.R.groups.values()) if (g.path === 'loop' ? !g.done : [...g.slots].some(s => s.anim)) g.path === 'loop' ? loop++ : comp++; const t = performance.now() - 2000, sent = k.E.log.filter(x => x.t > t && x.to && x.from !== x.to).length; const n = x => x.toLocaleString(); return [['我们的引擎', \`管 \${n(k.E.elements.size)} 个，浏览器放 \${n(comp)}，自己画 \${n(loop)}\`], ['两秒内交接', \`\${n(sent)} 次\`]] }
` : ''}</script>
</body>
</html>
`)

// 压显卡：一层层全屏毛玻璃一直在动，主线程没事干，忙的全是显卡
fs.writeFileSync(path.join(OUT, 'gpu.html'), `${head('压显卡 · 全屏毛玻璃')}<link rel="stylesheet" href="bar.css">
<style>html{height:100%}body{margin:0;overflow:hidden;font:14px/1.4 system-ui,sans-serif;background:conic-gradient(red,gold,lime,cyan,blue,magenta,red)}i,u{position:absolute;inset:0;will-change:transform}i{inset:auto;top:80px;width:300px;height:300px;background:#fff}u{backdrop-filter:blur(60px) saturate(1.4);background:#fff1}</style>
</head>
<body>
<i></i><div id="box"></div>
${bar('压显卡', 6, '层全屏毛玻璃')}
<script>
const n = +(new URLSearchParams(location.search).get('n') ?? 6), box = document.querySelector('#box'); document.querySelector('#bar input').value = n
document.querySelector('i').animate([{ transform: 'none' }, { transform: 'translateX(900px)' }], { duration: 900, iterations: 1e9, direction: 'alternate' })
for (let k = 0; k < n; k++) box.append(document.createElement('u')); [...box.children].forEach((e, k) => e.animate([{ transform: 'none' }, { transform: \`translate(\${k % 7 + 3}px, \${k % 5 + 3}px)\` }], { duration: 500 + k * 13, iterations: 1e9, direction: 'alternate' }))
</script>
</body>
</html>
`)

const list = [...SCENES.map(s => [s.name, s.do, s.who.map(w => [`${s.id}-${w}.html`, NAME[w]])]), ['压显卡', '不用点：主线程闲着，忙的全是显卡；层数在右下角改', [['gpu.html', '6 层'], ['gpu.html?n=0', '0 层'], ['gpu.html?n=12', '12 层'], ['gpu.html?n=24', '24 层']]]]
fs.writeFileSync(path.join(OUT, 'index.html'), `${head('极端场景')}<style>body{margin:48px auto 96px;max-width:760px;padding:0 24px;font:16px/1.7 "Segoe UI",-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;color:#222;background:#f6f5f3}h1{font-size:24px;line-height:1.4}h2{font-size:16px;margin:28px 0 0}p{margin:0;color:#666}a{color:#1757ac;margin-right:20px;white-space:nowrap}</style>
</head>
<body>
<h1>极端场景</h1>
${list.map(([name, what, l]) => `<h2>${name}</h2>\n<p>${what}</p>\n<div>${l.map(([f, t]) => `<a href="${f}">${t}</a>`).join('')}</div>`).join('\n')}
</body>
</html>
`)
console.log(fs.readdirSync(OUT).filter(f => f.endsWith('.html')).length, '个网页，在', path.relative(process.cwd(), OUT))
