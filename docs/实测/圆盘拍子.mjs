// 圆盘里放 BPM，圆盘自己改它：和 React 打不打架，谁重新渲染，跳动断不断。
// node 圆盘拍子.mjs <node_modules>。应用是 圆盘拍子.jsx，底下是 舞台.jsx，舞台一个字没改。
// ONLY=写法,飞,大块,严格,两边,录屏,换晚 只跑哪几段。写法里的毫秒数要单独跑才算数，别的可以一起跑。
import fs from 'node:fs';
import path from 'node:path';
import { cleanup, open, sleep, tap, median } from './浏览器.mjs';
import { project } from './装包.mjs';

const only = process.env.ONLY?.split(','), run = k => !only || only.includes(k), nm = process.argv[2], here = import.meta.dirname, inject = `<script>${fs.readFileSync(path.join(here, '数渲染.js'), 'utf8')}</script>`;
const app = await project(nm, { app: '圆盘拍子.jsx', lib: '舞台.jsx', names: true, inject }), b = await open({ '/blank': '<!doctype html>', '*': app.serve }, ['--window-size=1300,900']);
let bad = 0; const out = {}, judge = (ok, what, got = '') => { if (!ok) bad++; console.log(`  ${ok ? '过' : '坏'}  ${what}${got === '' ? '' : `：${got}`}`); };
const start = async (qs, at = '/') => { const p = await b.page(`${at}?${qs}`, 1, true); await p.cdp('Performance.enable'); await p.cdp('Emulation.setDeviceMetricsOverride', { width: 1300, height: 850, deviceScaleFactor: 1, mobile: false }); await sleep(900); return p; };
const mid = (p, sel) => p.run(`(()=>{const r=[...document.querySelectorAll(${JSON.stringify(sel)})].find(e=>e.checkVisibility()&&!e.closest('[inert]')).getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2]})()`);
const who = p => p.run(`({一共:renders.total,白跑:renders.wasted,都有谁:Object.fromEntries(Object.entries(renders.by).map(([k,v])=>[k,v.次数]))})`), names = r => Object.entries(r.都有谁).map(([k, v]) => `${k} ${v}`).join('、') || '没有';
const cost = async p => Object.fromEntries((await p.cdp('Performance.getMetrics')).result.metrics.map(m => [m.name, m.value]));
// 圆环现在走到一拍的几成；它一拍多少毫秒
const ring = `(()=>{const a=document.querySelector('[data-ring]').getAnimations()[0],t=a.effect.getComputedTiming();return{走到:t.progress,一拍:t.duration/a.playbackRate}})()`;

