// 检查 kineko 底座的脚本。要 Node 22 以上和本机的 Chrome。每一项讲什么见同目录的 README。
//   node docs/实测/跑.mjs <哪一项> [node_modules]
// 带 React 的几项需要 react、react-dom、react-router 和 rolldown，传一个装好它们的 node_modules 路径。
import http from 'node:http';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const here = import.meta.dirname;
const [what, modules] = process.argv.slice(2);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const median = a => [...a].sort((x, y) => x - y)[a.length >> 1];

// ---- 起一个 Chrome 和一个本地服务器 ----
const cleanup = [];
async function open(routes, flags = ['--window-size=1000,800']) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kineko-'));
  const server = http.createServer((req, res) => {
    const p = new URL(req.url, 'http://x').pathname;
    const body = routes[p] ?? routes['*'] ?? '';
    if (typeof body === 'function') return body(req, res);
    res.writeHead(200, { 'content-type': p.endsWith('.js') ? 'text/javascript' : 'text/html; charset=utf-8' });
    res.end(body);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  // 几个窗口叠在一起时，Chrome 会把被盖住的当成看不见，不再画。要它们一直画
  const proc = spawn(CHROME, ['--headless=new', '--disable-backgrounding-occluded-windows', '--no-first-run', '--remote-debugging-port=0', `--user-data-dir=${dir}`, ...flags, 'about:blank'], { stdio: 'ignore' });
  const gone = new Promise(r => proc.on('exit', r));
  process.setMaxListeners(100); process.on('exit', () => proc.kill());
  let port;
  for (let i = 0; i < 100 && !port; i++) { await sleep(80); try { port = fs.readFileSync(`${dir}/DevToolsActivePort`, 'utf8').split('\n'); } catch {} }
  const ws = new WebSocket(`ws://127.0.0.1:${port[0]}${port[1]}`);
  await new Promise(r => { ws.onopen = r; });
  let id = 0; const waiting = new Map(), events = new Set();
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id) { waiting.get(d.id)(d); waiting.delete(d.id); } else for (const f of events) f(d); };
  const send = (method, params = {}, sessionId) => new Promise(r => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params, sessionId })); });
  const page = async (url, slow = 1, newWindow = false) => {
    const { result: { targetId } } = await send('Target.createTarget', { url: 'about:blank', newWindow });
    const { result: { sessionId } } = await send('Target.attachToTarget', { targetId, flatten: true });
    const cdp = (m, q) => send(m, q, sessionId);
    if (slow > 1) await cdp('Emulation.setCPUThrottlingRate', { rate: slow });
    await cdp('Page.navigate', { url: `http://127.0.0.1:${server.address().port}${url}` });
    await sleep(350);
    const run = async expression => {
      const { result } = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description);
      return result.result.value;
    };
    return { cdp, run, session: sessionId, close: () => send('Target.closeTarget', { targetId }) };
  };
  cleanup.push(async () => { send('Browser.close'); await Promise.race([gone, sleep(3000)]); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); });
  return { page, send, events, port: server.address().port };
}

const rows = n => Array.from({ length: n }, (_, i) => `<div class=row><i class=pic></i><b>Track ${i}</b><span>Someone</span><button>+</button></div>`).join('');
const base = `body{margin:0;font:14px system-ui}.row{display:flex;gap:8px;height:40px;align-items:center}.pic{width:28px;height:28px;background:#ccc}`;

// 原始数据连同机器、版本、代码的指纹一起存下来，谁都能重算。同一分钟里跑两遍也不会互相盖掉。files 是这一项用到的文件，它们的指纹一开跑就记下，途中有人改了也认得出
const print = f => createHash('sha256').update(fs.readFileSync(path.join(here, f))).digest('hex').slice(0, 12), prints = Object.fromEntries(fs.readdirSync(here).filter(f => /\.(jsx|m?js|html)$/.test(f)).map(f => [f, print(f)])), load = os.loadavg();
function save(name, data, files = ['开销对照.jsx', '舞台.jsx', '不用库.jsx', '装包.mjs']) {
  const when = new Date().toLocaleString('sv').replace(/[ :]/g, '-').slice(0, 16), dir = path.join(here, '数据'), ver = p => { try { return JSON.parse(fs.readFileSync(path.join(modules, p, 'package.json'), 'utf8')).version; } catch { return null; } }, used = [...new Set([...files, '数渲染.js', '跑.mjs'])], moved = files.filter(f => !fs.existsSync(path.join(here, f)) || print(f) !== prints[f]);
  fs.mkdirSync(dir, { recursive: true }); let file = path.join(dir, `${when}-${name}.json`); for (let i = 2; fs.existsSync(file); i++) file = path.join(dir, `${when}-${name}-${i}.json`);
  fs.writeFileSync(file, JSON.stringify({ 时间: new Date().toISOString(), 机器: `${os.cpus()[0].model}，${os.cpus().length} 核，${os.platform()} ${os.release()}`, 机器忙不忙: { 开跑时: load, 跑完时: os.loadavg() }, node: process.version, chrome: execFileSync(CHROME, ['--version']).toString().trim(), react: ver('react'), 代码: Object.fromEntries(used.map(f => [f, prints[f]])), ...(moved.length && { 开跑以后被改过: moved }), 数据: data }, null, 1)); console.log(`  原始数据：${path.relative(process.cwd(), file)}${moved.length ? `\n  注意：开跑以后 ${moved.join('、')} 被人改过。指纹记的是开跑那一刻的，要是一开跑就改了，这份数可能对不上` : ''}`);
}
const read = f => fs.readFileSync(path.join(here, f), 'utf8');
// 真的鼠标点一下。gap 是按下到松手隔多久
async function click(p, x, y, { gap = 0, modifiers = 0, button = 'left', count = 1 } = {}) {
  await p.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, modifiers });
  await p.cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button, clickCount: count, modifiers });
  if (gap) await sleep(gap);
  await p.cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button, clickCount: count, modifiers });
}

// 同上，但不等页面回话。主线程卡住时，真人的手也不会等
const tap = (p, x, y, count = 1) => Promise.all(['mouseMoved', 'mousePressed', 'mouseReleased'].map(type => p.cdp('Input.dispatchMouseEvent', { type, x, y, ...(type === 'mouseMoved' ? {} : { button: 'left', clickCount: count }) })));

// ---- 停稳、判词、录屏：关键帧、对照、核对计数器、渲染、抢着走、锚点共用 ----
// 过线标准一律先印出来再量。judge 印一条判定，坏了整个命令就算没过；bad 是不合格的都有谁
const judge = (ok, text, bad = []) => { console.log(`  ${ok ? '过' : '坏'}  ${text}${ok || !bad.length ? '' : `\n        不合格的：${bad.join('；')}`}`); if (!ok) process.exitCode = 1; return ok; };
// 等停稳了再读数：没有走到一半的动画，要数的那个数（js）也不再涨，连着两回问都一样才算。先睡一觉再去问，免得问的次数算进主线程的账
async function settled(p, js = '0', first = 900) {
  await sleep(first); let was = '';
  for (let i = 0; i < 40; i++) {
    const is = await p.run(`JSON.stringify([${js},document.getAnimations().filter(a=>a.playState==='running'&&a.effect?.getComputedTiming().endTime<1e6).length+(globalThis.kineko?[...kineko.wins.values()].filter(w=>w.moving).length:0)])`);
    if (is === was && is.endsWith(',0]')) return; was = is; await sleep(200);
  }
  throw new Error(`等了 ${Math.round(first / 1000 + 8)} 秒还没停稳，这个数不能要`);
}
// 同一个 Chrome 里再摆一份应用，自己一个端口。给的东西和 open 一样，也可以直接给一个接请求的函数
const serveAt = routes => new Promise(r => {
  const plain = (req, res) => { const p = new URL(req.url, 'http://x').pathname; res.writeHead(200, { 'content-type': p.endsWith('.js') ? 'text/javascript' : 'text/html; charset=utf-8' }); res.end(routes[p] ?? routes['*'] ?? ''); };
  const s = http.createServer(typeof routes === 'function' ? routes : plain); s.listen(0, '127.0.0.1', () => r(s.address().port));
});
// act 的这段时间里，浏览器自己记的流水账
async function traced(b, cats, act) {
  const all = [], take = d => { if (d.method === 'Tracing.dataCollected') all.push(...d.params.value); }; b.events.add(take);
  await b.send('Tracing.start', { traceConfig: { includedCategories: cats }, transferMode: 'ReportEvents' }); await act();
  const done = new Promise(r => { const f = d => { if (d.method === 'Tracing.tracingComplete') { b.events.delete(f); r(); } }; b.events.add(f); }); await b.send('Tracing.end'); await done; b.events.delete(take); return all;
}
// act 的这段时间里，屏幕上真的先后出现过的画面。回执要马上给，不然浏览器会跳着录；图是分头压的，到手的先后不一定对，按时间重排
async function filmed(b, p, act) {
  const l = [], take = d => { if (d.method !== 'Page.screencastFrame' || d.sessionId !== p.session) return; b.send('Page.screencastFrameAck', { sessionId: d.params.sessionId }, p.session); l.push({ at: d.params.metadata.timestamp * 1000, png: d.params.data }); }; b.events.add(take);
  await p.cdp('Page.startScreencast', { format: 'png', everyNthFrame: 1 }); await sleep(250); await act(); await p.cdp('Page.stopScreencast'); b.events.delete(take); return l.sort((x, y) => x.at - y.at);
}
// 浏览器给每一帧下的判词。同一帧可能有两份：一份等主线程，一份不等。时间都从按下那一刻算，毫秒
function verdicts(trace) {
  const z = trace.find(e => e.name === 'press'), t = e => +((e.ts - z.ts) / 1000).toFixed(1), open = new Map(), out = [];
  for (const e of trace.filter(e => e.pid === z.pid && e.id2?.local && (e.name === 'PipelineReporter' || e.name === 'Commit')).sort((x, y) => x.ts - y.ts)) {
    const id = e.id2.local, f = open.get(id), r = e.args?.frame_reporter;
    if (e.name === 'Commit') { if (e.ph === 'b' && f) f.交货 = t(e); }      // 这一帧带着主线程新做好的内容
    else if (e.ph === 'b') { const one = { 从: t(e), 到: null, 判: { STATE_PRESENTED_ALL: '到了', STATE_PRESENTED_PARTIAL: '到了一部分', STATE_DROPPED: '丢了', STATE_NO_UPDATE_DESIRED: '不用画' }[r.state] ?? r.state, 号: r.frame_sequence, 显卡在动: r.has_compositor_animation, 缺内容: r.has_missing_content || r.checkerboarded_needs_raster }; open.set(id, one); out.push(one); }
    else if (f) { f.到 = t(e); open.delete(id); }
  }
  return out.filter(f => f.到 !== null);
}
// ---- 共用的到这里 ----

// 给人点的小样，和留作反例的上一版。SAMPLE 换成别的文件，就是拿那个文件跑
const sample = () => { const get = f => fs.readFileSync(f, 'utf8').replace(/<link[^>]*>/, ''); return { '/tool': '<!doctype html>', '/old': get(path.join(here, '旧小样.html')), '*': get(process.env.SAMPLE ?? path.join(here, '舞台小样.html')) }; };

async function windows(flags) {
  const b = await open({ '*': read('几扇窗.html') }, flags);
  const start = async (q = '', scale = 1, slow = 1) => {
    const p = await b.page('/blank?', slow); if (!flags) await p.cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: scale, mobile: false });
    await p.cdp('Page.navigate', { url: `http://127.0.0.1:${b.port}/?${q}` }); await sleep(400); await p.run('window.began=history.length,0'); return p;
  };
  const spot = (p, i) => p.run(`(()=>{const r=wins[${i}].slot.getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2]})()`);
  const out = async p => (await p.run('where()')).filter(w => !w.home).map(({ i, x }) => `${i} 号 ${Math.round(x * 100)}%`);
  return { b, start, spot, out };
}
// 卡住主线程，数屏幕更新了几帧；顺便问浏览器有几个动画没能离开主线程
async function frames(b, p, js, wait = 120) {
  const trace = [], collect = d => { if (d.method === 'Tracing.dataCollected') trace.push(...d.params.value); };
  b.events.add(collect);
  await b.send('Tracing.start', { traceConfig: { includedCategories: ['viz', 'benchmark', 'blink.user_timing', 'blink.animations', 'devtools.timeline'] }, transferMode: 'ReportEvents' });
  await p.run(`${js};0`); await sleep(wait);
  await p.run(`(()=>{performance.mark('stuck');const t=performance.now();while(performance.now()-t<400);performance.mark('free')})()`); await sleep(60);
  const done = new Promise(r => { const f = d => { if (d.method === 'Tracing.tracingComplete') { b.events.delete(f); r(); } }; b.events.add(f); });
  await b.send('Tracing.end'); await done; b.events.delete(collect);
  const from = trace.find(e => e.name === 'stuck').ts, to = trace.find(e => e.name === 'free').ts;
  // Chrome 只在动画没能离开主线程时才记原因，所以要有一个反例证明这个检查是灵的
  const all = new Set(), stuck = new Set();
  for (const e of trace) if (e.name === 'Animation') { const id = JSON.stringify(e.id2 ?? e.id); all.add(id); if (e.args?.data?.compositeFailed) stuck.add(id); }
  return { frames: new Set(trace.filter(e => e.name === 'Display::DrawAndSwap' && e.ts > from + 30000 && e.ts < to).map(e => e.ts)).size, all: all.size, failed: stuck.size };
}

