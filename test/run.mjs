// 引擎的检查。用法：HEADED=1 node test/run.mjs <node_modules> [哪一份，默认全部] [只跑名字里有这几个字的]
//          node test/run.mjs <node_modules> 看 [哪个小应用，默认 app] [端口]     自己打开来点
// <node_modules> 里要有 react、react-dom、esbuild。JOBS 是同时开几个浏览器，默认 2
// 一份检查是一个 <名字>.mjs，还 T（名字 → 要跑的）；APP 写明用哪个小应用，不写就是 app
import { serve, suite } from './lab.mjs'
const [, , NM, what, only, port] = process.argv, FILES = ['ways', 'flow', 'door', 'rest', 'tell', 'site', 'keep', 'visit', 'paint', 'extend', 'crops', 'owner']
if (what === '看') { const srv = await serve(NM, { app: only ?? 'app', port: +(port ?? 4191) }); console.log('打开 ' + srv.url); await new Promise(() => {}) }
const byApp = new Map(); for (const f of FILES) if (!what || what === f || what === '全部') { const { T, APP = 'app' } = await import(`./${f}.mjs`); if (!byApp.has(APP)) byApp.set(APP, new Map()); for (const [n, t] of T) byApp.get(APP).set(n, t) }
let bad = 0; try { for (const [app, all] of byApp) { const srv = await serve(NM, { app }); try { bad += await suite(all, srv, only) } finally { srv.close() } } } catch (e) { bad++; console.error(e) } process.exit(bad ? 1 : 0)