// ---------- 一、四种写法，圆盘上点一下加号 ----------
if (run('写法')) { console.log('  圆盘上点一下加号，BPM 从 120 到 130。台上有：圆盘和顶栏各写着一个 BPM，21 样东西跟着跳，24 张卡片');
for (const [mode, name] of [['line', '数字用 useBpm，跳动用 useBeat'], ['mixed', '数字走 context，跳动用 useBeat'], ['context', '数字和跳动都走 context，Provider 单独包一层'], ['top', '数字和跳动都走 context，状态放在最外层']]) {
  const p = await start(`mode=${mode}`), r = out[mode] = {};
  await p.run('renders.reset()'); const x = await cost(p); await sleep(1000); const y = await cost(p); r.跳一秒 = { ...(await who(p)), 算样式: y.RecalcStyleCount - x.RecalcStyleCount, 主线程忙: +((y.TaskDuration - x.TaskDuration) * 1000).toFixed(1) };
  await p.run('renders.reset()'); await tap(p, ...(await mid(p, '#like'))); await sleep(200); r.圆盘自己的状态 = await who(p);
  // 真的点一下，看点完以后的第一帧里，两处数字和跳动是不是都换了
  await p.run(`renders.reset();addEventListener('click',()=>requestAnimationFrame(()=>{window.first={圆盘:num.textContent,顶栏:top_.textContent,一拍:${ring}.一拍}}),{capture:true,once:true});window.top_=document.querySelector('#top');0`);
  await tap(p, ...(await mid(p, '#up'))); await sleep(300); r.点加号 = await who(p); r.第一帧 = await p.run('first');
  // 同一帧里换速度，换之前和换之后各走到几成
  r.换的那一下 = await p.run(`new Promise(r=>requestAnimationFrame(async()=>{const a=${ring};document.querySelector('#up').click();await 0;await 0;const b=${ring};r({之前:a.走到,之后:b.走到,一拍:b.一拍})}))`);
  // 连着改六十次，像拖一个旋钮
  await p.run('renders.reset()'); const u = await cost(p); r.拖 = await p.run(`new Promise(r=>{let i=0;const f=()=>{if(i++===60)return r(i-1);document.querySelector(i%2?'#up':'#down').click();requestAnimationFrame(f)};requestAnimationFrame(f)})`); await sleep(100); const v = await cost(p), n = await who(p); r.拖 = { 改了: r.拖, 渲染: n.一共, 每次忙: +((v.TaskDuration - u.TaskDuration) * 1000 / r.拖).toFixed(2) };
  const jump = Math.min(Math.abs(r.换的那一下.之后 - r.换的那一下.之前), 1 - Math.abs(r.换的那一下.之后 - r.换的那一下.之前)); r.跳了几成 = +jump.toFixed(3); r.跟着跳的 = await p.run('[...document.querySelectorAll("[data-ring],[data-dot]")].filter(e=>e.checkVisibility()).length');
  console.log(`  ${name}\n    什么都不点，跳一秒：渲染 ${r.跳一秒.一共} 次，算样式 ${r.跳一秒.算样式} 次，主线程忙 ${r.跳一秒.主线程忙} 毫秒\n    点圆盘自己的计数：渲染 ${r.圆盘自己的状态.一共} 次（${names(r.圆盘自己的状态)}）\n    点加号：渲染 ${r.点加号.一共} 次（${names(r.点加号)}）；第一帧里圆盘写 ${r.第一帧.圆盘}、顶栏写 ${r.第一帧.顶栏}、一拍 ${r.第一帧.一拍.toFixed(0)} 毫秒\n    换速度那一下，跳动错开 ${(jump * 100).toFixed(1)}% 拍；连着改 60 次，每次渲染 ${(r.拖.渲染 / 60).toFixed(1)} 次、主线程忙 ${r.拖.每次忙} 毫秒`);
  await p.close();
}
const o = out.line; judge(o.跳一秒.一共 === 0, '跳着不动它，React 一次都不渲染', `${o.跳一秒.一共} 次`); // 第一回写的标准是 2 次，写错了：圆环长在圆盘里面，圆盘重新渲染，它也跟着跑一次。那 20 个跟着跳的、24 张卡片、页面，一次都不许跑
  judge(o.点加号.一共 === 3 && o.点加号.都有谁.Disc === 1 && o.点加号.都有谁.Num === 1 && o.点加号.都有谁.Clocked === 1, '改 BPM，只有圆盘（连它里面的圆环）和顶栏的数字渲染', names(o.点加号));
judge(o.第一帧.圆盘 === '130' && o.第一帧.顶栏 === '130' && Math.abs(o.第一帧.一拍 - 60000 / 130) < .5, '数字和跳动在同一帧里换'); judge(o.跳了几成 < .002, '换速度，跳动不错开', `${(o.跳了几成 * 100).toFixed(1)}% 拍`);
judge(out.context.跳了几成 > .02 || out.top.跳了几成 > .02, '反例抓住了：把速度写进样式的，换速度会错开', `${(out.context.跳了几成 * 100).toFixed(1)}%、${(out.top.跳了几成 * 100).toFixed(1)}% 拍`); }

