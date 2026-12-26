// node 卡片归谁.mjs <node_modules>：卡片就写在列表页里，组件不搬，只挪盒子。列表给的东西读不读得到、点击传不传得回去、谁还醒着
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url'; import { cleanup, open, sleep } from '../浏览器.mjs';
const here = import.meta.dirname, nm = path.resolve(process.argv[2]), pn = path.join(nm, '.pnpm'), { rolldown } = await import(pathToFileURL(path.join(pn, fs.readdirSync(pn).find(d => /^rolldown@\d/.test(d)), 'node_modules/rolldown/dist/index.mjs')));
const m = await rolldown({ input: path.join(here, '卡片归谁.jsx'), platform: 'browser', logLevel: 'silent', resolve: { modules: ['node_modules', nm] }, transform: { define: { 'process.env.NODE_ENV': '"production"' } } }), js = (await m.generate({ format: 'esm', codeSplitting: false })).output[0].code; await m.close();
const b = await open({ '/app.js': js, '*': '<!doctype html><meta charset=utf-8><div id=root></div><script type=module src=/app.js></script>' });
console.log('卡片写在列表页里，点开以后只挪盒子，不搬组件：');
const lines = await Promise.all([['Activity', '列表页用 React 的 Activity 藏'], ['css', '列表页只在浏览器那层藏（content-visibility）']].map(async ([way, 名]) => {
  const p = await b.page('/?way=' + way, 1, true); await sleep(300); await p.run('document.querySelector("#text").value="写到一半";0'); await p.run('enter()'); await sleep(100);
  const r = await p.run(`(async()=>{const wait=ms=>new Promise(r=>setTimeout(r,ms)),q=s=>document.querySelector(s),o={};o.在整页里=!!q('#slot #box');o.看得见=q('#box').checkVisibility({visibilityProperty:true,contentVisibilityAuto:true});o.读到=q('#from').textContent;give('列表后来改的');await wait(300);o.后来=q('#from').textContent;const t=ticks,r=rows;await wait(500);o.卡片的定时器=ticks-t;o.别的行的定时器=rows-r;heard=0;const c=performance.now();q('#like').click();while(q('#like').textContent!=='已喜欢'&&performance.now()-c<3000)await wait(4);o.点喜欢等了=Math.round(performance.now()-c);o.列表听到点击=heard;return o})()`); await p.run('leave();0'); await sleep(200);
  const z = await p.run('({建:built,字:document.querySelector("#text").value,回到原处:!!document.querySelector("#home #box")})'); await p.close();
  return `  ${名}\n    看得见 ${r.看得见}；读到列表给的值：${r.读到}，列表改了以后：${r.后来}；点击传到列表 ${r.列表听到点击} 次；点"喜欢"等了 ${r.点喜欢等了} 毫秒\n    半秒里卡片的定时器走了 ${r.卡片的定时器} 下（该 10 下左右），被盖住的 20 行走了 ${r.别的行的定时器} 下（该 0）；收回去：建过 ${z.建} 次，字还在 ${z.字 === '写到一半'}，回到原处 ${z.回到原处}`;
})); console.log(lines.join('\n')); for (const c of cleanup) await c(); process.exit();
