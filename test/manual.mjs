// 使用文档里的例子，是不是真的能用。代码块一个字不改地取出来（几段拼进一个文件的，各自写的 import 并成一行），先过类型，再打成一个个小应用，逐句看说的对不对。
// 用法：HEADED=1 node test/manual.mjs <node_modules> [只跑名字里有这几个字的]。DOC 换一份文档；PROJECT、MODE 换到装好了包的 Vite 项目里跑，带严格模式（lab.mjs 的 project）
// <node_modules> 里要有 react、react-dom、esbuild、tailwindcss、typescript 和 @types/react、@types/react-dom
import { spawnSync } from 'node:child_process'; import fs from 'node:fs'; import http from 'node:http'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'
import { eq, hops, most, ok, project, sleep, suite } from './lab.mjs'
import { MANNERS } from '../src/stage/stage.js'; import { along, beside, grow, pages, rise, way } from '../src/pages.js'
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '..'), NM = path.resolve(process.argv[2]), only = process.argv[3], doc = fs.readFileSync(process.env.DOC ?? path.join(root, 'docs/使用文档.md'), 'utf8')

// ---- 取出来 ----
const blocks = []; let title = ''; for (const m of doc.matchAll(/^#+ (.+)$|^```(\w+)\n([\s\S]*?)^```$/gm)) if (m[1]) title = m[1]; else blocks.push({ title, lang: m[2], code: m[3], used: false })
const of = (t, n = 0, lang = 'tsx') => { const b = blocks.filter(b => b.title === t && b.lang === lang)[n]; if (!b) throw new Error(`文档里找不到“${t}”第 ${n + 1} 段 ${lang}`); b.used = true; return b.code }
const start = of('快速开始'), kit = start.replace(/^(type|const|function) /gm, 'export $1 ')
const KIT = `import { type Dish, dishes, DishFace, find } from "./kit"\n`, main = (name, App = 'App') => `import { createRoot } from "react-dom/client"\nimport { ${App === 'App' ? 'default as App' : App} } from "./${name}"\ncreateRoot(document.getElementById("root")!).render(<${App} />)\n`
// 每段例子自己写着从哪引什么，几段拼在一起就重了：同一处引的并成一行，放在最前面。只有半截的（ways: {…}）头一行也写着，一样提上来
const IMPORT = /import (type )?\{([^}]+)\} from "(react|kineko)"\n+/g, brought = (s, from) => [...new Set([...s.matchAll(IMPORT)].filter(m => m[3] === from).flatMap(m => m[2].split(',').map(n => n.trim()).filter(Boolean).map(n => (m[1] ?? '') + n)))]
const join = s => ['react', 'kineko'].map(from => [from, brought(s, from)]).filter(([, l]) => l.length).map(([from, l]) => `import { ${l.join(', ')} } from "${from}"\n`).join('') + s.replace(IMPORT, '')
// 一页的组件；一张小来去表，首页加上几行。用 const 写的组件要排在表的前面
const page = (name, body, props = '') => `function ${name}(${props}) { return <main id="${name}" className="p-10">${body}</main> }\n`, back = '<Back>返回</Back>', HOME = 'home: { path: "/", why: "首页", page: Home, ways: { direct: { in: rise, back: null } } }'
const row = (name, path, page, ways, card, up = 'home') => `${name}: { path: "${path}", why: "${name}", page: ${page}, ${card ? `card: ${card}, ` : ''}ways: { ${ways ? ways + ', ' : ''}direct: { in: rise, back: "${up}" } } }`, table = (rows = [], more = '') => `const site = pages({ ${[HOME, ...rows].join(', ')} }${more && `, { ${more} }`})\n`
const APP = 'export default function App() { return <Stage pages={site} /> }', ONE = `import { Back, Door, grow, pages, rise, Spot, Stage } from "kineko"
${page('Home', '<Door href="/a" className="h-40 w-60 border bg-white" />')}${page('Large', back + '<Spot />')}${table([row('dish', '/a', 'Large', 'home: grow', '() => <h2>一道菜</h2>')])}`
// 手册里那张四页的表，和它用到的几页。首页里没有链接，写在 Stage 外面
const WHOLE = `${KIT}import { Stage, useUrl } from "kineko"
const Search = () => <main className="p-10"><Back>返回</Back><p id="sort">{useUrl().search}</p></main>, Missing = () => <main className="p-10"><Back>回首页</Back>没有这一页</main>
${of('一直在的东西')}${of('来去表')}
export default function App() { return <><nav className="fixed top-0 right-0 z-10 flex gap-4"><a id="home" href="/">首页</a><a id="search" href="/search?sort=name">找一道</a><a id="tofu" href="/dishes/tofu">豆腐</a><a id="noodles" href="/dishes/noodles">面</a><a id="prev" rel="prev" href="/dishes/tofu">上一道</a></nav><Stage pages={site} /></> }`

// 每个小应用：例子原样放在中间，前后补上它当作已经有的东西
const APPS = {
  快速开始: start,
  来去表: WHOLE,
  计时器: WHOLE,
  推进来: `import { Back, pages, rise, Stage, way } from "kineko"
${page('Home', '<a id="go" href="/note">盐</a>')}${page('Note', back)}
const site = pages({ ${HOME}, note: { path: "/note", why: "查一样调料", page: Note, ${of('五种关系')} } })
${APP}`,
  没写的路: `import { Back, pages, rise, Stage } from "kineko"
${page('Home', '<a id="go" href="/share">去</a>')}${page('Share', back)}${table([row('share', '/share', 'Share')])}${APP}`,
  直接打开: `import { Back, beside, pages, rise, Stage, way } from "kineko"
${page('Home', '首页')}${page('Side', back)}${page('Up', back)}
const site = pages({ ${HOME}, side: { path: "/side", why: "并排的", page: Side, ways: { direct: { in: beside, back: "home" } } }, up: { path: "/up", why: "自己写的", page: Up, ways: { direct: { in: way({ enter: { y: "50%" } }), back: "home" } } } })
${APP}`,
  返回: `import { beside, navigate, pages, rise, Stage } from "kineko"
${of('返回')}
${page('Home', '<TopLine /><a id="go" href="/dishes/1">一道菜</a>')}${page('Large', '<TopLine /><a id="next" href={`/dishes/${+id + 1}`}>下一道</a><a id="pay" href="/pay">买菜</a>', '{ id }: { id: string }')}${page('Pay', '<TopLine /><a id="done" href="/done">付了</a><button id="paid" onClick={() => navigate("/done", { replace: true })}>付了，不留</button>')}${page('Done', '<TopLine />')}
${table([row('dish', '/dishes/:id', 'Large', 'home: rise, dish: { in: beside, back: "home" }'), row('pay', '/pay', 'Pay', 'dish: rise'), row('done', '/done', 'Done', 'pay: { in: rise, back: "home" }')])}${APP}`,
  两种样子: `import { Back, Door, grow, pages, rise, Spot, Stage } from "kineko"
const Face = ({ id }: { id: string }) => <div className="dish"><h2>{id}</h2></div>
${page('Home', '<Door href="/dishes/noodles" className="w-60 border" />')}${page('Large', back + '<Spot /><a id="home" href="/">回</a>')}
${table([row('dish', '/dishes/:id', 'Large', 'home: grow', 'Face')])}${APP}`,
  名称: `import { Back, Door, grow, pages, rise, Spot, Stage } from "kineko"
${page('Home', ['<h3>葱油拌面</h3><p>十分钟</p>', '<p>{"字".repeat(100)}</p>', '<img src="/a.jpg" alt="" /><img src="/b.jpg" alt="一碗面" />', '<i className="block size-10 bg-black" />', '<p role="heading" aria-level={2}>照级别写的</p><p>十分钟</p>'].map((s, i) => `<Door href="/a" id="d${i}" className="w-60 border">${s}</Door>`).join('') + '<Door href="/a" className="w-60 border" aria-label="自己写的"><h3>标题</h3></Door>')}${page('Large', back + '<Spot />')}
${table([row('dish', '/a', 'Large', 'home: grow')])}${APP}`,
  隔着一层: `import { Door, grow, pages, rise, Stage } from "kineko"
${page('Home', '<Door href="/a" id="gap" className="grid w-60 gap-6 border"><h3>葱油拌面</h3><p>十分钟</p></Door><Door href="/a" id="space" className="w-60 space-y-6 border"><h3>葱油拌面</h3><p>十分钟</p></Door>')}${page('Large', '<p>整页</p>')}
${table([row('dish', '/a', 'Large', 'home: grow')])}${APP}`,
  大图: `import { Back, Door, grow, pages, rise, Spot, Stage } from "kineko"
${of('只在整页里才要的内容')}
const Face = () => <Photo small="/small.jpg" large="/large.jpg" />
${page('Home', '<Door href="/a" className="w-60 border" />')}${page('Large', back + '<Spot className="w-120" />')}
${table([row('dish', '/a', 'Large', 'home: grow', 'Face')])}${APP}`,
  罐子: `import { pages, rise, Stage } from "kineko"
type Jar = { id: string; name: string; photo: string }
const jars: Jar[] = [{ id: "plum", name: "梅子", photo: "/plum.jpg" }, { id: "chili", name: "辣酱", photo: "/chili.jpg" }]
${of('飞到下一页的一样东西')}
${page('Home', '<Shelf />')}
const site = pages({ shelf: { path: "/", why: "找一罐", page: Home, ways: { direct: { in: rise, back: null } } }, ${of('飞到下一页的一样东西', 1)} })
${APP}`,
  侧栏: `${ONE}${of('顶栏和侧栏')}${of('顶栏和侧栏', 1)}`,
  侧栏里的链接: `import { Back, beside, navigate, pages, rise, Stage } from "kineko"
${page('Home', '<a id="in" href="/a">往里</a><i id="pin" className="fixed top-0 left-0 size-4 bg-black" />')}${page('Dish', back + '<a id="in" href="/a/b">再往里</a>')}${page('Deep', back)}${page('About', back)}
${table([row('dish', '/a', 'Dish', 'home: rise'), row('deep', '/a/b', 'Deep', 'dish: rise', '', 'dish'), row('about', '/about', 'About', '"*": beside')])}
export default function App() { return <div className="grid h-dvh grid-cols-[220px_1fr]"><nav><a id="to-home" href="/">首页</a><a id="to-about" href="/about">关于</a><button id="say" onClick={() => navigate("/about")}>关于</button></nav><Stage pages={site} className="h-full" /></div> }`,
  外面: `import { Component, type ReactNode } from "react"
import { Back, Follow, pages, Panel, rise, Stage, useSettled, useStage } from "kineko"
class Catch extends Component<{ children: ReactNode }, { said: string }> { state = { said: "" }; static getDerivedStateFromError = (e: Error) => ({ said: e.message }); render() { return <i className="said">{this.state.said || this.props.children}</i> } }
const Settles = () => <b>{String(useSettled())}</b>, Uses = () => <b>{typeof useStage()}</b>, all = [<Back>返回</Back>, <Panel why="多看一眼" open>内容</Panel>, <Follow value={1} as={(v) => ({ x: v })} />, <Settles />, <Uses />]
${page('Home', '首页')}${table()}
export default function App() { return <><Stage pages={site} />{all.map((n, i) => <Catch key={i}>{n}</Catch>)}</> }`,
  对齐: `import { beside, pages, Stage, rise } from "kineko"
${page('Home', '<p className="mid mx-auto w-40 border">首页</p><a id="go" href="/long">长的一页</a>')}${page('Long', '<p className="mid mx-auto w-40 border">长的</p><div className="h-[200vh]" />')}
${table([row('long', '/long', 'Long', 'home: beside')])}
export default function App() { return <><style>{\`::-webkit-scrollbar { width: 15px }\n${of('顶栏和侧栏', 0, 'css')}\`}</style><div className="grid h-dvh grid-rows-[auto_minmax(0,1fr)]"><header className="topbar"><p id="mark" className="mx-auto w-40 border">菜谱</p></header><Stage pages={site} className="h-full" /></div></> }`,
  顶栏: `import { Back, pages, rise, Spot, Stage, useSettled } from "kineko"
function Bar() { const settled = useSettled(); return <header id="bar" className="flex h-14 w-dvw items-center gap-4 border-b"><Back>返回</Back><b>{settled ? "停稳了" : "路上"}</b></header> }
const Home = () => <main id="Home"><Spot of="bar" /><a id="go" href="/a">一道菜</a></main>, Dish = () => <main id="Dish"><Spot of="bar" /><p>做法</p></main>
${table([row('dish', '/a', 'Dish', 'home: rise')], 'things: { bar: { why: "哪一页都能退回去", thing: Bar, on: ["home", "dish"] } }')}${APP}`,
  页签: `${KIT}import { pages, rise, Stage } from "kineko"
const Steps = ({ dish }: { dish: Dish }) => <div id="steps" className="h-60">{dish.steps}<input id="note" /></div>, Tips = ({ dish }: { dish: Dish }) => <div id="tips" className="h-20">{dish.name}的窍门</div>
${of('切换和开合')}
${page('Home', '<Method dish={dishes[0]} /><p id="below">下面的</p>')}${table()}${APP}`,
  选中的线: `import { useState } from "react"
import { pages, rise, Stage } from "kineko"
${of('页里的内容换了地方')}
function Home() { const [tab, set] = useState("steps"); return <main className="p-10"><TabBar tab={tab} onPick={set} /></main> }
${table()}${APP}`,
  不归它管的: `import { useState } from "react"
import { pages, rise, Stage } from "kineko"
function Board(rest: { id: string; "data-still"?: boolean }) { const [on, set] = useState(false); return <div {...rest} className="grid w-80 grid-cols-2"><button onClick={() => set(!on)}>换</button><i className={"size-6 bg-black " + (on ? "col-start-2" : "col-start-1")} />{on && <b className="col-span-2">新来的</b>}</div> }
function Home() { const [n, set] = useState(0); return <main className="p-10"><button id="add" onClick={() => set(n + 1)}>加一行</button>{n > 0 && <p className="h-20">新的一行</p>}<Board id="own" data-still /><Board id="ours" /></main> }
${table()}${APP}`,
  晚到: `${KIT}import { useEffect, useState } from "react"
import { Back, Door, grow, pages, rise, Spot, Stage } from "kineko"
function useDish(id: string) { const [dish, set] = useState<Dish>(); useEffect(() => { const t = setTimeout(() => set(find(id)), 400); return () => clearTimeout(t) }, [id]); return dish }
${page('Home', '{dishes.map(dish => <Door key={dish.id} href={`/dishes/${dish.id}`} className="w-60 border" />)}')}
${of('晚到的内容')}
${table([row('dish', '/dishes/:id', 'DishPage', 'home: grow', 'DishFace')])}
export default function App() { return <Stage pages={site} ahead={false} /> }`,
  停稳: `import { Back, pages, rise, Stage } from "kineko"
${of('停稳以后再开始的')}
${page('Home', '<a id="go" href="/cook">看着做</a>')}${page('Cook', back + '<StepVideo src="/step.mp4" />')}${table([row('cook', '/cook', 'Cook', 'home: rise')])}${APP}`,
  共用: `${KIT}import { pages, rise, Stage } from "kineko"
${page('Home', '<WantButton dish={dishes[0]} /><section><WantButton dish={dishes[0]} /></section><WantButton dish={dishes[1]} />')}${table()}${of('几处共用的状态')}`,
  重活: `${KIT}import { Back, pages, rise, Spot, Stage } from "kineko"
declare global { interface Window { saved?: [string, number, number] } }
const saveHistory = (dish: Dish) => { window.saved = [dish.id + location.pathname, performance.now(), document.getAnimations().filter(a => !(a instanceof CSSTransition)).length]; const t = performance.now(); while (performance.now() - t < 200); }
const Pan = () => <div id="pan" className="size-20 bg-black" />
${of('写法的规矩')}
${page('Home', '<Spot of="pan" className="size-20" /><CookButton dish={dishes[0]} />')}${page('Cook', back + '<Spot of="pan" className="mt-60 size-20" />')}
${table([row('cook', '/dishes/:id/cook', 'Cook', 'home: rise')], 'things: { pan: { why: "手上一直用着它", thing: Pan, on: ["home", "cook"] } }')}${APP}`,
  回到眼前: `${KIT}import { Back, Door, grow, pages, rise, Spot, Stage } from "kineko"
declare global { interface Window { asked: string[] } }
window.asked = []
const fetchStock = async (id: string) => ["没有", "一把", "两把", "三把", "四把"][window.asked.push(id)]
${of('写法的规矩', 1)}
const Card = ({ id }: { id: string }) => <Door href={"/dishes/" + id} className="w-60 border bg-white" />
${page('Home', '{dishes.map(dish => <Card key={dish.id} id={dish.id} />)}')}${page('Large', back + '<Spot /><Stock dish={find(id)!} />{dishes.filter(dish => dish.id !== id).map(dish => <Card key={dish.id} id={dish.id} />)}', '{ id }: { id: string }')}
${table([row('dish', '/dishes/:id', 'Large', 'home: grow, dish: grow', 'DishFace')])}${APP}`,
  拦住离开: `import { Back, Door, grow, pages, rise, Spot, Stage } from "kineko"
${of('拦住离开')}
const Write = () => <><Door href="/a" className="w-60 border bg-white" /><a id="query" href="/edit?by=name">换个排法</a><a id="hash" href="#more">往下</a><Editor /></>
${page('Home', '<a id="go" href="/edit">写一道</a><a id="list" href="/list">都有哪些</a>')}${page('List', back + '<a id="home" href="/">首页</a>')}${page('Large', back + '<Spot /><a id="home" href="/">首页</a>')}
${table([row('edit', '/edit', 'Write', 'home: rise'), row('list', '/list', 'List', 'home: rise'), row('dish', '/a', 'Large', 'edit: grow', '() => <h2>一道菜</h2>', 'edit')])}${APP}`,
  放慢: `${ONE}export default function App() { return (
${of('放慢和减少动态效果')}) }`,
  单条路: `import { Back, beside, Door, grow, pages, rise, Stage } from "kineko"
${page('Home', '<Door href="/dishes/1" className="w-60 border">第一道</Door>')}${page('Large', back + '<h1>{id}</h1><a id="next" className="block size-40" href={`/dishes/${+id + 1}`}>第 {+id + 1} 道</a>', '{ id }: { id: string }')}
const site = pages({ ${HOME}, dish: { path: "/dishes/:id", why: "照着做", page: Large, ${of('调快慢和样子')} } })
${APP}`,
  规律: `import { Back, Door, grow, pages, rise, Spot, Stage } from "kineko"
${of('自己写规律')}
const Face = () => <h2>一道菜</h2>
${page('Home', '<a id="go" href="/note">盐</a><div className="flex gap-10"><Door href="/a" className="h-40 w-60 border bg-white" /><Door href="/b" className="h-40 w-60 border bg-white" /></div>')}${page('Large', back + '<Spot className="mt-60 ml-120" />')}${page('Note', back)}
${table([row('dish', '/a', 'Large', 'home: grow({ law: bounce })', 'Face'), row('plain', '/b', 'Large', 'home: grow', 'Face'), row('note', '/note', 'Note', 'home: rise({ law: bounce, page: 300 })')])}${APP}`,
  样子: `${ONE}export default function App() { return (
${of('调快慢和样子', 1)}) }`,
  整个站: `import { Back, pages, rise, Stage } from "kineko"
${page('Home', '<a id="a" href="/a">照整个站的</a><a id="b" href="/b">照自己的</a>')}${page('One', back)}${page('Two', back)}${table([row('one', '/a', 'One', 'home: rise'), row('two', '/b', 'Two', 'home: rise({ slow: 0.7 })')])}
export default function App() { return <Stage pages={site} manners={{ slow: 2, page: 100 }} /> }`,
  做法: `import { Back, Door, grow, pages, rise, Stage } from "kineko"
${of('整页才取到的数据')}
${of('跟着页面滚动')}
${page('Home', '<Door href="/recipe" className="h-40 w-60 bg-white"/>')}
function Large() { return <main style={{height:2400}}><Back>返回</Back><Recipe steps="先煎后炖"/><ReadingBar/></main> }
const site = pages({ ${HOME}, dish: { path: "/recipe", why: "看做法", ahead: false, page: Large, card: RecipeCard, ways: { home: grow, direct: { in: rise, back: "home" } } } })
${APP}`,
  起伏: `import { beat, follow, pages, rise, Spot, Stage } from "kineko"
declare global { interface Window { drawn: number } }
window.drawn = 0
const KitchenTimer = () => { window.drawn++; return <div id="timer" className="size-40 bg-amber-300" /> }, Empty = () => null
${page('Home', '<Spot of="timer" className="size-40" />')}
${table([row('dish', '/dish', 'Empty'), row('cook', '/cook', 'Empty')], of('跟着一个值动'))}${APP}`,
  封面: `import { useState } from "react"
import { pages, rise, Stage } from "kineko"
declare global { interface Window { level: number; drawn: number } }
window.level = window.drawn = 0
${of('跟着一个值动', 1)}
function Home() { window.drawn++; const [n, set] = useState(0); return <main className="p-10"><div className="w-60"><Cover photo="/cover.jpg" level={() => window.level} /></div><Follow id="number" className="size-10 bg-black" value={n} as={(v) => ({ x: v })} /><button onClick={() => set(200)}>往右</button></main> }
${table()}${APP}`,
}
for (const n in APPS) if (n !== '快速开始') APPS[n] = join(APPS[n])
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
  const T = new Map(), test = (app, name, f, ms = 20000) => T.set(`${app}：${name}`, [open => f((at, o = {}) => open(at, { size: [1200, 800], ...o, before: async p => { await p.setExtraHTTPHeaders({ cookie: `app=${names.indexOf(app)}` }); await o.before?.(p) } })), ms]), door = path => `[data-k-door="${path}"]>[data-k-link]`, font = q => [q => getComputedStyle(document.querySelector(q)).fontSize, q]
  // 地址、在返回记录的第几步、一共几步；眼前这一页的返回上写着什么；刚起步时眼前这一页偏在哪一边
  const where = v => v.run(() => [location.pathname, navigation.currentEntry.index, navigation.entries().length]), word = v => v.run(() => lab.stage.at.body.querySelector('[data-back]')?.textContent ?? null), side = async (v, act) => { await act(); await sleep(70); const x = await v.run(() => lab.stage.at.body.querySelector('main').getBoundingClientRect().x - lab.stage.root.getBoundingClientRect().x); await v.rest(); return Math.sign(Math.round(x)) }

  test('快速开始', '点开、返回、直接打开、没有的网址', async open => {
    const v = await open('/'), card = '[data-k-door="/dishes/noodles"]', wins = () => v.run(() => document.querySelectorAll('[data-k-win]').length); eq(await v.run(() => [document.querySelectorAll('[data-door]').length, getComputedStyle(document.querySelector('h2')).fontSize]), [2, '18px'], '首页不对'); const from = await v.box(card); await v.run(() => { document.querySelector('h2').mark = 1 })
    await v.film(card + ' h2'); await v.tap(door('/dishes/noodles')); await v.rest(); await v.cut(); eq(await v.run(() => { const h = document.querySelector('[data-k-spot] [data-k-box] h2, [data-k-spot] h2'); return [location.pathname, getComputedStyle(h).fontSize, lab.stage.at.body.innerText.includes('小火把葱炸到焦黄'), [...document.querySelectorAll('[data-k-spot] img')].map(n => n.getBoundingClientRect().width).find(Boolean)] }), ['/dishes/noodles', '48px', true, 320], '整页不对'); eq(await v.run(() => [...document.querySelectorAll('h2')].filter(h => h.mark && h.checkVisibility()).length), 1, '不是同一个组件')
    // 后退键、页里的返回、去首页的链接，都收回原处
    for (const [how, act] of [['后退', () => v.back()], ['返回', () => v.tap('[data-back]')], ['去首页', () => v.go('/')]]) {
      if (how !== '后退') { await v.tap(door('/dishes/noodles')); await v.rest() } await act(); await sleep(60); const mid = await wins(); await v.rest(); const back = await v.box(card); ok(mid === 1 && Math.abs(back.x - from.x) < 1 && Math.abs(back.w - from.w) < 1, how + '：没收回原处', [mid, from, back]); eq(await v.run(q => [location.pathname, document.querySelector(q + ' h2').mark], card), ['/', 1], how + '：回来的不是原来那个')
    }
    const w = await open('/dishes/tofu'); eq(await w.run(() => [lab.stage.at.body.querySelector('h2').innerText, getComputedStyle(lab.stage.at.body.querySelector('h2')).fontSize]), ['家常豆腐', '48px'], '直接打开不对'); await w.tap('[data-back]'); await w.rest(); eq(await where(w), ['/', 0, 1], '直接打开的，返回不去首页'); const x = await open('/nothing'); eq(await x.run(() => lab.stage.at.body.innerText.trim()), '', '没有的网址不是空白页')
  })
  test('来去表', '并排的左右照表里的先后，同一种页看 rel=prev，返回反着；从旁边来的页带着自己的网址，离开以后不变', async open => {
    const v = await open('/'); eq([await side(v, () => v.tap('#search')), await side(v, () => v.tap('[data-back]')), await side(v, () => v.tap('#search'))], [1, -1, 1], '首页和搜索页的左右不对'); const sort = () => v.run(() => document.querySelector('#sort').textContent); eq(await sort(), '?sort=name', 'useUrl 不带查询参数'); await v.tap('#home'); await sleep(60); const mid = await sort(); await v.rest(); eq([mid, await sort()], ['?sort=name', '?sort=name'], '离开以后，那一页的 useUrl 变了')
    await v.tap('#noodles'); await v.rest(); eq([await side(v, () => v.tap('#prev')), await side(v, () => v.back()), await side(v, () => v.tap('#tofu'))], [-1, 1, 1], '两道菜的左右不对')
  })
  test('来去表', '直接打开的回上一级，一直回到首页；网址不对的，换成 missing；控制台里有整张表', async open => {
    const v = await open('/dishes/tofu/cook'); await v.tap('[data-back]'); await v.rest(); eq(await where(v), ['/dishes/tofu', 0, 1], '没回上一级'); await v.tap('[data-back]'); await v.rest(); eq([await where(v), await word(v)], [['/', 0, 1], null], '没回首页')
    const w = await open('/nothing/here'); eq(await w.run(() => lab.stage.at.body.innerText.includes('没有这一页')), true, '没换成 missing'); await w.tap('[data-back]'); await w.rest(); eq(await where(w), ['/', 0, 1], 'missing 回不去')
    const x = await open('/', { before: p => p.evaluateOnNewDocument(() => { const { groupCollapsed, table } = console; window.told = []; console.groupCollapsed = s => { told.push(s); groupCollapsed(s) }; console.table = o => { told.push(o); table(o) } }) }); if (process.env.PROJECT && process.env.MODE !== 'dev') return; const [name, all] = await x.run(() => told); eq([name, Object.keys(all).slice(0, 4), all.dish.从哪来, all.home.到哪去.includes('dish')], ['kineko：来去表', ['home', 'search', 'dish', 'cook'], 'home（长大）、search（长大）、dish（从旁边）', true], '印出来的不对')
  })
  test('计时器', '各页位置大小不同，一直是同一个，没有它的页上淡掉，回来还是它；带头的时候走的那页朝它缩', async open => {
    const clock = '[data-k-box] .rounded-3xl', v = await open('/'), a = await v.box(clock), mark = () => v.run(q => [document.querySelectorAll(q).length, document.querySelector(q).mark, document.querySelector(q).innerText], clock); ok(Math.abs(a.x - 32) < 1 && Math.abs(a.y - (800 - 32 - 160)) < 1 && Math.abs(a.w - 160) < 1, '首页的地方不对', a); await v.run(q => { document.querySelector(q).mark = 1 }, clock); await v.film(clock); await v.tap('#tofu'); await v.rest(); const f = await v.cut(), b = await v.box(clock); ok(Math.abs(b.w - 96) < 1 && b.x > 1000, '那一页的地方不对', b); ok(f.filter(x => x[1][0] > a.x + 20 && x[1][0] < b.x - 20).length > 4, '不是动过去的', f.length); eq(await mark(), [1, 1, '05:00'], '不是同一个')
    const p = 'a[href="/dishes/tofu/cook"]'; await v.film(p, clock); await v.tap(p); await v.rest(); const g = (await v.cut()).filter(x => x[1]?.[2]), c = await v.box(clock); ok(Math.abs(c.w - 320) < 1 && Math.abs(c.x - 440) < 1, '看着做那一页的地方不对', c); ok(Math.min(...g.map(x => x[1][2])) < g[0][1][2] * .98, '走的那页没有缩', [g[0][1][2], Math.min(...g.map(x => x[1][2]))])
    await v.tap('#home'); await v.rest(); await v.tap('#search'); await v.rest(); eq(await v.run(q => document.querySelector(q).checkVisibility({ visibilityProperty: true, opacityProperty: true }), clock), false, '没有位子的页上还看得见'); await v.tap('#home'); await v.rest(); eq(await mark(), [1, 1, '05:00'], '回来不是同一个')
    await v.tap(door('/dishes/tofu')); await v.rest(); eq([(await where(v))[0], await v.run(...font('[data-k-spot] h2')), Math.round((await v.box(clock)).w), await mark()], ['/dishes/tofu', '48px', 96, [1, 1, '05:00']], '从首页那张卡片点开不对')
  })
  test('推进来', '新的一页从右边整个进来，原来的往左让开三成；返回倒着', async open => {
    const v = await open('/'), go = async act => { await v.film('main#Home', 'main#Note'); await sleep(30); await act(); await v.rest(); const f = await v.cut(), x = k => f.filter(x => x[k]?.[2]).map(x => x[k][0]); return [x(1), x(2)] }, [a, b] = await go(() => v.tap('#go')); ok(b[0] > 1000 && Math.abs(b.at(-1)) < 1 && Math.min(...a) < -300 && Math.min(...a) > -361, '去的时候不对', [b[0], b.at(-1), Math.min(...a)]); const [c, d] = await go(() => v.tap('[data-back]')); ok(Math.max(...d) > 1000 && Math.min(...c) < -300 && Math.abs(c.at(-1)) < 1, '返回不是倒着', [Math.max(...d), Math.min(...c), c.at(-1)])
  })
  if (!process.env.PROJECT || process.env.MODE === 'dev') test('没写的路', '开发时点了不走，说缺哪一行', async open => { const v = await open('/', { quiet: true }); await v.tap('#go'); await sleep(200); eq((await where(v))[0], '/', '走了'); ok(v.said.some(s => s.includes('在 share 的 ways 里加一行：home:')), '没说缺哪一行', v.said) })
  test('直接打开', 'beside 整页从右边滑进来，自己写的整页从 enter 进来', async open => {
    const came = async (at, k) => { const v = await open(at, { before: p => p.evaluateOnNewDocument(() => { window.reel = []; const go = () => { const r = document.querySelector('main')?.getBoundingClientRect(); if (r?.width) reel.push([r.x, r.y]); requestAnimationFrame(go) }; requestAnimationFrame(go) }) }); await v.rest(); const l = (await v.run(() => window.reel)).map(p => p[k]); return [Math.round(Math.max(...l)), l.filter((x, i) => i && x > l[i - 1] + 1).length, Math.abs(l.at(-1)) < .5] }, side = await came('/side', 0), up = await came('/up', 1); ok(side[0] > 60 && side[0] <= 96 && !side[1] && side[2], '不是从右边滑进来', side); ok(up[0] > 300 && up[0] <= 400 && !up[1] && up[2], '不是从 enter 进来', up)
  })
  test('返回', '写着函数的照要回的那一页写字；连看几道菜直接回首页，付完款不回付款页，返回记录不越点越长；首页没有返回', async open => {
    const v = await open('/'); eq(await word(v), null, '首页有返回'); await v.tap('#go'); await v.rest(); eq(await word(v), '回首页', '从首页来的'); await v.tap('#next'); await v.rest(); await v.tap('#next'); await v.rest(); eq([await word(v), (await where(v))[0]], ['回首页', '/dishes/3'], '连看几道以后'); await v.tap('[data-back]'); await v.rest(); eq(await where(v), ['/', 0, 4], '没有直接回首页')
    await v.tap('#go'); await v.rest(); await v.tap('#pay'); await v.rest(); eq(await word(v), '返回', '付款页'); await v.tap('[data-back]'); await v.rest(); eq(await where(v), ['/dishes/1', 1, 3], '没回那道菜'); await v.tap('#pay'); await v.rest(); await v.tap('#done'); await v.rest(); eq(await word(v), '回首页', '付完款'); await v.tap('[data-back]'); await v.rest(); eq(await where(v), ['/', 0, 4], '付完款没回首页')
  })
  test('返回', '表里的 back 只管 Back，浏览器的后退键仍然退到付款页；付完款用 navigate 的 replace 去的，付款页不留在记录里', async open => {
    const pay = async to => { const v = await open('/'); for (const q of ['#go', '#pay', to]) { await v.tap(q); await v.rest() } const at = await where(v), says = await word(v); await v.back(); await v.rest(); return [at, says, (await where(v))[0]] }; eq(await pay('#done'), [['/done', 3, 4], '回首页', '/pay'], '照链接去的不对'); eq(await pay('#paid'), [['/done', 2, 3], '回首页', '/dishes/1'], '换掉付款页的不对')
  })
  test('两种样子', '普通 CSS 照 data-spot 写，大的样子生效，收回去又变小', async open => {
    const v = await open('/'); eq(await v.run(...font('.dish h2')), '16px', '小的不对'); await v.tap(door('/dishes/noodles')); await v.rest(); eq(await v.run(...font('[data-k-spot] .dish h2')), '48px', '大的没生效'); await v.tap('#home'); await v.rest(); eq(await v.run(...font('[data-k-door] .dish h2')), '16px', '收回去没变小')
  })
  test('名称', '读屏软件读出的链接名称：第一个标题，没有就是文字的前 80 个，再没有就是图片的 alt、网址；aria-label 改写', async open => { const v = await open('/'); eq(await v.run(() => [...document.querySelectorAll('[data-k-link]')].map(a => a.ariaLabel)), ['葱油拌面', '字'.repeat(80), '一碗面', '/a', '照级别写的', '自己写的'], '名称不对') })
  test('隔着一层', '写在 Door 上的 gap 管得到里面的元素，space-y 管不到', async open => { const v = await open('/', { quiet: true }), gap = id => v.run(q => { const [a, b] = [...document.querySelectorAll(q + ' h3, ' + q + ' p')].map(n => n.getBoundingClientRect()); return Math.round(b.top - a.bottom) }, `[data-k-door="${id}"]`); eq([await gap('gap'), await gap('space')], [24, 0], '隔开的不对') })
  test('大图', '点开以后才开始下载，收回原处以后拿掉', async open => {
    srv.asked.length = 0; const v = await open('/'), n = () => v.run(() => [...document.querySelectorAll('img[src="/large.jpg"]')].filter(i => i.checkVisibility()).length); await v.rest(); await sleep(900); eq([await n(), srv.asked.includes('/large.jpg')], [0, false], '没点就下载了'); await v.tap(door('/a')); await v.rest(); eq([await n(), srv.asked.includes('/large.jpg')], [1, true], '点开以后没有'); await v.back(); await sleep(120); ok(await n() > 0, '还没到家就拿掉了'); await v.rest(); await sleep(100); eq(await n(), 0, '收回以后还在')
  })
  test('罐子', '点它就飞过去，原处留着一样大的空，返回时回来；用回车点也一样；飞过去的身上没有链接', async open => {
    const v = await open('/'), plum = 'a[href="/jars/plum"]'; await v.rest(); const a = await v.box(plum), b0 = await v.box('a[href="/jars/chili"]'), seat = () => v.run(() => { const n = document.querySelector('[data-k-spot] [data-k-tray] img'); return [n?.mark, Math.round(n?.getBoundingClientRect().width), !!n?.closest('a')] }); await v.run(q => { document.querySelector(q + ' img').mark = 1 }, plum)
    const back = async act => { await act(); await v.rest(); const c = await v.box(plum + ' img'); ok(Math.abs(c.x - a.x) < 1 && Math.abs(c.w - a.w) < 1, '没回来', [a, c]) }
    await v.tap(plum); await sleep(60); ok(Math.abs((await v.box('a[href="/jars/chili"]')).x - b0.x) < 1, '原处没留空'); await v.rest(); eq(await seat(), [1, 384, false], '没飞到'); await back(() => v.go('/'))
    await v.run(q => { document.querySelector(q).focus() }, plum); await v.film('[data-k-air] img'); await v.p.keyboard.press('Enter'); await v.rest(); const f = (await v.cut()).filter(x => x[1]); ok(f.length > 8, '按回车，它没有飞', f.length); eq(await seat(), [1, 384, false], '按回车，没飞到'); await back(() => v.tap('[data-back]'))
  })
  test('罐子', '直接打开那一页，位置上自己画的那张，和飞过来的落在同一处', async open => {
    const v = await open('/jars/plum'), seen = () => v.run(() => { const n = [...lab.stage.at.body.querySelectorAll('[data-k-spot] img')].find(n => n.checkVisibility({ visibilityProperty: true })), r = n.getBoundingClientRect(), k = getComputedStyle(n).objectFit === 'contain' ? Math.min(r.width / n.naturalWidth, r.height / n.naturalHeight) : 0, [w, h] = k ? [n.naturalWidth * k, n.naturalHeight * k] : [r.width, r.height]; return [r.x + (r.width - w) / 2, r.y + (r.height - h) / 2, w, h].map(Math.round) }); await v.rest(); const own = await seen()
    await v.tap('[data-back]'); await v.rest(); await v.tap('a[href="/jars/plum"]'); await v.rest(); eq(await seen(), own, '不在同一处')
  })
  // 头一个已经搬到舞台上、在路上了，又点架子上的另一个：前一个要退回架子，不赖在半路，也不报错
  test('罐子', '点了一个，隔 0、60、200 毫秒改点旁边那个：头一个退回架子，后点的飞过去；返回时两个都在架子上', async open => {
    for (const gap of [0, 60, 200]) {
      const v = await open('/'), imgs = () => v.run(() => [...document.querySelectorAll('img')].filter(n => n.checkVisibility({ visibilityProperty: true, opacityProperty: true })).map(n => { const r = n.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width)] })), at = async q => { const b = await v.box(`a[href="/jars/${q}"]`); return [b.x + 20, b.y + 20] }; await v.rest(); const was = await imgs(), a = await at('plum'), b = await at('chili')
      await v.p.mouse.click(...a); await sleep(gap); await v.p.mouse.click(...b); await v.rest(); eq([await v.run(() => location.pathname), (await imgs()).map(x => x[2])], ['/jars/chili', [384]], `隔 ${gap} 毫秒：停下来不对`); await v.back(); await v.rest(); eq(await imgs(), was, `隔 ${gap} 毫秒：返回以后不在架子上`); await v.p.close()
    }
  })
  test('侧栏', '卡片长成整页占满的是 Stage，不盖住侧栏；useUrl 跟着换', async open => {
    const v = await open('/'); const cur = () => v.run(() => document.querySelector('nav a').getAttribute('aria-current')); eq(await cur(), 'page', '首页没标出来'); await v.film('[data-k-win] [data-k-pane=br]'); await v.tap(door('/a')); await sleep(30); const hit = []; for (let i = 0; i < 6; i++) { hit.push(await v.run(() => !!document.elementFromPoint(110, 300)?.closest('nav'))); await sleep(50) } await v.rest(); ok(hit.every(Boolean), '盖住了侧栏', hit); eq(await cur(), null, '换了页还标着'); eq(Math.round((await v.box('[data-k-root]')).x), 220, 'Stage 的地方不对')
  })
  test('侧栏里的链接', '去写了 * 的一页，从哪一页都从旁边来；去首页不用写，从深两层的页也算往回走', async open => {
    const v = await open('/'); eq(await side(v, () => v.tap('#to-about')), 1, '从首页去关于'); await v.tap('#to-home'); await v.rest(); await v.tap('#in'); await v.rest(); await v.tap('#in'); await v.rest(); eq((await where(v))[0], '/a/b', '没进到第二层'); await v.film('main#Deep'); await v.tap('#to-home'); await v.rest(); const y = (await v.cut()).filter(x => x[1]?.[2]).map(x => x[1][1]); eq((await where(v))[0], '/', '去不了首页'); ok(Math.max(...y) > y[0] + 2, '走的那页没有沉下去', [y[0], Math.max(...y)]); await v.back(); await v.rest(); eq(await side(v, () => v.tap('#to-about')), 1, '从第二层去关于')
  })
  test('侧栏里的链接', 'Stage 外面也能调用 navigate，照样从旁边来；页里写 fixed 的以 Stage 的边为准', async open => { const v = await open('/'); eq(Math.round((await v.box('#pin')).x), 220, 'fixed 的没有以 Stage 为准'); eq([await side(v, () => v.tap('#say')), (await where(v))[0]], [1, '/about'], 'navigate 没去，或者没有从旁边来') })
  test('外面', 'Back、Panel、Follow、useSettled、useStage 写在 Stage 外面会报错', async open => { const v = await open('/', { quiet: true }); eq(await v.run(() => [...document.querySelectorAll('.said')].map(n => n.textContent.includes('要写在 <Stage> 里面'))), [true, true, true, true, true], '有的没报') })
  test('对齐', '滚动条自己占一条的电脑上，顶栏和页里居中的内容对得齐，滚得动、滚不动的页都一样', async open => {
    const v = await open('/'), off = async id => { const a = await v.box('#mark'), b = await v.box(`#${id} .mid`); return Math.abs(a.x + a.w / 2 - b.x - b.w / 2) }, gap = id => v.run(id => { const n = document.getElementById(id).closest('[data-page]'); return n.offsetWidth - n.clientWidth }, id); await v.rest(); const a = [await off('Home'), await gap('Home')]; await v.tap('#go'); await v.rest(); const b = [await off('Long'), await gap('Long')]; ok([a, b].every(([d, g]) => d < .6 && g === 15), '没对齐，或者没留出那一条', [a, b])
  })
  test('顶栏', '做成一直在的东西：换页时不动，里面的 Back 和 useSettled 照常用', async open => {
    const v = await open('/'), bar = '#bar', says = () => v.run(() => document.querySelector('#bar').innerText.replace(/\s+/g, ' ').trim()); await v.rest(); await sleep(60); const a = await v.box(bar); eq([Math.round(a.x), Math.round(a.y), Math.round(a.w), await says()], [0, 0, 1200, '停稳了'], '首页的不对'); await v.film(bar); await v.tap('#go'); await sleep(60); const mid = await says(); await v.rest(); await sleep(60); const f = await v.cut(); ok(f.every(x => Math.abs(x[1][0]) < .5 && Math.abs(x[1][1]) < .5 && Math.abs(x[1][2] - 1200) < 1 && x[1][4] > .99), '换页时动了', f.filter(x => Math.abs(x[1][1]) >= .5).slice(0, 3)); eq([mid, await says()], ['返回 路上', '返回 停稳了'], '里面的不对'); await v.tap('#bar [data-back]'); await v.rest(); eq((await where(v))[0], '/', '里面的 Back 回不去')
  })
  test('页签', '一个从左一个从右，别的内容滑开，写的字留着，切到一半能切回来', async open => {
    const v = await open('/'); await v.tap('#note'); await v.p.keyboard.type('少放盐'); const y = (await v.box('#below')).y, tips = '[aria-pressed]:nth-of-type(2)', steps = '[aria-pressed]:nth-of-type(1)'; await v.film('#tips', '#below'); await v.tap(tips); await v.rest(); const f = (await v.cut()).filter(x => x[1]?.[2]); ok(f[0][1][0] > f.at(-1)[1][0] + 4, '窍门不是从右边来', f.slice(0, 3).map(x => x[1])); const l = f.map(x => x[2][1]); ok(l.at(-1) < y - 100 && l.some(a => a < y - 20 && a > l.at(-1) + 20), '下面的不是滑过去', [y, l.at(-1), l.length])
    await v.tap(steps); await sleep(80); await v.tap(tips); await v.rest(); eq(await v.run(() => [document.querySelector('#tips').checkVisibility(), document.querySelector('#steps').checkVisibility(), document.querySelector('#note').value]), [true, false, '少放盐'], '切回来不对')
  })
  test('选中的线', '只用 CSS 换一格，自己滑过去', async open => {
    const v = await open('/'); await sleep(300); const a = await v.box('i'); await v.film('i'); await sleep(40); await v.tap('button:nth-of-type(2)'); await v.rest(); const f = await v.cut(), x = f.map(f => f[1][0]), d = (await v.box('i')).x - a.x; ok(d > 30, '没换过去', d); ok(x.filter(v => v > a.x + 2 && v < a.x + d - 2).length > 5, '一下子就过去了', x)
  })
  test('不归它管的', '写了 data-still 的一块，里面的当场换地方、新来的不淡，没写的那块照样滑；整块跟着排版滑', async open => {
    const v = await open('/'), swap = async id => { const q = `#${id} i`, a = (await v.box(q)).x; await v.film(q, `#${id} b`); await sleep(40); await v.tap(`#${id} button`); await sleep(200); await v.rest(); const f = await v.cut(), b = (await v.box(q)).x; return [Math.round(b - a), f.filter(x => x[1][0] > a + 2 && x[1][0] < b - 2).length, Math.min(...f.filter(x => x[2]).map(x => x[2][4]))] }; await sleep(300); const own = await swap('own'), ours = await swap('ours')
    eq(own, [160, 0, 1], '写了的，里面的还归它管'); ok(ours[0] === 160 && ours[1] > 5 && ours[2] < .5, '没写的，里面的不滑了', ours); const y = (await v.box('#own')).y; await v.film('#own', '#own i'); await sleep(40); await v.tap('#add'); await sleep(200); await v.rest(); const f = await v.cut(), l = f.map(x => x[1][1]), end = l.at(-1); ok(end > y + 60 && l.filter(a => a > y + 2 && a < end - 2).length > 5, '整块没有滑过去', [y, end, l.length]); const gap = f.map(x => x[2][1] - x[1][1]); ok(gap.every(g => Math.abs(g - gap[0]) < 1), '里面的和整块不一起', gap)
  })
  test('晚到', '数据晚 400 毫秒：卡片马上长大，位子到了内容再走过去，坐进去还是同一个', async open => {
    const v = await open('/'); await v.rest(); await v.run(() => { document.querySelector('[data-k-door="/dishes/tofu"] h2').mark = 1 }); await v.film('[data-k-win]>[data-k-pane=tl], [data-k-win] [data-k-pane=tl]'); await v.tap(door('/dishes/tofu')); await sleep(120); eq(await v.run(() => [document.querySelectorAll('[data-k-win]').length, !!document.querySelector('[aria-busy=true]')]), [1, true], '没有马上长大，或者没在等'); await sleep(500); await v.rest(); await v.cut(); eq(await v.run(() => { const h = [...lab.stage.at.body.querySelectorAll('[data-k-spot] h2')].find(h => h.checkVisibility({ visibilityProperty: true })); return [h?.mark, getComputedStyle(h).fontSize, lab.stage.at.body.innerText.includes('豆腐煎到两面发黄')] }), [1, '48px', true], '坐进去的不对')
  })
  const watched = p => p.evaluateOnNewDocument(() => { window.did = []; for (const k of ['play', 'pause']) HTMLMediaElement.prototype[k] = async () => { did.push(k) } })
  test('停稳', '视频等停稳了才放，离开就停，路上不放', async open => {
    const v = await open('/', { before: watched }), did = () => v.run(() => did.splice(0)); await sleep(900); eq(await did(), [], '还没去就动了'); await v.tap('#go'); await sleep(120); ok(!(await did()).includes('play'), '路上就放了'); await v.rest(); await sleep(60); eq(await did(), ['play'], '停稳了没放，或者多放了'); await v.back(); await sleep(60); eq((await did())[0], 'pause', '离开了没停')
  })
  test('停稳', '直接打开这一页的，停稳以后也会放', async open => { const v = await open('/cook', { before: watched }); await sleep(2000); eq((await v.run(() => did)).at(-1), 'play', '直接打开的，一直没放') })
  test('共用', '点一处，处处都变，别的菜不变', async open => { const v = await open('/'), read = () => v.run(() => [...document.querySelectorAll('button')].map(b => b.innerText)); eq(await read(), ['加进想做', '加进想做', '加进想做'], '本来就不对'); await v.tap('section button'); await sleep(60); eq(await read(), ['想做', '想做', '加进想做'], '没有一起变') })
  test('重活', '先动起来，重活后做', async open => {
    const v = await open('/', { quiet: true }); await v.rest(); await sleep(500); const t = await v.run(async () => { let frames = 0; const t0 = performance.now(); requestAnimationFrame(() => frames++); [...document.querySelectorAll('button')].find(b => b.innerText === '开始做').click(); const early = !!window.saved; while (!window.saved) await new Promise(r => setTimeout(r, 1)); return [early, window.saved, window.saved[1] - t0, frames] }); ok(!t[0] && t[1][2] > 0 && t[2] < 80 && t[3] === 1, '重活跑在前面了', t); eq(t[1][0], 'noodles/dishes/noodles/cook', '网址还没换'); ok(!v.said.some(s => s.includes('才跳转')), '照着写还报了', v.said)
  })
  test('回到眼前', '每次回到眼前都重新取一次，不多取；提前渲染的时候不取', async open => {
    const v = await open('/'), got = []; await v.rest(); await sleep(900); const see = async () => { await v.rest(); await sleep(60); got.push([await v.run(() => window.asked.length), await v.run(() => lab.stage.at.body.innerText.match(/家里还有：(\S*)/)?.[1] ?? '')]) }
    await see(); await v.tap(door('/dishes/noodles')); await see(); await v.tap('main ' + door('/dishes/tofu')); await see(); await v.back(); await see(); await v.back(); await see(); await v.tap(door('/dishes/noodles')); await see(); const twice = process.env.PROJECT && process.env.MODE === 'dev' // 严格模式在开发时把 effect 多跑一遍，只看取没取
    eq(twice ? got.map(([n, s], i) => [n > (got[i - 1]?.[0] ?? 0), !!s]) : got, twice ? [[false, false], [true, true], [true, true], [true, true], [false, false], [true, true]] : [[0, ''], [1, '一把'], [2, '两把'], [3, '三把'], [3, ''], [4, '四把']], '取的次数不对')
  })
  test('拦住离开', '没写过字的不问；写了没存的，离开时先问，选留下，网址、画面和写了一半的字都不动，选离开就照常走；只改查询参数、只改 # 的不问', async open => {
    const v = await open('/'), asked = []; let stay = true; v.p.on('dialog', d => { asked.push(d.message()); return stay ? d.dismiss() : d.accept() }); const words = () => v.run(() => lab.stage.at.body.querySelector('textarea')?.value); await v.tap('#go'); await v.rest(); await v.tap('[data-back]'); await v.rest(); eq([asked.length, (await where(v))[0]], [0, '/'], '没写过字也问'); await v.tap('#go'); await v.rest(); let n = 0, typed = ''
    for (const [how, act] of [['返回', () => v.tap('[data-back]')], ['后退键', () => v.back()], ['点里面的卡片', () => v.tap(door('/a'))]]) {
      await v.tap('textarea'); await v.p.keyboard.type('盐'); typed += '盐'; const at = await where(v); await v.film('textarea'); await act(); await sleep(300); const f = await v.cut(); eq([asked.slice(n), await where(v), await words()], [['还没有保存，要离开吗？'], at, typed], how + '：没问，或者选了留下还是走了'); ok(f.length > 8 && f.every(x => x[1].every((k, i) => Math.abs(k - f[0][1][i]) < .5)), how + '：选了留下，画面动了', [f[0], f.at(-1)]); n = asked.length
    }
    for (const q of ['#query', '#hash']) { await v.tap(q); await v.rest() } eq([asked.length - n, await v.run(() => location.pathname + location.search + location.hash), await words()], [0, '/edit?by=name#more', typed], '还在这一页也问了，或者没换过去'); await v.tap('textarea'); stay = false; await v.tap('[data-back]'); await v.rest(); eq([asked.length - n, (await where(v))[0]], [1, '/'], '选了离开，没照常走')
  })
  test('拦住离开', '离开以后，在别的页点链接不再问；从它里面的卡片点开别的页，在那边点链接也不再问', async open => {
    const v = await open('/'), asked = []; v.p.on('dialog', d => { asked.push(d.message()); return d.accept() }); const go = async (...l) => { const n = asked.length; for (const q of l) { await v.tap(q); await v.rest() } return [asked.length - n, (await where(v))[0]] }; await go('#go'); await v.tap('textarea'); await v.p.keyboard.type('盐')
    eq(await go('[data-back]'), [1, '/'], '离开时没问'); eq(await go('#list', '#home'), [0, '/'], '离开以后，在别的页还问'); eq(await go('#go', door('/a')), [1, '/a'], '点里面的卡片，没问，或者没点开'); eq(await go('#home'), [0, '/'], '从它里面的卡片点开以后，在那一页还问')
  })
  test('放慢', '全都慢 3 倍', async open => { const v = await open('/'); const t0 = Date.now(); await v.tap(door('/a')); await v.rest(9000); const t = Date.now() - t0; ok(t > 1500, '没慢下来', t); eq(await v.run(() => lab.stage.E.rate), 1 / 3, '倍数不对') })
  test('单条路', '只有这条路慢；写了 repeat 的，换页以后同一处马上再点一下也算；从旁边 160 像素外来', async open => {
    const v = await open('/'); await v.tap(door('/dishes/1')); await sleep(60); eq(await v.run(() => lab.stage.felt.slow), 1.4, '没慢'); await v.rest(); await sleep(600); const b = await v.box('#next'), p = [b.x + 150, b.y + 20]; await v.p.mouse.click(...p); await sleep(50); const x = await v.run(() => lab.stage.at.body.querySelector('main').getBoundingClientRect().x); ok(x > 100 && x < 161, '不是从 160 像素外来', x); await sleep(100); await v.p.mouse.click(...p); await v.rest(); eq((await where(v))[0], '/dishes/3', '第二下没算')
  })
  test('规律', '走过头一点再回来；去和回都到得了，停下的地方和默认的规律一样', async open => {
    const v = await open('/'), note = 'main#Note', reel = async () => (await v.cut()).filter(x => x[1]?.[2]), face = q => `[data-k-door="${q}"] h2`, same = (a, b) => ['x', 'y', 'w', 'h'].every(k => Math.abs(a[k] - b[k]) < .5); await v.film(note); await sleep(30); await v.tap('#go'); await v.rest(); const y = (await reel()).map(x => x[1][1]), low = Math.min(...y); ok(y[0] > 250 && low < -11 && low > -14 && Math.abs(y.at(-1)) < .5, '300 像素的路，没有过头 13 像素再停准', [y[0], low, y.at(-1)]); await v.back(); await v.rest()
    // 走过头多少，按整条路算；停在哪
    const over = async (q, act) => { await v.film(q); await sleep(30); await act(); await v.rest(); const f = await reel(), [p, e] = [f[0][1], f.at(-1)[1]], d = [e[0] - p[0], e[1] - p[1]]; return Math.max(...f.map(x => ((x[1][0] - p[0]) * d[0] + (x[1][1] - p[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2))) - 1 }, round = async q => { const was = await v.box(face(q)), go = await over(face(q), () => v.tap(door(q))), at = await v.box('[data-k-spot] [data-k-box] h2'), back = await over('[data-k-spot] [data-k-box] h2', () => v.tap('[data-back]')); return { go, at, back, home: same(was, await v.box(face(q))) } }
    const mine = await round('/a'), usual = await round('/b'); ok([mine.go, mine.back].every(k => k > .02 && k < .06) && [usual.go, usual.back].every(k => k < .005), '自己写的没有走过头，或者默认的走过头了', [mine, usual]); ok(mine.home && usual.home && same(mine.at, usual.at), '停下的地方不一样', [mine, usual])
  })
  test('规律', '半路返回、半路改点别的，都从当时的位置接着走，不跳', async open => {
    const v = await open('/'), smooth = (f, k, what) => { const l = f.filter(x => x[k]?.[2]); for (const axis of [0, 1]) { const h = hops(l, k, axis), j = h.slice(1).map((x, i) => x - h[i]); ok(l.length > 8 && most(j) < 40, what + '：跳了一下', [axis, h.map(Math.round)]) } }, faces = ['[data-k-door="/a"] h2', '[data-k-door="/b"] h2'], place = async () => [await v.box(faces[0]), await v.box(faces[1])]; await v.rest(); const was = await place(), home = async what => { const now = await place(); ok(now.every((b, i) => Object.keys(b).every(k => Math.abs(b[k] - was[i][k]) < .5)), what, [was, now]) }
    await v.film('main#Note'); await v.tap('#go'); await sleep(200); await v.back(); await v.rest(); smooth(await v.cut(), 1, '页，半路返回'); await v.film(faces[0]); await v.tap(door('/a')); await sleep(150); await v.back(); await v.rest(); smooth(await v.cut(), 1, '卡片，半路返回'); await home('半路返回以后不在原处')
    await v.film(...faces); await v.tap(door('/a')); await sleep(120); const b = was[1]; await v.p.mouse.click(b.x + 20, b.y + 80); await v.rest(); const f = await v.cut(); smooth(f, 1, '头一张退回去'); smooth(f, 2, '改点的那张'); eq((await where(v))[0], '/b', '改点的没打开'); await v.tap('[data-back]'); await v.rest(); await home('改点以后，两张不在原处')
  })
  test('样子', '按下去不缩，写的几项都传进去', async open => { const v = await open('/'), card = '[data-k-door="/a"]', b = await v.box(card); await v.p.mouse.move(b.x + 20, b.y + 20); await v.p.mouse.down(); await sleep(250); const c = await v.box(card); await v.p.mouse.move(900, 700); await v.p.mouse.up(); ok(Math.abs(b.w - c.w) < .5, '缩了', [b, c]); eq(await v.run(() => [lab.stage.manners.page, +(1 / lab.stage.pace).toFixed(2)]), [24, .8], 'page 或 slow 没传进去') })
  test('整个站', 'manners 里写的 slow 管所有的路，某条路上写了的照它自己的', async open => {
    const v = await open('/'), took = async (go, q) => { await v.film(q); await sleep(30); await v.tap(go); await v.rest(); const f = (await v.cut()).filter(x => x[1]?.[2]), at = y => f.find(x => x[1][1] < y)[0]; await v.tap('[data-back]'); await v.rest(); return at(5) - at(95) }, a = await took('#a', 'main#One'), b = await took('#b', 'main#Two'); ok(a > 540 && a < 720 && b > 170 && b < 270, '不是慢 2 倍，和快到 0.7', [a, b])
  })
  test('做法', '卡片坐下后显示做法，横条只随当前页滚动',async open => {
    const v = await open('/')
    await v.tap('[data-k-door] > a')
    await v.rest()
    eq(await v.run(() => lab.stage.at.body.querySelector('[data-k-spot] [data-k-box] p')?.textContent), '先煎后炖', '没显示做法')
    await v.run(() => { lab.stage.at.body.scrollTop=300 })
    await sleep(700)
    const ratio = await v.run(() => { const bar=lab.stage.at.body.querySelector('[data-k-follow]'); return bar.getBoundingClientRect().width/bar.offsetWidth })
    ok(Math.abs(ratio-.5)<.01, '滚动 300 像素后横条没有占到一半', ratio)
    await v.back()
    await v.rest()
    eq(await v.run(() => !!lab.stage.at.body.querySelector('article p')),false,'回到列表还显示做法')
    const calm = await open('/recipe', { before: p => p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]) })
    eq(await calm.run(() => getComputedStyle(lab.stage.at.body.querySelector('[data-k-follow]')).display),'none','减少动态时装饰条没有隐藏')
  })
  test('起伏', '一秒一跳，拍子落下的那一刻最大，不重新渲染', async open => { const v = await open('/', { quiet: true }), n = await v.run(() => window.drawn); await v.film('#timer'); await sleep(2300); const f = await v.cut(), w = f.map(x => x[1][2]), top = f.filter(x => x[1][2] > 163).map(x => { const t = x[0] % 1000; return Math.round(Math.min(t, 1000 - t)) }); ok(Math.max(...w) > 163 && Math.max(...w) < 163.3 && Math.min(...w) < 160.3 && Math.min(...w) > 159.9, '没有起伏', [Math.min(...w), Math.max(...w)]); ok(top.length && Math.max(...top) < 60, '没对上拍子', top); eq(await v.run(() => window.drawn), n, '重新渲染了') })
  test('封面', '跟着音量变大变亮，不重新渲染；给一个数的，变了就滑过去，系统少动时当场到位', async open => {
    const v = await open('/'), n = await v.run(() => window.drawn), look = v => v.run(() => { const n = document.querySelector('img'); return [Math.round(n.getBoundingClientRect().width), getComputedStyle(n.closest('[data-k-follow]')).filter] }); eq((await look(v))[0], 240, '起头不对'); await v.run(() => { window.level = 1 }); await sleep(200); eq([await look(v), await v.run(() => window.drawn)], [[264, 'brightness(1.3)'], n], '没跟上，或者重新渲染了')
    const x0 = (await v.box('#number')).x, slide = async v => { await v.film('#number'); await sleep(40); await v.tap('button'); await sleep(700); return (await v.cut()).map(x => x[1][0] - x0) }, a = await slide(v); ok(Math.abs(a.at(-1) - 200) < 1 && a.filter(x => x > 5 && x < 195).length > 5, '数变了没有滑过去', [a[0], a.at(-1)])
    const calm = await open('/', { before: p => p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]) }); await calm.run(() => { window.level = 1 }); await sleep(200); eq((await look(calm))[0], 240, '系统少动，还跟着音量'); const b = await slide(calm); ok(Math.abs(b.at(-1) - 200) < 1 && b.every(x => x < 5 || x > 195), '系统少动，数变了没有当场到位', b.at(-1))
  })

  // ---- 表和代码对得上 ----
  const judge = (good, what, more) => { if (!good) bad++; if (!good || !only) console.log(`${good ? '✓' : '✗'} ${what}${good ? '' : ' ' + JSON.stringify(more)}`) }, api = doc.slice(doc.indexOf('\n## API')), table_ = n => api.split(`\n### ${n}\n`)[1]?.split('\n### ')[0] ?? ''
  const index = fs.readFileSync(path.join(root, 'src/index.js'), 'utf8'), given = [...index.matchAll(/export \{([^}]+)\}/g)].flatMap(m => m[1].split(',').map(s => s.trim())), dts = fs.readFileSync(path.join(root, 'src/index.d.ts'), 'utf8')
  judge(given.every(n => new RegExp('\\b' + n + '\\b').test(blocks.map(b => b.code).join('\n') + api)), '给出来的每一样，文档都讲到了', given.filter(n => !new RegExp('\\b' + n + '\\b').test(blocks.map(b => b.code).join('\n') + api))); judge(given.every(n => new RegExp(`export (function|const) ${n}\\b`).test(dts)), '给出来的每一样都有类型', given)
  // 每一段自己写明从 kineko 引什么，不多不少，抄走一段就能用。属性名、键名、引号里的字不算用到
  { const all = [...dts.matchAll(/^export (?:function|const|interface|type) (\w+)/gm)].map(m => m[1]), bare = s => s.replace(IMPORT, '').replace(/"[^"\n]*"/g, '""').replace(/\/\/.*$/gm, ''), uses = s => all.filter(n => new RegExp(`(?<![\\w.$])${n}(?![\\w$]|=[{"]|\\??:)`).test(bare(s))), off = blocks.filter(b => b.lang === 'tsx').map(b => { const had = brought(b.code, 'kineko').map(n => n.replace('type ', '')), want = uses(b.code); return { 在: b.title, 多引了: had.filter(n => !want.includes(n)), 没引: want.filter(n => !had.includes(n)) } }).filter(o => o.多引了.length || o.没引.length); judge(!off.length, '每一段例子从 kineko 引的，和用到的一样', off) }
  // 每张表列的，和类型里写的一样不多、一样不少
  const inside = t => (t.match(/^\| `[^|]*\|/gm) ?? []).flatMap(l => [...l.matchAll(/`([\w-]+)/g)].map(m => m[1])), fields = body => [...body.matchAll(/^ {2}(?:readonly )?'?([\w-]+)'?\??[:(]/gm)].map(m => m[1]), type = n => fields(dts.match(new RegExp(`(?:interface|type) ${n}\\b[^{]*\\{([\\s\\S]*?)\\n\\}`))[1]), under = (t, n = 0) => (doc.split(new RegExp(`\\n#+ ${t}\\n`))[1].split(/\n#+ /)[0].match(/(?:^\|.*\n)+/gm) ?? [])[n] ?? ''
  const same = (what, told, has) => judge(JSON.stringify([...told].sort()) === JSON.stringify([...has].sort()), what + '，表里和类型一样', { 多写了: told.filter(k => !has.includes(k)), 漏了: has.filter(k => !told.includes(k)) })
  for (const n of ['Stage', 'Door', 'Spot', 'Back', 'Thing', 'Panel', 'Follow']) same(`${n} 的属性`, inside(table_(n)), type(n + 'Props'))
  same('来去表一行的键', inside(under('来去表')), ['path', 'why', 'page', 'ahead', 'card', 'ways']); same('things 的键', inside(under('一直在的东西')), type('Resident')); same('pages 的第二个参数', inside(under('网址不对、出错和子目录')), ['base', 'things', 'missing', 'broken']); same('关系后面能写的', inside(under('调快慢和样子')).filter(k => k !== 'manners'), type('Feel')); same('manners 的各项', inside(under('调快慢和样子', 1)), Object.keys(MANNERS)); same('law 收到的', inside(under('自己写规律')), ['from', 'to', 'v', 'a', 't0', 'k', 'eps']); same('跟着动能写的样子', inside(under('跟着一个值动')), type('Look')); same('useStage 返回的', inside(under('Hook', 1)).filter(k => k !== 'useStage'), type('StageHandle'))
  const manners = Object.fromEntries([...doc.matchAll(/^\| `(\w+)` \| `([\d.]+)` \|/gm)].map(m => [m[1], +m[2]]).filter(([k]) => k in MANNERS)); judge(JSON.stringify(Object.entries(manners).sort()) === JSON.stringify(Object.entries(MANNERS).sort()), 'manners 的默认值和代码一样', [manners, MANNERS])
  const text = doc.replace(/^```[\s\S]*?^```$/gm, ''), slug = t => t.trim().toLowerCase().replace(/`/g, '').replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s/g, '-'), heads = [...text.matchAll(/^#+ (.+)$/gm)].map(m => slug(m[1])), links = [...text.matchAll(/\]\(#([^)]+)\)/g)].map(m => m[1]); judge(new Set(heads).size === heads.length && links.every(l => heads.includes(l)), '页内的链接都指得到', links.filter(l => !heads.includes(l)))
  // 讲表的那几句，拿 pages() 本身试。写错了会报，只在开发时；前面替项目正式构建过一次，会把这里也改成正式的
  { const env = process.env.NODE_ENV; process.env.NODE_ENV = 'development'; globalThis.location = { href: 'https://x.test/', origin: 'https://x.test' }; const P = () => null, d = (back = 'home') => ({ in: rise, back }), one = (path, why, ways) => ({ path, why, page: P, ways }), home = one('/', '挑', { direct: d(null) }), wrong = (...a) => { try { return pages(...a), '' } catch (e) { return e.message } }
    const site = pages({ home, search: one('/search', '找', { home: beside, direct: d() }), fresh: one('/dishes/new', '加', { '*': beside, direct: d() }), dish: one('/dishes/:id', '做', { home: grow, dish: beside, direct: d() }), cook: one('/dishes/:id/cook', '看', { dish: along('timer'), direct: d('dish') }) }, { base: '/blog/', things: { timer: { why: '剩几分钟', thing: P, on: ['dish', 'cook'] } } }), hit = u => site.match('https://x.test' + u), name = u => hit(u)?.row.name, go = (a, b, o) => { const { way, dir, side, known } = site.step(hit('/blog' + a), hit('/blog' + b), o); return [way.kind, dir, side, known].join() }
    for (const [what, got, want] of [
      ['写死的字优先', [name('/blog/dishes/new'), name('/blog/dishes/tofu')], ['fresh', 'dish']], ['末尾多一条 / 也是这一页', name('/blog/search/'), 'search'], ['没有通配符，不带 base 的不归它', [name('/blog/dishes/a/b'), name('/dishes/tofu')], [undefined, undefined]], ['href 带着 base', site.href('dish', { id: 'tofu' }), '/blog/dishes/tofu'],
      ['往回走用同一行', [go('/', '/dishes/a'), go('/dishes/a', '/')], ['grow,1,1,true', 'grow,-1,-1,true']], ['从写了 * 的页再去别处，那边没写的还是没写', go('/dishes/new', '/dishes/a').split(',')[3], 'false'], ['左右照表里的先后，同一种页看 rel=prev', [go('/', '/search'), go('/search', '/'), go('/dishes/a', '/dishes/b', { side: -1 })], ['beside,1,1,true', 'beside,-1,-1,true', 'beside,1,-1,true']], ['* 是没写到的页', go('/dishes/a/cook', '/dishes/new'), 'beside,1,-1,true'], ['顺着 direct.back 往上的，不用写', go('/dishes/a/cook', '/'), 'rise,-1,-1,true'], ['没写的路', go('/search', '/dishes/a/cook'), 'fade,1,1,false'],
      ['页名不能叫 direct、missing', ['direct', 'missing'].filter(n => !wrong({ home, [n]: one('/x', '乙', { direct: d() }) }).includes(`不能叫 "${n}"`)), []], ['一直在的东西，why 也不能和哪一页一样', wrong({ home }, { things: { t: { why: '挑', thing: P, on: ['home'] } } }).includes('一模一样'), true], ['way 写字只认百分数', ['20px', '100%', '-30%'].map(x => wrong({ home, b: one('/b', '乙', { home: way({ enter: { x } }), direct: d() }) }).includes('百分数')), [true, false, false]], ['direct.back 绕成一圈的报错', wrong({ home, a: one('/a', '甲', { direct: d('b') }), b: one('/b', '乙', { direct: d('a') }) }).includes('绕了一圈'), true],
      ['写错的一次报全', ['没写 why', '一模一样', '从 "nope" 来', '不能用 :key', '没写直接打开网址时怎样'].filter(w => !wrong({ home: { ...home, why: '' }, a: one('/a', '一', { nope: grow, direct: d() }), b: one('/b/:key', '一', {}) }).includes(w)), []], ['返回去的那一页，参数要取得到', wrong({ home, b: one('/b', '乙', { direct: d('c') }), c: one('/c/:id', '丙', { direct: d() }) }).includes('要 :id'), true], ['至少有一页最外面的', wrong({ home: one('/', '挑', { direct: d('b') }), b: one('/b', '乙', { direct: d() }) }).includes('没有一页是最外面的'), true], ['missing 的 back 不能是带参数的页', wrong({ home, c: one('/c/:id', '丙', { direct: d() }) }, { missing: { why: '丁', page: P, back: 'c' } }).includes('不知道填什么'), true], ['带头的，在这一页要有位置', wrong({ home, b: one('/b', '乙', { home: along('t'), direct: d() }) }, { things: { t: { why: '丁', thing: P, on: ['home'] } } }).includes('on 没写 "b"'), true]
    ]) judge(JSON.stringify(got) === JSON.stringify(want), '来去表：' + what, [got, want]); process.env.NODE_ENV = env ?? '' }
  { const src = ['react.js', 'stage/stage.js', 'stage/door.js', 'stage/flow.js'].map(f => fs.readFileSync(path.join(root, 'src', f), 'utf8')).join('\n'), l = inside(table_('数据属性')); judge(l.length > 3 && l.every(k => src.includes(`'${k}'`)), '列出来的数据属性，代码里都有', l.filter(k => !src.includes(`'${k}'`))) }
  judge(fs.readFileSync(path.join(root, 'README.md'), 'utf8').includes('```tsx\n' + start + '```'), 'README 的快速开始和这里的一样')
  const left = blocks.filter(b => !b.used && b.lang !== 'bash'); judge(!left.length, '每一段代码都试过', left.map(b => b.title))

  bad += await suite(T, srv, only); process.exitCode = bad ? 1 : 0
} finally { srv?.close(); at?.close(); fs.rmSync(tmp, { recursive: true, force: true }) }
process.exit()
