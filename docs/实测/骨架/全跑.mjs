// node 全跑.mjs <node_modules>
// 运行全部检查，约八分钟。ONLY=骨架,乱改 只运行指定的几项，SEED 指定随机种子
// 分两组并行。再多开浏览器会让点击延迟，产生误报
import { spawn } from 'node:child_process'; import path from 'node:path';
const nm = process.argv[2], only = process.env.ONLY?.split(','), seed = process.env.SEED ?? String(1000 + Math.floor(Math.random() * 9000) * 10), wide = { W: 1600, H: 900, ONLY: '卡片去,卡片回,接着听' };
const lanes = [
  [['骨架', '点、退、打断、历史、渲染几次'], ['半路变', '动画半路上内容变了'], ['跟得上', '外面的和里面的是一个东西，滚的时候跟手'], ['平常事', '键盘、弹窗、自动聚焦、标题、直接写的字'], ['预备', '按下时先备好：看不出来，能退回去，松开接得上'], ['乱改', `随机点、退、删、换排版，种子从 ${seed} 起`, {}, ['8', '15', seed]]],
  [['逐帧', '头尾两格，两倍屏，深色', { DPR: 2 }], ['逐帧', '头尾两格，1.5 倍屏，浅色', { DPR: 1.5, SCHEME: 'light', ...wide }], ['逐帧', '头尾两格，1.5 倍屏，深色', { DPR: 1.5, ...wide }], ['逐帧', '头尾两格，外框和大图，两倍屏', { DPR: 2, SET: '排版' }], ['逐帧', '头尾两格，按住再松，两倍屏', { DPR: 2, HOLD: 120, ONLY: '卡片去,接着听' }], ['逐帧', '头尾两格，按住再松，外框和大图，1.5 倍屏', { DPR: 1.5, HOLD: 120, SET: '排版', ONLY: '外框去,卡片外框去,会裁去,大图去' }], ['逐帧', '头尾两格，外框和大图，1.5 倍屏', { DPR: 1.5, SET: '排版', W: 1440, H: 900 }], ['掉头', '半路被打断的那一刻，前后逐块比'], ['换手', '路上删卡片，前后逐块比'], ['严丝合缝', '窗口的板和边框，路上有没有缝']],
];
let bad = 0; const t0 = Date.now(); await Promise.all(lanes.map(async (lane, k) => { for (const [name, what, env = {}, args = []] of lane) {
  if (only && !only.includes(name)) continue; const t = Date.now(), set = { ...process.env, SHOT: `/tmp/kineko-all/${k}-${name}-${Object.values(env).join('-').replace(/[^\w.\u4e00-\u9fff-]/g, '')}` }; delete set.ONLY; for (const x in env) set[x] = String(env[x]);
  const { code, text } = await new Promise(done => { let text = ''; const p = spawn(process.execPath, [path.join(import.meta.dirname, name + '.mjs'), nm, ...args], { env: set }); for (const s of [p.stdout, p.stderr]) s.on('data', d => { text += d; }); p.on('close', code => done({ code, text })); });
  const wrong = text.split('\n').filter(l => /^\s*坏/.test(l)), odd = text.match(/出事 ([1-9]\d*) 轮/), ok = !code && !wrong.length && !odd && /全过|出事 0 轮/.test(text), n = (text.match(/^\s*过 /gm) ?? []).length; if (!ok) bad++;
  console.log(`${ok ? '过' : '坏'}  ${name}：${what}。${n ? `${n} 条` : text.split('\n')[0]}，${Math.round((Date.now() - t) / 1000)} 秒`); if (!ok) console.log((wrong.length ? wrong.slice(0, 8) : text.trim().split('\n').slice(-12)).map(l => '      ' + l.trim().slice(0, 300)).join('\n'));
} })); console.log(`${bad ? `${bad} 支没过` : '全过'}，一共 ${Math.round((Date.now() - t0) / 1000)} 秒`); process.exit(bad ? 1 : 0);