// ---------- 二、飞到一半改 BPM ----------
if (run('飞')) { const p = await start('mode=line'); await p.run(`window.disc=document.querySelector('#disc');renders.reset()`); await tap(p, ...(await mid(p, '[data-testid=card-1]'))); await sleep(180);
  const r = out.飞 = await p.run(`new Promise(r=>requestAnimationFrame(async()=>{const k=document.querySelector('.k-anchor'),all=()=>[k,k.firstElementChild].flatMap(e=>e.getAnimations()),a=all(),t=a.map(x=>x.startTime);renders.reset();document.querySelector('#up').click();await 0;await 0;const c=all();r({几条:a.length,还是那几条:a.length===c.length&&a.every((x,i)=>x===c[i]&&x.startTime===t[i]&&x.playState==='running'),渲染:renders.total,都有谁:Object.keys(renders.by)})}))`);
  await sleep(1500); const [x, y] = await mid(p, '#disc'), [sx, sy, w] = await p.run(`(()=>{const r=[...document.querySelectorAll('.k-page i.absolute')].find(e=>e.checkVisibility()).getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2,r.width]})()`); const size = await p.run(`document.querySelector('#disc').getBoundingClientRect().width`);
  judge(r.几条 >= 3 && r.还是那几条, '圆盘飞到一半改 BPM，正在飞的动画一条没动', `${r.几条} 条，渲染 ${r.渲染} 次（${r.都有谁.join('、')}）`); judge(Math.hypot(x - sx, y - sy) < 1 && Math.abs(size - w) < 1, '照样停在空位上', `差 ${Math.hypot(x - sx, y - sy).toFixed(1)} 像素，大小 ${size.toFixed(0)}，空位 ${w}`); judge(await p.run('disc===document.querySelector("#disc")'), '还是同一个圆盘');
  // ---------- 三、收起来的页面，拍子也停；回来以后接得上 ----------
  const away = await p.run('({在跳:tempo.moving.size,写数字:tempo.told.size})'); await p.run('history.back()'); await sleep(1500); const back = await p.run(`(()=>{const v=[...tempo.moving].map(a=>a.effect.getComputedTiming().progress);return{在跳:v.length,最早:Math.min(...v),最晚:Math.max(...v)}})()`); out.收起来 = { away, back };
  judge(away.在跳 === 2 && away.写数字 === 3, '进了歌曲页，列表里那 20 个就不跳了', `还在跳 ${away.在跳} 个，写着数字的 ${away.写数字} 处`); judge(back.在跳 === 21 && back.最晚 - back.最早 < .001, '退回列表，21 个又在同一拍上', `最早最晚差 ${((back.最晚 - back.最早) * 100).toFixed(2)}% 拍`); await p.close(); }

// ---------- 四、React 正在一小段一小段地渲染一大块，做到一半改 BPM ----------
if (run('大块')) { console.log('  六十行、每行忙 4 毫秒，用 startTransition 慢慢渲染，做到一半改 BPM');
for (const [mode, name] of [['raw', '反例：渲染的时候直接读外面的值'], ['line', 'useBpm'], ['context', 'context']]) for (const what of mode === 'raw' ? ['read'] : ['read', 'lone']) {
  const p = await start(`mode=${mode}`, '/big'), r = out[`大块-${mode}-${what}`] = await p.run(`new Promise(done=>{let max=0,last=performance.now(),stop=false;const f=()=>{const t=performance.now();max=Math.max(max,t-last);last=t;stop||requestAnimationFrame(f)};requestAnimationFrame(f);setTimeout(()=>{const t0=performance.now();show('${what}');setTimeout(()=>document.querySelector('#up').click(),120);const look=()=>{const l=[...document.querySelectorAll('#big li')];if(l.length<60)return setTimeout(look,20);const took=performance.now()-t0;setTimeout(()=>{stop=true;done({几行:l.length,写着:[...new Set(l.map(e=>e.dataset.n))],圆盘写着:num.textContent,最长一次没画面:Math.round(max),一共:Math.round(took)})},200)};look()},300)})`);
  console.log(`    ${name}${what === 'lone' ? '，那一大块不看 BPM' : ''}：行里写着 ${what === 'lone' ? '（不写数字）' : r.写着.join(' 和 ')}，圆盘写着 ${r.圆盘写着}；屏幕最长 ${r.最长一次没画面} 毫秒没更新，一共 ${r.一共} 毫秒`); await p.close();
}
judge(out['大块-raw-read'].写着.length > 1, '反例抓住了：同一屏出现两个 BPM', out['大块-raw-read'].写着.join('、')); judge(out['大块-line-read'].写着.length === 1, '用 useBpm，同一屏只有一个数', out['大块-line-read'].写着.join('、'));
  // 那六十行已经在屏幕上，每行都写着 BPM。把"改 BPM"标成不急的，看还能不能切开做
  for (const [mode, name] of [['line', 'useBpm'], ['context', 'context']]) { const p = await start(`mode=${mode}`, '/big'), r = out[`在屏幕上-${mode}`] = await p.run(`new Promise(done=>{show('read');const wait=()=>{if(document.querySelectorAll('#big li').length<60)return setTimeout(wait,50);setTimeout(()=>{let max=0,last=performance.now(),stop=false;const f=()=>{const t=performance.now();max=Math.max(max,t-last);last=t;stop||requestAnimationFrame(f)};requestAnimationFrame(f);setTimeout(()=>gently(130),60);const look=()=>{if(document.querySelector('#big li:last-child').dataset.n!=='130')return setTimeout(look,20);setTimeout(()=>{stop=true;done({写着:[...new Set([...document.querySelectorAll('#big li')].map(e=>e.dataset.n))],最长一次没画面:Math.round(max)})},150)};look()},300)};wait()})`); await p.close(); }
  console.log(`  那六十行都在屏幕上、每行都写着 BPM，改的时候说明"不急"：useBpm 最长 ${out['在屏幕上-line'].最长一次没画面} 毫秒没画面，context ${out['在屏幕上-context'].最长一次没画面} 毫秒`); judge(out['在屏幕上-line'].最长一次没画面 > 150 && out['在屏幕上-context'].最长一次没画面 < 60, '放在外面的值，跟着它渲染的东西多了会卡，标成不急也没用'); }

