import fs from 'node:fs'; import { cleanup, open, sleep, tap } from '<仓库>/docs/实测/浏览器.mjs';
const b = await open({ '/': '<!doctype html>' }, ['--window-size=2560,1371', '--force-device-scale-factor=1.5']), out = '/tmp/kineko-smooth/抽/图-线上'; fs.mkdirSync(out, { recursive: true });
for (const [name, url] of [['修过的', 'http://<内网地址>/try/songs'], ['现在的', 'http://<内网地址>/new/songs']]) {
  const p = await b.page('/', 1, true), bad = []; b.events.add(d => { if (d.method === 'Runtime.exceptionThrown') bad.push(d.params.exceptionDetails.exception?.description?.slice(0, 200)); }); await p.cdp('Runtime.enable'); await p.cdp('Page.enable'); await p.cdp('Emulation.setDeviceMetricsOverride', { width: 2560, height: 1271, deviceScaleFactor: 0, mobile: false }); await p.cdp('Page.navigate', { url }); await sleep(2600);
  const mid = s => p.run(`(()=>{const r=(kineko.stage.top.win.page.querySelector(${JSON.stringify(s)})??document.querySelector(${JSON.stringify(s)})).getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2]})()`);
  await tap(p, ...await mid('#k-slow input')); const slow = await p.run('kineko.pace.slow'); const res = [];
  for (const [card, wait] of [['moon', 900], ['noon', 1400], ['tide', 1900]]) {
    await p.run(`window.rec=[];window.go=true;(function f(){const s=kineko.stage.top,e=s.landing?.slot.querySelector('[data-part=cover]');if(e&&s.win.moving){const r=e.getBoundingClientRect();rec.push([performance.now(),r.left,r.top,r.width,+s.win.p.at(performance.now()).toFixed(2)])}if(go)requestAnimationFrame(f)})();0`);
    await tap(p, ...await mid(`[data-testid=${card}]`)); await sleep(wait); const at = await mid('[aria-label=从歌单里删掉]'); await tap(p, ...at); await sleep(120); if (card === 'noon') fs.writeFileSync(`${out}/${name}.png`, Buffer.from((await p.cdp('Page.captureScreenshot', { format: 'png' })).result.data, 'base64')); await sleep(4200);
    const r = await p.run('go=false,rec'), hop = r.map((v, i) => (i ? Math.hypot(v[1] - r[i - 1][1], v[2] - r[i - 1][2]) : 0)), k = hop.indexOf(Math.max(...hop)), deleted = await p.run(`!kineko.stage.top.door`); res.push(`${card}${deleted ? '' : '（没删成）'}：一帧里最多挪 ${hop[k].toFixed(0)} 像素（走到 ${r[k]?.[4]}），${r.length} 帧`); await p.run('history.back();0'); await sleep(2600);
  }
  console.log(`${name}（放慢 ${slow} 倍）\n  ${res.join('\n  ')}${bad.length ? '\n  报错 ' + bad.join(' ') : ''}`); await p.close();
}
for (const c of cleanup) await c(); process.exit();
