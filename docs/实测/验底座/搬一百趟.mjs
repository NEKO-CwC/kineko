// node 搬一百趟.mjs <node_modules>：活卡片在列表和整页之间来回一百趟，随机时刻打断。普通的 React 写法当对照，手写的 DOM 当底
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url'; import { cleanup, open, sleep } from '../浏览器.mjs';
const here = import.meta.dirname, nm = path.resolve(process.argv[2]), pn = path.join(nm, '.pnpm'), { rolldown } = await import(pathToFileURL(path.join(pn, fs.readdirSync(pn).find(d => /^rolldown@\d/.test(d)), 'node_modules/rolldown/dist/index.mjs')));
const pack = async (lib, env) => { const m = await rolldown({ input: path.join(here, '搬一百趟.jsx'), platform: 'browser', logLevel: 'silent', resolve: { modules: ['node_modules', nm], alias: { kineko: path.join(here, '..', lib) } }, transform: { define: { 'process.env.NODE_ENV': `"${env}"` } } }), c = (await m.generate({ format: 'esm', codeSplitting: false })).output[0].code; await m.close(); return c; };
const [ours, plain] = await Promise.all([pack('舞台.jsx', 'production'), pack('不用库.jsx', 'production')]), html = s => `<!doctype html><meta charset=utf-8><div id=root></div><script type=module src=/${s}.js></script>`;
const hand = '<!doctype html><meta charset=utf-8><style>@keyframes turn{to{rotate:360000deg}}</style><div id=A><div id=f><input id=text><i id=spin style="display:inline-block;width:20px;height:20px;animation:turn 1000s linear infinite"></i><em id=count>0</em></div></div><div id=B></div><script>window.me=1;window.n={建:1,拆:0};window.add=()=>{count.textContent=+count.textContent+1};window.swap=()=>{const f=document.getElementById("f");(f.parentNode.id==="A"?B:A).moveBefore(f,null)}</script>';
const b = await open({ '/ours.js': ours, '/plain.js': plain, '/hand': hand, '*': (q, r) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(html(/way=plain/.test(q.url + (q.headers.referer ?? '')) ? 'plain' : 'ours')); } });
const look = '(()=>{const t=document.querySelector("#text"),s=document.querySelector("#spin"),a=s?.getAnimations()[0];return{me:window.me,建:n.建,字:t?.value,选:t&&[t.selectionStart,t.selectionEnd].join("-"),同一个框:t===window.t0,起:a&&Math.round(a.startTime??-1),同一段动画:!!a&&a===window.a0,数:+document.querySelector("#count")?.textContent,坏:window.bad?.length??0,在:location.pathname}})()';
let seed = 7; const rnd = m => (seed = (seed * 48271) % 2147483647) % m;
const one = async (名, url, go) => {
  const p = await b.page(url, 1, true); await sleep(600); await p.run('window.t0=document.querySelector("#text");t0.value="写到一半";t0.focus();t0.setSelectionRange(1,3);window.a0=document.querySelector("#spin").getAnimations()[0];0'); await sleep(80); const was = await p.run(look); let added = 0;
  for (let i = 0; i < 100; i++) { await go(p, i); if (rnd(3) === 0) { await p.run('add();0'); added++; } await sleep(30 + rnd(90)); }
  await sleep(1100); const now = await p.run(look), same = k => (JSON.stringify(was[k]) === JSON.stringify(now[k]) ? '在' : `变了（${was[k]} → ${now[k]}）`);
  console.log(`${名}\n    一共建过 ${now.建} 次；写到一半的字${same('字')}，选中的${same('选')}，输入框${now.同一个框 ? '是原来那个' : '换了一个'}，转着的动画${now.同一段动画 && was.起 === now.起 ? '没断' : '断了'}；自己的数该是 ${added}，实际 ${now.数}；报错 ${now.坏} 次`); await p.close();
};
const jump = (p, i) => p.run(i % 2 ? 'history.back();0' : 'document.querySelector("[data-testid=x] .k-hit").click();0');
// 对照组不打断、也不在旁边增删，条件更宽松
await Promise.all([one('手写的 DOM，浏览器自带的 moveBefore', '/hand', p => p.run('swap();0')), one('平常的 React 写法', '/?way=plain', jump), one('我们的舞台，另外随机更新外层、在旁边插进和删掉别的卡片', '/', async (p, i) => { await jump(p, i); const k = rnd(4); if (k === 1) await p.run('tick();0'); if (k === 2) await p.run(`edit(l=>l.includes('n${i}')?l:['n${i}',...l]);0`); if (k === 3) await p.run(`edit(l=>l.filter(v=>v==='x'||v==='c'||${i}%3!==0));0`); })]);
for (const c of cleanup) await c(); process.exit();