const tests = {
  // 藏起来的几种办法，鼠标点不点得到、点击漏给谁，键盘走不走得到。底下垫着另一样东西。
  async 点得到() {
    const ways = { '什么都不加': '', '透明度 0': 'style="opacity:0"', 'visibility: hidden': 'style="visibility:hidden"', 'display: none': 'style="display:none"', 'pointer-events: none': 'style="pointer-events:none"', 'inert': 'inert', 'interactivity: inert': 'style="interactivity:inert"', 'disabled': 'disabled', 'aria-disabled': 'aria-disabled="true"', '裁剪到看不见': 'style="clip-path:inset(0 0 0 100%)"', '缩到 0': 'style="scale:0"' };
    const box = 'position:absolute;left:100px;top:100px;width:200px;height:100px', b = await open({ '*': (req, res) => { res.setHeader('content-type', 'text/html; charset=utf-8'); res.end(`<!doctype html><style>#under,#top{${box}}</style><button id=first>起点</button><div id=under></div><button id=top ${Object.values(ways)[+new URL(req.url, 'http://x').searchParams.get('i')] ?? ''}>上面</button><script>hits=[];for(const n of[under,document.getElementById('top')])n.addEventListener('click',e=>hits.push([n.id,e.detail,performance.now()-e.timeStamp]))</script>`); } });
    const key = (p, name, code, extra = {}) => p.cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: name, code: name, windowsVirtualKeyCode: code, ...(name === 'Enter' ? { text: '\r' } : {}), ...extra }), who = { top: '点到它', under: '漏给底下那样' };
    for (const [i, name] of Object.keys(ways).entries()) {
      const p = await b.page(`/?i=${i}`); await click(p, 200, 150); await sleep(30); const mouse = who[(await p.run('hits[0]?.[0]'))] ?? '点击没了，谁都没收到';
      await p.run('hits=[],first.focus(),0'); await key(p, 'Tab', 9); await key(p, 'Enter', 13); await sleep(30); const keys = await p.run('hits[0]?.[0]') === 'top' ? '键盘照样能按' : '键盘到不了'; console.log(`  ${name}：鼠标${mouse}，${keys}`); await p.close();
    }
    let p = await b.page('/?i=0'); const top = `document.getElementById('top')`;
    await p.run(`${top}.animate([{opacity:0},{opacity:1}],2000);0`); await sleep(60); const seen = await p.run(`+getComputedStyle(${top}).opacity`); await click(p, 200, 150); await sleep(30);
    console.log(`  正在淡入，才露出 ${Math.round(seen * 100)}%：鼠标${who[await p.run('hits[0][0]')]}`); await p.close();
    p = await b.page('/?i=0'); await p.run(`${top}.focus()`); for (let i = 0; i < 12; i++) await key(p, 'Enter', 13, { autoRepeat: i > 0 }); await sleep(30); console.log(`  按住回车不放，键盘重复 11 次：收到 ${await p.run('hits.length')} 次点击`); await p.close();
    p = await b.page('/?i=0'); await p.run(`${top}.addEventListener('click',()=>${top}.remove());0`); await click(p, 200, 150); await sleep(120); await click(p, 201, 151, { count: 2 }); await sleep(30); console.log(`  连点两下，第一下把它点没了：第二下${who[await p.run('hits[1][0]')]}，浏览器记着这是连击的第 ${await p.run('hits[1][1]')} 下`); await p.close();
    p = await b.page('/?i=0'); p.run('const t0=performance.now();while(performance.now()-t0<400);0'); await sleep(80); await tap(p, 200, 150); await sleep(80); console.log(`  主线程卡住时点：点击晚了 ${Math.round(await p.run('hits[0][2]'))} 毫秒才轮到，事件上记的还是按下去那一刻的时间`); await p.close();
    // 一块东西用一秒匀速长大，走到一半时按下：浏览器认的目标，和那一刻的画面对不对得上
    const g = await open({ '*': `<!doctype html><style>body{margin:0}div{position:absolute;left:0;top:0;width:600px;height:400px;transform-origin:0 0}</style><div id=a></div><div id=b></div><script>const ways={裁剪:[{clipPath:'inset(0 600px 0 0)'},{clipPath:'inset(0 0px 0 0)'}],平移:[{translate:'-600px 0'},{translate:'0px 0'}],缩放:[{scale:'0.0001 1'},{scale:'1 1'}]};let an;const go=w=>{an?.cancel();an=b.animate(ways[w],{duration:1000,fill:'both'});return an.ready.then(()=>0)},out=[];addEventListener('pointerdown',e=>out.push(e.target.id===(e.clientX<(e.timeStamp-an.startTime)*.6?'b':'a')))</script>` });
    const q = await g.page('/'), wrong = {}; for (const w of ['裁剪', '平移', '缩放']) { await q.run('out.length=0'); for (const [wait, x] of [[250, 60], [250, 330], [500, 180], [500, 480], [750, 300], [750, 580]]) { await q.run(`go('${w}')`); await sleep(wait); await tap(q, x, 200); await sleep(30); } wrong[w] = await q.run('out.filter(o=>!o).length+"/"+out.length'); }
    await q.run(`go('裁剪')`); await sleep(1100); await tap(q, 580, 200); console.log(`  长大的途中按下，浏览器认错目标的次数：${Object.entries(wrong).map(([k, v]) => `${k} ${v}`).join('，')}；裁剪动画放完以后再按：${await q.run('out.at(-1)') ? '对了' : '还是错'}`);
  },

  // 给人点的小样：抢着点、点早了、手抖、换了锁，算谁的。反例是最早那版的点法，应该至少错一半。
  async 点击() {
    const b = await open(sample()), at = p => p.run('sg.dataset.at'), mid = (p, css, i = 0, f = .5) => p.run(`(()=>{const r=sg.querySelectorAll('${css}')[${i}].getBoundingClientRect();return[r.left+r.width/2,r.top+r.height*${f}]})()`);
    const hit = async (p, ...a) => tap(p, ...await mid(p, ...a)), slow = p => p.run(`sg.querySelector('.sl').click();0`), center = p => p.run(`(()=>{const r=sg.querySelector('.st').getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2]})()`);
    const bar = (p, i) => p.run(`(()=>{const o=sg.querySelector('.st').getBoundingClientRect();return[o.left+o.width*.53,o.top+o.height/2-14+${i}*64]})()`);   // 菜单条停稳以后在哪
    // 两下按钟点发，第二下不等第一下的回执
    const pair = async (p, one, two, gap, count = 1) => { const first = tap(p, ...one); await sleep(gap); await Promise.all([first, tap(p, ...two, count)]); };
    const key = (p, name, extra) => p.cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: name, code: name, windowsVirtualKeyCode: name === 'Enter' ? 13 : 27, ...(name === 'Enter' ? { text: '\r' } : {}), ...extra }), focus = p => p.run(`sg.querySelector('.disc').focus()`);
    const twice = (css, gap, i = 0, f = .5) => async p => { const q = await mid(p, css, i, f); await pair(p, q, q.map(v => v + 2), gap, 2); }, stuck = p => p.run('{const t=performance.now();while(performance.now()-t<400);}0');
    const must = async (p, js, no) => { if (!await p.run(js)) throw new Error(no); }, row = `!!sg.querySelector('.bd .at')`;
    // [从哪一场开始，说明，怎么做，做完应该在哪，四场的锁]。没写锁就是小样默认的：开场和菜单不锁，选歌看清才算，歌曲防手抖
    const cases = [
      // 同级的四张
      ...[100, 200, 300, 400].map(g => ['2', `点第一张，${g} 毫秒后点第二张`, async p => pair(p, await mid(p, '.hit'), await mid(p, '.hit', 1), g), '3/1']),
      ['2', '放慢 5 倍，第一张长到一半点第二张', async p => { await slow(p); await hit(p, '.hit'); await sleep(420); await hit(p, '.hit', 1); }, '3/1'],
      ['2', '连着点四张，最后一张算数', async p => { for (const i of [0, 1, 2, 3]) { await hit(p, '.hit', i); await sleep(90); } }, '3/3'],
      ['3/0', '点返回，60 毫秒后点第三张', async p => pair(p, await mid(p, '.bk0'), await mid(p, '.hit', 2), 60), '3/2'],
      ['3/1', '放慢 5 倍，第二张正在收，点它还露着的地方，又要它', async p => { await slow(p); await hit(p, '.bk0'); await sleep(420); const q = await center(p); await tap(p, q[0], q[1] + 60); }, '3/1'],
      // 选歌：看清才算
      ...[40, 120, 220, 330, 440].map(g => ['1', `点"开始"，手一抖 ${g} 毫秒后又点到同一处`, twice('.m', g), '2/-1']),
      ...[60, 160].map(g => ['1', `点"开始"，${g} 毫秒后点到远处一张还没露清楚的卡片`, async p => pair(p, await mid(p, '.m'), await mid(p, '.hit'), g), '2/-1']),
      ['1', '点"开始"，等露清楚了再点卡片', async p => { await hit(p, '.m'); await sleep(620); await hit(p, '.hit', 3); }, '3/3'],
      ['1', '点"开始"，120 毫秒后改点"回到开场"', async p => pair(p, await mid(p, '.m'), await mid(p, '.m', 1), 120), '0/-1'],
      ['1', '点"开始"后主线程卡住 400 毫秒，卡住时点卡片', async p => { const q = await mid(p, '.hit'); await hit(p, '.m'); stuck(p); await sleep(90); await tap(p, ...q); await sleep(500); }, '2/-1'],
      // 开场和菜单：不锁，熟手一路点过去
      ...[60, 120, 280, 430].map(g => ['0', `圆盘连点两下，隔 ${g} 毫秒，直接进选歌`, twice('.disc', g), '2/-1']),
      ['0', '点在圆盘下半边连点两下，隔 300 毫秒，那里会冒出"回到开场"', twice('.disc', 300, 0, .72), '2/-1'],
      ['0', '圆盘连点三下，第三下不能点穿到卡片', async p => { const q = await mid(p, '.disc'), one = tap(p, ...q); await sleep(130); const two = tap(p, ...q, 2); await sleep(130); await Promise.all([one, two, tap(p, ...q, 3)]); }, '2/-1'],
      ['0', '放慢 5 倍，圆盘连点两下，隔 300 毫秒', async p => { await slow(p); await twice('.disc', 300)(p); }, '2/-1'],
      ['0', '点圆盘后主线程卡住 400 毫秒，卡住时点第二下', async p => { const q = await mid(p, '.disc'); await tap(p, ...q); stuck(p); await sleep(90); await tap(p, ...q, 2); await sleep(500); }, '2/-1'],
      ['0', '焦点在圆盘上，回车按两下', async p => { await focus(p); await key(p, 'Enter'); await sleep(120); await key(p, 'Enter'); }, '2/-1'],
      ['0', '按住回车不放，焦点在圆盘上', async p => { await focus(p); for (let i = 0; i < 8; i++) { await key(p, 'Enter', { autoRepeat: i > 0 }); await sleep(40); } }, '1/-1'],
      ...[60, 120, 200, 284].map(g => ['2', `点圆盘退回菜单，${g} 毫秒后直接点"开始"`, async p => pair(p, await mid(p, '.disc'), await bar(p, 0), g), '2/-1']),
      ['2', '放慢 5 倍，点圆盘退回菜单，200 毫秒后直接点"开始"', async p => { await slow(p); await pair(p, await mid(p, '.disc'), await bar(p, 0), 200); }, '2/-1'],
      ...[60, 160].map(g => ['2', `点圆盘退回菜单，${g} 毫秒后直接点"回到开场"`, async p => pair(p, await mid(p, '.disc'), await bar(p, 1), g), '0/-1']),
      ...[120, 250, 430].map(g => ['2', `圆盘连点两下，隔 ${g} 毫秒，第二下不走回头路`, twice('.disc', g), '1/-1']),
      ['2', '焦点在圆盘上，回车按两下，第二下不走回头路', async p => { await focus(p); await key(p, 'Enter'); await sleep(120); await key(p, 'Enter'); }, '1/-1'],
      ...[200, 430].map(g => ['1', `"回到开场"连点两下，隔 ${g} 毫秒，圆盘正好飞过来`, twice('.m', g, 1), '0/-1']),
      ['3/0', '点"从头来"，60 毫秒后点圆盘要去的正中间', async p => pair(p, await mid(p, '.re'), await center(p), 60), '1/-1'],
      // 歌曲：防手抖
      ['2', '卡片刚展开就点圆盘，还是"回菜单"', async p => pair(p, await mid(p, '.hit'), await mid(p, '.disc'), 110), '1/-1'],
      ['3/0', '停稳以后点页面空白处，不漏到被盖住的卡片', async p => hit(p, '.hit', 1), '3/0'],
      ['3/0', '停稳以后点段落', async p => { await hit(p, '.now .bd div', 1); await must(p, row, '段落没收到点击'); }, '3/0'],
      ['2', '放慢 5 倍，段落还没出来就点它', async p => { await slow(p); await hit(p, '.hit'); await sleep(600); await hit(p, '.now .bd div', 1); await must(p, '!' + row, '段落收到了点击'); }, '3/0'],
      ['2', '放慢 5 倍，段落露出一半多，挪过去点它，算', async p => { await slow(p); await hit(p, '.hit'); await sleep(1300); await hit(p, '.now .bd div', 1); await must(p, row, '段落没收到点击'); }, '3/0'],
      ['2', '同上，歌曲改成看清才算，就不算', async p => { await slow(p); await hit(p, '.hit'); await sleep(1300); await hit(p, '.now .bd div', 1); await must(p, '!' + row, '段落收到了点击'); }, '3/0', '0022'],
      ['2', '第一张正在展开，点第四张的喜欢', async p => { await slow(p); await hit(p, '.hit'); await sleep(200); await hit(p, '.ti-heart', 3); await must(p, `sg.querySelectorAll('.ti-heart')[3].classList.contains('on')`, '喜欢没点上'); }, '3/0'],
      // 换锁
      ['0', '全锁上，圆盘连点两下，隔 200 毫秒', twice('.disc', 200), '1/-1', '2222'],
      ['2', '全锁上，点圆盘，120 毫秒后点"开始"', async p => pair(p, await mid(p, '.disc'), await bar(p, 0), 120), '1/-1', '2222'],
      ['0', '全是防手抖，圆盘连点两下，隔 200 毫秒', twice('.disc', 200), '1/-1', '1111'],
      ['2', '全是防手抖，点圆盘，200 毫秒后挪过去点"开始"', async p => pair(p, await mid(p, '.disc'), await bar(p, 0), 200), '2/-1', '1111'],
      ['2', '全是防手抖，放慢 5 倍，点圆盘后马上点"开始"，它还没出来', async p => { await slow(p); await pair(p, await mid(p, '.disc'), await bar(p, 0), 90); }, '1/-1', '1111'],
      ['1', '全是防手抖，点"开始"，160 毫秒后又点到同一处', twice('.m', 160), '2/-1', '1111'],
      ['1', '选歌也不锁，点"开始"，160 毫秒后又点到同一处，点穿', twice('.m', 160), '3/3', '0001'],
      ['0', '打开着的时候把菜单的锁换两档，再连点两下，隔 200 毫秒', async p => { for (const _ of [0, 1]) { await hit(p, '.tb button', 1); await sleep(40); } await twice('.disc', 200)(p); }, '1/-1'],
      // 返回键
      ['2', '选歌里按返回键，焦点不在台子上', async p => key(p, 'Escape'), '1/-1'], ['3/2', '歌曲里按返回键', async p => key(p, 'Escape'), '2/-1'],
    ];
    const steps = { 0: ['0/-1'], 1: ['0/-1', '1/-1'], 2: ['0/-1', '1/-1', '2/-1'], '3/0': ['0/-1', '1/-1', '2/-1', '3/0'] };
    // 反例那一版不认识 ?at，只能一步步走过去
    const walk = async (p, from) => { await sleep(450); for (const [k, css] of [['1', '.disc'], ['2', '.m'], ['3', '.hit']]) if (+from[0] >= +k) { await hit(p, css, k === '3' ? +(from.split('/')[1] ?? 0) : 0); await sleep(700); } };
    // 每一样东西在哪、露出几成、能不能用键盘点到。拿来比"走过来"和"直接打开"
    const look = `(()=>[...sg.querySelectorAll('.st *')].filter(e=>!e.closest('.hov,.tap')).map(e=>{const r=e.getBoundingClientRect();let o=1;for(let x=e;x!==sg;x=x.parentElement)o*=+getComputedStyle(x).opacity;return[e.className,Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height),+o.toFixed(1),!!e.closest('[inert]')].join()}).concat('能点 '+sg.querySelector('.st').hasAttribute('data-ok')))()`;
    const same = async (p, where) => { await p.run(`window.scrollTo(0,0);document.activeElement.blur();for(const c of['at','on'])for(const e of sg.querySelectorAll('.st .'+c))e.classList.remove(c)`); await p.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 3, y: 3 }); await sleep(450); const q = await b.page(`/?at=${where}`, 1, true); await sleep(350); const [x, y] = [await p.run(look), await q.run(look)]; await q.close(); return x.flatMap((v, i) => (v === y[i] ? [] : [`${v} 应该是 ${y[i]}`])); };
    // 乱点两百下，再等它停稳：不许报错，每一样东西都要和直接打开那一场时一样。次序由种子定，坏了能重来
    const mess = async seed => {
      const p = await b.page('/?', 1, true), rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647, first = seed; await p.run(`errors=[];addEventListener('error',e=>errors.push(e.message));0`); await sleep(450);
      const [l, t, w, h] = await p.run(`(()=>{const r=sg.querySelector('.st').getBoundingClientRect();return[r.left,r.top,r.width,r.height+48]})()`), all = [];
      for (let i = 0; i < 200; i++) { all.push(tap(p, l + rnd() * w, t + rnd() * h)); await sleep(rnd() * rnd() * 150); } await Promise.all(all); if (await p.run(`sg.querySelector('.sl').checked`)) await sleep(4400); await sleep(1250);
      const where = await at(p), errors = await p.run('errors'), off = await same(p, where); await p.close(); return errors.length || off.length ? `种子 ${first}：停在 ${where}，${off.slice(0, 4).join('；') || '画面对得上'}，报错 ${errors.join('；') || '没有'}` : '';
    };
    const reach = async where => { const p = await b.page('/?', 1, true); await walk(p, where); await sleep(700); const got = await at(p), off = await same(p, got); await p.close(); return got.startsWith(where) && !off.length ? '' : `走到 ${got} 和直接打开不一样：${off.slice(0, 3).join('；')}`; };
    // 鼠标停着不动，等卡片露清楚，手形要自己出来
    const rest = async () => { const p = await b.page('/?at=1', 1, true), q = await mid(p, '.m'), look = `getComputedStyle(document.elementFromPoint(${q})).cursor`; await tap(p, ...q); await sleep(150); const early = await p.run(look); let late; for (let k = 0; k < 20 && late !== 'pointer'; k++) { await sleep(100); late = await p.run(look); } await p.close(); return early !== 'pointer' && late === 'pointer' ? '' : `手形：刚点完是 ${early}，露清楚后是 ${late}`; };
    // 圆盘从鼠标底下飞走，鼠标不动：悬停的样子要自己放开
    const leave = async () => { const p = await b.page('/?at=0', 1, true); await hit(p, '.disc'); await sleep(1100); const on = await p.run(`sg.querySelector('.disc').matches(':hover')`); await p.close(); return on ? '圆盘飞走了还以为自己被指着' : ''; };
    // 停下：走完这一拍才停，停在原样；带着停的状态回去，打开另一首又接着走
    const pause = async () => { const p = await b.page('/?at=3/1', 1, true), beat = () => p.run(`(()=>{const e=sg.querySelector('.beat');return[getComputedStyle(e).scale,e.getAnimations().length]})()`), out = []; for (const wait of [90, 210, 340]) { await sleep(wait); await hit(p, '.disc'); await sleep(700); out.push(String(await beat())); await hit(p, '.disc'); } await sleep(100); await hit(p, '.disc'); await sleep(560); await hit(p, '.bk0'); await sleep(500); out.push(String(await beat())); await hit(p, '.hit', 2); await sleep(400); const on = await beat(); await p.close(); return out.every(v => v === 'none,0') && on[1] ? '' : `停下以后：${out.join(' | ')}，打开另一首：${on}`; };
    const odd = [], extra = [() => mess(7), () => mess(2024), rest, leave, pause, ...['1', '2', '3/0', '3/3'].map(w => () => reach(w))];
    const trace = `downs=[];addEventListener('pointerdown',e=>{const t=e.timeStamp,at=sg.dataset.at;downs.push([t]);setTimeout(()=>downs.find(d=>d[0]===t)[1]=Math.round(t)+' 毫秒按下，'+at+' → '+sg.dataset.at+'，'+sg.querySelector('.say').textContent,30)},true);0`;
    // 反例只挑它也有的场面：没有 ?lock 的、不靠新规矩的
    const plain = cases.filter(c => !c[4] && !/返回键|又要它|直接进选歌|直接点|正中间|点穿到|两下，隔 300|卡住时点第二下|按两下|段落露出/.test(c[1])), few = process.env.ALL ? 1 : 3;
    const bad = { '': [], old: [] }, ran = { '': 0, old: 0 }, missed = [], todo = [...cases.map(c => ['', ...c]), ...plain.filter((_, i) => i % few === 0).map(c => ['old', ...c])];
    await Promise.all(Array.from({ length: 4 }, async () => {
      while (extra.length || todo.length) {
        if (extra.length) { odd.push(await extra.shift()()); continue; }
        const [q, from, what, act, want, lock = ''] = todo.shift(), gap = +(what.match(/(?<!卡住 )(\d+) 毫秒/)?.[1] ?? NaN), still = /卡住|慢 5 倍/.test(what) || isNaN(gap); let got, note;
        for (let k = 0; k < 3; k++) {
          const p = await b.page(q ? '/old?old' : `/?at=${from}${lock && `&lock=${lock}`}`, 1, true); await p.run(trace);
          try { if (q) await walk(p, from); await act(p); await sleep(60); got = await at(p); } catch (e) { got = e.message; }
          const real = await p.run('downs.length>1?downs.at(-1)[0]-downs.at(-2)[0]:0'); note = await p.run('downs.map(d=>d[1]).join("\\n        ")'); await p.close();
          if (still || Math.abs(real - gap) < 45) break; missed.push(`${what}（实际 ${Math.round(real)}）`);
        }
        ran[q]++; if (got !== want) bad[q].push(`${what}：停在 ${got}，应该是 ${want}${process.env.TRACE ? '\n        ' + note : ''}`);
      }
    }));
    const off = odd.filter(Boolean); console.log(`  乱点两百下，两轮；走过来和直接打开；手形和悬停；停下：${off.length ? off.join('\n    ') : '都对'}`); if (off.length) process.exitCode = 1;
    if (missed.length) console.log(`  间隔没掐准、重来过 ${missed.length} 次：${missed.join('；')}`);
    for (const [q, name] of [['', '现在的点法'], ['old', '最早那版的点法（反例，应该至少错一半）']]) console.log([`  ${name}：跑了 ${ran[q]} 种，对 ${ran[q] - bad[q].length} 种，错 ${bad[q].length} 种`, ...(!q || process.env.ALL ? bad[q] : [])].join('\n    '));
    if (bad[''].length || bad.old.length < ran.old / 2) process.exitCode = 1;
  },

  // 卡片开和收的路上，里面的东西有没有跑出窗口、图标和歌名挤不挤。先定格一格一格算，再截真实的画面量：算出来对，画出来不一定同一帧到。
  async 装得下() {
    const b = await open(sample()), tool = await b.page('/tool', 1, true), mid = (p, css, i = 0) => p.run(`(()=>{const r=sg.querySelectorAll('${css}')[${i}].getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2]})()`), hit = async (p, ...a) => tap(p, ...await mid(p, ...a));
    const goto = async (old, i, open) => { const p = await b.page(old ? '/old' : open ? `/?at=3/${i}` : '/?at=2', 1, true); if (old) { await sleep(450); for (const [css, k] of [['.disc'], ['.m'], ...(open ? [['.hit', i]] : [])]) { await hit(p, css, k); await sleep(k === undefined ? 750 : 1200); } } return p; };
    const step = `(i=>{const card=sg.querySelectorAll('.card')[i],st=sg.querySelector('.st'),an=document.getAnimations().filter(a=>st.contains(a.effect.target)&&!a.effect.target.closest('.hov')&&!(a instanceof CSSTransition)&&a.effect.getComputedTiming().duration>=100);an.forEach(a=>a.pause());const from=an.map(a=>+a.currentTime),far={},gaps=[],q=s=>card.querySelector(s).getBoundingClientRect();
      for(let t=0;t<=1080;t+=10){an.forEach((a,j)=>a.currentTime=Math.min(from[j]+t,a.effect.getComputedTiming().endTime));let w;if(card.querySelector('.w1')){const A=q('.w1'),B=q('.w2');w=[A.left,A.top,B.right,B.bottom]}else{const pl=card.querySelector('.plate'),r=q('.plate'),k=r.width/pl.offsetWidth,m=getComputedStyle(pl).clipPath.match(/-?[\\d.]+/g).map(Number),[a,e,c,l]=m.length>4?m:[m[0],m[1]??m[0],m[2]??m[0],m[3]??m[1]??m[0]];w=[r.left+l*k,r.top+a*k,r.right-e*k,r.bottom-c*k]}
        for(const[c,n]of[['.ic','图标'],['.nm','歌名'],['.de','简介'],['.ct','右边两个图标'],['.hd','BPM'],['.bd','段落']]){if(+getComputedStyle(card.querySelector(c)).opacity<.02)continue;const r=q(c),o=Math.max(w[0]-r.left,w[1]-r.top,r.right-w[2],r.bottom-w[3]);if(o>.6){const e=far[n]??=[0,0];e[0]+=10;e[1]=Math.max(e[1],Math.round(o))}}gaps.push(q('.nm').left-q('.ic').right)}
      return{far,gap:[Math.min(...gaps),Math.max(...gaps)].map(Math.round)}})`;
    const jobs = [], out = { new: [], old: [] }; for (const old of [false, true]) for (const line of old ? [true] : [true, false]) for (const i of [0, 1, 2, 3]) for (const back of [false, true]) jobs.push([old, line, i, back]);
    const work = async () => { while (jobs.length) { const [old, line, i, back] = jobs.shift(), p = await goto(old, i, back); if (!line) await p.run(`sg.querySelector('.tl').click();0`); if (!line && back) { await hit(p, '.bk0'); await sleep(1150); await hit(p, '.hit', i); await sleep(1150); } await hit(p, ...(back ? ['.bk0'] : ['.hit', i])); const r = await p.run(`${step}(${i})`); await p.close(); out[old ? 'old' : 'new'].push({ ...r, name: `${line ? '' : '不写时间轴，'}第 ${i + 1} 张${back ? '收起' : '展开'}` }); } };
    // 真实的画面：窗口左边沿和图标左边沿隔几个像素。设计上从 14 慢慢到 20
    const film = async (old, stuck) => {
      const p = await goto(old, 1, false), shots = [], f = d => { if (d.method === 'Page.screencastFrame' && d.sessionId === p.session) { shots.push(d.params.data); p.cdp('Page.screencastFrameAck', { sessionId: d.params.sessionId }); } }, res = [];
      await p.run(`(()=>{const c=sg.querySelectorAll('.card')[1],red='rgb(255,0,0)';for(const e of c.querySelectorAll('.w4,.plate,.rim'))e.style.background=red;for(const e of c.querySelectorAll('.eg'))e.style.borderColor=red;c.querySelector('.ic').style.cssText+='background:rgb(0,0,255);border-radius:0;color:transparent'})()`);
      const box = await p.run(`(()=>{const r=sg.querySelector('.st').getBoundingClientRect();return[Math.round(r.left),Math.round(r.top+95)]})()`); b.events.add(f); await p.cdp('Page.startScreencast', { format: 'png', everyNthFrame: 1 }); await sleep(150);
      for (const css of [['.hit', 1], ['.bk0']]) {
        shots.length = 0; const q = await mid(p, ...css); await tap(p, ...q); if (stuck) { await sleep(30); p.run('{const t=performance.now();while(performance.now()-t<400);}0'); } await sleep(950);
        const rows = await tool.run(`(async()=>{const out=[];for(const d of ${JSON.stringify(shots)}){const i=new Image;i.src='data:image/png;base64,'+d;await i.decode();const c=new OffscreenCanvas(i.width,1),x=c.getContext('2d',{willReadFrequently:true});x.drawImage(i,0,-${box[1]});const r=x.getImageData(0,0,i.width,1).data;let a=-1,z=-1;for(let k=0;k<i.width;k++){const R=r[k*4],G=r[k*4+1],B=r[k*4+2],red=R>200&&G<80&&B<80,blue=B>200&&R<80&&G<80;if(a<0&&(red||blue))a=k;if(z<0&&blue)z=k}out.push([a,z])}return out})()`);
        res.push(rows.filter((v, i) => i && (v[0] !== rows[i - 1][0] || v[1] !== rows[i - 1][1])).map(([a, z]) => [a - box[0], z - a]));
      }
      b.events.delete(f); await p.close(); return { gap: [Math.min(...res.flat().map(v => v[1])), Math.max(...res.flat().map(v => v[1]))], n: res.flat().length };
    };
    // 肉眼停下以后，画面还会不会再变：点完 0.95 秒和 1.6 秒各截一张，数明显变了的像素
    const late = async old => {
      const p = await b.page(old ? '/old' : '/', 1, true), out = []; await sleep(1500); await p.run(`document.getAnimations().forEach(a=>{if(a.effect.target.closest('.hov'))a.cancel()});const s=document.createElement('style');s.textContent='#sg .hov,#sg .prs,#sg .card,#sg .hl{transition:none!important}#sg .hov{scale:1!important}#sg .ring{display:none}';document.head.append(s);0`);
      const clip = await p.run(`(()=>{const r=sg.querySelector('.st').getBoundingClientRect();return{x:r.left,y:r.top,width:r.width,height:r.height,scale:1}})()`), shot = async () => (await p.cdp('Page.captureScreenshot', { format: 'png', clip })).result.data;
      for (const [css, i] of [['.disc'], ['.m'], ['.hit', 3], ['.bk0']]) { await hit(p, css, i); await p.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 3, y: 3 }); await p.run(`document.activeElement.blur()`); await sleep(950); const x = await shot(); await sleep(650); out.push(await tool.run(`(async()=>{const px=async d=>{const i=new Image;i.src='data:image/png;base64,'+d;await i.decode();const c=new OffscreenCanvas(i.width,i.height),x=c.getContext('2d');x.drawImage(i,0,0);return x.getImageData(0,0,i.width,i.height).data};const[a,b]=[await px('${x}'),await px('${await shot()}')];let n=0;for(let k=0;k<a.length;k+=4)if(Math.max(Math.abs(a[k]-b[k]),Math.abs(a[k+1]-b[k+1]),Math.abs(a[k+2]-b[k+2]))>32)n++;return n})()`)); }
      await p.close(); return out;
    };
    await Promise.all(Array.from({ length: 4 }, work)); const real = await film(false, false), stuck = await film(false, true), bad = await film(true, false), [calm, restless] = await Promise.all([late(false), late(true)]);
    const say = l => l.sort((x, y) => x.name.localeCompare(y.name, 'zh')).map(r => `    ${r.name}：${Object.entries(r.far).map(([n, [t, o]]) => `${n}出去 ${t} 毫秒、最远 ${o}px`).join('；') || '都在里面'}；图标和歌名隔 ${r.gap.join(' 到 ')}px`).join('\n'), gate = (ok, text) => { console.log(`  ${ok ? '过' : '坏'}  ${text}`); if (!ok) process.exitCode = 1; };
    console.log(`  上一版（反例）\n${say(out.old)}\n    真实画面 ${bad.n} 张，窗口边沿到图标隔 ${bad.gap.join(' 到 ')}px；停稳以后又变了的像素 ${restless.join('、')}\n  现在\n${process.env.ALL ? say(out.new) + '\n' : ''}    真实画面 ${real.n} 张，窗口边沿到图标隔 ${real.gap.join(' 到 ')}px；点完主线程卡住 400 毫秒，照样画了 ${stuck.n} 张，隔 ${stuck.gap.join(' 到 ')}px；停稳以后又变了的像素 ${calm.join('、')}\n过线标准`);
    const clean = r => !Object.keys(r.far).length, near = g => g[0] >= 13 && g[1] <= 21; for (const r of out.new.filter(r => !clean(r))) console.log(say([r]));
    gate(out.new.every(clean), `${out.new.length} 种开合，里面的东西一格都没跑出窗口`); gate(out.new.every(r => r.gap[0] >= 8 && r.gap[1] <= 18), '图标和歌名没挤到一起，也没拉开'); gate(near(real.gap), '真实画面里，窗口的边和里面的东西每一帧都齐'); gate(near(stuck.gap) && stuck.n > 40, '主线程卡住时照样长，照样齐'); gate(calm.every(n => n < 20), '停稳以后，画面不再变'); gate(out.old.every(r => !clean(r)) && !near(bad.gap) && restless.some(n => n > 500), '反例确实坏了');
  },

  // 换一次场，浏览器干了多少活：重画几次、算几次样式、碰了几条动画、有没有掉回主线程。再比"等停稳了再点"和"抢着连点"，看放开锁会不会多画。
  async 画几次() {
    const chart = (p, css, i = 0) => p.run(`(()=>{const r=sg.querySelectorAll('${css}')[${i}].getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2]})()`), bar = p => p.run(`(()=>{const o=sg.querySelector('.st').getBoundingClientRect();return[o.left+o.width*.53,o.top+o.height/2-14]})()`);
    // 记下每次开动画或者换时间曲线，和它从头到尾有没有动过
    const spy = `made=[];const A=Element.prototype.animate,U=AnimationEffect.prototype.updateTiming;Element.prototype.animate=function(...a){const x=A.apply(this,a),k=x.effect.getKeyframes().map(({offset,computedOffset,easing,composite,...r})=>JSON.stringify(r));made.push(k.some(v=>v!==k[0]));return x};AnimationEffect.prototype.updateTiming=function(t){U.call(this,t);if(t.easing&&t.duration>1){const v=t.easing.slice(7,-1).split(',').map(s=>s.trim().split(' ')[0]);made.push(v.some(x=>x!==v[0]))}}`;
    const start = async (b, url, slow, watch) => { const p = await b.page('/tool', slow, true); await p.cdp('Page.enable'); if (watch) await p.cdp('Page.addScriptToEvaluateOnNewDocument', { source: spy }); await p.cdp('Page.navigate', { url: `http://127.0.0.1:${b.port}${url}` }); await sleep(1300); return p; };
    // 带记录走一遍，只数次数；记录本身很重，忙多久另外不带记录量
    const counted = async (b, p, act, ms) => {
      const trace = [], collect = d => { if (d.method === 'Tracing.dataCollected') trace.push(...d.params.value); }; b.events.add(collect); await p.run('made=[];0');
      await b.send('Tracing.start', { traceConfig: { includedCategories: ['devtools.timeline', 'blink.user_timing', 'blink.animations'] }, transferMode: 'ReportEvents' }); await p.run(`performance.mark('from');0`); await act(); await sleep(ms); await p.run(`performance.mark('to');0`);
      const done = new Promise(r => { const f = d => { if (d.method === 'Tracing.tracingComplete') { b.events.delete(f); r(); } }; b.events.add(f); }); await b.send('Tracing.end'); await done; b.events.delete(collect);
      const m = trace.find(e => e.name === 'from'), z = trace.find(e => e.name === 'to').ts, main = trace.filter(e => e.pid === m.pid && e.tid === m.tid && e.ts > m.ts && e.ts < z && e.ph !== 'E'), n = k => main.filter(e => e.name === k).length;
      return { 重画: n('Paint'), 算样式: n('UpdateLayoutTree'), 碰的动画: await p.run('made.length'), 其中没动的: await p.run('made.filter(x=>!x).length'), 掉回主线程: new Set(trace.filter(e => e.pid === m.pid && e.name === 'Animation' && e.args?.data?.compositeFailed).map(e => JSON.stringify(e.id2 ?? e.id))).size };
    };
    const metric = async (p, k) => (await p.cdp('Performance.getMetrics')).result.metrics.find(m => m.name === k).value * 1000;
    const steps = [['开场 → 菜单', '.disc'], ['菜单 → 选歌', '.m'], ['选歌 → 歌曲', '.hit'], ['歌曲 → 选歌', '.bk0'], ['选歌 → 菜单', '.disc'], ['菜单 → 开场', '.m', 1]], add = (a, b) => Object.fromEntries(Object.keys(a).map(k => [k, a[k] + b[k]])), show = r => Object.entries(r).map(([k, v]) => `${k} ${v}`).join('，');
    const cost = async url => { const b = await open(sample()), p = await start(b, url, 4), out = {}; await p.cdp('Performance.enable'); for (const [n, css, i = 0] of steps) { const at = await chart(p, css, i), x = await metric(p, 'ScriptDuration'), y = await metric(p, 'TaskDuration'); await tap(p, ...at); await sleep(1150); out[n] = [await metric(p, 'ScriptDuration') - x, await metric(p, 'TaskDuration') - y]; }
      // 再走一遍：第一遍脚本还是冷的
      for (const [n, css, i = 0] of steps) { const at = await chart(p, css, i), x = await metric(p, 'ScriptDuration'); await tap(p, ...at); await sleep(700); out[n].push(await metric(p, 'ScriptDuration') - x); } await p.close(); return out; };
    const one = async url => {
      const b = await open(sample()), p = await start(b, url, 1, true), out = {}, said = out.said = [];
      for (const [n, css, i = 0] of steps) { const at = await chart(p, css, i); out[n] = await counted(b, p, () => tap(p, ...at), 1200); }
      if (url === '/old') return out;
      const quick = async (css, second, gap) => { const x = await chart(p, css), y = second ? await second(p) : x; return counted(b, p, async () => { const f = tap(p, ...x); await sleep(gap); await Promise.all([f, tap(p, ...y, second ? 1 : 2)]); }, 1300); };
      const fast = await quick('.disc', null, 120), at1 = await p.run('sg.dataset.at'), slowly = add(out['开场 → 菜单'], out['菜单 → 选歌']), back = await quick('.disc', bar, 120), at2 = await p.run('sg.dataset.at'), slowly2 = add(out['选歌 → 菜单'], out['菜单 → 选歌']);
      said.push(`    开场到选歌，等停稳了再点：${show(slowly)}\n    开场到选歌，圆盘连点两下（停在 ${at1}）：${show(fast)}\n    选歌退回菜单再点开始，等停稳了再点：${show(slowly2)}\n    选歌退回菜单再点开始，隔 120 毫秒（停在 ${at2}）：${show(back)}`);
      // 抢着点二十下，停稳以后看有没有越积越多。图层数要有一次新画面才报，所以碰一下最底下那行字
      const layers = async () => { let n = 0; const f = d => { if (d.method === 'LayerTree.layerTreeDidChange' && d.sessionId === p.session && d.params.layers) n = d.params.layers.length; }; b.events.add(f); await p.cdp('LayerTree.enable'); await p.run(`sg.querySelector('.say').style.marginTop=(flip=!globalThis.flip)?'10.5px':'10px';0`); await sleep(300); await p.cdp('LayerTree.disable'); b.events.delete(f); return n; }, live = async () => ({ 动画: await p.run('document.getAnimations().length'), 图层: await layers() });
      const before = await live(), all = []; for (let i = 0; i < 20; i++) { all.push((i % 2 ? bar(p) : chart(p, '.disc')).then(q => tap(p, ...q))); await sleep(150); } await Promise.all(all); await sleep(1300);
      for (const css of { 0: ['.disc', '.m'], 1: ['.m'], 2: [] }[(await p.run('sg.dataset.at'))[0]]) { await tap(p, ...await chart(p, css)); await sleep(1200); }
      const after = await live(), calm = await counted(b, p, async () => {}, 1000); said.push(`    三秒里抢着点二十下：点之前 ${show(before)}；停稳以后 ${show(after)}；之后停着一秒：${show(calm)}`); return Object.assign(out, { fast, slowly, back, slowly2, before, after, calm });
    };
    // 数次数的两边一起跑；忙多久要一个一个量
    const [bad, good] = await Promise.all([one('/old'), one('/')]), costBad = await cost('/old'), costGood = await cost('/');
    for (const [name, r, ms] of [['上一版（反例）', bad, costBad], ['现在', good, costGood]]) console.log([`  ${name}`, ...steps.map(([n]) => `    ${n}：${show(r[n])}；CPU 放慢 4 倍，点一下脚本 ${ms[n][2].toFixed(1)}ms（头一回 ${ms[n][0].toFixed(1)}），全程主线程忙 ${ms[n][1].toFixed(0)}ms`), ...r.said].join('\n'));
    const gate = (ok, text) => { console.log(`  ${ok ? '过' : '坏'}  ${text}`); if (!ok) process.exitCode = 1; }, each = f => steps.every(([n]) => f(good[n]));
    console.log('过线标准'); gate(each(r => !r.掉回主线程), '换场的动画全部交给了显卡'); gate(each(r => !r.其中没动的), '没动的东西一个都没碰'); gate(good.fast.重画 <= good.slowly.重画 && good.back.重画 <= good.slowly2.重画, '抢着点，不比等停稳了再点多画'); gate(good.after.动画 <= good.before.动画 && good.after.图层 <= good.before.图层 && good.before.图层 > 0, '抢着点二十下，动画和图层没有越积越多'); gate(!good.calm.重画 && !good.calm.算样式, '停着不动，一次都不画'); gate(steps.every(([n]) => costGood[n][2] <= 8), '点一下，脚本不超过 8 毫秒'); gate(good.before.图层 <= 20, '停着的时候，图层不超过 20 张'); gate(steps.some(([n]) => bad[n].掉回主线程 && bad[n].重画 > 100), '反例确实坏了');
  },

  // 点击名单做成 React 的 Hook：换场、手抖、露清楚、连点，组件各渲染几次；页面静止时占多少主线程。
  async 名单() {
    const b = await open({ '/app.js': await bundle('点击名单.jsx', { dev: !!process.env.DEV }), '/count.js': read('数渲染.js'), '*': `<!doctype html><style>body{margin:0;font:12px system-ui}#start{position:absolute;z-index:1;left:250px;top:250px;width:200px;height:60px;background:#7F77DD}main{opacity:0;position:absolute;inset:0}.it{float:left;box-sizing:border-box;width:50px;height:40px;border:1px solid #ccc;padding:0}#deep{position:absolute;left:700px;top:500px;width:80px;height:40px;background:#9FE1CB}</style><div id=root></div><script src=/count.js></script><script type=module src=/app.js></script>` });
    const get = async p => Object.fromEntries((await p.cdp('Performance.getMetrics')).result.metrics.map(m => [m.name, m.value]));
    for (const [mode, name] of [['ours', '名单，点的时候才查'], ['scan', '名单，再加每帧扫一遍'], ['state', '平常的写法，"能不能点"是一个状态']]) {
      const p = await b.page(`/?mode=${mode}`, 1, true); await p.cdp('Performance.enable'); await sleep(500); const calm = [];
      for (let k = 0; k < 3; k++) { const x = await get(p); await sleep(500); const y = await get(p); calm.push((y.TaskDuration - x.TaskDuration) * 2000); }
      await p.run('renders.reset()'); const one = tap(p, 340, 280); await sleep(90); await Promise.all([one, tap(p, 343, 281, 2)]); const early = await p.run('picked.length'); await sleep(620); const seen = await p.run('renders.total');
      if (mode === 'scan' && !(await p.run('window.looked') > 60)) throw new Error('每帧扫的循环没在跑');
      console.log(`  ${name}\n    页面静止：主线程每秒忙 ${median(calm).toFixed(1)}ms；点"开始"、手一抖、等 200 张露清楚：渲染 ${seen} 次，手抖点出了 ${early} 张`);
      if (mode !== 'ours') { await p.close(); continue; }
      const q = await tap(p, 125, 60).then(() => sleep(60)).then(() => tap(p, 325, 60)).then(() => sleep(40)).then(() => p.run('({picked,said,n:renders.total,cost:cost(),size:size()})'));
      await tap(p, 740, 520); await sleep(40); const deep = await p.run('picked.at(-1)'); await p.run('quit(),0'); await sleep(30);
      console.log(`    连着点两张：${q.said.slice(-2).join('，')}；全程渲染 ${q.n} 次。名单上 ${q.size} 样东西，查一次 ${q.cost.toFixed(2)}ms；套在里面那层：点到${deep}；整个拆掉后名单上剩 ${await p.run('size()')} 样`); await p.close();
      // 换锁：选歌那一层改成不锁，同样手一抖，这回算；来回换一千次，看渲染几次
      const c = await b.page('/?mode=ours', 1, true); await sleep(300); await c.run('renders.reset()'); const swap = await c.run(`(()=>{const t=performance.now();for(let i=0;i<1000;i++)list.lock=i%2?'none':'clear';return performance.now()-t})()`);
      const first = tap(c, 340, 280); await sleep(90); await Promise.all([first, tap(c, 343, 281, 2)]); await sleep(40); console.log(`    换锁一千次 ${swap.toFixed(2)}ms；选歌改成不锁以后，手一抖点出 ${await c.run('picked.length')} 张；全程渲染 ${await c.run('renders.total')} 次`); await c.close();
      const r = await b.page('/?mode=ours', 1, true); await sleep(300); const two = tap(r, 340, 280); await sleep(90); await Promise.all([two, tap(r, 740, 520)]); await sleep(40); console.log(`    外面那层才露一点，就点套在里面、自己早就露着的按钮：${await r.run('said.at(-1)')}`); await r.close();
    }
  },

  // 真的换页：慢慢走四步，和不等停稳抢着走四步，组件各渲染几次。放开锁以后就会变成后一种。每一步都等停稳了再走、再读数。
  // 默认量现在的原型 舞台.jsx（经舞台撞反例.jsx 接上）。PROTOCOL=协议.jsx 是量早期那份没有窗口的小原型。
  async 抢着走() {
    const file = process.env.PROTOCOL ?? '舞台撞反例.jsx', b = await open({ '/app.js': await bundle('协议反例.jsx', { alias: { 协议: path.join(here, file) }, dev: !!process.env.DEV, names: true }), '/count.js': read('数渲染.js'), '*': `<!doctype html><style>.door{position:relative;height:20px}</style><div id=root></div><script src=/count.js></script><script type=module src=/app.js></script>` }), seen = {};
    const face = (p, i) => p.run(`(()=>{const r=document.querySelectorAll('.face b')[${i}].getBoundingClientRect();return[r.left+4,r.top+4]})()`), calm = p => settled(p, 'renders.total', 600);
    console.log(`  量的是 ${file}\n  过线标准，跑之前就写死的：\n    一、抢着走，组件跑的次数不比等停稳了再走多\n    二、两种走法都没有一次白跑\n    三、两种走法都真的开过两张，最后停在 /，一个错都没报`);
    for (const [gap, name] of [[0, '等停稳了再走'], [60, '隔 60 毫秒抢着走']]) {
      const p = await b.page('/?many=23', 1, true); await calm(p); const a = await face(p, 3), c = await face(p, 7), wait = () => (gap ? sleep(gap) : calm(p)); await p.run('renders.reset()');
      await tap(p, ...a); await wait(); await p.run('history.back()'); await wait(); await tap(p, ...c); await wait(); await p.run('history.back()'); await calm(p);
      const r = seen[name] = await p.run('({一共:renders.total,白跑:renders.wasted,提交:renders.commits,停在:location.pathname,报错:(window.errors??[]).length,都有谁:Object.fromEntries(Object.entries(renders.by).map(([k,v])=>[k,[v.次数,v.白跑]]))})'); console.log(`  ${name}：点开、返回、点开另一张、返回，组件一共跑了 ${r.一共} 次，白跑 ${r.白跑} 次，提交 ${r.提交} 次；最后停在 ${r.停在}，报错 ${r.报错} 个\n    ${Object.entries(r.都有谁).map(([k, v]) => `${k} ${v[0]}`).join('、')}`); await p.close();
    }
    const [slow, fast] = Object.values(seen), both = Object.entries(seen); judge(fast.一共 <= slow.一共, `一、抢着走 ${fast.一共} 次，不比慢慢走的 ${slow.一共} 次多`); judge(!slow.白跑 && !fast.白跑, '二、两种走法都没有一次白跑', both.filter(([, r]) => r.白跑).map(([k, r]) => `${k} 白跑 ${r.白跑}`)); judge(both.every(([, r]) => r.都有谁.Song?.[0] >= 2 && r.停在 === '/' && !r.报错), '三、都真的开过两张，最后停在 /，没报错', both.map(([k, r]) => `${k} 开过 ${r.都有谁.Song?.[0] ?? 0} 张，停在 ${r.停在}，报错 ${r.报错}`));
    save(`抢着走-${file.replace('.jsx', '')}`, seen, ['协议反例.jsx', file, '舞台.jsx']);
  },

  // 几扇窗互相打断。用真的鼠标点。
  async 打断() {
    const { start, spot, out } = await windows();
    let p = await start('slow=6');
    console.log('还露着的卡片连点五张（动作放慢 6 倍，好让鼠标赶得上）');
    const spots = []; for (const i of [0, 11, 3, 8, 6]) spots.push(await spot(p, i));
    for (const [x, y] of spots) await click(p, x, y);
    console.log('   点到的：', (await p.run('stats.hits')).join('，')); console.log('   这一刻：', JSON.stringify(await out(p)));
    await sleep(4700); console.log('   停稳后：', JSON.stringify(await out(p)), await p.run('location.hash'), '，列表之后多了', await p.run('history.length - began'), '条后退记录'); await p.close();

    console.log('开、返回、不等它收完就点下一张，连做四次'); p = await start(); let most = 0;
    for (const i of [0, 7, 2, 9]) {
      const [x, y] = await spot(p, i); await click(p, x, y); await sleep(200); await click(p, 20, 18); await sleep(60);
      most = Math.max(most, (await out(p)).length);
    }
    console.log('   点到的：', (await p.run('stats.hits')).join('，'), '；同时在外面的最多', most, '扇'); await p.close();
    p = await start('slow=6&cap=5'); await p.run('for(let i=0;i<8;i++)open_(wins[i])'); const five = await out(p); await sleep(60);
    console.log('上限定成五扇，一口气点八张：在外面的', five.length, '扇，正要打开的是', await p.run('current.i'), '号'); await p.close();
    p = await start(); console.log('点开一张后，过多久别的卡片中心被盖住（毫秒，屏幕上两两一组）', JSON.stringify(await p.run('covered()'))); await p.close();
  },

  // 门放在哪：跟着窗口搬，还是留在原地。
  async 门() {
    const { start, spot } = await windows();
    for (const [q, name] of [['inwindow', '门在窗口里，按下时一起搬走'], ['', '门垫在窗口下面，不搬']]) {
      const p = await start(q), [x, y] = await spot(p, 5), got = async () => { await sleep(80); const h = await p.run('stats.hits'); await p.run('close_(),stats.hits=[]'); await sleep(850); return h[0] ?? '丢了'; };
      await click(p, x, y, { gap: 60 }); const plain = await got();
      const [bx, by] = await p.run(`(()=>{const r=wins[5].el.querySelector('.play').getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2]})()`);
      await click(p, bx, by, { gap: 60 }); const play = await got();
      await click(p, x, y, { modifiers: 4 }); const meta = await got();
      await p.run(`wins[5].slot.querySelector('.door').focus()`); for (const type of ['keyDown', 'keyUp']) await p.cdp('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: type === 'keyDown' ? '\r' : undefined }); const key = await got();
      console.log(`  ${name}：点一下 ${plain}；点卡片上的播放按钮 ${play}；按住 Command 点 ${meta}；键盘回车 ${key}`); await p.close();
    }
  },

  // 按下去了但不是想点开：滑走、手指滚列表。窗口必须老实回到列表里。
  async 误触() {
    const { start, spot, out } = await windows();
    let p = await start(), [x, y] = await spot(p, 5); const M = (type, x, y) => p.cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: 1, clickCount: 1 });
    await M('mousePressed', x, y); await sleep(60); const held = await out(p); for (let i = 1; i < 6; i++) await M('mouseMoved', x + i * 80, y + i * 60); await M('mouseReleased', x + 400, y + 300); await sleep(250);
    console.log(`  按住再滑走：按住时搬出来 ${held.length} 扇，松手后还在外面 ${(await out(p)).length} 扇，打开了 ${await p.run('stats.open.length')} 页`); await p.close();
    for (const q of ['touchgrab', '']) {
      p = await start(q); await p.cdp('Emulation.setTouchEmulationEnabled', { enabled: true }); [x, y] = await spot(p, 9);
      const T = (type, ...pts) => p.cdp('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y]) => ({ x, y })) });
      await T('touchStart', [x, y]); let away = 0; for (let i = 1; i <= 12; i++) { await T('touchMove', [x, y - i * 14]); away = Math.max(away, (await out(p)).length); await sleep(12); } await T('touchEnd'); await sleep(300);
      console.log(`  手指按在卡片上往上滑（${q ? '一按就搬' : '手指要等点成了才搬'}）：列表滚了 ${await p.run('Math.round(list.scrollTop)')}px，途中搬出来 ${away} 扇，最后还在外面 ${(await out(p)).length} 扇，打开了 ${await p.run('stats.open.length')} 页`);
      await p.run('list.scrollTop=0'); await sleep(60); await T('touchStart', [x, y]); await sleep(40); await T('touchEnd'); await sleep(120); console.log(`    再正常点一下：${(await p.run('stats.hits')).join('，') || '没反应'}`); await p.close();
    }
  },

  // 连点两下，第二下落在哪。
  async 连点() {
    const { start, spot } = await windows();
    for (const guard of ['', 'guard']) {
      const got = {}, p = await start(guard);
      for (const i of [0, 3, 5, 6, 8, 11]) {
        const [x, y] = await spot(p, i); await p.run('stats.hits=[]'); await click(p, x, y); await sleep(120); await click(p, x, y, { count: 2 }); await sleep(20);
        const second = (await p.run('stats.hits'))[1] ?? '没有', kind = second.replace(/\d+%/, 'x%').replace(/页面 \d+/, '新页面'); (got[kind] ??= []).push(second.match(/(\d+)%/)?.[1]);
        await p.run('close_()'); await sleep(800);
      }
      console.log(`  ${guard ? '加一条"没看清的点不到"' : '什么都不加'}：`, Object.entries(got).map(([k, v]) => `${k} ${v.length} 次${v[0] ? `（露出 ${v.join('、')}%）` : ''}`).join('；')); await p.close();
    }
  },

  // 搬窗口的前后两帧，逐像素比。
  async 换手() {
    const shot = async p => (await p.cdp('Page.captureScreenshot', { format: 'png' })).result.data;
    const same = (p, a, b) => p.run(`(async()=>{const px=async d=>{const i=new Image;i.src='data:image/png;base64,'+d;await i.decode();const c=new OffscreenCanvas(i.width,i.height),x=c.getContext('2d');x.drawImage(i,0,0);return x.getImageData(0,0,i.width,i.height).data};const[a,b]=[await px('${a}'),await px('${b}')];let n=0,m=0,big=0;for(let k=0;k<a.length;k+=4){const d=Math.max(Math.abs(a[k]-b[k]),Math.abs(a[k+1]-b[k+1]),Math.abs(a[k+2]-b[k+2]));if(d){n++;m=Math.max(m,d);if(d>32)big++}}return n?n+' 个像素变了（明显的 '+big+' 个，最多差 '+m+'/255）':'0 个像素变了'})()`);
    for (const dpr of [1, 2]) {
      const { start } = await windows([`--force-device-scale-factor=${dpr}`, '--window-size=1434,900']);
      for (const [q, name] of [['&nosnap', '位置直接照搬'], ['', '位置凑到整数个屏幕像素']]) {
        const p = await start('slow=1000' + q); console.log(`${dpr} 倍屏，${name}（卡片左边在 ${await p.run('wins[6].slot.getBoundingClientRect().left')}px）`);
        for (const top of [0, 33.3]) {
          await p.run(`list.scrollTop=${top}`); await sleep(80); const a = await shot(p); await p.run('grab(wins[6])'); await sleep(80); const b = await shot(p); await p.run('settle(wins[6],0)'); await sleep(80);
          console.log(`  列表滚了 ${top}px：搬出来 ${await same(p, a, b)}；搬回去 ${await same(p, a, await shot(p))}`);
        }
        // 第一扇正在收，背后的页面缩到一半，这时按下另一张
        await p.run('list.scrollTop=0,open_(wins[0]),skip(400000)'); await sleep(50); await p.run('close_(),skip(110000)'); await sleep(120);
        const at = await p.run('(+back_(now()).toFixed(4))+" 倍，第一扇还剩 "+Math.round(where()[0].x*100)+"%"'), a = await shot(p); await p.run('grab(wins[7])'); await sleep(80); const c = await shot(p);
        console.log(`  另一扇正在收（背后缩到 ${at}）时搬：${await same(p, a, c)}`);
        if (process.env.KEEP) { fs.writeFileSync(`${process.env.KEEP}/${dpr}${q}a.png`, Buffer.from(a, 'base64')); fs.writeFileSync(`${process.env.KEEP}/${dpr}${q}b.png`, Buffer.from(c, 'base64')); }
        await p.close();
      }
    }
  },

  // n 扇窗一起动：主线程卡住 400ms 还画不画，每一步在主线程上花多少。
  async 同时动() {
    const { start, b } = await windows();
    console.log('1440x900，两倍屏。主线程卡住 400ms 期间画出的帧数（全速约 22），和退回主线程的动画数');
    for (const [n, q] of [[1, ''], [5, ''], [12, ''], [5, '&zero']]) {
      const p = await start('slow=6' + q, 2), r = await frames(b, p, `for(let i=0;i<${n};i++)open_(wins[i])`);
      console.log(`  ${String(n).padStart(2)} 扇${q && '（反例：圆角收到 0）'}：${r.frames} 帧，${r.failed}/${r.all} 个动画退回主线程`); await p.close();
    }
    for (const slow of [1, 4]) {
      const p = await start('rows=120', 1, slow), med = k => p.run(`(a=>+[...a].sort((x,y)=>x-y)[a.length>>1].toFixed(1))(stats.${k})`);
      await p.run('(async()=>{for(let i=0;i<8;i++){grab(wins[i]);await new Promise(r=>setTimeout(r,60));open_(wins[i]);await new Promise(r=>setTimeout(r,60))}})()'); await sleep(900);
      console.log(`  CPU 放慢 ${slow} 倍，每页 120 行：按下 ${await med('press')}ms，点开 ${await med('open')}ms，停稳搬回 ${await med('settle')}ms；五扇一起打断：${JSON.stringify(await p.run('bench(5)'))}`); await p.close();
    }
  },

  // 每种进来、换页、离开的方式，页面听不听得到，拦不拦得住。都用真的鼠标点，或者走浏览器自己的按钮。
  async 入口() {
    const wait = 350, bg = { '/a': '#dfe', '/b': '#fed' };
    const ours = (req, res) => {
      const u = new URL(req.url, 'http://x'); res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(`<!doctype html><body style="background:${bg[u.pathname] ?? '#eee'};font:20px system-ui"><h1>${u.pathname}</h1>
        <a id=link href=/b>站内链接</a> <a id=hash href=#x>锚点</a> <a id=blank href=/b target=_blank>新标签</a> <a id=down href=/b download>下载</a> <a id=out href=${there}>别的网站</a>
        <form action=/b><button id=get>表单</button></form><form action=/b method=post><button id=post>表单 POST</button></form>
        <script>document.id=Math.random();const say=o=>window.report?.(JSON.stringify(o));
        navigation.addEventListener('navigate',e=>{say({听到:1,能拦:e.canIntercept,能取消:e.cancelable,类型:e.navigationType});if(window.take&&e.canIntercept&&!e.hashChange&&e.downloadRequest===null)e.intercept({handler:async()=>{document.querySelector('h1').textContent=location.pathname}})});
        addEventListener('pageshow',e=>say({页面出现:1,从缓存里原样回来:e.persisted}))</script>`);
    };
    let there; const home = await open({ '*': ours });
    const out = http.createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(`<!doctype html><body style="background:#333;color:#fff"><a id=in style="font-size:30px;color:#fff" href="http://127.0.0.1:${home.port}/a">从别的网站点进来</a>`); });
    await new Promise(r => out.listen(0, 'localhost', r)); there = `http://localhost:${out.address().port}/`; cleanup.push(async () => out.close());
    const at = path => `http://127.0.0.1:${home.port}${path}`;
    const ways = [
      ['点站内链接', '/a', '#link'], ['提交表单', '/a', '#get'], ['提交表单（POST）', '/a', '#post'], ['代码里 location.href', '/a', p => p.run(`location.href='/b',0`)], ['路由调 pushState', '/a', p => p.run(`history.pushState(null,'','/b')`)],
      ['浏览器后退键，上一页是路由换过来的', '/a', async p => { await p.run(`history.pushState(null,'','/b')`); await sleep(60); p.log.length = 0; await back(p); }],
      ['浏览器后退键，上一页是整页加载的', '/a', async p => { await p.cdp('Page.navigate', { url: at('/b') }); await sleep(wait); p.log.length = 0; p.id = await p.run('document.id'); await back(p); }],
      ['刷新按钮', '/a', p => p.cdp('Page.reload')], ['代码里 location.reload()', '/a', p => p.run('location.reload()')], ['地址栏改成站内另一页', '/a', p => p.cdp('Page.navigate', { url: at('/b') })],
      ['新标签打开', '/a', '#blank'], ['点锚点', '/a', '#hash'], ['点下载链接', '/a', '#down'], ['去别的网站', '/a', '#out'],
      ['从别的网站点进来', there, '#in'],
      ['去了别的网站再后退回来', '/a', async p => { await tap(p, '#out'); await sleep(wait); p.log.length = 0; await back(p); }],
    ];
    const tap = async (p, sel) => { const [x, y] = await p.run(`(()=>{const r=document.querySelector('${sel}').getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2]})()`); await click(p, x, y); };
    const back = async p => { const { result: h } = await p.cdp('Page.getNavigationHistory'); await p.cdp('Page.navigateToHistoryEntry', { entryId: h.entries[h.currentIndex - 1].id }); };
    const one = async ([name, from, act]) => {
      const seen = [];
      for (const take of [false, true]) {
        const p = await home.page('/blank'); p.log = [];
        const f = d => { if (d.method === 'Runtime.bindingCalled' && d.sessionId === p.session) p.log.push(JSON.parse(d.params.payload)); }; home.events.add(f);
        await p.cdp('Browser.setDownloadBehavior', { behavior: 'deny' }); await p.cdp('Page.enable'); await p.cdp('Runtime.enable'); await p.cdp('Runtime.addBinding', { name: 'report' });
        if (take) await p.cdp("Page.enable"); await p.cdp('Page.addScriptToEvaluateOnNewDocument', { source: 'window.take=1' });
        await p.cdp('Page.navigate', { url: from.startsWith('http') ? from : at(from) }); await sleep(wait); p.log.length = 0; p.id = await p.run('document.id');
        await (typeof act === 'string' ? tap(p, act) : act(p)); await sleep(wait);
        const heard = p.log.find(e => e.听到), shown = p.log.findLast(e => e.页面出现), same = (await p.run('document.id')) === p.id;
        seen.push({ heard, shown, same, url: await p.run('location.href') }); home.events.delete(f); await p.close();
      }
      const [off, on] = seen;
      const what = r => r.shown?.从缓存里原样回来 ? '旧页面原样回来' : r.same ? '页面没换掉' : '整页重新加载';
      return `  ${off.heard ? '听得到' : '听不到'}  ${off.heard ? (off.heard.能拦 ? '拦得住' : '拦不住') : '—　　'}  不管它：${what(off)}；接手后：${what(on)}  ${name}`;
    };
    const lines = []; for (let i = 0; i < ways.length; i += 4) lines.push(...await Promise.all(ways.slice(i, i + 4).map(one)));
    console.log(lines.join('\n'));
  },

  // 从外面进来：第一个字节之前屏幕归谁，开场最早什么时候出现，脚本坏了会不会一直盖着。
  async 开场() {
    // 开场是写在 HTML 里的一小段纯 CSS：青色的一层盖着，0.6 秒后自己揭开
    const head = `<!doctype html><meta charset=utf-8><style>body{margin:0;background:#fff}#open{position:fixed;inset:0;background:#0aa;animation:go .5s .6s ease-in-out both}@keyframes go{to{translate:0 -100%;visibility:hidden}}</style><body><div id=open></div>`;
    const later = (res, ms, rest) => setTimeout(() => res.end(rest), ms);
    const html = res => res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    const b = await open({
      '/old': '<!doctype html><body style="background:#333">',
      '/slow': (q, r) => setTimeout(() => { html(r); r.end(head + '<h1>内容</h1>'); }, 1500),                 // 服务器想了 1.5 秒才开口
      '/early': (q, r) => { html(r); r.write(head + ' '.repeat(2048)); later(r, 1500, '<h1>内容</h1>'); },     // 先把开场发出去，内容 1.5 秒后到
      '/hang': (q, r) => { html(r); r.end(head + '<h1>内容</h1><script src=/never.js></script><p>脚本后面的字</p>'); }, '/never.js': () => {},
    });
    const color = async p => { const { result } = await p.cdp('Page.captureScreenshot', { format: 'png', clip: { x: 400, y: 300, width: 4, height: 4, scale: 1 } }); return result.data; };
    const names = new Map(), tool = await b.page('/old'); await tool.run('0');
    const name = async d => { if (!names.has(d)) names.set(d, await tool.run(`(async()=>{const i=new Image;i.src='data:image/png;base64,${d}';await i.decode();const x=new OffscreenCanvas(4,4).getContext('2d');x.drawImage(i,0,0);const c=[...x.getImageData(1,1,1,1).data].slice(0,3).join();return{'51,51,51':'上一个网站','0,170,170':'我们的开场','255,255,255':'我们的页面'}[c]??c})()`)); return names.get(d); };
    const watch = async (label, url, setup) => {
      const p = await b.page('/old'); await setup?.(p); const t0 = Date.now(), seen = []; p.cdp('Page.navigate', { url: `http://127.0.0.1:${b.port}${url}` });
      while (Date.now() - t0 < 2600) { const t = Date.now() - t0, d = await Promise.race([color(p), sleep(400)]); if (d) seen.push([t, d]); await sleep(40); }
      const steps = []; for (const [t, d] of seen) { const n = await name(d); if (steps.at(-1)?.[1] !== n) steps.push([t, n]); }
      await p.close(); return `  ${label}：${steps.map(([t, n]) => `${t}ms ${n}`).join(' → ')}`;
    };
    console.log(await watch('服务器 1.5 秒后才开口', '/slow')); console.log(await watch('先发开场，内容 1.5 秒后到', '/early'));
    console.log(await watch('脚本一直没下载完', '/hang')); console.log(await watch('浏览器关掉了脚本', '/hang', p => p.cdp('Emulation.setScriptExecutionDisabled', { value: true })));
  },

  // 主线程卡住 400ms，数这段时间里屏幕还更新了几帧。0 帧就是动画跟着卡死。
  async 裁剪() {
    const css = `<style>${base}#s{position:relative;width:1000px;height:760px;overflow:hidden}.w,.k{position:absolute;inset:0;overflow:hidden}.w{background:#CECBF6}</style>`;
    const b = await open({
      '/one': `<!doctype html>${css}<div id=s><div class=w id=w>${rows(19)}</div></div>`,
      '/nest': `<!doctype html>${css}<div id=s><div class=k id=k1 style="border-top-left-radius:12px"><div class=k id=k2 style="border-bottom-right-radius:12px"><div class=k id=k3 style="border-top-right-radius:12px"><div class=k id=k4 style="border-bottom-left-radius:12px"><div class=w id=w>${rows(19)}</div></div></div></div></div></div>`,
    });
    // 四层盒子各管一个角，全部只做平移，效果等于一个会长大的圆角窗口
    const nest = `window.nest=(from,to,opt)=>{const at=([t,r,b,l])=>[[l,t],[-r-l,-b-t],[0,t+b],[l+r,-b-t],[-l,b]],A=at(from),Z=at(to);[k1,k2,k3,k4,w].forEach((e,i)=>e.animate([{translate:A[i].map(v=>v+'px').join(' ')},{translate:Z[i].map(v=>v+'px').join(' ')}],opt))}`;
    const clip = (r0, r1, end = 0) => `w.animate([{clipPath:'inset(200px 400px 300px 200px round ${r0}px)'},{clipPath:'inset(${`${end}px `.repeat(4)}round ${r1}px)'}],2500),0`;
    const framesWhileStuck = async (url, js) => {
      const p = await b.page(url), trace = [];
      await p.run(nest);
      const collect = d => { if (d.method === 'Tracing.dataCollected') trace.push(...d.params.value); };
      b.events.add(collect);
      await b.send('Tracing.start', { traceConfig: { includedCategories: ['viz', 'benchmark', 'blink.user_timing'] }, transferMode: 'ReportEvents' });
      await p.run(js); await sleep(250);
      await p.run(`(()=>{performance.mark('stuck');const t=performance.now();while(performance.now()-t<400);performance.mark('free')})()`);
      await sleep(60);
      const done = new Promise(r => { const f = d => { if (d.method === 'Tracing.tracingComplete') { b.events.delete(f); r(); } }; b.events.add(f); });
      await b.send('Tracing.end'); await done; b.events.delete(collect); await p.close();
      const from = trace.find(e => e.name === 'stuck').ts, to = trace.find(e => e.name === 'free').ts;
      return new Set(trace.filter(e => e.name === 'Display::DrawAndSwap' && e.ts > from + 30000 && e.ts < to).map(e => e.ts)).size;
    };
    console.log('主线程卡住 400ms 期间画出的帧数，各测三次（全速约 22）');
    for (const [name, url, js] of [
      ['transform', '/one', `w.animate([{transform:'scale(.5)'},{transform:'scale(1)'}],2500),0`],
      ['opacity', '/one', `w.animate([{opacity:0},{opacity:1}],2500),0`],
      ['clip-path，圆角一直 12px', '/one', clip(12, 12)],
      ['clip-path，圆角 12px，边缘收到 -12px', '/one', clip(12, 12, -12)],
      ['clip-path，圆角 14px 到 1px', '/one', clip(14, 1)],
      ['clip-path，圆角 14px 到 0.01px', '/one', clip(14, 0.01)],
      ['clip-path，圆角 14px 到 0', '/one', clip(14, 0)],
      ['width 和 height', '/one', `w.animate([{width:'200px',height:'200px'},{width:'1000px',height:'760px'}],2500),0`],
      ['四层盒子，只平移', '/nest', `nest([200,400,300,200],[-12,-12,-12,-12],2500),0`],
    ]) {
      const n = [];
      for (let k = 0; k < 3; k++) n.push(await framesWhileStuck(url, js));
      console.log(`  ${n.map(v => String(v).padStart(2)).join(' ')}  ${name}`);
    }
  },

  // 页面 3000 个元素，20 个东西在跳。量主线程每秒忙多少毫秒。
  async 节拍() {
    const b = await open({ '*': `<!doctype html><style>${base}.d{width:20px;height:20px;background:#D4537E;border-radius:50%}@keyframes beat{0%{scale:.9}100%{scale:1}}</style><div id=ds>${'<div class=d></div>'.repeat(20)}</div>${rows(600)}` });
    const loop = body => `(()=>{const ds=[...document.querySelectorAll('.d')];(function f(){const v=(performance.now()%1000)/1000;${body};requestAnimationFrame(f)})()})()`;
    const aligned = `(()=>{for(const d of document.querySelectorAll('.d'))d.style.animation='beat 1s linear infinite';for(const a of document.getAnimations())a.startTime=0})()`;
    console.log('主线程每秒忙多少毫秒');
    for (const [name, js] of [
      ['什么都不做', '0'],
      ['每帧改根节点上的 CSS 变量', `document.styleSheets[0].insertRule('.d{scale:calc(.9 + var(--beat)*.1)}');${loop(`document.documentElement.style.setProperty('--beat',v)`)}`],
      ['每帧直接写 20 个样式', loop(`for(const d of ds)d.style.scale=.9+v*.1`)],
      ['CSS 动画，共用一个起点', aligned],
    ]) {
      const p = await b.page('/'); await p.cdp('Performance.enable'); await p.run(js); await sleep(500);
      const read = async () => Object.fromEntries((await p.cdp('Performance.getMetrics')).result.metrics.map(m => [m.name, m.value]));
      const all = [], style = [];
      for (let k = 0; k < 3; k++) {
        const x = await read(), t = Date.now(); await sleep(800); const y = await read(), s = (Date.now() - t) / 1000;
        all.push((y.TaskDuration - x.TaskDuration) * 1000 / s); style.push((y.RecalcStyleDuration - x.RecalcStyleDuration) * 1000 / s);
      }
      console.log(`  ${median(all).toFixed(0).padStart(4)}ms，其中算样式 ${median(style).toFixed(0)}ms  ${name}`);
      if (js === aligned) {
        const r = await p.run(`(async()=>{const frame=()=>new Promise(requestAnimationFrame),phase=a=>+((a.currentTime%1000)/1000).toFixed(3);const x=document.createElement('div');x.className='d';ds.append(x);await new Promise(r=>setTimeout(r,370));x.style.animation='beat 1s linear infinite';const late=x.getAnimations()[0],old=document.querySelector('.d').getAnimations()[0];await late.ready;const before=[phase(old),phase(late)];late.startTime=0;await frame();const after=[phase(old),phase(late)];const all=document.getAnimations();for(const a of all)a.updatePlaybackRate(1.6);await Promise.all(all.map(a=>a.ready));await frame();const p=all.map(phase);return{before,after,tempo:[Math.min(...p),Math.max(...p)]}})()`);
        console.log(`        晚加入的一个：对齐前相位 ${r.before.join(' 对 ')}，对齐后 ${r.after.join(' 对 ')}；换成 1.6 倍速后全体相位在 ${r.tempo.join(' 到 ')}`);
      }
      await p.close();
    }
  },

  // 搬两次：先停到常驻层，再进新空位。
  async 搬动() {
    const doc = n => `<!doctype html><style>${base}</style><div id=a><div id=el>${rows(n)}</div></div><div id=air></div><div id=b></div>`;
    const b = await open({ '/600': doc(120), '/15': doc(3) });
    for (const slow of [1, 4]) for (const n of [15, 600]) {
      const p = await b.page(`/${n}`, slow);
      const [layout, style] = await p.run(`(()=>{const out=[];let at=b;document.body.offsetHeight;for(const settle of [s=>s.offsetWidth,s=>getComputedStyle(s).color]){const m=[];for(let i=0;i<21;i++){const t=performance.now();air.moveBefore(el,null);settle(at);at.moveBefore(el,null);document.body.offsetHeight;m.push(performance.now()-t);at=at===b?a:b}m.sort((x,y)=>x-y);out.push(m[10])}return out})()`);
      console.log(`  ${n} 个元素，CPU 放慢 ${slow} 倍：${style.toFixed(1)}ms（搬之前先算布局则 ${layout.toFixed(1)}ms）`);
      await p.close();
    }
  },

  // 专挑会让协议出错的走法。
  async 反例() {
    const code = await bundle('协议反例.jsx', { alias: { 协议: path.join(here, process.env.PROTOCOL ?? '协议.jsx') }, dev: process.env.DEV });
    const b = await open({ '/app.js': code, '*': `<!doctype html><style>.door,.slot,.top{position:relative;display:block;height:60px;width:300px;margin:6px;background:#eef}.spin{display:block;width:9px;height:9px;background:#7F77DD;animation:s 4s linear infinite}.box{height:12px;overflow:auto}@keyframes s{to{rotate:360deg}}</style><div id=root></div><script type=module src=/app.js></script>` });
    const strict = process.env.DEV ? '&strict' : '';
    // 接上窗口以后，动画途中两页都露着，还有不能碰的复制品。活的只认没有 inert 的，当前页问舞台
    const visible = `(e=>e.checkVisibility({visibilityProperty:true})&&!e.closest('[inert]')&&(!window.kineko||!e.closest('.k-page')||kineko.wins.get(kineko.now.key)?.page.contains(e)))`, page = `([...document.querySelectorAll('main')].find(${visible})?.dataset.page??'空白')`;
    const scroller = `(window.kineko?kineko.wins.get(kineko.now.key).page:document.scrollingElement)`, calm = async p => { for (let i = 0; i < 100 && await p.run('!!window.kineko&&[...kineko.wins.values()].some(w=>w.moving)'); i++) await sleep(20); };
    const mid = (p, js) => p.run(`(()=>{const r=(${js}).getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2]})()`);
    const faces = (p, id) => p.run(`[...document.querySelectorAll('.face[data-id="${id}"]')].filter(${visible}).map(e=>({字:e.querySelector('input').value,在最近里:!!e.closest('section')}))`);
    // 在"最近听过"那张里写字，做个记号，后面看它去了哪
    const mark = p => p.run(`(()=>{document.querySelector('section .face input').value='记号'})()`), tap = async (p, js, o) => { await click(p, ...await mid(p, js), o); await sleep(90); };
    // 等到真的到了那一页再做下一步，机器忙的时候固定等几十毫秒不够
    const arrive = async (p, name, rush) => { for (let i = 0; i < 100 && await p.run(page) !== name; i++) await sleep(20); if (!rush) await calm(p); };
    // 写到一半的字、滚动、正在转的动画：过去、回来，都得还在
    const hands = async p => {
      const look = () => p.run(`(()=>{const e=[...document.querySelectorAll('.face[data-id="1"]')].find(${visible});return{同一个:window.kept===e,字:e.querySelector('input').value,滚动:e.querySelector('.box').scrollTop,转到:Math.round(e.querySelector('.spin').getAnimations()[0].currentTime),挂载:count.挂载[1]}})()`);
      await p.run(`(()=>{const e=window.kept=document.querySelector('.face[data-id="1"]');e.querySelector('input').value='写到一半';e.querySelector('.box').scrollTop=120})()`);
      const a = await look(); await tap(p, `kept.querySelector('b')`); await arrive(p, '歌 1'); const m = await look(); await p.run('history.back()'); await arrive(p, '列表'); const z = await look(), ctx = await p.run('contexts');
      return [[m, z].every(r => r.同一个 && r.字 === '写到一半' && r.滚动 === 120) && a.转到 <= m.转到 && m.转到 <= z.转到, `动画走到 ${a.转到} → ${m.转到} → ${z.转到}ms，挂载 ${z.挂载} 次；已知代价：舞台外面的上下文${ctx[0]}，列表页里面的${ctx[1]}`];
    };
    const cases = {
      手上的东西不丢: hands, 手上的东西不丢_没有moveBefore的浏览器: hands,
      async 点的是第二张一样的卡片再返回(p) { await mark(p); await tap(p, `document.querySelector('section .face b')`); await arrive(p, '歌 2'); const there = await faces(p, 2); await p.run('history.back()'); await sleep(120); const f = await faces(p, 2); return [there[0]?.字 === '记号' && f.length === 2 && f.find(x => x.在最近里)?.字 === '记号', `新页面里 ${JSON.stringify(there)}，返回后 ${JSON.stringify(f)}`]; },
      async 进歌2再到歌3再一下退两页(p) { await mark(p); await tap(p, `document.querySelector('section .face b')`); await arrive(p, '歌 2'); await tap(p, `[...document.querySelectorAll('#next')].find(${visible})`); await arrive(p, '歌 3'); await p.run('history.go(-2)'); await sleep(150); const f = await faces(p, 2); return [await p.run(page) === '列表' && f.some(x => x.字 === '记号'), `${await p.run(page)}，${JSON.stringify(f)}`]; },
      async 很快地前进后退十二次(p) { await mark(p); await tap(p, `document.querySelector('section .face b')`); await arrive(p, '歌 2'); await p.run(`(async()=>{for(let i=0;i<6;i++){await navigation.back().committed;await navigation.forward().committed}await navigation.back().committed})()`); await sleep(200); const f = await faces(p, 2); return [await p.run(page) === '列表' && f.length === 2 && f.some(x => x.字 === '记号'), `${await p.run(page)}，${JSON.stringify(f)}`]; },
      async 点卡片上的按钮不该打开页面(p) { await tap(p, `document.querySelector('.face .like')`); return [await p.run(page) === '列表' && await p.run(`document.querySelector('.face .like').textContent`) === '1', `现在在 ${await p.run(page)}`]; },
      async 按住Command点该开新标签(p) { const tabs = async () => (await b.send('Target.getTargets')).result.targetInfos.filter(t => t.url.includes('/song/1')); await tap(p, `document.querySelector('.face b')`, { modifiers: 4 }); await sleep(250); const here = await p.run(page), more = await tabs(); for (const t of more) if (here === '列表') await b.send('Target.closeTarget', { targetId: t.targetId }); return [more.length === 1 && here === '列表', here === '列表' ? `开了 ${more.length} 个新标签，原来的没动` : `没开新标签，原来的标签跑到了 ${here}`]; },
      async 列表滚到一半点开再返回(p) { const y = () => p.run(`Math.round(${scroller}.scrollTop)`); await p.run(`${scroller}.scrollTop=600`); await sleep(60); await tap(p, `[...document.querySelectorAll('.face b')].find(e=>e.getBoundingClientRect().top>100)`); const inside = await y(); await p.run('history.back()'); await sleep(200); return [await y() === 600, `新页面里在 ${inside}，返回后在 ${await y()}（原来 600）`]; },
      async 直接打开歌2再点回列表(p) { await p.run(`document.querySelector('.face input').value='记号'`); await tap(p, `document.querySelector('#home')`); const f = await faces(p, 2); return [f.length === 2 && f.some(x => x.字 === '记号'), JSON.stringify(f)]; },
      async 点进去再用链接回列表(p) { await mark(p); await tap(p, `document.querySelector('section .face b')`); await arrive(p, '歌 2'); await tap(p, `[...document.querySelectorAll('#home')].find(${visible})`); await arrive(p, '列表'); const f = await faces(p, 2), n = await p.run(`document.querySelectorAll('main[data-page="列表"]').length`); return [n === 1 && f.find(x => x.在最近里)?.字 === '记号', `列表有 ${n} 份，${JSON.stringify(f)}`]; },
      async 只换问号后面的不算换页(p) { await mark(p); await tap(p, `document.querySelector('section .face b')`); await arrive(p, '歌 2'); await p.run(`window.kept=[...document.querySelectorAll('main')].find(${visible}),0`); await tap(p, `[...document.querySelectorAll('#tab')].find(${visible})`); const same = await p.run(`kept===[...document.querySelectorAll('main')].find(${visible})&&location.search==='?tab=2'`), f = await faces(p, 2); return [same && f[0]?.字 === '记号', `${same ? '还是原来那一页' : '换成了新的一页'}，${JSON.stringify(f)}`]; },
      async 往里走五层再一路退回列表(p) { await tap(p, `document.querySelector('.face b')`); await arrive(p, '歌 1'); for (let i = 2; i < 6; i++) { await tap(p, `[...document.querySelectorAll('#next')].find(${visible})`); await arrive(p, `歌 ${i}`); } for (let i = 4; i >= 0; i--) { await p.run('history.back()'); await arrive(p, i ? `歌 ${i}` : '列表'); } await sleep(80); const n = await p.run(`[...document.querySelectorAll('.face')].filter(${visible}).length`); return [await p.run(page) === '列表' && n === 4, `${await p.run(page)}，${n} 张卡片都在`]; },
      async 连着走三十页会不会越积越多(p) { await tap(p, `document.querySelector('.face b')`); await arrive(p, '歌 1'); const n = () => p.run(`document.querySelectorAll('.face').length+document.querySelectorAll('main').length`); let early; for (let i = 2; i < 32; i++) { await p.run(`[...document.querySelectorAll('#next')].find(${visible}).click()`); await arrive(p, `歌 ${i}`, true); if (i === 6) early = await n(); } await sleep(60); const late = await n(); return [late <= early, `第 6 页时留着 ${early} 块，第 31 页时 ${late} 块`]; },
      async 没经过路由的普通链接(p) { const id = await p.run('document.id'); await tap(p, `document.querySelector('#plain')`); await sleep(250); return [await p.run('document.id') === id && await p.run(page) === '歌 2', await p.run('document.id') === id ? '页面没换掉' : '整页重新加载了']; },
      async 返回时那张卡片已经不在了(p) { await tap(p, `document.querySelectorAll('.door')[1].parentNode.querySelector('.face[data-id="2"] b')`); await calm(p); await p.run('hide2()').catch(() => {}); await p.run('history.back()'); await sleep(200); await calm(p); const all = await p.run(`document.querySelectorAll('.face').length`), shown = await p.run(`[...document.querySelectorAll('.face')].filter(${visible}).length`), where = await p.run(page); await p.run('history.forward()'); await sleep(200); await calm(p); const again = await p.run(`[...document.querySelectorAll('.face')].filter(${visible}).map(e=>e.dataset.id).join()`); return [where === '列表' && shown === 3 && all - shown <= 1 && again === '2', `${where}，看得见 ${shown} 张，一共 ${all} 张（多的那张还被收着的那一页用着）；前进回去看到第 ${again} 张`]; },
      async 一张卡片在等数据(p) { return [await p.run(page) === '列表', await p.run(`document.querySelector('#loading')?.checkVisibility()?'整个应用变成加载中':${page}`)]; },
      async 一张卡片报错(p) { return [await p.run(page) === '列表', await p.run(page) === '空白' ? '整个应用白屏' : await p.run(page)]; },
    };
    const start = { 手上的东西不丢_没有moveBefore的浏览器: '/?manual', 列表滚到一半点开再返回: '/?many=40', 直接打开歌2再点回列表: '/song/2?', 一张卡片在等数据: '/?bad=wait', 一张卡片报错: '/?bad=throw' };
    for (const [name, f] of Object.entries(cases)) {
      const p = await b.page((start[name] ?? '/?') + strict); let r; try { r = await f(p); } catch (e) { r = [false, `出错：${String(e.message).split('\n')[0]}`]; }
      console.log(`  ${r[0] ? '过' : '坏'}  ${name}：${r[1]}`); await p.close();
    }
  },

  // 舞台的 React 原型，打成 npm 包装进新的 Vite + Tailwind 项目，照平常的写法用。六种卡片排版完全不同，没有一处写死位置。
  async 平常排版() {
    const { project } = await import('./装包.mjs'), app = await project(modules, { lib: process.env.LIB ?? '舞台.jsx', dev: !!process.env.DEV }), strict = process.env.DEV ? '?strict' : '', b = await open({ '/blank': '<!doctype html>', '*': app.serve }), tool = await b.page('/blank', 1, true), lines = [], errors = [];
    const gate = (ok, text) => { lines.push(`  ${ok ? '过' : '坏'}  ${text}`); if (!ok) process.exitCode = 1; }, spots = { person: [.12, .9] }, kinds = ['track-a', 'goods-chair', 'post', 'person', 'plain', 'rtl'];
    const start = async (o = {}) => { const p = await b.page('/blank', 1, true); b.events.add(d => { if (d.sessionId === p.session && d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description?.split('\n')[0]); }); await p.cdp('Runtime.enable'); await p.cdp('Emulation.setDeviceMetricsOverride', { width: o.w ?? 1200, height: o.h ?? 800, deviceScaleFactor: 1, mobile: false }); await p.cdp('Page.navigate', { url: `http://127.0.0.1:${b.port}${o.url ?? '/'}${strict}` }); await sleep(800); return p; };
    const calm = async p => { await sleep(60); for (let i = 0; i < 200 && await p.run('[...kineko.wins.values()].some(w=>w.moving)'); i++) await sleep(20); await sleep(60); }, hold = async (p, u) => { for (let i = 0; i < 100; i++) { if (await p.run(`kineko.freezeAt(${u})`)) return p.run(`(async()=>{const f=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));for(const v of[.9,.25,${u}]){await f();kineko.freezeAt(v)}await f()})()`); await sleep(8); } throw new Error('没动起来 ' + u + ' ' + await p.run('location.pathname+JSON.stringify([...kineko.wins].map(([k,w])=>[k,w.anims.length,w.p.to,w.p.t0]))+JSON.stringify(kineko.verdict)+document.body.innerText.slice(0,60)')); };      // 定格以后先挪到别处两次再挪回来：显卡上的动画被叫停时，主线程的值要是和上次交过去的一样，Chrome 就不再交，屏幕上留着的是半路的样子
    const mid = (p, id, fx = .45, fy = .5) => p.run(`(()=>{const r=document.querySelector('[data-testid="${id}"]').getBoundingClientRect();return[r.left+r.width*${fx},r.top+r.height*${fy}]})()`), at = p => p.run('location.pathname'), press = (p, id) => p.run(`(()=>{const e=[...document.querySelectorAll('[data-testid="${id}"] .k-hit')].find(e=>e.checkVisibility()&&!e.closest('[inert]'));e?.click();return !!e})()`);
    const inPage = async (p, css) => { await tap(p, ...await p.run(`(()=>{const r=[...kineko.wins.get(kineko.now.key).page.querySelectorAll('${css}')].find(e=>e.checkVisibility()&&!e.closest('[inert]')).getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2]})()`)); };
    // 停稳以后的那一页，去掉每次都不同的编号，和直接打开的比
    const doc = p => p.run(`(()=>{const c=kineko.wins.get(kineko.now.key).el.cloneNode(true);for(const e of c.querySelectorAll('*'))for(const a of['id','aria-controls','aria-labelledby'])e.removeAttribute(a);for(const e of[c,...c.querySelectorAll('.k-page,[role=tabpanel]')])e.removeAttribute('style');return c.outerHTML.replace(/ style=""/g,'')})()`), fresh = {}, direct = url => fresh[url] ??= (async () => { const q = await start({ url }), d = await doc(q); await q.close(); return d; })();
    // 两张图差多少：每 4×4 个像素先取平均再比，字挪半个像素不算，字变了、东西跳了才算。数的是变了的小块
    const grab = async p => (await p.cdp('Page.captureScreenshot', { format: 'png' })).result.data, shot = async p => { let a = await grab(p); for (let i = 0; i < 12; i++) { await sleep(40); const c = await grab(p); if (c === a) break; a = c; } return a; };      // 机器忙的时候，定格要过一会儿才画上去。连着两张一样才算数
    const diff = (x, y) => tool.run(`(async()=>{const px=async d=>{const i=new Image;i.src='data:image/png;base64,'+d;await i.decode();const w=i.width>>2,h=i.height>>2,c=new OffscreenCanvas(w,h),g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(i,0,0,w,h);return g.getImageData(0,0,w,h).data};const[a,b]=[await px('${x}'),await px('${y}')];let n=0;for(let k=0;k<a.length;k+=4)if(Math.max(Math.abs(a[k]-b[k]),Math.abs(a[k+1]-b[k+1]),Math.abs(a[k+2]-b[k+2]))>40)n++;return n})()`);
    const plain = p => p.run(`{const s=document.createElement('style');s.textContent='.k-anchor{visibility:hidden}';document.head.append(s)}0`);

    // 一、点下去的第一帧、停稳前后、收完的那一格，和静止的时候比
    const edges = async (id, w, h) => {
      const p = await start({ w, h }); await plain(p); const q = await mid(p, id, ...(spots[id] ?? [])); if (q[1] > h - 20) { await p.close(); return null; }
      const idle = await shot(p); await p.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: q[0], y: q[1] }); await sleep(350); const hover = await shot(p); await tap(p, ...q); await hold(p, 0); const first = await shot(p), url = await at(p);
      // 反例：市面上常见的做法，只有新的那一份，缩小了放在卡片的位置上再放大
      await p.run(`(()=>{const w=kineko.wins.get(kineko.now.key);w.extra[0].style.display='none';for(const e of w.page.querySelectorAll('[data-part]'))e.style.setProperty('opacity','1','important')})()`); await sleep(50); const usual = await shot(p); await p.close();
      const z = await start({ w, h }); await plain(z); await tap(z, ...q); await z.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 2, y: h - 2 }); await hold(z, 1); const last = await shot(z); await z.run(`kineko.settle(kineko.wins.get(kineko.now.key))`); await sleep(80); const rest = await shot(z); await z.run('history.back()'); await hold(z, 1); const leave = await shot(z); await hold(z, 0); const land = await shot(z); await z.close();
      const o = await start({ w, h, url }); await plain(o); const straight = await shot(o); await o.close();
      const r = { id, w, first: await diff(hover, first), last: await diff(last, rest), straight: await diff(rest, straight), leave: await diff(rest, leave), land: await diff(land, idle), usual: await diff(hover, usual) };
      if (process.env.KEEP && (r.first > 12 || r.last > 12 || r.leave > 12 || r.land > 12)) for (const [k, v] of Object.entries({ idle, hover, first, last, rest, leave, land })) fs.writeFileSync(path.join(process.env.KEEP, `${id}-${w}-${k}.png`), Buffer.from(v, 'base64'));      // KEEP=目录：把不合格的图留下来看
      return r;
    };
    // 二、中间每一格：看得见的东西有没有跑出窗口，新旧两份叠得齐不齐。两份都露到两成以上才算：不走路、只淡进淡出的那种，旧的快没了新的才来，本来就不在一处
    const between = async (id, w, h) => {
      const p = await start({ w, h }); await p.run(`document.querySelector('[data-testid="${id}"]').scrollIntoView({block:'center'});0`); await sleep(80); await tap(p, ...await mid(p, id, ...(spots[id] ?? []))); await hold(p, 0);
      const r = await p.run(`(()=>{const w=kineko.wins.get(kineko.now.key);let far=0,apart=0,n=0;const text=e=>{const c=getComputedStyle(e);if(c.backgroundColor==='rgba(0, 0, 0, 0)'&&c.backgroundImage==='none'){const g=document.createRange();g.selectNodeContents(e);const q=g.getBoundingClientRect();if(q.width)return q}return e.getBoundingClientRect()},see=e=>{let o=1;for(let x=e;x&&x!==w.el;x=x.parentElement)o*=+getComputedStyle(x).opacity;return o},side=e=>{const c=getComputedStyle(e),l=c.direction==='rtl',a=c.textAlign;return a==='center'?.5:a==='right'||a===(l?'start':'end')?1:0};
        const pairs=[...w.page.querySelectorAll('[data-part]')].filter(e=>!e.closest('[data-k-door]')&&e.checkVisibility()).map(e=>[e,w.extra[2].querySelector('[data-part="'+e.dataset.part+'"]')]).filter(p=>p[1]);
        for(let i=0;i<=20;i++){kineko.freezeAt(i/20);const A=w.boxes[0].getBoundingClientRect(),B=w.boxes[1].getBoundingClientRect();for(const[f,s]of pairs){for(const e of[f,s]){if(see(e)<.3)continue;n++;const r=text(e);far=Math.max(far,A.left-r.left,A.top-r.top,r.right-B.right,r.bottom-B.bottom)}if(see(f)>.2&&see(s)>.2){const a=text(f),b=text(s),k=side(f);apart=Math.max(apart,Math.hypot(a.left+a.width*k-b.left-b.width*k,a.top-b.top))}}}return{far,apart,n}})()`); await p.close(); return { id, w, ...r };
    };
    const sizes = [[1200, 800], [820, 1000], [390, 800]], jobs = [], one = [], two = []; for (const [w, h] of sizes) for (const id of kinds) { jobs.push(async () => { const r = await edges(id, w, h); if (r) one.push(r); }); jobs.push(async () => two.push(await between(id, w, h))); }

    // 三、平常会用到的：状态、别人的组件、页面里再点开一层、改窗口大小、滚下去再返回、类名谁说了算
    const like = '[data-testid="track-a"] button';
    jobs.push(async () => { const p = await start(), lit = () => p.run(`document.querySelector('${like}').className.includes('text-rose-500')`); await inPage(p, like); await sleep(80); const a = await lit(); await inPage(p, '[data-testid="track-a"] [data-part=title]'); await calm(p); await p.run(`window.kept=kineko.wins.get('/tracks/a').page.querySelector('button[aria-label="喜欢"]'),0`); const c = await p.run(`kept.className.includes('text-rose-500')`); await inPage(p, 'button[aria-label="喜欢"]'); await sleep(80); await p.run('history.back()'); await calm(p); gate(a && c && !await lit() && await p.run(`kept===document.querySelector('${like}')`), '卡片上点亮喜欢，进去还亮着；在里面取消，回来就灭了；从头到尾是同一个按钮'); await p.close(); });
    jobs.push(async () => { const p = await start(), page = `kineko.wins.get('/people/lin').page`; await inPage(p, '[data-testid=person] [role=switch]'); await sleep(250); await tap(p, ...await mid(p, 'person', .12, .9)); await calm(p); const on = await p.run(`${page}.querySelector('[role=switch]').dataset.state`); await inPage(p, '[role=tab]:nth-child(2)'); await sleep(80); await p.run('history.back()'); await calm(p); await p.run('history.forward()'); await calm(p); gate(on === 'checked' && await p.run(`${page}.querySelector('[role=tabpanel][data-state=active]').textContent`) === '还没有收藏。', 'Radix 的开关和页签照常用，进去、回来、再进去都记得'); await p.close(); });
    jobs.push(async () => { const p = await start(), way = []; await inPage(p, '[data-testid="track-a"] [data-part=title]'); await calm(p); await inPage(p, '[data-testid="next-b"] [data-part=title]'); await calm(p); way.push(await at(p)); const same = await doc(p) === await direct('/tracks/b'); for (let i = 0; i < 2; i++) { await p.run('history.back()'); await calm(p); way.push(await at(p)); } gate(way.join() === '/tracks/b,/tracks/a,/' && same && await doc(p) === await direct('/'), '从打开的页面里再点开一层，再一层层退回来，每一页都和直接打开的一字不差'); await p.close(); });
    jobs.push(async () => { const p = await start(), rect = q => q.run(`JSON.stringify(document.querySelector('[data-testid="track-b"]').getBoundingClientRect())`); await inPage(p, '[data-testid="track-b"] [data-part=title]'); await calm(p); await p.cdp('Emulation.setDeviceMetricsOverride', { width: 640, height: 900, deviceScaleFactor: 1, mobile: false }); await sleep(200); await p.run('history.back()'); await calm(p); const q = await start({ w: 640, h: 900 }); gate(await rect(p) === await rect(q) && await doc(p) === await doc(q), '打开以后把窗口拉窄再返回，落在新排版里它该在的地方'); await p.close(); await q.close(); });
    jobs.push(async () => { const p = await start(); await inPage(p, '[data-testid=post] [data-part=headline]'); await calm(p); await p.run(`kineko.wins.get('/posts/1').page.scrollTop=400;0`); await sleep(60); await p.run('history.back()'); await calm(p); gate(await doc(p) === await direct('/'), '页面滚下去以后再返回，落回卡片里'); await p.close(); });
    jobs.push(async () => { const p = await start(), r = await p.run(`(()=>{const d=document.querySelector('[data-testid="track-a"]'),s=document.querySelector('[data-testid="goods-lamp"] span[data-part]'),g=getComputedStyle;d.classList.add('absolute');s.classList.add('hidden');return[g(d).position,g(s).display].join()})()`); gate(r === 'absolute,none', '用的人写的 Tailwind 类名，压得过库自带的样式'); await p.close(); });

    // 四、抢着点和乱点：停稳以后只该剩一页，和直接打开的一字不差；半路改道时窗口不能跳
    const watch = `window.off=[];(function f(){requestAnimationFrame(f);setTimeout(()=>{const t=document.timeline.currentTime;for(const w of kineko.wins.values())if(w.moving&&w.S&&!w.queued&&w.boxes[0].style.overflow==='hidden'){const r=w.boxes[0].getBoundingClientRect(),s=w.el.getBoundingClientRect(),u=w.p.at(t),[y,,,l]=w.S.ins(u),{out}=w.S;off.push(Math.max(Math.abs(r.left-s.left-(l-out*u)),Math.abs(r.top-s.top-(y-out*u))))}})})();0`;      // 等这一帧画完再量：掉头是在快要画的那一刻才换上去的，早一步看到的是空的
    // 屏幕上真正画出来的，和直接打开的比。网页结构一样，画面也可能停在半路
    const seen = []; const same = async p => { const q = await start({ url: await at(p) }), y = await p.run('kineko.wins.get(kineko.now.key).page.scrollTop'); await q.run(`kineko.wins.get(kineko.now.key).page.scrollTop=${y}`); await sleep(120); const n = await diff(await shot(p), await shot(q)); await q.close(); seen.push(n); return n <= 2; };
    const clean = async p => await same(p) && await doc(p) === await direct(await at(p)) && await p.run(`kineko.now.shown.join()===location.pathname&&!document.getAnimations().some(a=>!(a instanceof CSSTransition))&&!document.querySelector('[inert]')`);
    jobs.push(async () => { const p = await start(); await p.run(watch); for (const id of ['track-a', 'goods-lamp', 'track-d', 'post', 'person']) { await press(p, id); await sleep(90); } const n = await p.run('[...kineko.wins.values()].filter(w=>w.moving).length'); await calm(p); const [frames, off] = await p.run('[off.length,Math.max(...off)]'); gate(await at(p) === '/people/lin' && await clean(p) && off < 1, `连着点开五张，最后一张算数。${n} 扇一起动，${frames} 帧里窗口和算出来的最多差 ${off.toFixed(2)}px`); await p.close(); });
    jobs.push(async () => { const p = await start(); await p.run(watch); await press(p, 'track-a'); await sleep(140); await p.run('history.back()'); await sleep(90); await press(p, 'track-a'); await sleep(120); await p.run('history.back()'); await sleep(70); await press(p, 'goods-chair'); await calm(p); const off = await p.run('Math.max(...off)'); gate(await at(p) === '/goods/chair' && await clean(p) && off < 1, `开到一半返回，收到一半又点开，再返回点别的，窗口最多差 ${off.toFixed(2)}px`); await p.close(); });
    jobs.push(async () => { const offs = []; for (const gap of [40, 70, 110]) { const p = await start(); await press(p, 'track-a'); await sleep(gap); await press(p, 'next-b'); await sleep(gap); await p.run('history.back()'); await calm(p); await sleep(300); offs.push(await p.run(`(()=>{const c=e=>{const r=e.getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2]},a=c(document.querySelector('#disc')),b=c(kineko.wins.get(kineko.now.key).page.querySelector('i[aria-hidden]'));return Math.hypot(a[0]-b[0],a[1]-b[1])})()`)); await p.close(); } gate(Math.max(...offs) < 2, `一页还没展开完就点进下一页、马上返回，三种快慢，圆盘离它的空位最多 ${Math.max(...offs).toFixed(1)}px`); });
    // 他点出来的：台灯没停稳就点椅子，台灯等于没去过，返回要直接回列表；在打开的那页里接着点的，那一页要留着
    for (const [name, list, want] of [['台灯没停稳就点椅子', ['goods-lamp', 90, 'goods-chair', 900], ['/']], ['连点三张', ['goods-lamp', 60, 'post', 60, 'person', 900], ['/']], ['没停稳就在里面接着点', ['track-a', 320, '里 next-c', 900], ['/tracks/a', '/']]]) jobs.push(async () => { const p = await start(), where = {}; for (const s of list) if (typeof s === 'string' && s[1] !== ' ') where[s] = await mid(p, s, ...(spots[s] ?? [.9, .9])); for (const s of list) { if (typeof s === 'number') await sleep(s); else if (s[1] === ' ') await press(p, s.slice(2)); else await tap(p, ...where[s]); } await calm(p); const got = []; for (const _ of want) { await p.run('history.back()'); await calm(p); got.push(await at(p)); } gate(got.join() === want.join(), `${name}，再返回：依次到 ${got.join(' ')}`); await p.close(); });
    // 他点出来的：退潮里点纸月亮，再从纸月亮点退潮，是接着往前走，不许变成往回收。隔多久点都一样
    jobs.push(async () => { const wrong = [], waits = [130, 260, 420, 650, 1100]; for (const wait of waits) { const p = await start({ url: '/tracks/c' }); await sleep(200); await p.run(watching); await press(p, 'next-b'); await sleep(wait); await press(p, 'next-c'); await calm(p); const F = await p.run('F'), tops = F.map(o => Object.entries(o.w).sort((x, y) => y[1].z - x[1].z)[0]), i = tops.findLastIndex((t, i) => i && t?.[0] === '/tracks/c' && tops[i - 1]?.[0] === '/tracks/b'), v = tops[i]?.[1], shrink = F.slice(i).some(o => o.w['/tracks/b']?.to === 0); if (i < 0 || v.l + v.r + v.d < .5 || shrink) wrong.push(`隔 ${wait} 毫秒，${i < 0 ? '退潮没有盖上来' : shrink ? '纸月亮在往回收' : '退潮一上来就快铺满了'}`); if (!await clean(p)) wrong.push(`隔 ${wait} 毫秒，停稳后和直接打开的不一样`); await p.close(); } gate(!wrong.length, `退潮、纸月亮、再退潮，隔 ${waits.join('、')} 毫秒点，第二次都从卡片长出来${wrong.length ? '：' + wrong.join('；') : ''}`); });
    // 他点出来的：在打开的那页里，"接着听"的两张来回快点，会抖一下，然后动画就没了。用真鼠标，逐帧看屏幕上的：
    // 每扇窗走得连不连贯（一帧不超过弹簧最快时的一倍半）；封面有没有突然变大变小；有没有哪一页没长就直接盖到最上面；点中了的每一下，画面都得动起来
    const watching = `window.F=[];window.navs=[];navigation.addEventListener('navigatesuccess',()=>navs.push([performance.now(),location.pathname]));requestAnimationFrame(function g(){const c=new ResizeObserver(()=>{c.disconnect();const t=document.timeline.currentTime,o={t,w:{},g:[...kineko.ghosts??[]].map(g=>g.z)};for(const[k,w]of kineko.wins){if(!kineko.now.shown.includes(k)||w.queued)continue;const s=w.el.getBoundingClientRect(),a=w.boxes[0].getBoundingClientRect(),b=w.boxes[1].getBoundingClientRect(),big=[...w.page.querySelectorAll('[data-part=cover]')].find(e=>!e.closest('[data-k-door]')),q=big?.getBoundingClientRect();o.w[k]={to:w.p.to,z:w.z,l:Math.max(0,a.left-s.left)/s.width,r:Math.max(0,s.right-b.right)/s.width,d:Math.max(0,s.bottom-b.bottom)/s.height,q:q&&[q.left-a.left-Math.max(0,s.left-a.left),q.width]}}F.push(o)});c.observe(document.documentElement);requestAnimationFrame(g)});0`;
    /* 从别的卡片重新长出来的，原地留着替身（g 里有它原来那一层），不算跳 */ const jumpy = F => { const seen = o => ({ t: o.t, g: o.g, w: Object.fromEntries(Object.entries(o.w).filter(([k, v]) => !Object.values(o.w).some(u => u.z > v.z && u.l + u.r + u.d < .004))) }); const bad = []; for (let i = 1; i < F.length; i++) { const A = seen(F[i - 1]), B = seen(F[i]), dt = Math.max(17, B.t - A.t) / 1000, lim = 5.15 * 1.5 * dt; for (const [k, v] of Object.entries(B.w)) { const u = A.w[k]; if (!u) continue; if (v.z > u.z && B.g?.includes(u.z)) continue; const step = Math.max(Math.abs(v.l - u.l), Math.abs(v.r - u.r), Math.abs(v.d - u.d)); if (step > lim) bad.push(`${k} 一帧走了 ${(step * 100).toFixed(0)}%`); if (v.q && u.q && Math.abs(v.q[1] - u.q[1]) > 150 * lim + 2) bad.push(`${k} 的封面 ${u.q[1].toFixed(0)}→${v.q[1].toFixed(0)}px`); } const top = o => Object.entries(o.w).sort((x, y) => y[1].z - x[1].z)[0], x = top(A), y = top(B); if (x && y && x[0] !== y[0] && B.w[x[0]] && y[1].l + y[1].r < .02) bad.push(`${y[0]} 没长就盖到了最上面`); } return bad; };
    const quick = []; let taps = 0, still = 0; for (const seed of [3, 8, 15, 22]) jobs.push(async () => { const p = await start({ url: '/tracks/c', w: 1470, h: 801 }); let x = seed * 7919; const rnd = n => (x = (x * 48271) % 2147483647) % n; await sleep(200); const at2 = await p.run(`[...document.querySelectorAll('[data-testid^=next-]')].map(e=>{const r=e.getBoundingClientRect();return[r.left+r.width*.6,r.top+r.height/2]})`); await p.run(watching);
      for (let i = 0; i < 26; i++) { const [cx, cy] = at2[(i + (rnd(5) === 0)) % 2], from = await at(p); await tap(p, cx, cy); await sleep(70); if (await at(p) !== from) taps++; await sleep(60 + rnd(420)); } await calm(p); const F = await p.run('F'), navs = await p.run('navs'); for (const b of jumpy(F)) quick.push(b); for (const [t] of navs) { const f = F.filter(o => o.t > t - 40 && o.t < t + 400); let way = 0; for (let i = 1; i < f.length; i++) for (const [k, v] of Object.entries(f[i].w)) { const u = f[i - 1].w[k]; if (u) way += Math.abs(v.l - u.l) + Math.abs(v.r - u.r) + Math.abs(v.d - u.d); } if (way < .03) still++; } await p.close(); });
    // 他点出来的：点椅子、台灯时图会白一下。停在路上几格，图中间那一块的颜色要和走完以后一样
    jobs.push(async () => { const p = await start(); await plain(p); await tap(p, ...await mid(p, 'goods-chair')); const colors = []; for (const u of [.1, .2, .25, .3, .4, 1]) { await hold(p, u); const c = await p.run(`(()=>{const r=kineko.wins.get(kineko.now.key).page.querySelector('[data-part=photo]').getBoundingClientRect();return{x:r.left+r.width*.06,y:r.top+r.height*.06,width:r.width*.12,height:r.height*.12,scale:1}})()`); await sleep(60); const d = (await p.cdp('Page.captureScreenshot', { format: 'png', clip: c })).result.data; colors.push(await tool.run(`(async()=>{const i=new Image;i.src='data:image/png;base64,${d}';await i.decode();const c=new OffscreenCanvas(1,1),g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(i,0,0,1,1);return[...g.getImageData(0,0,1,1).data].slice(0,3)})()`)); } const off = Math.max(...colors.map(c => Math.max(...c.map((v, i) => Math.abs(v - colors.at(-1)[i]))))); gate(off < 14, `椅子的图，路上六格的颜色和走完以后最多差 ${off}（满分 255）`); await p.close(); });
    // 他点出来的：按下和松手之间，长大的窗口从鼠标底下经过，这一下不许丢
    jobs.push(async () => { const lost = []; let n = 0; for (const gap of [60, 110]) for (const [id, url, wait] of [['track-c', '/tracks/c', 30], ['track-d', '/tracks/d', 60], ['goods-chair', '/goods/chair', 50], ['post', '/posts/1', 60], ['post', '/posts/1', 100], ['rtl', '/rtl/1', 70]]) for (let t = 0; t < 4; t++) { const p = await start(), a = await mid(p, 'track-a', .3, .5), c = await mid(p, id, ...(spots[id] ?? [.3, .5])); await p.run(`{window.downs=[];let v=null;Object.defineProperty(kineko,'verdict',{configurable:true,get:()=>v,set(x){v=x;downs.push(x.t)}})}0`); await tap(p, ...a); await sleep(wait); await p.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: c[0], y: c[1] }); await p.cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: c[0], y: c[1], button: 'left', clickCount: 1 }); await sleep(gap); await p.cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: c[0], y: c[1], button: 'left', clickCount: 1 }); await calm(p); const real = await p.run('downs.at(-1)-downs[0]'), now = await at(p); await p.close(); if (real > 340 && t < 3) continue; n++; if (now !== url) lost.push(`${id} 等 ${real.toFixed(0)} 按 ${gap}，去了 ${now}`); break; } gate(!lost.length, `窗口正在长大时按下别的卡片，隔 60 到 110 毫秒才松手，${n} 种都算数${lost.length ? '，丢了的：' + lost.join('；') : ''}`); });      // 机器忙，第二下晚到了 0.33 秒以后就该归新页面，不算，重来
    const ids = ['track-a', 'track-b', 'track-c', 'track-d', 'goods-lamp', 'goods-chair', 'post', 'person', 'plain', 'rtl'], wild = []; let steps = 0;
    for (const seed of process.env.SEEDS?.split(',').map(Number) ?? [2, 5, 7, 12]) jobs.push(async () => { const p = await start(); await p.run('window.base=navigation.currentEntry.index'); let x = seed * 7919; const rnd = n => (x = (x * 48271) % 2147483647) % n; for (let i = 0; i < 60; i++) { const k = rnd(10); if (k < 6) { if (await press(p, rnd(4) ? ids[rnd(ids.length)] : 'next-' + 'abcd'[rnd(4)])) steps++; } else if (k < 9) { if (await p.run('navigation.currentEntry.index>base&&(history.back(),true)')) steps++; } else await p.run('navigation.canGoForward&&history.forward()'); await sleep(rnd(260)); } await calm(p); await sleep(200); if (!await clean(p)) { const [a, c] = [await doc(p), await direct(await at(p))].map(s => s.split('<')), i = a.findIndex((v, i) => v !== c[i]); wild.push(`第 ${seed} 轮停在 ${await at(p)}，画面差 ${seen.at(-1)} 块，${await p.run("JSON.stringify([kineko.now.shown,document.getAnimations().map(a=>a.constructor.name+' '+(a.transitionProperty??'')+' '+a.playState+' '+(a.effect.target.dataset.part??a.effect.target.className)),document.querySelectorAll('[inert]').length])")}${i < 0 ? '' : `，第一处不同：${a[i]} 应该是 ${c[i]}`}`); } await p.close(); });

    // 五、点击归谁。手机宽度下，第一张卡片右边 (324, 128) 这一点，打开以后正好落在新页面的"喜欢"按钮上
    const narrow = async lock => { const p = await start({ w: 390 }); if (lock) await p.run(`Object.defineProperty(kineko.win('/tracks/a'),'lock',{get:()=>'${lock}',set(){}});0`); return p; }, pair = async (p, a, c, gap, n = 1) => { const f = tap(p, ...a); await sleep(gap); await Promise.all([f, tap(p, ...c, n)]); }, lit = p => p.run(`!!kineko.wins.get(kineko.now.key).page.querySelector('.text-rose-500')`), q = [324, 128], press_ = [];
    const rule = (text, f) => jobs.push(async () => { const [ok, note] = [await f()].flat(); press_.push([ok, text + (ok ? '' : `（${note ?? ''}）`)]); });
    for (const gap of [120, 300]) rule(`连点两下隔 ${gap} 毫秒不点穿`, async () => { const p = await narrow(); await pair(p, q, [326, 130], gap, 2); await calm(p); const r = await at(p) === '/tracks/a' && !await lit(p); await p.close(); return r; });
    rule('隔 0.7 秒再点同一处算数', async () => { const p = await narrow(); await tap(p, ...q); await sleep(750); await tap(p, ...q); await sleep(120); const r = await lit(p); await p.close(); return r; });
    rule('写了不锁，连点的第二下算数', async () => { const p = await narrow('none'); await pair(p, q, q, 300, 2); await calm(p); const r = await lit(p); await p.close(); return r; });
    for (const [lock, want] of [['clear', false], ['shake', true]]) rule(lock === 'clear' ? '写了看清才算，没露清楚的点不动' : '没写锁，露出来就能点', async () => { const p = await narrow(lock); await tap(p, 100, 100); await hold(p, .62); await sleep(550); const r = await p.run(`(()=>{const e=kineko.wins.get('/tracks/a').page.querySelector('[data-testid="next-b"]').getBoundingClientRect();return[e.left+e.width*.4,e.top+6]})()`); await tap(p, ...r); await sleep(80); const now = await at(p); await p.close(); return [(now === '/tracks/b') === want, now]; });
    for (const [gap, want] of [[200, '/tracks/b'], [650, '/tracks/a']]) rule(gap < 350 ? '刚被盖住的同级还归它' : '盖住久了就归新页面', async () => { let now, real; for (let n = 0; n < 4; n++) { const p = await start(), a = await mid(p, 'track-a', .5, .2), c = await mid(p, 'track-b', .3, .5); await p.run(`window.downs=[];addEventListener('pointermove',e=>downs.push(e.timeStamp),true);0`); await pair(p, a, c, gap); await calm(p); now = await at(p); real = await p.run('downs.at(-1)-downs[0]'); await p.close(); if ((real < 340) === (gap < 350)) break; } return [now === want, `${now}，两下真的隔了 ${real.toFixed(0)} 毫秒`]; });      // 机器忙的时候第二下会晚到，晚过了那条线就不算数，重来
    rule('正在收的窗让开，归底下那张', async () => { const p = await start(); await tap(p, ...await mid(p, 'track-a', .5, .2)); await calm(p); await p.run('history.back()'); await sleep(110); await tap(p, ...await mid(p, 'post', .4, .2)); await calm(p); const now = await at(p); await p.close(); return [now === '/posts/1', now]; });
    rule('正在收的窗，点它还露着的地方就是又要它', async () => { const p = await start(); await tap(p, ...await mid(p, 'goods-lamp')); await calm(p); await p.run('history.back()'); await sleep(60); await tap(p, 60, 560); await calm(p); const now = await at(p); await p.close(); return [now === '/goods/lamp', now]; });      // 点在两排卡片中间的缝里，窗口快收完了才露出来。原来点 720，机器一忙，点击晚到 40 毫秒窗口就已经缩走了
    rule('按住回车只算一次', async () => { const p = await start(); await p.run(`document.querySelector('[data-testid=track-c] .k-hit').focus();window.navs=0;navigation.addEventListener('navigate',()=>navs++);0`); for (let i = 0; i < 10; i++) await p.cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r', autoRepeat: i > 0 }); await calm(p); const n = await p.run('navs'); await p.close(); return [n === 1, n]; });
    rule('换页途中圆盘照样能点', async () => { const p = await start(); await tap(p, ...await mid(p, 'track-a', .5, .2)); await sleep(90); await tap(p, ...await p.run(`(()=>{const r=document.querySelector('#disc').getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2]})()`)); await calm(p); const n = await p.run(`document.querySelector('#disc').textContent`); await p.close(); return [n === '1', n]; });

    await Promise.all(Array.from({ length: 7 }, async () => { while (jobs.length) await jobs.shift()(); }));
    const top = (l, k) => Math.max(...l.map(r => r[k])), show = r => `${r.id}@${r.w}：第一帧 ${r.first}，停稳前后 ${r.last}，和直接打开比 ${r.straight}，返回第一帧 ${r.leave}，收完 ${r.land}；常见做法的第一帧 ${r.usual}`; if (process.env.ALL) for (const r of one) console.log('  ' + show(r));
    for (const r of one.filter(r => r.first > 12 || r.last > 12 || r.straight || r.leave > 12 || r.land > 12)) console.log('  ' + show(r));
    console.log(`  包 ${(app.tgz.bytes / 1024).toFixed(1)}KB；六种卡片、三种宽度，${one.length} 组；下面的"块"是 4×4 个像素`);
    gate(top(one, 'first') <= 12 && top(one, 'land') <= 12, `点下去的第一帧、收完的那一格，和静止时最多差 ${Math.max(top(one, 'first'), top(one, 'land'))} 块`); gate(top(one, 'last') <= 12 && top(one, 'leave') <= 12 && !top(one, 'straight'), `停稳前后最多差 ${Math.max(top(one, 'last'), top(one, 'leave'))} 块，停稳以后和直接打开的完全一样`); gate(one.filter(r => r.usual > 40).length >= one.length / 2, `反例：常见做法的第一帧差 ${median(one.map(r => r.usual))} 块（中位），最多 ${top(one, 'usual')}`);
    gate(top(two, 'far') < 12 && top(two, 'apart') < 1.5, `中间每一格，看得见的东西最多出窗口 ${top(two, 'far').toFixed(1)}px，新旧两份最多错开 ${top(two, 'apart').toFixed(1)}px（量了 ${two.reduce((a, r) => a + r.n, 0)} 次）`);
    gate(!wild.length, `乱点四轮，一共 ${steps} 下，停稳以后网页结构和直接打开的一字不差，屏幕上画出来的最多差 ${Math.max(...seen)} 块${wild.length ? '：' + wild.join('，') : ''}`); gate(press_.every(r => r[0]), `点击归谁，${press_.length} 种都对${press_.every(r => r[0]) ? '' : '，坏的：' + press_.filter(r => !r[0]).map(r => r[1]).join('；')}`); gate(taps > 40 && !quick.length && !still, `打开的那页里两张来回快点，点中 ${taps} 下，每一下都看得见动，没有一帧抖${quick.length || still ? `。没动的 ${still} 下，抖的 ${quick.length} 帧：${Object.entries(quick.reduce((o, s) => ({ ...o, [s.replace(/\/tracks\/. /, '').replace(/[\d.]+/g, '…')]: (o[s.replace(/\/tracks\/. /, '').replace(/[\d.]+/g, '…')] ?? 0) + 1 }), {})).map(([k, n]) => `${k} ${n} 次`).join('、')}，比如 ${quick.slice(0, 4).join('；')}` : ''}`); gate(!errors.length, `没有报错${errors.length ? '：' + [...new Set(errors)].join('；') : ''}`);
    console.log(lines.join('\n')); app.clean();
  },

  // 同一个应用的开销：React 各渲染几次、主线程卡住还动不动、点一下多久、显存占多少。
  async 平常开销() {
    const { project } = await import('./装包.mjs'), [app, named] = await Promise.all([project(modules, { lib: '舞台.jsx' }), project(modules, { lib: '舞台.jsx', dev: true })]), count = read('数渲染.js'), gate = (ok, text) => { console.log(`  ${ok ? '过' : '坏'}  ${text}`); if (!ok) process.exitCode = 1; };
    const routes = a => ({ '/blank': '<!doctype html>', '*': a.serve }), b = await open(routes(app)), n = await open(routes(named));
    const start = async (o, { w = 1200, h = 800, dpr = 1, slow = 1, init } = {}) => { const p = await o.page('/blank', slow, true); await p.cdp('Page.enable'); if (init) await p.cdp('Page.addScriptToEvaluateOnNewDocument', { source: init }); await p.cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile: false }); await p.cdp('Page.navigate', { url: `http://127.0.0.1:${o.port}/` }); await sleep(900 * Math.sqrt(slow)); return p; };
    const calm = async p => { await sleep(60); for (let i = 0; i < 200 && await p.run('[...kineko.wins.values()].some(w=>w.moving)'); i++) await sleep(20); await sleep(60); }, press = (p, id) => p.run(`document.querySelector('[data-testid="${id}"] .k-hit').click()`), mid = (p, id) => p.run(`(()=>{const r=document.querySelector('[data-testid="${id}"]').getBoundingClientRect();return[r.left+r.width*.3,r.top+r.height/2]})()`);
    // 渲染次数
    const c = await start(n, { init: count }), by = async act => { await c.run('renders.reset()'); await act(); await calm(c); return c.run(`({all:renders.total,by:Object.fromEntries(Object.entries(renders.by).map(([k,v])=>[k,v.次数]))})`); }, first = await c.run('renders.total'), a = await by(() => press(c, 'track-a')), z = await by(() => c.run('history.back()')), again = await by(() => press(c, 'track-a')), idle = await by(() => sleep(1000)); await c.close();
    console.log(`  渲染次数：第一次出现 ${first}，头一回点开 ${a.all}，返回 ${z.all}，再点开 ${again.all}，停着一秒 ${idle.all}\n    返回时跑的是 ${Object.entries(z.by).map(([k, v]) => `${k || '图标'} ${v}`).join('、')}`);
    gate(!idle.all && [a, z, again].every(r => !r.by.Home && !r.by.TopBar && !r.by.Disc), '列表页、顶栏、圆盘，点开和返回都不重新渲染；停着时一次都不跑');
    // 主线程卡住
    const stuck = []; for (const id of ['track-a', 'goods-chair', 'post']) { const p = await start(b); stuck.push(await frames(b, p, `document.querySelector('[data-testid="${id}"] .k-hit').click()`, 60)); await p.close(); } gate(stuck.every(r => !r.failed && r.frames >= 18), `主线程卡住 400 毫秒，屏幕照样画了 ${stuck.map(r => r.frames).join('、')} 帧；${stuck.map(r => r.all).join('、')} 条动画，没交给显卡的 ${stuck.map(r => r.failed).join('、')} 条`);
    // 重画。鼠标先停上去等 0.4 秒，应用自己写的悬停变色不算在我们头上
    const r = await start(b), painted = async act => { const trace = [], f = d => { if (d.method === 'Tracing.dataCollected') trace.push(...d.params.value); }; b.events.add(f); await b.send('Tracing.start', { traceConfig: { includedCategories: ['devtools.timeline', 'blink.user_timing'] }, transferMode: 'ReportEvents' }); await r.run(`performance.mark('from');0`); await act(); await sleep(700); await r.run(`performance.mark('to');0`); const done = new Promise(r => { const g = d => { if (d.method === 'Tracing.tracingComplete') { b.events.delete(g); r(); } }; b.events.add(g); }); await b.send('Tracing.end'); await done; b.events.delete(f); const m = trace.find(e => e.name === 'from'), z = trace.find(e => e.name === 'to').ts, l = trace.filter(e => e.name === 'Paint' && e.pid === m.pid && e.tid === m.tid && e.ts > m.ts && e.ts < z).map(e => (e.ts - m.ts) / 1000); return [l.filter(v => v < 120).length, l.filter(v => v >= 120).length]; };
    const drawn = []; for (const id of ['track-a', 'goods-chair', 'person']) { const [x, y] = id === 'person' ? await r.run(`(()=>{const r=document.querySelector('[data-testid="person"]').getBoundingClientRect();return[r.left+r.width*.12,r.top+r.height*.9]})()`) : await mid(r, id); await r.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await sleep(400); drawn.push(await painted(() => tap(r, x, y))); await sleep(600); await r.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 3, y: 700 }); drawn.push(await painted(() => r.run('history.back()'))); await sleep(600); } await r.close(); gate(drawn.every(d => d[1] <= 2), `点开、返回各三次，开头搭台子重画 ${drawn.map(d => d[0]).join('、')} 次，动的途中重画 ${drawn.map(d => d[1]).join('、')} 次`);
    // 点一下多久
    const p = await start(b, { slow: 4 }), took = []; await p.run(`window.ev=[];new PerformanceObserver(l=>{for(const e of l.getEntries())if(e.name==='click')ev.push(e.duration)}).observe({type:'event',durationThreshold:16});0`); for (const id of ['track-a', 'track-b', 'track-a', 'goods-chair', 'post', 'goods-chair']) { await p.run('ev.length=0;0'); await tap(p, ...await mid(p, id)); await calm(p); took.push(await p.run('ev.at(-1)??16')); await p.run('history.back()'); await calm(p); } await p.close(); gate(median(took) <= 48, `CPU 放慢 4 倍，从点下到画出来：${took.join('、')} 毫秒（头一回要现搭那一页）`);
    // 显存，让浏览器自己报
    const m = await start(b, { w: 1440, h: 900, dpr: 2 }), dump = async () => { const ev = [], f = d => { if (d.method === 'Tracing.dataCollected') ev.push(...d.params.value); }; b.events.add(f); await b.send('Tracing.start', { traceConfig: { includedCategories: ['disabled-by-default-memory-infra'], memoryDumpConfig: { triggers: [] } }, transferMode: 'ReportEvents' }); await b.send('Tracing.requestMemoryDump', { levelOfDetail: 'detailed' }); const done = new Promise(r => { const g = d => { if (d.method === 'Tracing.tracingComplete') { b.events.delete(g); r(); } }; b.events.add(g); }); await b.send('Tracing.end'); await done; b.events.delete(f); let s = 0; for (const e of ev) for (const [k, v] of Object.entries(e.args?.dumps?.allocators ?? {})) if (/^gpu\/shared_images(\/[^/]+)?$/.test(k) && v.attrs?.size) s += parseInt(v.attrs.size.value, 16) / 1048576; return Math.round(s); };
    const rest = await dump(); await press(m, 'track-a'); await sleep(150); const oneWin = await dump(); await sleep(1300); await m.run('history.back()'); await sleep(1300); for (const id of ['track-a', 'goods-lamp', 'track-d', 'post', 'person']) { await press(m, id); await sleep(40); } await sleep(60); const five = await dump(); await m.close(); console.log(`  显存（1440×900 两倍屏）：停着 ${rest}MB，一扇窗在动 ${oneWin}MB，五扇一起动 ${five}MB`);
    app.clean(); named.clean();
  },

  // 我们自己的计数器准不准：同一串操作，和 bippy（react-scan 用的引擎）、React 官方开发版自带的渲染记录对着数。用和不用我们的库各数一遍，我们的两种写法都数、都判。
  // bippy 要自己装（npm i bippy@0.7.3），用环境变量 BIPPY 指到它的 node_modules。没装就只和官方比。
  async 核对计数器() {
    const { project } = await import('./装包.mjs'), libs = { 我们的: await project(modules, { app: '开销对照.jsx', lib: '舞台.jsx', dev: true }), 什么都不用: await project(modules, { app: '开销对照.jsx', lib: '不用库.jsx', dev: true }) }, who = {}, b = await open({ '/blank': '<!doctype html>' }), port = {}; for (const k in libs) port[k] = await serveAt(libs[k].serve);
    who.我的 = read('数渲染.js') + ';window.counted={reset(){renders.reset()},get total(){return renders.total},get wasted(){return renders.wasted},get by(){return Object.fromEntries(Object.entries(renders.by).map(([k,v])=>[k||"图标",[v.次数,v.白跑]]))}}';
    // 官方：开发版每渲染一个组件，就往性能面板的 Components 轨道写一条。耗时量不出来（0 毫秒）的它不写，所以只会偏少
    who.官方 = `(()=>{const r=window.counted={total:0,reset(){r.total=0}},T=console.timeStamp,P=performance.measure,ours=(t,c)=>t==='Components ⚛'&&/^(primary|tertiary|error)/.test(c);console.timeStamp=function(n,s,e,track,g,color){if(ours(track,color))r.total++;return T.apply(this,arguments)};performance.measure=function(n,o){const d=o?.detail?.devtools;if(d&&ours(d.track,d.color))r.total++;return P.apply(this,arguments)}})()`;
    // bippy 0.7.3 有一处漏数：头一次搭 Suspense 时，里面它只走第一个孩子，排在后面的整棵都跳过（它源码里写死的）。照同一条规矩把跳过的另外数出来，记在 missed 里
    if (process.env.BIPPY) { const file = path.join(os.tmpdir(), `kineko-bippy-${process.pid}.js`); fs.writeFileSync(file, `import{instrument,traverseRenderedFibers,isCompositeFiber}from'bippy';const r=window.counted={total:0,missed:0,reset(){r.total=r.missed=0}},skipped=f=>{if(isCompositeFiber(f))r.missed++;for(let c=f.child;c;c=c.sibling)skipped(c)};instrument({onCommitFiberRoot(_,root){traverseRenderedFibers(root,(f,phase)=>{if(isCompositeFiber(f))r.total++;if(phase==='mount'&&f.tag===13&&!f.memoizedState)for(let s=f.child?.child?.sibling;s;s=s.sibling)skipped(s)})}})`); who.bippy = `(()=>{${(await bundle(file, { also: process.env.BIPPY })).replace(/^export .*$/gm, '')}})()`; fs.rmSync(file); }
    const ways = ['我们的', '我们的，整张卡片用 Hook'], plain = '什么都不用';
    console.log(`  过线标准，跑之前就写死的：\n    一、${process.env.BIPPY ? '我的计数器和 bippy 每一格都相同（算上它漏数的：Suspense 里排在第一个后面的，它头一回不数），' : ''}官方的都不比我的多\n    二、没有一次白跑：每一步都算，两种写法（零件自己跟，整张用 useOpen）都要过\n    三、每一步渲染的组件都不比"${plain}"多：第一次出现也算，两种写法都要过`);
    // 同一个 Chrome 里几个窗口一起走。数的是次数，不是时间，互相不碍事。每一步都等停稳了再读数
    const out = {}; for (const [k, lib, qs] of [[ways[0], '我们的', ''], [ways[1], '我们的', '&hook'], [plain, plain, '']]) await Promise.all(Object.entries(who).map(async ([w, init]) => {
      const p = await b.page('/blank', 1, true); await p.cdp('Page.enable'); await p.cdp('Page.addScriptToEvaluateOnNewDocument', { source: init }); await p.cdp('Page.navigate', { url: `http://127.0.0.1:${port[lib]}/?n=24${qs}` }); await settled(p, 'counted.total', 1200);
      const get = () => p.run('({total:counted.total,wasted:counted.wasted,by:counted.by,missed:counted.missed,停在:location.pathname})'), step = async js => { await p.run('counted.reset()'); if (js) await p.run(js); await settled(p, 'counted.total', js ? 700 : 1000); return get(); }, open_ = `document.querySelector('[data-testid=t4] .k-hit').click()`, r = { 第一次出现: await get() };
      r.列表更新 = await step('tick();0'); r.头一回点开 = await step(open_); r.返回 = await step('history.back()'); r.再点开 = await step(open_); r.停着一秒 = await step(''); (out[k] ??= {})[w] = r; await p.close(); })); for (const l of Object.values(libs)) l.clean();
    for (const [k, v] of Object.entries(out)) for (const [w, r] of Object.entries(v)) for (const [s, to] of [['头一回点开', '/tracks/4'], ['返回', '/'], ['再点开', '/tracks/4']]) if (r[s].停在 !== to) throw new Error(`${k}，${w}：${s}以后停在 ${r[s].停在}，没走到 ${to}，这趟不能要`);
    let same = true; for (const [k, v] of Object.entries(out)) { console.log(`  ${k}`); for (const s of Object.keys(v.我的)) { const [a, b, c] = [v.我的[s].total, v.bippy?.[s], v.官方[s].total]; same &&= (!b || a === b.total + b.missed) && c <= a; console.log(`    ${s}：我的 ${a}，bippy ${b ? `${b.total}${b.missed ? `（另漏 ${b.missed}）` : ''}` : '没装'}，官方 ${c}${v.我的[s].wasted ? `；白跑 ${v.我的[s].wasted}（${Object.entries(v.我的[s].by).filter(([, q]) => q[1]).map(([n, q]) => `${n} ${q[1]}`).join('、')}）` : ''}`); } }
    judge(same, process.env.BIPPY ? '一、我的计数器和 bippy 每一格都相同，官方的都不比我多' : '一、官方的都不比我的多（没装 bippy，没对）'); const z = out[plain].我的, steps = Object.keys(z), odd = (k, ok, f) => steps.filter(s => !ok(out[k].我的[s], s)).map(s => `${s} ${f(out[k].我的[s], s)}`);
    for (const k of ways) { const l = odd(k, r => !r.wasted, r => `白跑 ${r.wasted}`); judge(!l.length, `二、${k}：没有一次白跑`, l); } for (const k of ways) { const l = odd(k, (r, s) => r.total <= z[s].total, (r, s) => `${r.total} 对 ${z[s].total}`); judge(!l.length, `三、${k}：每一步都不比什么都不用多`, l); }
    save('核对计数器', out);
  },

  // 同一个应用一行不改，只换底下的库，六种做法轮流跑，一次只有一个在动，也只放慢正在量的那一个：放慢了的页面停着也要占掉大半个核。
  // N 几张卡片，SLOW 放慢几倍，REPS 每样几次（点开、返回的头一回不算，所以至少 2；列表更新便宜，线又只有 1 毫秒，次数翻倍）。PART=打开 只量打开网站，PART=来回 只量列表更新、点开、返回和内存，不写就两段都跑。
  // 不放慢时，同一件事的读数能差出三倍，因为处理器刚睡醒，时快时慢，所以次数要多。WARM=1 是每次先空转 0.1 秒把处理器叫醒：读数收得拢，但比真人点的时候快，只拿来旁证，不判。
  async 对照() {
    const n = +(process.env.N ?? 24), slow = +(process.env.SLOW ?? 1), reps = Math.max(2, +(process.env.REPS ?? 6)), part = process.env.PART, warm = !!process.env.WARM, { project } = await import('./装包.mjs'), [ours, plain] = await Promise.all([project(modules, { app: '开销对照.jsx', lib: '舞台.jsx' }), project(modules, { app: '开销对照.jsx', lib: '不用库.jsx' })]);
    const kinds = { 什么都不用: [plain, ''], '什么都不用，卡片包一层 memo': [plain, '&memo'], '留着列表、没有动画': [plain, '&keep'], 浏览器自带的转场: [plain, '&vt'], '我们的，整张卡片用 Hook': [ours, '&hook'], 我们的: [ours, ''] }, names = Object.keys(kinds), mine = names.filter(k => k.startsWith('我们的'));
    const B = '什么都不用，卡片包一层 memo', C = '留着列表、没有动画', only = slow > 1 ? `放慢了 ${slow} 倍` : warm ? '先叫醒了处理器' : '';
    console.log(`  ${n} 张卡片，放慢 ${slow} 倍，每样 ${reps} 次\n  过线标准，跑之前就写死的。我们的两种写法都要过：\n    一、列表更新一次，不超过"${B}" 1 毫秒\n    二、点开和返回，主线程比"${C}"多出的不超过 16 毫秒（提议，等他定）\n    三、打开网站时没有先露一下空卡片：内容出齐不晚于第一眼（原来就有，去掉了放宽的 34 毫秒）\n    四、停着一秒，主线程忙不到 5 毫秒（原来就有）${only ? `\n    这一趟${only}，只报数，不判` : ''}`);
    const b = await open({ '/blank': '<!doctype html>' }), run = {}, data = {}, wait = 700 + n * 4, order = i => names.map((_, j) => names[(i + j) % names.length]), view = { width: 1200, height: 800, deviceScaleFactor: 1, mobile: false };
    const pace = (p, rate) => (slow > 1 ? p.cdp('Emulation.setCPUThrottlingRate', { rate }) : null), get = async p => Object.fromEntries((await p.cdp('Performance.getMetrics')).result.metrics.map(m => [m.name, m.value])), parts = { 脚本: 'ScriptDuration', 排版: 'LayoutDuration', 样式: 'RecalcStyleDuration', 总共: 'TaskDuration', 真用掉的处理器: 'ThreadTime' }, cut = (a, z) => Object.fromEntries(Object.entries(parts).map(([k, m]) => [k, +((z[m] < a[m] ? z[m] : z[m] - a[m]) * 1000).toFixed(2)]));
    const fresh = async source => { const p = await b.page('/blank', 1, true); for (const m of ['Performance', 'Page', 'HeapProfiler']) await p.cdp(`${m}.enable`); await p.cdp('Emulation.setDeviceMetricsOverride', view); await p.cdp('Page.addScriptToEvaluateOnNewDocument', { source }); return p; };
    // 每种做法自己一个端口：同一个网址开得多了，浏览器会存下编译好的脚本，四种对照共用一个端口就占了便宜
    for (const k of names) { const [a, qs] = kinds[k]; run[k] = { url: `http://127.0.0.1:${await serveAt(a.serve)}/?n=${n}${qs}` }; data[k] = { 打开网站: [], 列表更新: [], 点开: [], 返回: [], 停着: [], 内存: [] }; }

    // 打开网站：每次都用新的标签页。第一眼和内容出齐分开记，中间差着的就是空卡片
    if (part !== '来回') for (let i = 0; i < reps; i++) for (const k of order(i)) {
      const q = await fresh(`window.full=0;(function f(){if(!full&&document.querySelectorAll('[data-k-door] [data-part=title]').length>=${n})full=performance.now();if(!full)requestAnimationFrame(f)})()`); await pace(q, slow); const a = await get(q); await q.cdp('Page.navigate', { url: run[k].url }); await sleep(wait);
      data[k].打开网站.push({ ...cut(a, await get(q)), 第一眼: await q.run(`Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime)`), 出齐: await q.run('Math.round(full)') }); await q.close();
    }

    if (part !== '打开') {
      const watch = `window.ev=[];window.long=[];new PerformanceObserver(l=>{for(const e of l.getEntries())if(e.name==='click')ev.push(e.duration)}).observe({type:'event',durationThreshold:16});new PerformanceObserver(l=>{for(const e of l.getEntries())long.push(Math.round(e.duration))}).observe({type:'longtask'})`;
      for (const k of names) { const p = run[k].p = await fresh(watch); await p.cdp('Page.navigate', { url: run[k].url }); await settled(p, 'document.querySelectorAll("[data-k-door]").length', wait); }
      // 量一段主线程的活。读完数再问停稳没有，没停稳说明等短了，漏掉了最后那次渲染，这个数不能要
      const span = async (p, act, ms) => {
        await p.run(`ev.length=long.length=0;${warm ? '{const t=performance.now();while(performance.now()-t<100);}' : ''}0`); await pace(p, slow); const a = await get(p); await act(); await sleep(ms); const r = { ...cut(a, await get(p)), 到画出来: await p.run('ev.at(-1)??null'), 最长一段: await p.run('Math.max(0,...long)') }; await pace(p, 1);
        if (await p.run(`document.getAnimations().filter(a=>a.playState==='running').length+(globalThis.kineko?[...kineko.wins.values()].filter(w=>w.moving).length:0)`)) throw new Error('还没停稳就读数了'); return r;
      };
      const heap = async (k, 什么时候) => { const { p } = run[k]; for (let i = 0; i < 2; i++) await p.cdp('HeapProfiler.collectGarbage'); const m = await get(p); data[k].内存.push({ 什么时候, MB: +(m.JSHeapUsedSize / 1048576).toFixed(2), 节点: m.Nodes, 监听: m.JSEventListeners, 露着和收着的元素: await p.run(`document.querySelectorAll('*').length`) }); };
      const at = (p, css, f) => p.run(`(()=>{const r=[...document.querySelectorAll('${css}')].find(e=>e.checkVisibility()&&!e.closest('[inert]')).getBoundingClientRect();return[r.left+r.width*${f},r.top+r.height/2]})()`), long = 1200 + (slow > 1 ? n * 2 : 0);
      for (const k of names) await heap(k, '刚打开'); for (let i = 0; i < reps * 2 + 2; i++) for (const k of order(i)) data[k].列表更新.push(await span(run[k].p, () => run[k].p.run('tick();0'), 220 + n));
      const went = async (k, to) => { const now = await run[k].p.run('location.pathname'); if (now !== to) throw new Error(`${k}：该走到 ${to}，却停在 ${now}，这趟不能要`); };      // 没点中的话，读数会接近 0，反而好看
      for (let i = 0; i < reps; i++) for (const k of order(i)) { const { p } = run[k]; data[k].点开.push(await span(p, async () => tap(p, ...await at(p, '[data-testid=t4]', .4)), long)); await went(k, '/tracks/4'); data[k].返回.push(await span(p, async () => tap(p, ...await at(p, '#back', .5)), long)); await went(k, '/'); }
      for (const k of names) { await heap(k, '来回几趟以后'); data[k].停着.push(await span(run[k].p, async () => {}, 1000)); }
    }
    ours.clean(); plain.clean();

    // 从点下到画出来，不到 16 毫秒的浏览器不报，记成 8；长任务也是超过 50 毫秒才报
    const v = (l, f, skip) => l.slice(skip).map(r => r[f] ?? 8), word = (f, x) => (f === '到画出来' && x < 16 ? '不到 16' : f === '最长一段' && !x ? '不到 50' : x), show = (l, f, skip = 0) => { const q = v(l, f, skip), [a, b, c] = [median(q), Math.min(...q), Math.max(...q)].map(x => word(f, x)); return b === c ? `${a}` : `${a}（${b}–${c}）`; };
    console.log('  中位数（最小–最大），毫秒。头一回点开、返回，和前两次更新不算');
    for (const k of names) { const d = data[k]; console.log(`  ${k}${d.打开网站.length ? `\n    打开网站：主线程忙 ${show(d.打开网站, '总共')}，第一眼 ${show(d.打开网站, '第一眼')}，内容出齐 ${show(d.打开网站, '出齐')}` : ''}${d.点开.length ? `\n    列表更新一次：主线程忙 ${show(d.列表更新, '总共', 2)}\n    点开：主线程忙 ${show(d.点开, '总共', 1)}，点下到画出来 ${show(d.点开, '到画出来', 1)}，最长一段 ${show(d.点开, '最长一段', 1)}；头一回 ${d.点开[0].总共}\n    返回：主线程忙 ${show(d.返回, '总共', 1)}，点下到画出来 ${show(d.返回, '到画出来', 1)}，最长一段 ${show(d.返回, '最长一段', 1)}\n    停着一秒：${d.停着[0].总共}\n    ${d.内存.map(m => `${m.什么时候}：JS 内存 ${m.MB} MB，监听 ${m.监听} 个，DOM 节点 ${m.节点} 个`).join('；')}` : ''}`); }
    // 多出多少：中位数相减。同一轮里一前一后量的两组也逐轮相减，数一数几轮超线，看这个结论稳不稳
    const more = (k, base, s, skip, line) => { const x = v(data[k][s], '总共', skip), y = v(data[base][s], '总共', skip); return { 多: +(median(x) - median(y)).toFixed(1), 说: `多 ${(median(x) - median(y)).toFixed(1)} 毫秒${only ? '' : `（${x.length} 轮里 ${x.filter((u, i) => u - y[i] > line).length} 轮超线）`}` }; };
    if (part !== '打开') for (const k of mine) { const u = more(k, B, '列表更新', 2, 1), a = more(k, C, '点开', 1, 16), z = more(k, C, '返回', 1, 16), say = [`一、${k}：列表更新一次，比包了 memo 的${u.说}`, `二、${k}：比留着列表、没有动画的，点开${a.说}，返回${z.说}（提议，等他定）`]; if (only) say.forEach(t => console.log(`  报数  ${t}`)); else { judge(u.多 <= 1, say[0]); judge(a.多 <= 16 && z.多 <= 16, say[1]); } }
    if (!only) for (const k of mine) { if (part !== '来回') { const late = data[k].打开网站.filter(r => !r.出齐 || r.出齐 > r.第一眼); judge(!late.length, `三、${k}：打开网站时没有先露一下空卡片`, late.map(r => `第一眼 ${r.第一眼}，出齐 ${r.出齐 || '一直没有'}`)); } if (part !== '打开') judge(data[k].停着[0].总共 < 5, `四、${k}：停着一秒，主线程忙 ${data[k].停着[0].总共} 毫秒`); }
    save(`对照${part ? `-${part}` : ''}-${n}张-慢${slow}倍${warm ? '-先叫醒' : ''}`, { n, slow, reps, warm, data });
  },

  // 关键帧动画到底有没有交给显卡、掉不掉帧，按下去以后人看到的第一眼在哪。从按下那一刻看起，点开、返回、开到一半反悔三个方向都看。
  // 分两段。PART=帧：听浏览器自己给每一帧下的判词，反例是同样的动画改成脚本每帧去改，很多动画库是这么做的。PART=第一眼：把屏幕录下来一张张看，反例是修之前的旧舞台.jsx，它的起点时间是画出来之前就写死的。不写就两段都跑。
  // SLOW 放慢几倍，REPS 每种情形几次，N 几张卡片（不写的话，帧 24，第一眼 200：卡片越多，画第一张越费时间，越容易露馅），VT=1 把浏览器自带的转场也量上作参考，KEEP=目录 把录下来的画面留下。
  async 关键帧() {
    const slow = +(process.env.SLOW ?? 1), reps = +(process.env.REPS ?? 1), part = process.env.PART, ways = ['点开', '返回', '反悔'], { project } = await import('./装包.mjs'), build = lib => project(modules, { app: '开销对照.jsx', lib });
    const ours = await build('舞台.jsx'), b = await open({ '/blank': '<!doctype html>', '*': ours.serve }), made = [ours], other = async lib => { const a = await build(lib); made.push(a); return serveAt(a.serve); };
    // 主线程怎么卡。反悔时没有新页面搭出来，所以没有"忙"；"拖"那一种改成掉头那一刻忙
    const calm = { 名: '平时' }, jam = { 名: '按下 100 毫秒后卡 400 毫秒', next: '卡' }, busy = { 名: '新页面一搭出来就忙 300 毫秒', ms: 300 }, late = { 名: '画出来之前那一刻忙 300 毫秒', ms: 300, late: true };
    // 页面里先装好记号：按下、换页办完，各记一笔。要卡住主线程的，也从按下那一刻算
    const marks = `{const spin=ms=>{const t=performance.now();while(performance.now()-t<ms);};window.armed=false;window.next='';window.press=t=>{const n=next;armed=false;next='';performance.mark('press',{startTime:t});window.pressed=performance.timeOrigin+t;
      navigation.addEventListener('navigatesuccess',()=>{performance.mark('turned');if(n==='掉头就忙')requestAnimationFrame(()=>spin(300))},{once:true});if(n==='卡')setTimeout(()=>spin(400),Math.max(0,100-(performance.now()-t)))};addEventListener('click',e=>{if(e.isTrusted&&armed)press(e.timeStamp)},true)}`;
    const back = p => p.run(`(()=>{const r=[...document.querySelectorAll('#back')].find(e=>e.checkVisibility()).getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2]})()`), go = {
      点开: p => tap(p, ...p.card), 返回: async p => tap(p, ...await back(p)),
      // 动了 120 毫秒、开到一半，按浏览器的后退
      反悔: async p => { await p.run('armed=false;0'); await tap(p, ...p.card); await p.run(`new Promise(r=>{const f=()=>{if(document.getAnimations().some(a=>a.currentTime>=120)){press(performance.now());history.back();r(0)}else setTimeout(f,4)};f()})`); },
    };
    const start = async (port, qs, width, height) => {
      const p = await b.page('/blank', 1, true); await p.cdp('Page.enable'); await p.cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }); await p.cdp('Page.addScriptToEvaluateOnNewDocument', { source: marks });
      await p.cdp('Page.navigate', { url: `http://127.0.0.1:${port}/?busy=0${qs}` }); await settled(p, `document.querySelectorAll('[data-k-door]').length`, 800); [p.card, p.bottom] = await p.run(`(()=>{const r=document.querySelector('[data-testid=t4]').getBoundingClientRect();return[[r.left+r.width*.4,r.top+r.height/2],r.bottom]})()`);
      for (const d of ['点开', '返回']) { await go[d](p); await settled(p, '0', 800); } return p;      // 先走一个来回：头一回要现搭详情页，不算
    };
    // 走一趟。只在这一趟里放慢
    const once = async (p, d, c, wait) => { const turn = d === '反悔'; await p.run(`next='${turn && c.late ? '掉头就忙' : c.next ?? ''}';armed=true;Object.assign(busy,{ms:${turn ? 0 : c.ms ?? 0},late:${!!c.late}});0`); if (slow > 1) await p.cdp('Emulation.setCPUThrottlingRate', { rate: slow }); await go[d](p); await sleep(wait + (c.ms ?? 0) + (slow > 1 ? 250 : 0)); if (slow > 1) await p.cdp('Emulation.setCPUThrottlingRate', { rate: 1 }); };
    const all = l => l.join('/'), pct = v => `${(v * 100).toFixed(1)}%`, called = (d, c) => `${d}，${d === '反悔' && c === late ? '掉头那一刻忙 300 毫秒' : c.名}`;

    if (part !== '第一眼') {
      // 停着起步的，库要等浏览器说第一张画面出来了才开始记时；脚本接过去以后没人告诉它，得替它记上，不然掉头时它以为窗口还在原地
      const n = +(process.env.N ?? 24), byHand = `(()=>{const mine=new WeakMap();(function f(){const t=performance.now();for(const w of kineko.wins.values()){for(const a of w.anims){if(!mine.has(a)){mine.set(a,a.startTime??t);if(a.startTime===null)w.p.t0=t;a.pause()}a.currentTime=Math.min(t-mine.get(a),a.effect.getComputedTiming().endTime)}const a=w.anims[0];if(a&&t-mine.get(a)>a.effect.getComputedTiming().endTime)kineko.settle(w)}requestAnimationFrame(f)})()})()`;
      const kinds = { 我们的: [b.port, '', [calm, jam, busy, late]], '反例：脚本每帧去改': [b.port, '', [calm, jam], byHand] }; if (process.env.VT) kinds.浏览器自带的转场 = [await other('不用库.jsx'), '&vt', [calm, jam], '', 480];      // 它只放半秒，放完了自然没有画面
      console.log(`  ${n} 张卡片，放慢 ${slow} 倍，每种 ${reps} 次。从动画开始走的那一帧数起，那一帧没到也算，看 600 毫秒（那时窗口已经走了 99.8%）；反悔时本来就在动，从按下数起，主线程的活从掉头那一张算起\n  过线标准，跑之前就写死的：\n    一、浏览器没判丢一帧，该画的最多少一张，两张画面之间不超过 34 毫秒\n    二、没有一张缺内容\n    三、动画全交给了显卡\n    四、不卡的时候，主线程这 600 毫秒里忙不到 ${30 * slow} 毫秒（5%，放慢几倍就乘几）\n    五、反例拿第一条去量，主线程一卡，三个方向都过不去；不卡的时候，同一个方向上主线程也比我们忙三倍以上`);
      const read = (d, trace, len = 600) => {
        if (!['press', 'turned'].every(k => trace.some(e => e.name === k))) throw new Error(`${d}：没按下去，或者没换成页，这趟不能要`);
        const z = trace.find(e => e.name === 'press'), t = e => (e.ts - z.ts) / 1000, turned = t(trace.find(e => e.name === 'turned')), f = verdicts(trace), seen = r => r.判.startsWith('到了'), soonest = ok => f.filter(r => seen(r) && ok(r)).sort((x, y) => x.到 - y.到)[0], fresh = soonest(r => r.交货 > turned);      // 同一帧的两份谁先到屏幕算谁
        const first = soonest(r => r.到 > 0 && (d === '反悔' || r.显卡在动)) ?? fresh, begun = d === '反悔' ? fresh.到 : first.到;
        // 从动画开始走的那一帧数起，不管它到没到屏幕。从"第一张到了的"数起的话，一起步就丢的那一帧正好漏掉。反悔时本来就在动，隔多久要连按下之前的最后一张一起算
        const from = (f.filter(r => r.显卡在动 && r.到 > 0).sort((x, y) => x.从 - y.从)[0] ?? first).从, end = from + len, l = f.filter(r => r.从 >= from && r.从 < end - 8), count = ok => new Set(l.filter(ok).map(r => r.号)).size, before = d === '反悔' ? f.filter(r => seen(r) && r.从 < from).map(r => r.到).slice(-1) : [], on = [...new Set([...before, ...l.filter(seen).map(r => r.到)])].sort((x, y) => x - y), ids = new Set(), bad = new Set();
        for (const e of trace) if (e.name === 'Animation' && e.pid === z.pid) { const id = JSON.stringify(e.id2 ?? e.id); ids.add(id); if (e.args?.data?.compositeFailed) bad.add(id); }
        return { 按下到第一张: first.到, ...(d === '反悔' && { 按下到掉头那一张: fresh?.到 }), 该画: Math.round(len * .06), 到了: count(seen), 丢了: count(r => r.判 === '丢了'), 缺内容: count(r => r.缺内容), 最久隔: +Math.max(end - on.at(-1), ...on.slice(1).map((v, i) => v - on[i])).toFixed(1), 主线程忙: +trace.filter(e => e.pid === z.pid && e.tid === z.tid && e.ph === 'X' && /RunTask$/.test(e.name) && t(e) > begun && t(e) < begun + len).reduce((s, e) => s + e.dur / 1000, 0).toFixed(1), 动画: ids.size, 没交给显卡: bad.size,
          判词: f.filter(r => r.到 > -40 && r.从 < end + 50).map(r => `${r.从}→${r.到} ${r.判} #${r.号}${r.显卡在动 ? ' 显卡在动' : ''}${r.缺内容 ? ' 缺内容' : ''}${r.交货 !== undefined ? ` 主线程 ${r.交货} 交货` : ''}`) };
      };
      const out = {}, list = [];
      for (const [k, [port, qs, how, extra, len]] of Object.entries(kinds)) {
        const p = await start(port, `&n=${n}${qs}`, 1200, 800); if (extra) await p.run(extra);
        for (let i = 0; i < reps; i++) for (const c of how) for (const d of ways) { if (d === '反悔' && c === busy) continue; const r = read(d, await traced(b, ['devtools.timeline', 'blink.user_timing', 'benchmark', 'toplevel', 'blink.animations'], () => once(p, d, c, 850)), len); await settled(p, '0', 100); ((out[k] ??= {})[called(d, c)] ??= []).push(r); list.push({ k, d, c, r, 名: called(d, c) }); }
        await p.close();
        for (const [s, l] of Object.entries(out[k])) { const g = f => all(l.map(r => r[f])); console.log(`  ${k}，${s}：按下 ${g('按下到第一张')} 毫秒到第一张${s.startsWith('反悔') ? `、${g('按下到掉头那一张')} 毫秒掉头` : ''}；该画 ${l[0].该画} 张，到了 ${g('到了')}、丢了 ${g('丢了')}、缺内容 ${g('缺内容')}，两张之间最久 ${g('最久隔')} 毫秒；主线程忙 ${g('主线程忙')}；${g('动画')} 条动画，没交给显卡 ${g('没交给显卡')}`); }
      }
      const mine = list.filter(x => x.k === '我们的'), hand = list.filter(x => x.k.startsWith('反例')), smooth = r => !r.丢了 && r.到了 >= r.该画 - 1 && r.最久隔 <= 34, say = (l, f) => l.map(x => `${x.名}：${f(x.r)}`), fail = (l, ok, f) => say(l.filter(x => !ok(x.r)), f);
      judge(mine.every(x => smooth(x.r)), '一、一帧不丢，两张之间不超过 34 毫秒', fail(mine, smooth, r => `到了 ${r.到了}、丢了 ${r.丢了}、最久隔 ${r.最久隔}`)); judge(mine.every(x => !x.r.缺内容), '二、没有一张缺内容', fail(mine, r => !r.缺内容, r => `${r.缺内容} 张`)); judge(mine.every(x => !x.r.没交给显卡), '三、动画全交给了显卡', fail(mine, r => !r.没交给显卡, r => `${r.没交给显卡} 条没交`));
      const easy = mine.filter(x => x.c === calm), light = r => r.主线程忙 <= 30 * slow; judge(easy.every(x => light(x.r)), `四、不卡的时候，主线程忙不到 ${30 * slow} 毫秒`, fail(easy, light, r => `忙 ${r.主线程忙}`));
      const worst = d => Math.max(...easy.filter(x => x.d === d).map(x => x.r.主线程忙)), caught = x => (x.c === jam ? !smooth(x.r) : x.r.主线程忙 > worst(x.d) * 3); judge(hand.every(caught), '五、反例抓住了：主线程一卡，三个方向都停；不卡的时候也忙三倍以上', hand.filter(x => !caught(x)).map(x => `${x.名}：丢 ${x.r.丢了}、最久隔 ${x.r.最久隔}、主线程忙 ${x.r.主线程忙}（我们最多 ${worst(x.d)}）`));
      save(`关键帧-帧-${n}张-慢${slow}倍`, { n, slow, reps, 结果: out }, ['开销对照.jsx', '舞台.jsx', ...(process.env.VT ? ['不用库.jsx'] : []), '装包.mjs']);
    }

    if (part !== '帧') {
      const n = +(process.env.N ?? 200), H = 600, one = 1 - (1 + 14 / 60) * Math.exp(-14 / 60), top = 14 / Math.E / 60, tool = await b.page('/blank', 1, true), keep = process.env.KEEP; let pixel = 0; if (keep) fs.mkdirSync(keep, { recursive: true });
      const kinds = { 我们的: [b.port, ways], '反例：旧舞台.jsx': [await other('旧舞台.jsx'), ['点开', '返回']] };
      console.log(`  ${n} 张卡片，放慢 ${slow} 倍，每种 ${reps} 次。录下屏幕，看按下以后窗口的底边走到哪\n  过线标准，跑之前就写死的：\n    一、点开、返回：窗口头一次动，只走了一帧该走的 ${pct(one)}，放一个像素的误差\n    二、三个方向都没有哪一张突然跳出去一截：一帧走的路不超过弹簧最快时的 ${pct(top)}，放 2% 的误差\n    三、反例拿第一条去量，画出来之前忙 300 毫秒时，点开、返回都过不去。别的情形它只多走一点点，有时分不出来，只报数`);
      // 应用开着 ?probe，窗口是洋红的。每张画面里洋红色最靠下的一行，和上一张比有几个像素变了
      const scan = l => tool.run(`(async()=>{const o=[];let was;for(const d of ${JSON.stringify(l.map(s => s.png))}){const i=new Image;i.src='data:image/png;base64,'+d;await i.decode();const c=new OffscreenCanvas(i.width,i.height).getContext('2d',{willReadFrequently:true});c.drawImage(i,0,0);const q=c.getImageData(0,0,i.width,i.height).data;let low=0,n=0;for(let k=0;k<q.length;k+=4){if(q[k]>230&&q[k+1]<25&&q[k+2]>230)low=(k/4/i.width|0)+1;if(was&&Math.abs(q[k]-was[k])+Math.abs(q[k+1]-was[k+1])+Math.abs(q[k+2]-was[k+2])>6)n++}was=q;o.push([low,n])}return o})()`);
      const read = (d, l) => {
        const from = l.filter(s => s.毫秒 <= 0).at(-1) ?? l[0], after = l.filter(s => s.毫秒 > 0), moved = after.find(s => s.走到 !== from.走到); if (!moved) throw new Error(`${d}：录了 ${l.length} 张，窗口一直没动`);
        const pair = after.map((s, i) => [after[i - 1] ?? from, s]).slice(d === '反悔' ? 0 : 1), step = ([x, y]) => Math.abs(y.走到 - x.走到), over = q => step(q) - top * Math.max(1, Math.round((q[1].毫秒 - q[0].毫秒) * .06)), big = pair.reduce((x, y) => (over(y) > over(x) ? y : x));
        return { 第一张变了: after.find(s => s.变了)?.毫秒, 头一次动: moved?.毫秒, 头一次动走了: +Math.abs(moved.走到 - from.走到).toFixed(4), 最猛一步: +step(big).toFixed(4), 最猛一步隔了: +(big[1].毫秒 - big[0].毫秒).toFixed(1), 最猛一步多走了: +Math.max(0, over(big)).toFixed(4), ...(d === '反悔' && { 按下时走到: from.走到, 最远走到: Math.max(...after.map(s => s.走到)), 往回走从: pair.find(([x, y]) => y.走到 < x.走到)?.[1].毫秒 }), 画面: l.filter(s => s.毫秒 > -40).map(s => `${s.毫秒} 走到 ${pct(s.走到)}，变了 ${s.变了} 个像素`) };
      };
      const out = {}, list = [];
      for (const [k, [port, dirs]] of Object.entries(kinds)) {
        const p = await start(port, `&n=${n}&probe`, 800, H), low = Math.round(p.bottom) - 1; pixel = 1 / (H - low);
        for (let i = 0; i < reps; i++) for (const c of [calm, busy, late]) for (const d of dirs) {
          if (d === '反悔' && c === busy) continue; const shots = await filmed(b, p, () => once(p, d, c, 900)), t0 = await p.run('pressed'), seen = await scan(shots); if (seen.some(s => !s[0])) throw new Error('有画面里找不到洋红色的窗口'); await settled(p, '0', 0);
          const l = shots.map((s, j) => ({ 毫秒: +(s.at - t0).toFixed(1), 走到: +((seen[j][0] - low) / (H - low)).toFixed(4), 变了: seen[j][1] })), r = read(d, l), 名 = called(d, c); ((out[k] ??= {})[名] ??= []).push(r); list.push({ k, d, c, r, 名 });
          if (keep) shots.forEach((s, j) => fs.writeFileSync(path.join(keep, `${k.replace(/[：.]/g, '')}-${名}-${i}-${String(j).padStart(2, '0')}-${Math.round(l[j].毫秒)}毫秒.png`), Buffer.from(s.png, 'base64')));
        }
        await p.close();
        for (const [s, l] of Object.entries(out[k])) { const g = (f, how = v => v) => all(l.map(r => how(r[f]))); console.log(`  ${k}，${s}：${s.startsWith('反悔') ? `按下时走到 ${g('按下时走到', pct)}，最远到 ${g('最远走到', pct)}，第 ${g('往回走从')} 毫秒往回` : `第 ${g('第一张变了')} 毫秒画面开始变，窗口头一次动走了 ${g('头一次动走了', pct)}`}；最猛的一步 ${g('最猛一步', pct)}，隔 ${g('最猛一步隔了')} 毫秒`); }
      }
      const mine = list.filter(x => x.k === '我们的'), old = list.filter(x => x.k !== '我们的'), near = r => r.头一次动走了 <= one + pixel, still = r => r.最猛一步多走了 <= .02, fail = (l, ok, f) => l.filter(x => !ok(x.r)).map(x => `${x.名}：${f(x.r)}`), rest = mine.filter(x => x.d !== '反悔');
      judge(rest.every(x => near(x.r)), '一、点开、返回，窗口头一次动只走了一帧的路', fail(rest, near, r => pct(r.头一次动走了))); judge(mine.every(x => still(x.r)), '二、没有哪一张突然跳出去一截', fail(mine, still, r => `一步 ${pct(r.最猛一步)}，只隔 ${r.最猛一步隔了} 毫秒`));
      const held = old.filter(x => x.c === late); judge(held.every(x => !near(x.r)), `三、反例抓住了：画出来之前忙 300 毫秒，旧库头一次动就走了 ${all(held.map(x => pct(x.r.头一次动走了)))}`);
      save(`关键帧-第一眼-${n}张-慢${slow}倍`, { n, slow, reps, 结果: out }, ['开销对照.jsx', '舞台.jsx', '旧舞台.jsx', '装包.mjs']);
    }
    for (const a of made) a.clean();
  },

  // 同一个应用，用不用我们的库，React 各渲染几次。每一步都等停稳了再读数：窗口收完那一下还有一次渲染，读早了会漏掉。
  // 默认量现在的原型 舞台.jsx（经舞台撞反例.jsx 接上）。PROTOCOL=协议.jsx 是量早期那份没有窗口的小原型。
  async 渲染() {
    const steps = [['第一次出现', null], ['闲着 0.6 秒', p => sleep(600)], ['列表自己更新一次', p => p.run(`type('x')`)], ['点开一张', async p => click(p, ...await p.run(`(()=>{const r=document.querySelectorAll('.face b')[3].getBoundingClientRect();return[r.left+4,r.top+4]})()`))], ['返回', p => p.run('history.back()')]];
    const file = process.env.PROTOCOL ?? '舞台撞反例.jsx', slow = +(process.env.SLOW ?? 4), plain = '不用我们的库', seen = {}, b = await open({}); console.log(`  量的是 ${file}，对照组是普通链接加 React Router，放慢 ${slow} 倍\n  过线标准，跑之前就写死的：\n    一、什么都没动的时候，渲染 0 次\n    二、没有一次白跑\n    三、列表更新、点开、返回，每一步都不比不用我们的库多出 2 次以上；点开、返回要真的走到了那一页`);
    for (const [name, from] of [[plain, '协议平常.jsx'], ['我们的', file]]) {
      const port = await serveAt({ '/app.js': await bundle('协议反例.jsx', { alias: { 协议: path.join(here, from) }, names: true }), '/count.js': read('数渲染.js'), '*': `<!doctype html><style>.door{height:20px}</style><div id=root></div><script src=/count.js></script><script type=module src=/app.js></script>` });
      const p = await b.page('/', slow, true); await p.cdp('Page.navigate', { url: `http://127.0.0.1:${port}/?many=23` }); await settled(p, 'renders.total', 1500); await p.cdp('Performance.enable'); console.log(`  ${name}`);
      const get = async () => Object.fromEntries((await p.cdp('Performance.getMetrics')).result.metrics.map(m => [m.name, m.value])), faces = () => p.run(`Object.values(count.渲染).reduce((a,b)=>a+b,0)`); let before = 0; seen[name] = {};
      for (const [step, act] of steps) {
        const x = await get(); if (act) { await p.run('renders.reset()'); await act(p); await settled(p, 'renders.total', 1100); } const y = await get();
        // 接头里的 Door、PageFace 只是给个类名，外面多包一层。和库里的重名，打包时有一个会改叫 Door$1，靠这个认
        const r = await p.run('({提交:renders.commits,一共:renders.total,白跑:renders.wasted,卡片内容:renders.by.Face?.次数??0,停在:location.pathname,都有谁:Object.fromEntries(Object.entries(renders.by).map(([k,v])=>[k,[v.次数,v.白跑]]))})'), own = await faces(); r.卡片自己数的 = own - before; before = own;
        r.接头多包的 = Object.entries(r.都有谁).reduce((s, [k, v]) => s + Math.min(v[0], r.都有谁[k + '$1']?.[0] ?? 0), 0); if (act) r.主线程忙 = +((y.TaskDuration - x.TaskDuration) * 1000).toFixed(1);
        seen[name][step] = r; console.log(`    ${step}：提交 ${r.提交} 次，组件一共跑了 ${r.一共} 次，白跑 ${r.白跑} 次；其中卡片内容 ${r.卡片内容} 次${r.接头多包的 ? `，测试接头自己多包的 ${r.接头多包的} 次` : ''}${r.卡片内容 === r.卡片自己数的 ? '' : `（计数器不准，组件自己数的是 ${r.卡片自己数的}）`}${act ? `；主线程忙 ${r.主线程忙.toFixed(0)} 毫秒` : ''}`);
      }
      await p.cdp('HeapProfiler.collectGarbage'); const m = await get(); seen[name].来回一趟之后 = { 内存MB: +(m.JSHeapUsedSize / 1048576).toFixed(2), 节点: m.Nodes, 监听: m.JSEventListeners }; console.log(`    来回一趟之后：JS 内存 ${seen[name].来回一趟之后.内存MB} MB，DOM 节点 ${m.Nodes} 个，监听 ${m.JSEventListeners} 个`); await p.close();
    }
    const { [plain]: a, 我们的: o } = seen, names = steps.map(([s]) => s); judge(!o['闲着 0.6 秒'].一共, '一、什么都没动的时候，渲染 0 次'); judge(names.every(s => !o[s].白跑), '二、没有一次白跑', names.filter(s => o[s].白跑).map(s => `${s} 白跑 ${o[s].白跑}`)); judge(names.every(s => o[s].卡片内容 === o[s].卡片自己数的), '计数器和卡片自己数的对得上');
    judge([a, o].every(r => /^\/song\//.test(r.点开一张.停在) && r.返回.停在 === '/'), '点开、返回都真的走到了那一页', [`对照组停在 ${a.点开一张.停在}、${a.返回.停在}`, `我们的停在 ${o.点开一张.停在}、${o.返回.停在}`]);
    for (const s of ['列表自己更新一次', '点开一张', '返回']) judge(o[s].一共 <= a[s].一共 + 2, `三、${s}：我们的 ${o[s].一共} 次，不用我们的库 ${a[s].一共} 次`);
    save(`渲染-${file.replace('.jsx', '')}-慢${slow}倍`, { slow, 结果: seen }, ['协议反例.jsx', '协议平常.jsx', file, '舞台.jsx']);
  },

  // 200 个跟拍的组件：跳的时候和换速度的时候，React 渲染几次，主线程忙多久。
  async 节拍组件() {
    const b = await open({ '/app.js': await bundle('节拍组件.jsx'), '/count.js': read('数渲染.js'), '*': `<!doctype html><style>${base}.d{float:left;width:12px;height:12px;margin:4px;background:#D4537E;border-radius:50%}@keyframes beat{from{scale:1.15}to{scale:1}}</style><div id=root></div>${rows(500)}<script src=/count.js></script><script type=module src=/app.js></script>` });
    for (const [mode, name] of [['ours', '只共享起点和速度'], ['context', '对照：速度放进 context'], ['frame', '对照：每帧的值放进 context']]) {
      const p = await b.page(`/?mode=${mode}`); await p.cdp('Performance.enable'); await sleep(900);
      const get = async () => Object.fromEntries((await p.cdp('Performance.getMetrics')).result.metrics.map(m => [m.name, m.value]));
      const watch = async (act, ms) => { await p.run('renders.reset()'); const x = await get(); await act?.(); await sleep(ms); const y = await get(), r = await p.run('renders.total'); return { r, busy: (y.TaskDuration - x.TaskDuration) * 1000, style: y.RecalcStyleCount - x.RecalcStyleCount, layout: y.LayoutCount - x.LayoutCount }; };
      const calm = []; for (let k = 0; k < 3; k++) calm.push(await watch(null, 500));
      const mid = k => median(calm.map(c => c[k])), swap = []; for (const v of [174, 90, 140]) swap.push(await watch(() => p.run(`setBpm(${v})`), 250));
      console.log(`  ${name}\n    跳一秒：渲染 ${mid('r') * 2} 次，算样式 ${mid('style') * 2} 次，排版 ${mid('layout') * 2} 次，主线程忙 ${(mid('busy') * 2).toFixed(1)}ms`);
      console.log(`    换一次速度：渲染 ${median(swap.map(c => c.r))} 次，主线程忙 ${median(swap.map(c => c.busy)).toFixed(1)}ms${mode === 'ours' ? `，换完 200 个的相位在 ${(await p.run('phases()')).map(v => v.toFixed(3)).join(' 到 ')}` : ''}`);
      await p.close();
    }
  },

  // 值的来源是一根滑块自己的状态，200 个东西跟着变。用真的鼠标拖。
  async 跟随() {
    const b = await open({ '/app.js': await bundle('跟随.jsx'), '/count.js': read('数渲染.js'), '*': `<!doctype html><style>body{margin:0;font:14px system-ui}#slider{width:600px;display:block;margin:20px}.d{float:left;width:12px;height:12px;margin:4px;background:#D4537E;border-radius:50%}p{margin:0;clear:both}</style><div id=root></div><script src=/count.js></script><script type=module src=/app.js></script>` });
    console.log('拖一秒滑块，CPU 放慢 4 倍');
    for (const [mode, name] of [['lifted', '状态提到最上面往下传'], ['context', '放进 context，别处都挡住'], ['line', '线：状态就是线，跟随的直接接到节点上']]) {
      const p = await b.page(`/?mode=${mode}`, 4); await p.cdp('Performance.enable'); await sleep(700);
      const get = async () => Object.fromEntries((await p.cdp('Performance.getMetrics')).result.metrics.map(m => [m.name, m.value]));
      const y = await p.run(`(()=>{const r=document.getElementById('slider').getBoundingClientRect();return r.top+r.height/2})()`), M = (type, x) => p.cdp('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: 1, clickCount: 1 });
      await p.run(`renders.reset();window.inputs=0;addEventListener('input',()=>inputs++,true)`); await M('mousePressed', 220); const x0 = await get(), t0 = Date.now(); let i = 0;
      while (Date.now() - t0 < 1000) { await M('mouseMoved', 220 + 300 * Math.abs(Math.sin(i++ / 12))); await sleep(8); }
      const y0 = await get(); await M('mouseReleased', 300); const r = await p.run(`({total:renders.total,inputs,scale:document.querySelector('.d').style.scale,text:document.querySelector('b').textContent,v:document.getElementById('slider').value})`);
      const busy = (y0.TaskDuration - x0.TaskDuration) * 1000;
      console.log(`  ${name}：值变了 ${r.inputs} 次，React 跑了 ${r.total} 次组件（每次变化 ${(r.total / r.inputs).toFixed(0)} 次），每次变化主线程忙 ${(busy / r.inputs).toFixed(1)}ms；最后滑块 ${r.v}、文字 ${r.text}、大小 ${r.scale}`);
      await p.close();
    }
  },

  // 刷新、改地址、从别处进来：从旧画面到新画面，中间有没有闪白。
  async 接管() {
    const head = `<!doctype html><meta charset=utf-8><meta name=color-scheme content="light dark"><style>
      :root{--ground:light-dark(#f4f2ed,#1f1e22)}html{background:var(--ground)}body{margin:0;font:40px system-ui}
      main{position:fixed;inset:0;background:light-dark(#9FE1CB,#085041)}main.b{background:light-dark(#F5C4B3,#712B13)}
      #cover{position:fixed;inset:0;background:var(--ground);animation:open .35s cubic-bezier(.6,0,.2,1) .05s both}@keyframes open{to{clip-path:inset(0 0 100% 0)}}
      .leaving #cover{animation:shut .2s cubic-bezier(.3,0,.2,1) both}@keyframes shut{from{clip-path:inset(100% 0 0 0)}to{clip-path:inset(0)}}</style>`;
    const page = cls => `${head}<body><main class=${cls}>内容</main><div id=cover></div><script>
      /* 要离开这一页了（刷新、改地址都算）：旧页面先盖上。真的没走成，过一会儿再揭开 */
      addEventListener('beforeunload',()=>{document.documentElement.classList.add('leaving');setTimeout(()=>document.documentElement.classList.remove('leaving'),4000)});
      addEventListener('pageshow',e=>{if(e.persisted)document.documentElement.classList.remove('leaving')})</script>`;
    const late = body => (q, r) => setTimeout(() => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(body); }, 350);   // 服务器要 350 毫秒才回应
    const b = await open({ '/a': late(page('a')), '/b': late(page('b')), '/other': '<!doctype html><body style="background:#e33">', '*': '' });
    for (const scheme of ['light', 'dark']) for (const [name, from, act] of [['按刷新按钮', '/a', p => p.cdp('Page.reload')], ['地址栏改成站内另一页', '/a', p => p.cdp('Page.navigate', { url: `http://127.0.0.1:${b.port}/b` })], ['从别的网站进来', '/other', p => p.cdp('Page.navigate', { url: `http://127.0.0.1:${b.port}/a` })]]) {
      const p = await b.page('/blank'); await p.cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }] }); await p.cdp('Page.navigate', { url: `http://127.0.0.1:${b.port}${from}` }); await sleep(1100);
      const shots = [], f = d => { if (d.method === 'Page.screencastFrame' && d.sessionId === p.session) { shots.push([d.params.metadata.timestamp, d.params.data]); p.cdp('Page.screencastFrameAck', { sessionId: d.params.sessionId }); } }; b.events.add(f);
      await p.cdp('Page.startScreencast', { format: 'png', maxWidth: 200, maxHeight: 160, everyNthFrame: 1 }); await sleep(120); const t0 = Date.now() / 1000; act(p); await sleep(1150); await p.cdp('Page.stopScreencast'); b.events.delete(f);
      const tool = await b.page('/blank2');
      const colors = await tool.run(`(async()=>{const out=[];for(const [t,d] of ${JSON.stringify(shots)}){const i=new Image;i.src='data:image/png;base64,'+d;await i.decode();const c=new OffscreenCanvas(i.width,i.height).getContext('2d');c.drawImage(i,0,0);const at=(x,y)=>[...c.getImageData(i.width*x|0,i.height*y|0,1,1).data].slice(0,3).join();out.push([Math.round((t-${t0})*1000),at(.9,.08),at(.9,.92)])}return out})()`);
      const names = { '244,242,237': '底色', '31,30,34': '底色', '159,225,203': '页面甲', '8,80,65': '页面甲', '245,196,179': '页面乙', '113,43,19': '页面乙', '238,51,51': '别的网站', '255,255,255': '★纯白', '0,0,0': '★纯黑' }, n = c => names[c] ?? c;
      const steps = []; for (const [t, top, bottom] of colors) { const s = n(top) === n(bottom) ? n(top) : `${n(top)}/${n(bottom)}`; if (steps.at(-1)?.[1] !== s) steps.push([t, s]); }
      console.log(`  ${scheme === 'light' ? '浅色' : '深色'}，${name}（${colors.length} 帧）：${steps.map(([t, s]) => `${Math.max(0, t)}ms ${s}`).join(' → ')}`); await tool.close(); await p.close();
    }
  },

  // 顶层的接管放在哪：写进 HTML，还是写在 React 应用里。再量读一次系统信息要多久。
  async 外壳() {
    const zip = (await import('node:zlib')).gzipSync, app = zip(await bundle('顶层在应用里.jsx', { alias: { 协议: path.join(here, '协议.jsx') } }));
    const send = (type, body, extra = {}) => (q, r) => { r.writeHead(200, { 'content-type': type, ...extra }); r.end(body); }, html = 'text/html; charset=utf-8';
    const read = `const T=[],lap=(n,f)=>{const t=performance.now(),v=f();T.push([n,performance.now()-t]);return v};const a=performance.now();
      lap('深浅色',()=>matchMedia('(prefers-color-scheme: dark)').matches);lap('减少动态',()=>matchMedia('(prefers-reduced-motion: reduce)').matches);lap('几点',()=>new Date().getHours());lap('时区',()=>Intl.DateTimeFormat().resolvedOptions().timeZone);lap('语言',()=>navigator.language);lap('屏幕',()=>[innerWidth,devicePixelRatio]);
      window.T=[...T,['一共',performance.now()-a]]`;
    const b = await open({
      '/read': send(html, `<!doctype html><script>${read}</script>`, { 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp' }),
      '/shell': send(html, `<!doctype html><meta charset=utf-8><meta name=color-scheme content="light dark"><style>html{background:light-dark(#f4f2ed,#1f1e22)}</style><div id=root></div><script type=module src=/app.js></script>`),
      '/inapp': send(html, `<!doctype html><meta charset=utf-8><div id=root></div><script type=module src=/app.js></script>`),
      '/app.js': send('text/javascript', app, { 'content-encoding': 'gzip' }), '*': '',
    });
    const other = http.createServer((q, r) => { r.writeHead(200, { 'content-type': html }); r.end('<!doctype html><body style="background:#e33">'); });
    await new Promise(r => other.listen(0, 'localhost', r)); cleanup.push(async () => other.close());
    console.log('读一次系统信息（毫秒，十个新页面里最慢的一次）');
    for (const slow of [1, 6]) { const all = {}; for (let k = 0; k < 10; k++) { const p = await b.page('/read', slow); for (const [n, v] of await p.run('T')) (all[n] ??= []).push(v); await p.close(); } console.log(`  CPU 放慢 ${slow} 倍：`, Object.entries(all).map(([n, v]) => `${n} ${Math.max(...v).toFixed(2)}`).join('，')); }
    console.log(`深色系统，慢一点的 4G，从别的网站点进来（整包脚本压缩后 ${(app.length / 1024).toFixed(0)}KB）`);
    const tool = await b.page('/blank2');
    for (const [url, name] of [['/shell', '底色写进 HTML'], ['/inapp', '写在 React 应用最顶层']]) {
      const p = await b.page('/blank'); await p.cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] }); await p.cdp('Page.navigate', { url: `http://localhost:${other.address().port}/` }); await sleep(300);
      await p.cdp('Network.enable'); await p.cdp('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 });
      const shots = [], f = d => { if (d.method === 'Page.screencastFrame' && d.sessionId === p.session) { shots.push([d.params.metadata.timestamp, d.params.data]); p.cdp('Page.screencastFrameAck', { sessionId: d.params.sessionId }); } }; b.events.add(f);
      await p.cdp('Page.startScreencast', { format: 'png', maxWidth: 200, maxHeight: 160 }); await sleep(100); const t0 = Date.now() / 1000; p.cdp('Page.navigate', { url: `http://127.0.0.1:${b.port}${url}` }); await sleep(1900); await p.cdp('Page.stopScreencast'); b.events.delete(f);
      const got = await tool.run(`(async()=>{const o=[];for(const [t,d] of ${JSON.stringify(shots)}){const i=new Image;i.src='data:image/png;base64,'+d;await i.decode();const c=new OffscreenCanvas(i.width,i.height).getContext('2d');c.drawImage(i,0,0);o.push([Math.round((t-${t0})*1000),[...c.getImageData(i.width*.9|0,i.height*.9|0,1,1).data].slice(0,3).join()])}return o})()`);
      const names = { '238,51,51': '还是上一个网站', '31,30,34': '我们的深灰', '255,255,255': '★纯白', '0,0,0': '★纯黑' }, steps = []; for (const [t, c] of got) { const n = names[c] ?? c; if (steps.at(-1)?.[1] !== n) steps.push([t, n]); }
      console.log(`  ${name}：${steps.map(([t, n]) => `${Math.max(0, t)}ms ${n}`).join(' → ')}`); await p.close();
    }
  },

  // 圆盘和顶栏一直在台上：换十次页，它们渲染几次，还是不是同一个，走没走到新页面留的空位。点圆盘引起的那一次和换页引起的分开数。
  // 反例是故意写坏的圆盘和顶栏，每换一页就重跑，必须被抓住。默认量现在的原型 舞台.jsx（经舞台撞锚点.jsx 接上），PROTOCOL=协议.jsx 是量早期的小原型。
  async 锚点() {
    const file = process.env.PROTOCOL ?? '舞台撞锚点.jsx', b = await open({ '/app.js': await bundle('锚点.jsx', { alias: { 协议: path.join(here, file) }, names: true }), '/count.js': read('数渲染.js'), '*': `<!doctype html><style>body{margin:0}.anchor{position:fixed;left:0;top:0;width:0;height:0}.door{height:12px}</style><div id=root></div><script src=/count.js></script><script type=module src=/app.js></script>` }), out = {};
    console.log(`  量的是 ${file}\n  过线标准，跑之前就写死的：\n    一、换十次页，圆盘和顶栏一次都不跑\n    二、点一下圆盘，只有圆盘自己跑一次\n    三、圆盘一直是同一个节点，只挂载过一次，点过的次数还在\n    四、每次都走到新页面留的空位上，差不到 1 像素\n    五、反例的圆盘和顶栏，每换一页各跑一次，十次一次不漏`);
    for (const [name, qs] of [['我们的', ''], ['反例：圆盘和顶栏盯着网址', '?bad']]) {
      const p = await b.page('/' + qs, 1, true); await settled(p, 'renders.total', 700); const count = () => p.run(`({圆盘:renders.by.Disc?.次数??0,顶栏:renders.by.TopBar?.次数??0,一共:renders.total,都有谁:Object.fromEntries(Object.entries(renders.by).map(([k,v])=>[k,v.次数]))})`);
      // 锚点的位置：早期的写在 translate 里，现在的横着写在 translate、竖着写在 transform 里
      const at = () => p.run(`(()=>{const s=getComputedStyle(document.querySelector('.k-anchor,.anchor')),m=new DOMMatrix(s.transform),t=s.translate.split(' ').map(parseFloat);return[(t[0]||0)+m.e,(t[1]||0)+m.f].map(v=>Math.round(v*10)/10)})()`), r = out[name] = { 第一次出现: await count(), 停在: [] };
      await p.run(`window.kept=document.querySelector('#disc');renders.reset();kept.click()`); await settled(p, 'renders.total', 300); r.点一下圆盘 = await count(); r.停在.push(['列表', await at()]);
      await p.run('renders.reset()'); for (let i = 0; i < 5; i++) { await p.run(`navigation.navigate('/song/${i}').finished.then(()=>0)`); await settled(p, 'renders.total', 700); r.停在.push(['歌曲', await at()]); await p.run(`navigation.back().finished.then(()=>0)`); await settled(p, 'renders.total', 700); r.停在.push(['列表', await at()]); }
      r.换十次页 = await count(); Object.assign(r, await p.run(`({同一个节点:kept===document.querySelector('#disc'),挂载过:mounted,点过的次数:document.querySelector('#disc').textContent})`)); await p.close();
      console.log(`  ${name}\n    点一下圆盘：圆盘 ${r.点一下圆盘.圆盘} 次、顶栏 ${r.点一下圆盘.顶栏} 次，全部组件 ${r.点一下圆盘.一共} 次\n    来回换十次页：圆盘 ${r.换十次页.圆盘} 次、顶栏 ${r.换十次页.顶栏} 次，全部组件 ${r.换十次页.一共} 次\n    圆盘${r.同一个节点 ? '还是同一个节点' : '换了一个'}，挂载过 ${r.挂载过} 次，点过的次数还是 ${r.点过的次数}；停在 ${[...new Set(r.停在.map(([w, v]) => `${w}页 ${v.join(',')}`))].join('、')}（空位中心：列表页 140,240，歌曲页 620,520）`);
    }
    const [o, x] = Object.values(out), spot = { 列表: [140, 240], 歌曲: [620, 520] }, off = o.停在.filter(([w, v]) => v.some((n, i) => Math.abs(n - spot[w][i]) >= 1));
    judge(o.第一次出现.圆盘 === 1 && o.第一次出现.顶栏 === 1, '名字取得到：第一次出现，圆盘和顶栏各数到 1 次'); judge(!o.换十次页.圆盘 && !o.换十次页.顶栏, `一、换十次页，圆盘 ${o.换十次页.圆盘} 次、顶栏 ${o.换十次页.顶栏} 次`); judge(o.点一下圆盘.圆盘 === 1 && o.点一下圆盘.一共 === 1, `二、点一下圆盘，圆盘 ${o.点一下圆盘.圆盘} 次，全部组件 ${o.点一下圆盘.一共} 次`);
    judge(o.同一个节点 && o.挂载过 === 1 && o.点过的次数 === '1', '三、一直是同一个圆盘'); judge(!off.length, '四、每次都停在空位上', off.map(([w, v]) => `${w}页停在 ${v}`)); judge(x.换十次页.圆盘 === 10 && x.换十次页.顶栏 === 10, `五、反例抓住了：换十次页，圆盘 ${x.换十次页.圆盘} 次、顶栏 ${x.换十次页.顶栏} 次`);
    save(`锚点-${file.replace('.jsx', '')}`, out, ['锚点.jsx', file, '舞台撞反例.jsx', '舞台.jsx']);
  },

  async 常驻() {
    const js = await bundle('常驻开销.jsx');
    const b = await open({ '/app.js': js, '*': `<!doctype html><style>${base}.card{float:left;width:160px;height:160px;margin:4px;overflow:hidden}</style><div id=root></div><script type=module src=/app.js></script>` });
    for (const slow of [1, 4]) {
      console.log(`CPU 放慢 ${slow} 倍，24 张卡片，每页 120 行`);
      for (const [mode, name] of [['face', '只有脸，点开再搭'], ['opacity', '常驻，opacity:0 藏'], ['hidden', '常驻，display:none 藏'], ['activity', '常驻，Activity 藏'], ['stable', '同上，属性不变'], ['cv', '常驻，content-visibility 藏，属性不变']]) {
        const p = await b.page(`/?mode=${mode}`, slow); await sleep(150);
        const r = await p.run('measure()');
        console.log(`  列表更新一次 ${r.update.toFixed(1)}ms（当场重算 ${r.now} 行，后台再算 ${r.later} 行），点开一页 ${r.open.toFixed(1)}ms，还在跑的 effect ${r.effects} 个  ${name}`);
        await p.close();
      }
    }
  },
};

