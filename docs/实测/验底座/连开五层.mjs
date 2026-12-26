// node 连开五层.mjs <node_modules>：随机进退一百次，每次停下来数一数谁还醒着。只看次数，不看时间
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url'; import { cleanup, open, sleep } from '../浏览器.mjs';
const here = import.meta.dirname, nm = path.resolve(process.argv[2]), pn = path.join(nm, '.pnpm'), { rolldown } = await import(pathToFileURL(path.join(pn, fs.readdirSync(pn).find(d => /^rolldown@\d/.test(d)), 'node_modules/rolldown/dist/index.mjs')));
const m = await rolldown({ input: path.join(here, '连开五层.jsx'), platform: 'browser', logLevel: 'silent', resolve: { modules: ['node_modules', nm] }, transform: { define: { 'process.env.NODE_ENV': '"production"' } } }), js = (await m.generate({ format: 'esm', codeSplitting: false })).output[0].code; await m.close();
const b = await open({ '/app.js': js, '*': '<!doctype html><meta charset=utf-8><div id=root></div><script type=module src=/app.js></script>' });
const drive = `(async seed=>{const rnd=m=>(seed=(seed*48271)%2147483647)%m,wait=ms=>new Promise(r=>setTimeout(r,ms)),q=s=>document.querySelector(s),r={换了几次:0,最深:0,最上面的卡没在走:0,最上面的页没在走:0,垫在下面的页还在走:0,更下面的页还在走:0,该睡的卡还在走:0,点了没记住:0,读到的不对:0},clicks={};
for(let k=0;k<100;k++){const to=Math.max(0,Math.min(5,at+(rnd(5)<3?1:-1)-(rnd(8)===0?1:0)));if(to===at)continue;goto(to);await wait(8);place();await wait(8);r.换了几次++;r.最深=Math.max(r.最深,at);const face=at-1;if(face>=0){q('#c'+face).click();clicks[face]=(clicks[face]??0)+1;}
await wait(12);t.卡={};t.行={};await wait(130);const A=at;if(face>=0&&!(t.卡[face]>=2))r.最上面的卡没在走++;if(!(t.行[A]>=5))r.最上面的页没在走++;if(t.行[A-1])r.垫在下面的页还在走++;for(let i=0;i<A-1;i++)if(t.行[i]){r.更下面的页还在走++;break}for(const i in t.卡)if(+i!==face&&+i!==A){r.该睡的卡还在走++;break}
for(const i in clicks)if(+q('#c'+i).dataset.n!==clicks[i]){r.点了没记住++;break}if(face>=0&&q('#c'+face).dataset.from!=='第'+face+'页')r.读到的不对++;}
r.有没有重新建过=Object.values(t.建).some(v=>v>1);r.报错=bad.length;return r})`;
for (const [way, 名] of [['页里', '卡片写在自己的页里，只挪盒子'], ['最外层', '卡片由最外层渲染（现在的做法）']]) { const out = await Promise.all([3, 17].map(async seed => { const p = await b.page('/?way=' + way, 1, true); await sleep(250); const r = await p.run(`${drive}(${seed})`); await p.close(); return r; })); console.log(名); for (const r of out) console.log('  ' + Object.entries(r).map(([k, v]) => `${k} ${v}`).join('，')); }
for (const c of cleanup) await c(); process.exit();
