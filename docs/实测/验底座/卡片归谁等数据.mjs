// node 卡片归谁等数据.mjs <node_modules>：同上，开着的时候列表页自己又去等数据，或者自己报错
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url'; import { cleanup, open, sleep } from '../浏览器.mjs';
const here = import.meta.dirname, nm = path.resolve(process.argv[2]), pn = path.join(nm, '.pnpm'), { rolldown } = await import(pathToFileURL(path.join(pn, fs.readdirSync(pn).find(d => /^rolldown@\d/.test(d)), 'node_modules/rolldown/dist/index.mjs')));
const pack = async env => { const m = await rolldown({ input: path.join(here, '卡片归谁等数据.jsx'), platform: 'browser', logLevel: 'silent', resolve: { modules: ['node_modules', nm] }, transform: { define: { 'process.env.NODE_ENV': `"${env}"` } } }), c = (await m.generate({ format: 'esm', codeSplitting: false })).output[0].code; await m.close(); return c; }, [prod, dev] = await Promise.all([pack('production'), pack('development')]);
const b = await open({ '/p.js': prod, '/d.js': dev, '*': (q, r) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(`<!doctype html><meta charset=utf-8><div id=root></div><script type=module src=/${/strict/.test(q.url) ? 'd' : 'p'}.js></script>`); } });
for (const [q, 名] of [['', '生产版'], ['?strict', '开发版加严格模式']]) {
  const p = await b.page('/' + q, 1, true); await sleep(400); await p.run('document.querySelector("#text").value="写到一半";document.getElementById("slot").moveBefore(document.getElementById("box"),null);cleaned=0;0');
  const at = 'JSON.stringify({盒子在整页里:!!document.querySelector("#slot #box"),看得见:document.querySelector("#box")?.checkVisibility()??false,字:document.querySelector("#text")?.value,收场被叫了:cleaned,那时外壳还在:window.shellThere,列表在等:!!document.querySelector("#loading"),报错:bad.length})';
  await p.run('wait(300);0'); await sleep(120); console.log(`${名}\n  列表正在等数据：${await p.run(at)}`); await sleep(400); console.log(`  数据到了　　　：${await p.run(at)}`); await p.run('blow();0'); await sleep(120); console.log(`  列表自己报错　：${await p.run(at)}`); await p.close();
}
for (const c of cleanup) await c(); process.exit();
