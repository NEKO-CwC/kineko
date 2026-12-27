// 使用文档里的例子，是不是真的能跑。"快速开始"那段一个字不改装进新项目，真的点一遍；别的代码块也原样取出来，拼成一个应用，逐条看效果。
// node 文档例子.mjs <node_modules>。DOC 换一份文档，SHOW=1 把拼出来的应用打印出来。
import fs from 'node:fs';
import path from 'node:path';
import { cleanup, open, sleep, tap } from './浏览器.mjs';
import { project } from './装包.mjs';

const here = import.meta.dirname, nm = process.argv[2], doc = fs.readFileSync(process.env.DOC ?? path.join(here, '../旧稿/旧库/使用文档.md'), 'utf8');
let bad = 0; const judge = (ok, what, more = '') => { if (!ok) bad++; console.log(`  ${ok ? '过' : '坏'}  ${what}${more ? '：' + more : ''}`); };
// 一段代码前面最近的标题，就是它的名字
const blocks = []; let title = ''; for (const m of doc.matchAll(/^#+ (.+)$|^```(\w+)\n([\s\S]*?)^```$/gm)) if (m[1]) title = m[1]; else blocks.push({ title, lang: m[2], code: m[3].trim(), used: false });
const code = blocks.filter(b => b.lang === 'jsx' || b.lang === 'css'), of = (t, n = 0, lang = 'jsx') => { const b = code.filter(b => b.title === t && b.lang === lang)[n]; if (!b) throw new Error(`文档里没有"${t}"第 ${n + 1} 段代码`); b.used = true; return b.code; };
const bare = s => s.replace(/^import .*$/gm, '').trim(), Q = '快速开始', start = of(Q);

// ---------- 一、名字对得上 ----------
const lib = fs.readFileSync(path.join(here, '../旧稿/旧库/src/index.js'), 'utf8'), has = new Set([...lib.matchAll(/^export (?:function (\w+)|const (.+)|\{ (\w+) \})/gm)].flatMap(m => (m[1] ? [m[1]] : m[3] ? [m[3]] : [...m[2].matchAll(/(?:^|, )(\w+) = (?:\(|async)/g)].map(x => x[1]))));
const asked = new Set(code.flatMap(b => [...b.code.matchAll(/import \{([^}]+)\} from "kineko"/g)].flatMap(m => m[1].split(',').map(s => s.trim()))));
judge([...asked].every(n => has.has(n)), '例子里引用的名字，库里都有', [...asked].join('、')); judge([...has].every(n => doc.includes('`' + n) || asked.has(n)), '库给出来的，文档里都讲到了', [...has].join('、'));
// 库的属性写在函数的参数里，文档的表里都得有
const args = n => [...(lib.match(new RegExp(`export function ${n}\\(\\{([^)]*)\\}\\)`))?.[1] ?? '').matchAll(/(?:^|, )(\w+)/g)].map(m => m[1]).filter(k => !['rest', 'ref', 'card'].includes(k)), table = n => doc.slice(doc.indexOf(`\n### ${n}\n`, doc.indexOf('\n## API'))).split('\n### ')[1] ?? '';
for (const n of ['Stage', 'Door', 'Landing', 'Spot']) { const lack = args(n).filter(k => !table(n).includes('`' + k)); judge(!lack.length, `${n} 的每个属性，表里都有`, lack.length ? '漏了 ' + lack.join('、') : args(n).join('、')); }

const run = async (src, files) => { const tmp = path.join(here, `.文档例子-${process.pid}-${Math.random().toString(36).slice(2)}.jsx`); fs.writeFileSync(tmp, src); try { return await project(nm, { app: path.basename(tmp), files }); } finally { fs.unlinkSync(tmp); } };
const visit = async (app, url, init = '') => {
  const b = await open({ '/blank': '<!doctype html>', '*': (q, r) => app.serve(q, r) }, ['--window-size=1200,900']), p = await b.page('/blank', 1, true); p.bad = []; b.events.add(d => { if (d.sessionId === p.session && d.method === 'Runtime.exceptionThrown') p.bad.push(d.params.exceptionDetails.exception?.description?.slice(0, 200)); if (d.sessionId === p.session && d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') p.bad.push(d.params.args.map(a => a.value ?? a.description).join(' ').slice(0, 200)); });
  await p.cdp('Runtime.enable'); await p.cdp('Page.enable'); if (init) await p.cdp('Page.addScriptToEvaluateOnNewDocument', { source: init }); p.open = async u => { await p.cdp('Page.navigate', { url: `http://127.0.0.1:${b.port}${u}` }); await sleep(300); await p.calm(); };
  p.calm = async (ms = 60) => { await sleep(ms); await p.run(`(async()=>{let n=0;for(let i=0;i<160&&n<3;i++){const S=globalThis.kineko?.stage;n=!S?.top?.win.el||[...S.scenes.values()].some(s=>s.win.moving||s.win.shifting||s.wait)||S.pending||S.flying.length?0:n+1;await new Promise(r=>setTimeout(r,25))}})()`); };
  const T = 'kineko.stage.top.win.page'; p.hit = async s => { const at = await p.run(`(()=>{const e=${T}.querySelector(${JSON.stringify(s)})??document.querySelector(${JSON.stringify(s)});if(!e)return null;const r=e.getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2]})()`); if (!at) throw new Error('页面上没有 ' + s); await tap(p, ...at); };
  p.kind = () => p.run(`(()=>{const l=[...kineko.stage.scenes.values()].filter(s=>s.win.moving);return l.map(s=>(s.want?'来':'走')+' '+s.win.kind+' '+(s.win.door?.innerText.split('\\n')[0]??'')).join('；')})()`); p.where = () => p.run('location.pathname'); p.text = () => p.run(`${T}.innerText.replace(/\\s+/g,' ')`); p.size = s => p.run(`(()=>{const e=${T}.querySelector(${JSON.stringify(s)})??document.querySelector(${JSON.stringify(s)});return e?Math.round(e.getBoundingClientRect().width):null})()`); p.font = s => p.run(`getComputedStyle(${T}.querySelector(${JSON.stringify(s)})).fontSize`); await p.open(url); return p;
};

// ---------- 二、快速开始，一个字不改 ----------
{ const app = await run(start), p = await visit(app, '/'); console.log(Q);
  judge(await p.size('[data-part=photo]') === 48 && await p.font('[data-part=title]') === '16px', '列表里两张卡片，是收着的样子', `图宽 ${await p.size('[data-part=photo]')}，字号 ${await p.font('[data-part=title]')}`);
  await p.hit('[data-k-door]'); await sleep(60); const k = await p.kind(); await p.calm(); judge(/来 card/.test(k) && await p.where() === '/recipes/ramen' && await p.size('[data-part=photo]') === 160 && await p.font('[data-part=title]') === '36px' && /40 分钟/.test(await p.text()), '点第一张，它自己长成整页', `${await p.where()}，图宽 ${await p.size('[data-part=photo]')}，字号 ${await p.font('[data-part=title]')}`);
  await p.hit('button'); await sleep(60); const z = await p.kind(); await p.calm(); judge(/走 card/.test(z) && await p.where() === '/', '点返回，收回原来那张', z);
  await p.open('/recipes/curry'); await sleep(800); judge(/椰香咖喱.*30 分钟/.test(await p.text()), '直接打开一页，卡片那块也在', await p.text()); await p.hit('button'); await sleep(60); const q = await p.kind(); await p.calm(); judge(/走 card/.test(q) && await p.where() === '/', '直接打开的一页点返回，去上一级，收进它自己那张', q); judge(!p.bad.length, '没有报错', p.bad.join('；')); app.clean(); }

// "先后"那段换进快速开始的应用里：说的是图先到，就真的量图和标题各走到哪
{ const app = await run(start.replace(/const recipe = page\([^\n]+\)\n/, bare(of('先后')) + '\n')), p = await visit(app, '/'); console.log('先后'); await p.run('kineko.pace.slow=6;0'); await p.hit('[data-k-door]'); await sleep(420);
  const m = await p.run(`(()=>{const w=kineko.stage.top.win,u=w.p.at(document.timeline.currentTime),far=n=>{const m=w.mind.get(n);if(!m?.path)return null;const a=m.path(0),z=m.path(1),v=m.path(u);return (v[2]-a[2])/(z[2]-a[2])};return[u,far('photo'),far('title')]})()`); judge(m[1] > m[2] + .05 && Math.abs(m[2] - m[0]) < .01, '图比标题先到，标题照样自己移动过去', `窗口走到 ${m[0].toFixed(2)}，图 ${m[1]?.toFixed(2)}，标题 ${m[2]?.toFixed(2)}`); app.clean(); }

// ---------- 三、别的代码块，拼成一个应用 ----------
const stageProps = [['主视觉', 0], ['固定内容', 0], ['速度', 0], ['跟随节拍', 0]].map(([t, n]) => { const s = of(t, n), m = s.match(/^<Stage pages=\{pages\} ([\s\S]+) \/>$/); if (!m) throw new Error(`"${t}"那段不是一个 Stage`); return m[1]; });
const lines = bare(of('在代码里跳转')).split('\n').filter(Boolean), face = bare(of('卡片和整页', 0)), plain = of('卡片和整页', 0, 'css'), lazyOne = bare(of('懒加载')), lazyBody = bare(of('懒加载', 1)), data = start.match(/const recipes = \{[\s\S]*?^\}/m)[0];
const all = `import { createRoot } from "react-dom/client"
import { lazy, Suspense, useEffect, useRef } from "react"
import { back, Door, go, Landing, page, Spot, Stage, useBeat, useCurrentPage, useOpen, usePhase } from "kineko"
${data}
const Logo = ({ className }) => <div id="logo" className={"rounded-full bg-red-500 " + className} />
const Bar = globalThis.bars = { n: 0 }
${bare(of('固定内容', 1)).replace('function TopBar() {', 'function TopBar() { Bar.n++')}
${bare(of('跟随节拍', 1))}
${face}
const photo = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900"><rect width="600" height="900" fill="teal"/><circle cx="300" cy="450" r="120" fill="gold"/></svg>'), dishes = { ramen: { title: "番茄牛肉拉面", photo } }
${bare(of('卡片和整页', 1))}
const Dish = () => <main className="min-h-full bg-white p-12 pt-20">${of('卡片和整页', 3)}<button id="back" onClick={back}>返回</button></main>
${bare(of('主视觉', 1)).replace('function Home', 'function Start')}
const log = globalThis.log = [], useLog = n => useEffect(() => { log.push(n + " 开"); return () => log.push(n + " 收") }, [])
const title = "普通标题", Phase = () => <i id="phase">{usePhase()}</i>
const List = () => useLog("列表") ?? <main className="min-h-full bg-stone-50 p-12"><style>{${JSON.stringify(plain)}}</style><Dot /><div id="one">${of('从卡片打开')}</div><div id="two">${of('随主视觉打开')}</div><div id="three">${of('普通链接')}</div><div id="four">${of('速度', 1)}</div><div id="five">${of('卡片和整页', 2)}</div>
  ${lines.map((l, i) => `<button id="go${i}" onClick={() => { ${l} }}>${i}</button>`).join('')}<a id="toabout" href={about.url()}>关于</a><a id="tostep" href={step.url({ dish: "ramen", n: 2 })}>步骤</a><a id="tolazy" href={later.url({ id: "curry" })}>晚到</a><div id="six"><Door to={half} params={{ id: "ramen" }} prepare={false} /></div></main>
const Recipe = ({ id }) => useLog("菜谱") ?? <main className="min-h-full bg-white p-12"><Landing className="flex items-center gap-8" /><p>{recipes[id].time}</p><Phase /><button id="back" onClick={back}>返回</button></main>
const Menu = () => <main className="min-h-full bg-white p-12"><Spot className="size-24" /><p>全部分类在这里</p><button id="back" onClick={back}>返回</button></main>
const About = () => <main className="min-h-full bg-white p-12"><h1>关于</h1><button id="back" onClick={back}>返回</button></main>
const Step = ({ dish, n }) => <main className="min-h-full bg-white p-12"><p id="step">{dish} 第 {n} 步</p>${of('主视觉', 2)}<button id="back" onClick={back}>返回</button></main>
${of('先后')}
${of('连续点击')}
${of('入场动画')}
const dish = page("/dishes/:id", { view: Dish, card: DishCard })
${of('上一级')}
${lazyOne.replace('const recipe', 'const later').replace('"/recipes/:id"', '"/later/:id"')}
${lazyBody.replace('function Recipe', 'function Half')}
const half = page("/half/:id", { view: Half, card: RecipeCard })
const list = page("/list", { view: List }), start = page("/", { view: Start }), miss = page("*", { view: () => <p id="miss">没有这一页</p> }), home = start, pages = [start, list, recipe, menu, about, step, later, half, dish, miss]
createRoot(document.getElementById("root")).render(<Stage pages={pages} ${stageProps.join(' ')} />)`;
if (process.env.SHOW) console.log(all);
const app = await run(all, { 'recipe.jsx': `import { Landing } from "kineko"\nexport default ({ id }) => <main className="min-h-full bg-white p-12"><Landing className="flex gap-8" /><p id="late">{id} 的做法晚到了</p></main>`, 'steps.jsx': `await new Promise(r => setTimeout(r, 400))\nexport default ({ id }) => <p id="steps">{id} 的步骤到了</p>` }), p = await visit(app, '/list'); console.log('别的代码块');
const go = async (sel, wait = 60) => { await p.hit(sel); await sleep(wait); const k = await p.kind(); await p.calm(); return k; }, home = async () => { await p.run(`kineko.stage.back();0`); await p.calm(); };
judge(await p.font('#one h2') !== '36px' && !/40 分钟/.test(await p.run(`${'kineko.stage.top.win.page'}.querySelector('#one').textContent`)), '收起时：字是小的，useOpen 是 false，时间不显示', await p.font('#one h2'));
await sleep(900); judge(await p.run('log.join("，")') === '列表 开' && await p.run('[...kineko.stage.scenes.values()].some(s=>s.phase.v==="ready")'), '提前搭好的整页，useEffect 还没跑', await p.run('log.join("，")'));
let k = await go('#one [data-k-door]'); judge(await p.run('log.join("，")') === '列表 开，菜谱 开', '点开才跑；底下那一页的卡片正开着，它不停', await p.run('log.join("，")')); await p.run(`kineko.stage.enter({href:new URL('/about',location.href).href,lead:'none'});0`); await p.calm(300); const slept = await p.run('log.join("，")'); await home(); await sleep(200); judge(/菜谱 收/.test(slept) && (await p.run('log.at(-1)')).endsWith('开'), '被盖住的停下来，回来再跑一遍', await p.run('log.join("，")')); await home(); await p.run('log.length=0;0');
k = await go('#one [data-k-door]'); judge(/来 card/.test(k) && await p.font('[data-part=title]') === '36px' && (await p.text()).match(/40 分钟/g)?.length === 2 && await p.run(`kineko.stage.top.win.page.querySelector('#phase').textContent`) === 'rest', '卡片带路；打开以后用 CSS 写的大字，useOpen 显示时间；usePhase 是 rest', `${k} ${await p.font('[data-part=title]')} ${await p.text()}`); await go('#back');
{ await p.run('kineko.pace.slow=6;0'); await p.hit('#five [data-k-door]'); await sleep(420); const live = await p.run(`['photo','title','save'].filter(n=>kineko.stage.top.win.mind.get(n)?.path).join()`); await p.run('kineko.pace.slow=1;0'); await p.calm(900); const r = await p.run(`(()=>{const q=n=>{const r=kineko.stage.top.win.page.querySelector('[data-part='+n+']').getBoundingClientRect();return[r.left,r.top,r.right,r.bottom].map(Math.round)};return{photo:q('photo'),title:q('title'),save:q('save')}})()`); judge(live === 'photo,title,save' && r.photo[2] - r.photo[0] > 600 && r.title[1] >= r.photo[3] && r.title[0] === r.photo[0] && r.save[2] === r.photo[2], '一行变成上图下字：三样都走过去，按钮留在右边', JSON.stringify(r)); await go('#back'); }
k = await go('#two [data-k-door]'); judge(/来 anchor/.test(k) && await p.where() === '/menu' && await p.size('#logo') === 96, '主视觉带路；空位写在平常排版里也占地方，主视觉照它的大小', `${k}，宽 ${await p.size('#logo')}`); await home();
judge(await p.size('#logo') === 0, '没留空位的页面，主视觉收起来', String(await p.size('#logo'))); k = await go('#three a'); judge(/来 none/.test(k) && await p.where() === '/recipes/ramen', '普通链接：没人带路', k); await home();
for (const [i, want, path] of [[0, 'none', '/recipes/ramen'], [1, 'anchor', '/menu']]) { k = await go('#go' + i); judge(k.includes('来 ' + want) && await p.where() === path, `在代码里跳转：${lines[i]}`, k); await home(); }
await go('#go0'); await p.run(`${lines[2].replace('back', 'kineko.stage.back')};0`); await p.calm(); judge(await p.where() === '/list', '在代码里返回', await p.where());
const quick = async sel => { await p.hit(sel); await sleep(50); const ms = await p.run('Math.round(kineko.stage.top.win.anims[0].effect.getTiming().duration-200)'); await p.calm(); await home(); return ms; }, a = await quick('#one [data-k-door]'), z = await quick('#four [data-k-door]'); judge(Math.abs(z / a - 1.2 / 1.5) < .05, '快慢：全局 1.2，单个入口 1.5，单个的优先', `${a} 毫秒和 ${z} 毫秒`);
await p.hit('#toabout'); await sleep(60); const own = await p.run('kineko.stage.top.mine?.length'); await p.calm(); judge(own === 1 && await p.where() === '/about', '自己写入场：动画交给了引擎', String(own)); await home();
await go('#tostep'); judge(/ramen 第 2 步/.test(await p.text()), '两个参数都到了', await p.text()); { const r = await p.run(`(()=>{const r=document.querySelector('#logo').getBoundingClientRect();return[r.width,innerWidth-r.right,innerHeight-r.bottom].map(Math.round)})()`), at = await p.run(`(()=>{const r=document.querySelector('#logo').getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2]})()`); await tap(p, ...at); await p.calm(); const w = await p.where(); judge(r.join() === '64,24,24' && w === '/list', '主视觉停在右下角，点它返回', `${r} ${w}`); await go('#tostep'); } await p.open('/steps/ramen/2'); await sleep(700); await go('#back'); judge(await p.where() === '/recipes/ramen', '直接打开的一步，返回去它的上一级', await p.where());
await p.open('/list'); { await p.hit('#six [data-k-door]'); await sleep(200); const early = await p.text(); await sleep(900); await p.calm(); const late = await p.text(); judge(/加载中/.test(early) && /番茄/.test(early) && /步骤到了/.test(late), '只对正文懒加载：卡片先在，正文显示加载状态，到了再换', `${early.slice(0, 40)} → ${late.slice(0, 40)}`); } await p.open('/list'); await go('#tolazy', 10); await sleep(300); judge(/curry 的做法晚到了/.test(await p.text()), '按需加载', await p.text());
await p.open('/'); await p.run('window.nav0 = document.querySelector("nav");0'); const cur = await p.run(`document.querySelector('nav [aria-current=page]')?.textContent`); judge(await p.size('#logo') === 256, '主视觉站在空位上，照空位的大小', String(await p.size('#logo'))); const at = await p.run(`(()=>{const r=document.querySelector('#logo').getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2]})()`); await tap(p, ...at); await sleep(60); k = await p.kind(); await p.calm(); judge(/来 anchor/.test(k) && await p.where() === '/menu', '点主视觉，做 onPress 里写的事', k);
judge(await p.run('nav0 === document.querySelector("nav")') && await p.run(`document.querySelector('nav').getBoundingClientRect().top`) === 0, '固定内容在顶上，换页不重建'); judge(await p.run(`document.querySelector('nav [aria-current]')`) === null && cur === '首页', 'useCurrentPage：只有在首页时标亮首页', `在首页时标亮：${cur}`); await p.open('/nowhere'); judge(await p.size('#miss') !== null, 'page("*") 兜住别的地址'); judge(await p.run('kineko.beat.bpm') === 120, '节拍交给了引擎', String(await p.run('kineko.beat.bpm'))); judge(!p.bad.length, '没有报错', p.bad.join('；'));
const left = code.filter(b => !b.used && !b.code.includes('path, options') && !b.code.includes('page, params')); judge(!left.length, '每一段代码都跑到了', left.map(b => b.title).join('、'));
for (const c of cleanup) await c(); app.clean(); console.log(bad ? `  ${bad} 条没过` : '  全过'); process.exit(bad ? 1 : 0);
