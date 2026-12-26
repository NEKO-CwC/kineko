// 同一个小影院，一份照原样，一份在 between 里把标题、简介、收藏也写上（写了就照飞）。同一刻各拍一张
import { cleanup, click, open, sleep } from '../../../浏览器.mjs';
import { project } from '../../../装包.mjs';
import fs from 'node:fs'; import path from 'node:path';
const NM = process.env.NM, src = import.meta.dirname + '/../../2026-12-24-外人试/小影院', out = process.env.OUT ?? '/tmp', fly = process.argv[2] === 'fly', back = process.argv[3] === 'back';
const files = Object.fromEntries(fs.readdirSync(src).map(f => [f, fs.readFileSync(path.join(src, f), 'utf8')]));
if (fly) { const a = 'between: { poster: [0, 0.6] }'; if (!files['pages.jsx'].includes(a)) throw 1; files['pages.jsx'] = files['pages.jsx'].replace(a, 'between: { poster: [0, 0.6], title: [0, 1], blurb: [0, 1], favorite: [0, 1] }'); }
const app = await project(NM, { lib: '骨架/react.jsx', files }); app.clean(); const W = 1200, H = 760, b = await open({ '*': app.serve }, [`--window-size=${W},${H}`]), p = await b.page('/films'); await p.cdp('Page.enable'); await p.cdp('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false }); await sleep(1500);
// 不看钟，把动画按进度钉住再拍，两份才好比
await p.run('kineko.pace.slow=40'); const VIS = "e.checkVisibility({visibilityProperty:true})&&!e.closest('[inert]')"; const at = await p.run(`(()=>{const r=[...document.querySelectorAll('[data-k-door]')].filter(e=>${VIS})[1].getBoundingClientRect();return[r.left+300,r.top+r.height/2]})()`);
if (back) { await p.run('kineko.pace.slow=1'); await click(p, ...at); await sleep(1500); await p.run('kineko.pace.slow=40;history.back()'); } else click(p, ...at); await sleep(400);
const us = back ? [.85, .5, .3, .2, .1, .03] : [.03, .1, .2, .3, .5, .85];
for (const [i, u] of us.entries()) { const got = await p.run(`(async()=>{const s=[...kineko.stage.scenes.values()].find(s=>s.win.moving&&s.win.kind==='card'),a=s.win.anims;clearTimeout(s.win.timer);const D=a[0].effect.getTiming().duration;let lo=0,hi=D;const at=t=>s.win.p.at((a[0].startTime??document.timeline.currentTime)+t);if(a.some(x=>x.playState!=='paused'))window.T0??=a[0].startTime;const f=t=>s.win.p.at(T0+t);for(let k=0;k<40;k++){const m=(lo+hi)/2;(${back}?f(m)>${u}:f(m)<${u})?lo=m:hi=m}for(const x of a){x.pause();x.currentTime=lo}await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return f(lo)})()`); fs.writeFileSync(`${out}/${fly ? '照飞' : '原样'}${back ? '回' : '去'}-${i + 1}.png`, Buffer.from((await p.cdp('Page.captureScreenshot', { format: 'png' })).result.data, 'base64')); }
for (const f of cleanup) await f(); process.exit();
