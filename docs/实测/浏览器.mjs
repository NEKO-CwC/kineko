import http from 'node:http';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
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
  process.on('exit', () => proc.kill());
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
  cleanup.push(async () => { send('Browser.close'); await Promise.race([gone, sleep(3000)]); try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } catch {} });      // 机器忙的时候 Chrome 还在往里写，删不掉就算了，在系统的临时目录里
  return { page, send, events, port: server.address().port };
}
// 真的鼠标点一下。gap 是按下到松手隔多久
async function click(p, x, y, { gap = 0, modifiers = 0, button = 'left', count = 1 } = {}) {
  await p.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, modifiers });
  await p.cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button, clickCount: count, modifiers });
  if (gap) await sleep(gap);
  await p.cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button, clickCount: count, modifiers });
}

// 同上，但不等页面回话。主线程卡住时，真人的手也不会等
const tap = (p, x, y, count = 1) => Promise.all(['mouseMoved', 'mousePressed', 'mouseReleased'].map(type => p.cdp('Input.dispatchMouseEvent', { type, x, y, ...(type === 'mouseMoved' ? {} : { button: 'left', clickCount: count }) })));
export { open, sleep, click, tap, cleanup, median };