// ---------- 五、严格模式 ----------
if (run('严格')) { const dev = await project(nm, { app: '圆盘拍子.jsx', lib: '舞台.jsx', dev: true, inject }), d = await open({ '*': dev.serve }, ['--window-size=1300,900']), p = await d.page('/?mode=line&strict', 1, true); await sleep(1200); const r = out.严格 = await p.run('({在跳:tempo.moving.size,写数字:tempo.told.size,真的在动:document.getAnimations().filter(a=>a.playState==="running").length})'); judge(r.在跳 === 21 && r.写数字 === 2 && r.真的在动 === 21, '开发版加严格模式，登记的不多不少', `在跳 ${r.在跳}，写数字 ${r.写数字}，真的在动 ${r.真的在动}`); dev.clean(); }

// ---------- 六、同一个地方两边都写 ----------
if (run('两边')) { const p = await start('mode=line&clash'), size = () => p.run(`Math.round(document.querySelector('#disc').getBoundingClientRect().width)`), a = await size(); await p.run(`navigation.navigate('/song/1');0`); await sleep(1500); const c = await size(); await p.run('hold(true);0'); await sleep(200); const e = await size(); out.两边都写 = { 列表: a, 歌曲: c, 用的人写了缩放: e }; judge(Math.abs(e - c * .9) < 1.5, '在 Anchor 身上写 scale，应该在引擎给的大小上再缩一点', `歌曲页是 ${c}，写了 0.9 倍以后是 ${e}，应该是 ${Math.round(c * .9)}`); await p.close(); }

