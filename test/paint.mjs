import { eq,ok,sleep } from './lab.mjs'
export const APP='paint', T = new Map()
const test = (n,f) => T.set(n,[f,24000])
const start = async (open, key) => {
  const v = await open('/?'+key,{size:[1100,750]})
  await v.rest()
  await v.p.waitForFunction(()=>lab.stage.pages.get('/view')?.laid)
  await v.p.mouse.move(184,310)
  await sleep(260)
  return v
}
const play = (v,rate) => v.run(rate=>{lab.stage.slow(rate)},rate)
const hit = v=>v.p.mouse.click(184,310)
const finish = async v => {
  await play(v,.4); await v.rest()
  if (await v.run(()=>location.pathname!=='/')) { await v.back(); await v.rest() }
  eq((await v.left()).copies,0,'留有替身')
}
// 边界用实际画出来的像素验证，被裁掉的图用包围盒量仍然是全图。
const colors = async v => v.run(async data=>{
  const img=await createImageBitmap(await (await fetch('data:image/png;base64,'+data)).blob())
  const c=new OffscreenCanvas(img.width,img.height).getContext('2d')
  c.drawImage(img,0,0)
  const p=c.getImageData(0,0,img.width,img.height).data
  let green=0,pink=0
  for(let i=0;i<p.length;i+=4) {
    if (p[i]<80 && p[i+1]>150 && p[i+2]<140) green++
    if (p[i]>200 && p[i+1]<75 && p[i+2]>140) pink++
  }
  return {green,pink}
},await v.p.screenshot({encoding:'base64'}))
for(const key of ['outer','fixed']) test('收回时画的参照在位子外面 '+key, async open=>{
  const v=await start(open,key)
  await hit(v); await v.rest()
  await play(v,5)
  const pos=()=>v.run(()=>{const r=document.querySelector('[data-k-box] .frame').getBoundingClientRect();return [r.x,r.y]})
  const a=await pos()
  await v.back(); await sleep(85)
  const b=await pos()
  ok(Math.hypot(a[0]-b[0],a[1]-b[1])<50,'换参照跳了一截',[a,b])
  await finish(v)
})
for(const key of ['ink','line']) test('图里线条粗细和颜色途中接上 '+key,async open=>{
  const v=await start(open,key)
  await play(v,3); await hit(v); await sleep(340)
  const mid=await v.run(()=>[...document.querySelectorAll('[data-k-loft] svg')].filter(n=>n.checkVisibility({visibilityProperty:true})).map(n=>{
    const p=getComputedStyle(n.querySelector('path'));return [p.stroke,p.strokeWidth,+getComputedStyle(n).opacity]
  }))
  ok(mid.some(([,w,a])=>parseFloat(w)>4 && a>.02) && mid.some(([,w,a])=>parseFloat(w)<18 && a>.02),'只有一头的线',mid)
  await finish(v)
})
test('悬停露出的图在点开时不闪',async open=>{
  const v=await start(open,'hover')
  await play(v,3); await hit(v)
  const samples=await v.run(async()=>{
    const out=[]
    for(let i=0;i<14;i++) {
      await new Promise(requestAnimationFrame)
      const n=document.querySelector('[data-k-box] .hover .frame')
      out.push(+getComputedStyle(n).opacity)
    }
    return out
  })
  ok(Math.min(...samples)>.95,'悬停内容消失',samples);await finish(v)
})
test('伸出卡片的图在窗外也看得见',async open=>{
  const v=await start(open,'over')
  const before=await colors(v)
  await play(v,8);await hit(v); await sleep(70)
  const during=await colors(v)
  ok(before.pink>1000 && during.pink>before.pink*.75,'框外的部分没了',[before,during])
  await finish(v)
})
for(const key of ['clip','reveal']) test('内框的裁切一路跟着画 '+key,async open=>{
  const v=await start(open,key)
  await play(v,5); await hit(v); await sleep(140)
  // 中间的粉色方块从 60 长到 220，外框放开时从 60 长到 660。用同一帧的方块算外框，避免依赖截图耗时。
  const check = ({pink,green}) => {
    const side = Math.sqrt(pink), visible = Math.sqrt(pink+green)
    const expected = key==='clip' ? side : 60+(side-60)*600/160
    ok(pink>2300 && (key==='clip' ? green<80 : Math.abs(visible-expected)<15),'画与裁切框不同步',{pink,green,expected,visible})
  }
  check(await colors(v))
  await sleep(390); await v.back(); await sleep(480)
  check(await colors(v))
  await finish(v)
})
test('和裸文字同一层的图独立变大，悬停后没有两张尺寸不同的图',async open=>{
  const v=await start(open,'caption')
  await play(v,4); await hit(v); await sleep(160)
  const sample = await v.run(()=>[...document.querySelectorAll('[data-door] [data-k-ghost] .caption .frame')].map(n=>+getComputedStyle(n).opacity))
  eq(sample,[1],'丢了起点的悬停样式')
  const sizes=await v.run(()=>[...document.querySelectorAll('[data-k-loft] .area')].filter(n=>n.checkVisibility({visibilityProperty:true,opacityProperty:true})).map(n=>n.getBoundingClientRect().width))
  ok(sizes.length>0 && sizes.every(w=>w>=57 && w<145),'图片跟着文字一起淡掉或提前变成全尺寸',sizes)
  await finish(v)
})
