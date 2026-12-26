// 浏览器做不做得到：主线程完全卡住的时候，这几样还走不走。走，说明归合成线程管，和引擎一样不受主线程拖累
//   甲 clip-path 的动画    乙 跟着滚动走的动画（ScrollTimeline）    丙 平常的 translate 动画（对照，一定走）    丁 width 动画（对照，一定不走）
import { cleanup, open, sleep } from '../../../浏览器.mjs';
import fs from 'node:fs';
const html = `<!doctype html><style>body{margin:0;background:#fff}#s{position:absolute;left:0;top:0;width:300px;height:400px;overflow:auto;background:#eee}#s>div{height:3000px;background:linear-gradient(#fdd,#ddf)}#s i{position:absolute;left:20px;top:300px;width:60px;height:20px;background:#00f}
.b{position:absolute;left:400px;width:200px;height:60px}#a{top:20px;background:red}#c{top:120px;background:green}#d{top:220px;background:orange}#f{position:absolute;left:100px;top:300px;width:60px;height:20px;background:#f0f;will-change:translate}</style>
<div id=s><div></div><i></i></div><div id=f></div><div class=b id=a></div><div class=b id=c></div><div class=b id=d></div><script>
go=()=>{const o={duration:4000,fill:'both',easing:'linear'};a.animate([{clipPath:'inset(0 180px 0 0 round 4px)'},{clipPath:'inset(0 0 0 0 round 30px)'}],o);c.animate([{translate:'0 0'},{translate:'400px 0'}],o);d.animate([{width:'20px'},{width:'200px'}],o);
f.animate([{translate:'0 0'},{translate:'0 -10000px'}],{timeline:new ScrollTimeline({source:s,axis:'block'}),fill:'both',rangeStart:CSS.px(0),rangeEnd:CSS.px(10000),easing:'linear'})};
block=ms=>{const t=performance.now();while(performance.now()-t<ms);return 1}</script>`;
const b = await open({ '*': html }, ['--window-size=900,500']), p = await b.page('/'); await p.cdp('Emulation.setDeviceMetricsOverride', { width: 900, height: 500, deviceScaleFactor: 1, mobile: false }); await p.cdp('Page.enable');
await p.run('go()'); await sleep(300);
// 录屏：由浏览器进程交出来的画面，主线程卡住也照样出
const frames = []; b.events.add(d => { if (d.method === 'Page.screencastFrame') { frames.push([d.params.metadata.timestamp, d.params.data]); p.cdp('Page.screencastFrameAck', { sessionId: d.params.sessionId }); } });
await p.cdp('Page.startScreencast', { format: 'png', everyNthFrame: 1 }); await sleep(200); const mark = frames.length;
const busy = p.run('block(1500)'); await sleep(150); for (let i = 0; i < 8; i++) { p.cdp('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 150, y: 200, deltaX: 0, deltaY: 20 }); await sleep(100); } await busy; await sleep(100); await p.cdp('Page.stopScreencast');
const seen = frames.slice(mark); console.log('卡住 1500 毫秒里出了', seen.length, '张画面');
// 在页面里解开每张图，量颜色块占到哪
const q = await b.page('/'); const read = d => q.run(`(async()=>{const i=new Image();i.src='data:image/png;base64,${d}';await i.decode();const c=document.createElement('canvas');c.width=i.width;c.height=i.height;const g=c.getContext('2d');g.drawImage(i,0,0);const k=i.width/900,px=(x,y)=>[...g.getImageData(Math.round(x*k),Math.round(y*k),1,1).data],row=(y,f,a=400,z=900)=>{let l=null,r=null;for(let x=a;x<z;x++)if(f(px(x,y))){l??=x;r=x}return l===null?null:[l,r]},col=(x,f)=>{for(let y=0;y<400;y++)if(f(px(x,y)))return y;return null};return{红:row(50,v=>v[0]>200&&v[1]<80),绿:row(150,v=>v[1]>90&&v[0]<80),橙:row(250,v=>v[0]>200&&v[1]>120&&v[2]<80),蓝上边:col(50,v=>v[2]>200&&v[0]<60&&v[1]<60),粉上边:col(130,v=>v[2]>200&&v[0]>200&&v[1]<60)}})()`);
for (const [t, d] of seen.filter((_, i) => i % Math.ceil(seen.length / 14) === 0)) { const r = await read(d); console.log(Math.round((t - seen[0][0]) * 1000) + 'ms', 'clip-path 右边到', r.红?.[1], '| translate 左边到', r.绿?.[0], '| width 右边到', r.橙?.[1], '| 滚动里的蓝块上边', r.蓝上边, '跟着滚动的粉块上边', r.粉上边); }
for (const f of cleanup) await f(); process.exit();
