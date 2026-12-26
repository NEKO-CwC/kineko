// 音乐的钟（AudioContext）和屏幕的钟，一分钟差多少。不出声，只看两个钟。node 两个钟.mjs，要 50 秒
import { open, sleep, cleanup } from './浏览器.mjs';
const b = await open({ '*': '<!doctype html>' }, ['--window-size=600,400', '--autoplay-policy=no-user-gesture-required']), p = await b.page('/', 1, true);
const r = await p.run(`(async()=>{const c=new AudioContext();await c.resume();const n=c.createConstantSource();n.offset.value=0;n.connect(c.destination);n.start();await new Promise(r=>setTimeout(r,1500));const l=[];for(let i=0;i<48;i++){const s=c.getOutputTimestamp();l.push([s.contextTime*1000,s.performanceTime]);await new Promise(r=>setTimeout(r,1000))}return{l,采样:c.sampleRate,延迟:[c.baseLatency,c.outputLatency],状态:c.state,出口:c.sinkId}})()`);
const l = r.l.filter(x => x[1] > 0), mx = l.reduce((s, x) => s + x[1], 0) / l.length, my = l.reduce((s, x) => s + x[0], 0) / l.length, k = l.reduce((s, x) => s + (x[1] - mx) * (x[0] - my), 0) / l.reduce((s, x) => s + (x[1] - mx) ** 2, 0), off = l.map(x => x[0] - my - k * (x[1] - mx));
console.log(`采样率 ${r.采样}，延迟 ${r.延迟.map(v => (v * 1000).toFixed(1)).join(' / ')} 毫秒，${r.状态}；量了 ${((l.at(-1)[1] - l[0][1]) / 1000).toFixed(0)} 秒，音乐的钟每分钟比屏幕的${k > 1 ? '快' : '慢'} ${Math.abs((k - 1) * 60000).toFixed(2)} 毫秒；读数自己来回抖 ${Math.max(...off.map(Math.abs)).toFixed(2)} 毫秒`);
for (const c of cleanup) await c(); process.exit();
