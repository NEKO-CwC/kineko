// 跟着滚动走的东西，和列表里的东西是不是每一张画面都对得上。主线程不忙、忙，各滚一次；再和"在主线程里听滚动、自己改位置"的老办法比
import { cleanup, open, sleep } from '../../../浏览器.mjs';
const html = `<!doctype html><style>body{margin:0;background:#fff}#s{position:absolute;left:0;top:0;width:300px;height:400px;overflow:auto;background:#fff;will-change:scroll-position}#s>div{height:6000px}#s i{position:absolute;left:20px;top:380px;width:60px;height:20px;background:#00f}
.g{position:absolute;top:380px;width:60px;height:20px;will-change:translate}#f{left:100px;background:#f0f}#h{left:180px;background:#0c0}</style><div id=s><div></div><i></i></div><div id=f class=g></div><div id=h class=g></div><script>
f.animate([{translate:'0 0'},{translate:'0 '+-(s.scrollHeight-s.clientHeight)+'px'}],{timeline:new ScrollTimeline({source:s,axis:'block'}),fill:'both'});
s.addEventListener('scroll',()=>{h.style.translate='0 '+-s.scrollTop+'px'},{passive:true});
busy=ms=>{let n=0;const t0=performance.now();return new Promise(r=>(function f(){const t=performance.now();while(performance.now()-t<120);if(performance.now()-t0<ms)setTimeout(f,0);else r(1)})())}</script>`;
const b = await open({ '*': html }, ['--window-size=900,500']), p = await b.page('/'), q = await b.page('/'); await p.cdp('Emulation.setDeviceMetricsOverride', { width: 900, height: 500, deviceScaleFactor: 1, mobile: false }); await p.cdp('Page.enable'); await p.cdp('Page.bringToFront');
const read = d => q.run(`(async()=>{const i=new Image();i.src='data:image/png;base64,${d}';await i.decode();const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const g=c.getContext('2d');g.drawImage(i,0,0);const im=g.getImageData(0,0,i.width,i.height).data,k=i.width/900,px=(x,y)=>{const o=(Math.round(y*k)*i.width+Math.round(x*k))*4;return[im[o],im[o+1],im[o+2]]},col=(x,f)=>{for(let y=0;y<500;y++)if(f(px(x,y)))return y;return null};return[col(50,v=>v[2]>200&&v[0]<60&&v[1]<60),col(130,v=>v[2]>200&&v[0]>200&&v[1]<60),col(210,v=>v[1]>150&&v[0]<60&&v[2]<60)]})()`);
for (const busy of [false, true]) {
  await p.run('s.scrollTop=0'); await sleep(300); const frames = [], on = d => { if (d.method === 'Page.screencastFrame') { frames.push(d.params.data); p.cdp('Page.screencastFrameAck', { sessionId: d.params.sessionId }); } }; b.events.add(on); await p.cdp('Page.startScreencast', { format: 'png', everyNthFrame: 1 }); await sleep(150);
  const work = busy ? p.run('busy(1500)') : null; await p.cdp('Input.synthesizeScrollGesture', { x: 150, y: 200, yDistance: -340, speed: 400, gestureSourceType: 'mouse' }); await work; await sleep(150); await p.cdp('Page.stopScreencast'); b.events.delete(on);
  const l = []; for (const d of frames) l.push(await read(d)); const moving = l.filter(([a]) => a !== null && a < 379 && a > 45), diff = (i) => moving.filter(x => x[i] !== null).map(x => Math.abs(x[i] - x[0]));
  console.log(busy ? '主线程一直忙（一次 120 毫秒）' : '主线程不忙', '：滚动中', moving.length, '张；跟滚动时间轴的最多差', Math.max(0, ...diff(1)), '像素；老办法最多差', Math.max(0, ...diff(2)), '像素；停下来在', l.at(-1).join('/')); console.log('  ', moving.filter((_, i) => i % Math.ceil(moving.length / 12) === 0).map(x => x.join('/')).join('  '));
}
for (const f of cleanup) await f(); process.exit();
