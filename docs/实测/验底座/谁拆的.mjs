// node 谁拆的.mjs <node_modules>：同一次换页，五种写法各拆几个、建几个、圆盘还是不是原来那个
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
import { cleanup, open, sleep } from '../浏览器.mjs';
const here = import.meta.dirname, nm = path.resolve(process.argv[2]), pn = path.join(nm, '.pnpm'), rd = path.join(pn, fs.readdirSync(pn).find(d => /^rolldown@\d/.test(d)), 'node_modules/rolldown');
const { rolldown } = await import(pathToFileURL(path.join(rd, 'dist/index.mjs')));
const make = await rolldown({ input: path.join(here, '谁拆的.jsx'), platform: 'browser', logLevel: 'silent', resolve: { modules: ['node_modules', nm], alias: { kineko: path.join(here, '../舞台.jsx') } }, transform: { define: { 'process.env.NODE_ENV': '"production"' } } });
const js = (await make.generate({ format: 'esm', codeSplitting: false })).output[0].code; await make.close();
const b = await open({ '/app.js': js, '*': '<!doctype html><meta charset=utf-8><div id=root></div><script type=module src=/app.js></script>' });
const show = r => `拆 ${String(r.拆).padStart(3)}，建 ${String(r.建).padStart(3)}，跑 ${String(r.跑).padStart(3)}，睡 ${String(r.睡).padStart(3)}；圆盘${r.同一个 && r.数 === '3' ? '还是原来那个' : `换了一个，数从 3 变成 ${r.数}`}`;
const live = 'for(const m of all)if(!m.node.isConnected)all.delete(m);';
const step = async (p, act) => { await p.run(live + 'window.d0=document.querySelector("#disc");window.was=[...all];for(const k in n)n[k]=0;0'); await p.run(act + ';0'); await sleep(1300); return p.run('(()=>{const 拆=was.filter(m=>!m.node.isConnected).length;return{...n,拆,睡:n.停-拆,同一个:document.querySelector("#disc")===d0,数:document.querySelector("#disc").textContent,在:location.pathname}})()'); };
const ways = [['全套', '每一页自己搭全套，没有外壳', 'go("b")', 'go("a")'], ['路由', '路由（React Router）加外壳，平常的写法', 'go("/b")', 'go("/")'], ['同页换参数', '路由，同一种页面换参数：1 号歌到 2 号歌', 'go("/songs/2")', 'go("/songs/1")', 'go("/songs/1")'], ['留着', 'React 自带的 Activity，旧页留着', 'go("b")', 'go("a")'], ['舞台', '我们的舞台', 'document.querySelector("#door .k-hit").click()', 'history.back()']];
// 数的是次数，不是时间，五个窗口一起跑互不碍事
const lines = await Promise.all(ways.map(async ([way, 名, 去, 回, 起]) => {
  const p = await b.page('/?way=' + way, 1, true); await sleep(400); if (起) { await p.run(起 + ';0'); await sleep(300); }
  for (let i = 0; i < 3; i++) { await p.run('document.querySelector("#disc").click();0'); await sleep(40); }
  const out = [await step(p, 去), await step(p, 回), await step(p, 去)]; await p.close(); return `${名}\n    头一回去：${show(out[0])}\n    回来　　：${show(out[1])}\n    再去　　：${show(out[2])}`;
}));
console.log(lines.join('\n')); for (const c of cleanup) await c(); process.exit();
