// node 多久.mjs <node_modules>
// 每种切换从动手到第一帧交出去，主线程要干多少活。量的是处理器时间，不含等屏幕刷新、被别的程序打断的时间，机器忙的时候也比得出高低。
// 需要单独运行，约一分钟。REPS 次数，SET=影院 换成有真图片的应用，LIB=../旧稿/旧库/骨架/react.jsx 量以前的原型
import fs from 'node:fs'; import path from 'node:path'; import { cleanup, median, open, sleep } from '../浏览器.mjs'; import { project } from '../装包.mjs';
const nm = process.argv[2], reps = +(process.env.REPS ?? 7), film = process.env.SET === '影院', dir = path.join(import.meta.dirname, '../数据/2026-12-24-外人试/小影院-第二次');
const app = await project(nm, { lib: process.env.LIB, ...(film ? { files: Object.fromEntries(fs.readdirSync(dir).filter(f => /\.(jsx?|css)$/.test(f)).map(f => [f, fs.readFileSync(path.join(dir, f), 'utf8')])) } : { app: '骨架/小应用.jsx' }) }); app.clean();
const b = await open({ '*': app.serve }, ['--window-size=1470,888', '--force-device-scale-factor=2']), f1 = v => v.toFixed(1), KIND = { UpdateLayoutTree: '样式', Layout: '排版', PrePaint: '绘制', Paint: '绘制', Layerize: '绘制', Commit: '提交' }, rows = {};
const CARD = `[...document.querySelectorAll('[data-k-door]')].filter(e=>e.checkVisibility({visibilityProperty:true})&&!e.closest('[inert]'))[${film ? 3 : 1}]`, one = s => `document.querySelector('${s}')`;
// 第一帧要画的都准备好的那一刻打一个记号：平常是 apply 结束，按下时备好的是 release 结束
const MARK = `{const S=Object.getPrototypeOf(kineko.stage),W=Object.getPrototypeOf(kineko.stage.top.win);for(const [o,k] of [[S,'apply'],[W,'release']])if(o[k]){const f=o[k];o[k]=function(...a){const r=f.apply(this,a);performance.mark('shown');return r}}}0`;
for (const [url, steps] of [[film ? '/films' : '/songs', [['打开卡片，按住 90 毫秒再松', CARD, 90], ['收回卡片'], ['打开卡片，一点就松', CARD, 0], ['收回卡片']]], ...(film ? [] : [['/menu', [['主视觉带路', one('[data-testid=to-list]'), 90], ['主视觉带路，返回'], ['整页切换', one('header a[href="/about"]'), 90], ['整页切换，返回']]]])]) {
  const p = await b.page(url, 1, true), ev = [], on = d => { if (d.method === 'Tracing.dataCollected') for (const e of d.params.value) ev.push(e); }, mouse = (type, [x, y], more) => p.cdp('Input.dispatchMouseEvent', { type, x, y, ...more }), L = { button: 'left', clickCount: 1 }, done = [];
  await p.cdp('Emulation.setDeviceMetricsOverride', { width: 1470, height: 801, deviceScaleFactor: 0, mobile: false }); await sleep(2000); await p.run(MARK); b.events.add(on);
  await b.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { recordMode: 'recordAsMuchAsPossible', includedCategories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'toplevel', 'blink.user_timing'] } });
  for (let i = 0; i <= reps; i++) for (const [name, el, hold] of steps) {
    if (!el) await p.run(`performance.mark('go');history.back();0`);
    else { const at = await p.run(`(()=>{const r=(${el}).getBoundingClientRect();return[r.left+r.width*.6,r.top+r.height*.5]})()`); await mouse('mouseMoved', at); await sleep(500); await p.run(`performance.mark('go');0`); if (hold) { await mouse('mousePressed', at, L); await sleep(hold); await mouse('mouseReleased', at, L); } else await Promise.all([mouse('mousePressed', at, L), mouse('mouseReleased', at, L)]); }
    done.push(i ? name : null); await sleep(850);
  }
  const end = new Promise(r => { const g = d => { if (d.method === 'Tracing.tracingComplete') { b.events.delete(g); r(); } }; b.events.add(g); }); await b.send('Tracing.end'); await end; b.events.delete(on);
  const goes = ev.filter(e => e.name === 'go' && e.cat === 'blink.user_timing').sort((x, y) => x.ts - y.ts), { pid, tid } = goes[0], main = ev.filter(e => e.pid === pid && e.tid === tid).sort((x, y) => x.ts - y.ts || (y.dur ?? 0) - (x.dur ?? 0));
  // 一段时间里最外层的任务，处理器时间加起来
  const work = (l, from, to) => { const out = []; for (const e of l) if (e.ph === 'X' && /RunTask$/.test(e.name) && e.ts + e.dur > from && e.ts < to && !(out.length && out.at(-1).ts + out.at(-1).dur > e.ts)) out.push(e); return out; }, cpu = l => l.reduce((n, e) => n + (e.tdur ?? e.dur), 0) / 1000;
  done.forEach((name, i) => {
    const l = main.filter(e => e.ts >= goes[i].ts && e.ts < (goes[i + 1]?.ts ?? Infinity)), type = t => l.find(e => e.name === 'EventDispatch' && e.args?.data?.type === t), from = type('pointerup')?.ts ?? goes[i].ts, shown = l.find(e => e.name === 'shown' && e.ts > from), commit = shown && l.find(e => e.name === 'Commit' && e.ph === 'X' && e.ts > shown.ts); if (!name || !commit) return;
    const to = commit.ts + commit.dur, parts = {}; for (const e of l) if (KIND[e.name] && e.ph === 'X' && e.ts >= from && e.ts < to) parts[KIND[e.name]] = (parts[KIND[e.name]] ?? 0) + (e.tdur ?? e.dur) / 1000;
    parts.els = l.reduce((n, e) => n + (e.name === 'UpdateLayoutTree' && e.ts >= from && e.ts < to ? e.args.elementCount ?? 0 : 0), 0); const down = type('pointerdown'), early = down ? work(l, down.ts, from).filter(e => e.ts + e.dur <= from) : []; (rows[name] ??= []).push({ all: cpu(work(l, from, to)), ...parts, early: cpu(early), long: Math.max(0, ...early.map(e => e.dur)) / 1000 });
  });
  await p.close();
}
console.log(`每样 ${reps} 次，中位数，单位毫秒`);
for (const [name, l] of Object.entries(rows)) { const m = k => f1(median(l.map(r => r[k] ?? 0))), v = l.map(r => r.all).sort((x, y) => x - y); console.log(`  ${name}：到第一帧要干 ${m('all')}（${f1(v[0])} 到 ${f1(v.at(-1))}），其中样式 ${m('样式')}（重算 ${Math.round(median(l.map(r => r.els)))} 个元素）、排版 ${m('排版')}、绘制 ${m('绘制')}、提交 ${m('提交')}${+m('early') > 3 ? `；按住的时候先干了 ${m('early')}，最长一段 ${m('long')}` : ''}`); }
for (const f of cleanup) await f(); process.exit();
