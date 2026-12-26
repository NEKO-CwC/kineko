import { cleanup, open, sleep } from './浏览器.mjs'; import { project } from './装包.mjs';
const app = await project(process.argv[2], { app: '换歌换速.jsx', lib: '舞台.jsx' }), b = await open({ '*': app.serve });
for (const [q, 名] of [['?out', 'BPM 放在 React 外面'], ['?in', 'BPM 跟着歌，放在 React 里']]) { const p = await b.page('/' + q, 1, true); await sleep(400); const r = await p.run(`(async()=>{seen.length=0;const shown=[],o=new MutationObserver(()=>shown.push(disc.textContent));o.observe(disc,{characterData:true,subtree:true,childList:true});go();await new Promise(r=>setTimeout(r,500));return{渲染:[...seen],画出过:[...new Set(shown)]}})()`); console.log(`  ${名}：圆盘渲染 ${r.渲染.length} 次（${r.渲染.join(' → ')}），屏幕上先后是 ${r.画出过.join(' → ')}`); }
for (const c of cleanup) await c(); app.clean(); process.exit();