// 用 rolldown 把 jsx 打成一个文件。names 是不压缩，留着组件的名字：要按名字数渲染的，压缩过就永远数到 0
async function bundle(file, { alias, dev, also, names } = {}) {
  if (!modules) throw new Error('这一项要传 node_modules 路径');
  const nm = path.resolve(modules), nested = path.join(nm, '.pnpm');
  const found = fs.existsSync(path.join(nm, 'rolldown')) ? path.join(nm, 'rolldown')
    : path.join(nested, fs.readdirSync(nested).find(d => /^rolldown@\d/.test(d)), 'node_modules/rolldown');
  const { rolldown } = await import(pathToFileURL(path.join(found, 'dist/index.mjs')));
  const build = await rolldown({ input: path.resolve(here, file), platform: 'browser', logLevel: 'silent', resolve: { alias, modules: [...(also ? [path.resolve(also)] : []), nm, path.join(nested, 'node_modules')] }, transform: { define: { 'process.env.NODE_ENV': dev ? '"development"' : '"production"' } } });
  const { output } = await build.generate({ format: 'esm', minify: !names });
  await build.close();
  return output[0].code;
}

if (!tests[what]) { console.log(`可选：${Object.keys(tests).join('、')}`); process.exit(1); }
try { await tests[what](); } finally { for (const f of cleanup) await f(); }
process.exit();
