// node 上限.mjs <node_modules>：换掉 React 最多能省多少。同一份内容、同一套样式，点开和返回各量主线程忙多久。
// "手写"是把 React 画出来的网页原样存成模板，换页时直接复制模板塞进去，没有任何框架。再好的框架也快不过它，所以它和 React 的差，就是换框架最多能省的。
import { cleanup, median, open, sleep } from '../浏览器.mjs'; import { project } from '../装包.mjs';
const reps = +(process.env.REPS ?? 10), n = +(process.env.N ?? 24), nm = process.argv[2], [plain, ours] = await Promise.all([project(nm, { app: '开销对照.jsx', lib: '不用库.jsx' }), project(nm, { app: '开销对照.jsx' })]);
const css = [...(await (async () => { const fs = await import('node:fs'), path = await import('node:path'); return fs.readdirSync(path.join(plain.dist, 'assets')).filter(f => f.endsWith('.css')).map(f => fs.readFileSync(path.join(plain.dist, 'assets', f), 'utf8')); })())].join('\n');
let html = ''; const by = (req, res) => { const u = new URL(req.url, 'http://x'); if (u.pathname.startsWith('/hand')) { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(html); } const from = (req.headers.referer ?? '') + req.url; (/ours/.test(from) ? ours : plain).serve(req, res); };
const b = await open({ '*': by }), view = { width: 1200, height: 800, deviceScaleFactor: 1, mobile: false };
const start = async url => { const p = await b.page('/blank-' + url.length, 1, true); await p.cdp('Performance.enable'); await p.cdp('Emulation.setDeviceMetricsOverride', view); await p.cdp('Page.enable'); await p.cdp('Page.navigate', { url: `http://127.0.0.1:${b.port}${url}` }); await sleep(900); return p; };
// 先让 React 画一遍，把两页的网页存下来
const s = await start(`/?n=${n}`), grab = () => s.run('(()=>{const e=document.querySelector("[data-k-stage]");return{html:e.innerHTML,css:[...document.head.querySelectorAll("style")].map(x=>x.textContent).join("\\n")}})()'), home = await grab(); await s.run('document.querySelector("[data-testid=t4] .k-hit").click();0'); await sleep(400); const song = await grab(); await s.close();
html = `<!doctype html><meta charset=utf-8><style>${home.css}</style><style>${css}</style><body><div id=root><div data-k-stage></div></div><template id=h>${home.html}</template><template id=s>${song.html}</template><script>
const keep=new URLSearchParams(location.search).has('keep'),st=document.querySelector('[data-k-stage]'),make=id=>document.getElementById(id).content.cloneNode(true),has={};
const show=at=>{if(!keep)return st.replaceChildren(make(at));for(const k in has)has[k].style.display=k===at?'':'none';if(!has[at]){const d=document.createElement('div');d.append(make(at));d.style.display='contents';st.append(d);has[at]=d}else has[at].style.display='contents'};
document.addEventListener('click',e=>{e.target.closest('[aria-label=喜欢]')?.classList.toggle('text-rose-500')});
navigation.addEventListener('navigate',e=>{if(!e.canIntercept)return;const at=new URL(e.destination.url).pathname.startsWith('/tracks')?'s':'h';e.intercept({handler:async()=>show(at)})});show('h')</script>`;
const kinds = { 手写: '/hand?', '手写，旧页留着': '/hand?keep', React: `/?n=${n}`, 'React，旧页留着': `/?n=${n}&keep`, 我们的: `/?n=${n}&ours` }, names = Object.keys(kinds), data = {}, P = {};
for (const k of names) { P[k] = await start(kinds[k]); data[k] = { 点开: [], 返回: [], 节点: await P[k].run('document.querySelectorAll("[data-k-stage] *").length') }; }
const get = async p => Object.fromEntries((await p.cdp('Performance.getMetrics')).result.metrics.map(m => [m.name, m.value])), act = async (k, js) => { const p = P[k], a = await get(p); await p.run(js + ';0'); await sleep(k === '我们的' ? 1000 : 260); const z = await get(p); return (z.TaskDuration - a.TaskDuration) * 1000; };
// 头一回不算：要现编译。之后五种轮着来，谁也不总排第一
for (let i = 0; i <= reps; i++) for (const k of names.map((_, j) => names[(i + j) % names.length])) { const a = await act(k, 'document.querySelector("[data-testid=t4] .k-hit").click()'), z = await act(k, 'history.back()'); if (i) { data[k].点开.push(a); data[k].返回.push(z); } }
const f = a => `${median(a).toFixed(1).padStart(5)}（${Math.min(...a).toFixed(1)} 到 ${Math.max(...a).toFixed(1)}）`;
console.log(`${n} 张卡片，每样 ${reps} 趟，主线程忙多少毫秒，中位数（最小到最大）`); for (const k of names) console.log(`  ${k}\t点开 ${f(data[k].点开)}\t返回 ${f(data[k].返回)}\t首页节点 ${data[k].节点}`);
for (const c of cleanup) await c(); plain.clean(); ours.clean(); process.exit();
