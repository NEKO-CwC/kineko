// 只听本机，对外由 tailscale 转。/ 是小样，每次都读最新的，改完刷新就能看到；/old 是上一版小样，拿来对比。
// 后面再给一个装好依赖的 node_modules，就把应用也挂上：/new/ 是照技术架构搭的骨架，/cinema/ 是没见过它的 AI 只看使用文档搭的小影院，/cinema2/ 是另一个 AI 照改过的文档重新搭的，/cinema3/ 是同一个应用换一种叠法（小的从大图下面穿过），留着对比，/react/ 是上一版原型，/plain/ 是同一个应用什么都不用。启动时构建，改了要重启。
//   node docs/实测/挂出去.mjs 8124 [node_modules] [量具把数记到哪个文件]
// 给了文件名，页面里就装一个量具：点一下多久出画面、断在哪一刻、几扇在动、报没报错，连同浏览器、显卡和屏幕大小发回来，只记在这台机器上。
// 端口还被上一份占着就先建好等着，上一份一停马上接上：换新的一份时页面不断线。/try/ 是以前拿来对比的地址，转到 /new/。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { project } from './装包.mjs';
const pages = { '/': '舞台小样.html', '/old': '旧小样.html' }, [, , port = 8124, modules, log] = process.argv, apps = {};
const slow = `<label id="k-slow" style="position:fixed;left:12px;bottom:12px;z-index:9999;display:flex;gap:6px;align-items:center;font:13px system-ui;padding:6px 12px;border-radius:99px;background:Canvas;color:CanvasText;box-shadow:0 1px 6px #0003"><input type="checkbox"> 放慢 5 倍</label><script>{const i=document.querySelector('#k-slow input'),set=()=>{kineko.pace.slow=i.checked?5:1};i.onchange=()=>{try{sessionStorage.slow=i.checked?1:''}catch{}set()};addEventListener('load',()=>{try{i.checked=!!sessionStorage.slow}catch{}set()})}</script>`;
const gauge = `<script>{const say=o=>navigator.sendBeacon('/log',JSON.stringify({页:location.pathname,...o}));
addEventListener('error',e=>say({报错:String(e.message).slice(0,300)}));addEventListener('unhandledrejection',e=>say({报错:String(e.reason?.stack??e.reason).slice(0,300)}));
addEventListener('load',()=>setTimeout(()=>{let card=null;try{const g=document.createElement('canvas').getContext('webgl'),x=g?.getExtension('WEBGL_debug_renderer_info');card=x?g.getParameter(x.UNMASKED_RENDERER_WEBGL):null;g?.getExtension('WEBGL_lose_context')?.loseContext()}catch{}const t=[];requestAnimationFrame(function f(n){t.push(n);t.length<41?requestAnimationFrame(f):say({浏览器:navigator.userAgent,窗口:innerWidth+'x'+innerHeight+'@'+devicePixelRatio,屏幕:screen.width+'x'+screen.height,核:navigator.hardwareConcurrency,显卡:card,每帧:+((t[40]-t[0])/40).toFixed(2),从容:!matchMedia('(prefers-reduced-motion: reduce)').matches})})},1500));
let slow=0;new PerformanceObserver(l=>{for(const e of l.getEntries())if(e.name==='click'||e.name==='pointerup')slow=Math.max(slow,e.duration)}).observe({type:'event',durationThreshold:16});let long=[];try{new PerformanceObserver(l=>{for(const e of l.getEntries())long.push(Math.round(e.duration))}).observe({type:'long-animation-frame'})}catch{}
let last=-1e9;navigation.addEventListener('navigate',e=>{const t0=performance.now();if(t0-last<50)return;last=t0;const from=location.pathname,to=new URL(e.destination.url).pathname,t=[],k=globalThis.kineko;slow=0;long=[];let n=0,m=0;requestAnimationFrame(function f(x){const S=k?.stage;if(S?.scenes){const l=[...S.scenes.values()].filter(s=>s.win?.moving);n=Math.max(n,l.length);m=Math.max(m,...l.map(s=>s.win.anims.length))}t.push(x);if(x-t0<800)return requestAnimationFrame(f);const g=t.slice(1).map((v,i)=>v-t[i]),mid=g.slice().sort((a,b)=>a-b)[g.length>>1],cut=g.map((v,i)=>[Math.round(t[i]-t0),Math.round(v)]).filter(c=>c[1]>1.8*mid);setTimeout(()=>say({从:from,到:to,怎么走:e.navigationType,慢放:k?.pace?.slow??1,第一格:Math.round(t[0]-t0),画了:t.length,最长断:Math.round(Math.max(...g)),断过两格以上:cut.length,断在:cut.slice(0,20),点到出画面:slow,长活:long.slice(0,6),几扇在动:n,动画条数:m}),200)})})}</script>`;
// 骨架：底色直接写在网页里，跟着系统的深浅，脚本没到之前也不闪白
const ground = `<style>html{background:oklch(.985 .003 90)}@media(prefers-color-scheme:dark){html{background:oklch(.2 .005 280)}}</style><script>globalThis.BASE='/new'</script>`;
if (modules) { const app = await project(modules, { base: '/new/', app: '骨架/小应用.jsx', inject: ground + slow + (log ? gauge : '') }); app.clean(); apps.new = app; }
if (modules) await Promise.all(Object.entries({ react: '舞台.jsx', plain: '不用库.jsx' }).map(async ([name, lib]) => { const app = await project(modules, { base: `/${name}/`, lib, inject: (name === 'react' ? slow : '') + (log ? gauge : '') }); app.clean(); apps[name] = app; }));
// 没见过它的 AI 只看使用文档搭的小影院：替它在 Stage 上补一个地址前缀，好和别的应用挂在一起；卡片外层的 data-state 后来改名 data-card，第一份跟着换。别的一个字没动
if (modules) await Promise.all([['cinema', '小影院'], ['cinema2', '小影院-第二次'], ['cinema3', '小影院-第二次', '数据/2026-12-24-跟随/从下面穿过/react.jsx']].map(async ([name, dir, lib]) => {
  const own = path.join(import.meta.dirname, '数据/2026-12-24-外人试', dir); if (!fs.existsSync(own)) return; const files = Object.fromEntries(fs.readdirSync(own, { recursive: true }).filter(f => fs.statSync(path.join(own, f)).isFile()).map(f => [f, fs.readFileSync(path.join(own, f), 'utf8').replaceAll('data-[state=open]', 'data-[card=open]')]));
  files['main.jsx'] = files['main.jsx'].replace(/<Stage(?=\s)/, `<Stage base="/${name}"`); const app = await project(modules, { base: `/${name}/`, lib, files, inject: slow + (log ? gauge : '') }); app.clean(); apps[name] = app;
}));
const web = http.createServer((req, res) => {
  const p = new URL(req.url, 'http://x').pathname, name = p.split('/')[1], app = apps[name]; if (name === 'try') { res.writeHead(302, { location: p.replace('/try', '/new') }); return res.end(); }
  if (log && p === '/log' && req.method === 'POST') { let s = ''; req.on('data', d => { s += d; if (s.length > 2e4) req.destroy(); }); return req.on('end', () => { try { fs.appendFileSync(log, JSON.stringify({ 时间: new Date().toLocaleTimeString('zh-CN', { hour12: false }), ...JSON.parse(s) }) + '\n'); } catch {} res.writeHead(204); res.end(); }); }
  if (app) { if (p !== `/${name}`) return app.serve(req, res); res.writeHead(302, { location: `/${name}/` }); return res.end(); }
  const file = pages[p]; if (!file) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); res.end(fs.readFileSync(path.join(import.meta.dirname, file)));
});
const up = () => web.listen(+port, '127.0.0.1'); web.on('error', e => { if (e.code !== 'EADDRINUSE') throw e; if (!web.told) { web.told = true; console.log('建好了，等端口'); } setTimeout(up, 100); }); web.on('listening', () => console.log(`挂好了：${['/', '/old', ...Object.keys(apps).map(k => `/${k}/`)].join(' ')}，端口 ${port}`)); up();