// ---------- 七、真录屏：换速度那一下、主线程卡住 400 毫秒，圆环一张一张有多大 ----------
if (run('录屏')) { console.log('  录下来的每一张真画面，量圆环多宽，倒推它走到一拍的几成，和该走到的比'); const tool = await b.page('/blank', 1, true);
  for (const [mode, name] of [['line', 'useBeat'], ['context', '反例：速度写进样式'], ['frame', '反例：脚本每帧去改']]) {
    const p = await start(`mode=${mode}`), got = [], take = d => { if (d.method !== 'Page.screencastFrame' || d.sessionId !== p.session) return; b.send('Page.screencastFrameAck', { sessionId: d.params.sessionId }, p.session); got.push({ t: d.params.metadata.timestamp * 1000, d: d.params.data }); }; b.events.add(take);
    await p.cdp('Page.startScreencast', { format: 'png', everyNthFrame: 1 }); await sleep(900);
    // 从 120 换到 170，过 700 毫秒卡住主线程 400 毫秒
    const at = await p.run(`new Promise(r=>requestAnimationFrame(()=>{const o={零点:performance.timeOrigin,换:document.timeline.currentTime};for(let i=0;i<5;i++)queueMicrotask(()=>document.querySelector('#up').click());setTimeout(()=>{o.卡=performance.now();while(performance.now()<o.卡+400);setTimeout(()=>r(o),500)},700)}))`);
    await p.cdp('Page.stopScreencast'); b.events.delete(take); await p.close(); got.sort((x, y) => x.t - y.t);
    const wide = await tool.run(`(async()=>{const out=[];for(const d of ${JSON.stringify(got.map(f => f.d))}){const i=new Image;i.src='data:image/png;base64,'+d;await i.decode();const c=document.createElement('canvas');c.width=240;c.height=1;const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(i,1076-120,224+30,240,1,0,0,240,1);const a=g.getImageData(0,0,240,1).data,bg=a[1],on=[];for(let x=0;x<240;x++)on.push((bg-a[x*4+1])/bg);const m=Math.max(...on);out.push(on.reduce((s,v)=>s+Math.min(1,Math.max(0,v/m)),0))}return out})()`);
    // 量的是圆心往下 30 像素那一行有多宽，换算回半径，再换算成走到一拍的几成
    const l = got.map((f, i) => ({ t: f.t - at.零点, 走到: (1.15 - Math.hypot(wide[i] / 2, 30) / 64) / .15 })), should = (t, lag) => { const u = t - lag; return u; };
    out[`录屏-${mode}`] = { at, l }; void should;
    const inside = l.filter(f => f.t > at.卡 + 30 && f.t < at.卡 + 400), sizes = new Set(inside.map(f => f.走到.toFixed(2))).size, d = (a, b) => { const x = Math.abs(a - b) % 1; return Math.min(x, 1 - x); };
    // 换速度前后，按各自的速度往前推，看一张张之间有没有多走或少走
    const step = l.slice(1).map((f, i) => { const b0 = l[i], bpm = f.t < at.换 ? 120 : b0.t > at.换 + 40 ? 170 : null; return { t: f.t, 错开: bpm ? d(f.走到, b0.走到 + (f.t - b0.t) * bpm / 60000) : null, 换: !bpm, 实际: ((f.走到 - b0.走到) % 1 + 1) % 1, 最多该走: (f.t - b0.t) * 170 / 60000 }; }), turn = step.filter(s => s.换), worst = Math.max(...turn.map(s => Math.min(Math.max(0, s.实际 - s.最多该走), 1 - s.实际)));
    Object.assign(out[`录屏-${mode}`], { 卡住时几张: inside.length, 卡住时几种大小: sizes, 换的时候错开: +worst.toFixed(3), 平时错开: +median(step.filter(s => s.错开 !== null).map(s => s.错开)).toFixed(3) });
    console.log(`    ${name}：换速度那几张，最多错开 ${(worst * 100).toFixed(0)}% 拍（平时量的误差 ${(out[`录屏-${mode}`].平时错开 * 100).toFixed(0)}%）；主线程卡住的时候录到 ${inside.length} 张，${sizes} 种大小`);
  }
  judge(out['录屏-line'].换的时候错开 < .08 && out['录屏-line'].卡住时几种大小 > 12, '真画面里，换速度不跳，主线程卡住照样跳'); judge(out['录屏-context'].换的时候错开 > .1 && out['录屏-frame'].卡住时几种大小 < 4, '两个反例都抓住了'); await tool.close(); }

// ---------- 八、到点该换速度，主线程正好卡住，换晚了 ----------
if (run('换晚')) { const p = await start('mode=line'), r = out.换晚 = await p.run(`new Promise(r=>requestAnimationFrame(t0=>{const at=t0+200,want=(t)=>((at-tempo.origin)*120+(t-at)*174)/60000,o0=tempo.origin,b=t=>((at-o0)*120+(t-at)*174)/60000;setTimeout(()=>{const e=performance.now()+300;while(performance.now()<e);},150);setTimeout(()=>{const late=performance.now()-at;tempo.set(174,at);requestAnimationFrame(t=>{const p=${ring}.走到,w=((b(document.timeline.currentTime)%1)+1)%1;r({晚了:Math.round(late),差:Math.min(Math.abs(p-w),1-Math.abs(p-w))})})},200)}))`); judge(r.差 < .002, '换晚了，照该换的那一刻补回来', `晚了 ${r.晚了} 毫秒，补完差 ${(r.差 * 100).toFixed(2)}% 拍`); await p.close(); }

if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(out, null, 1));
for (const c of cleanup) await c(); app.clean(); console.log(bad ? `  ${bad} 条没过` : '  全过'); process.exit(bad ? 1 : 0);
