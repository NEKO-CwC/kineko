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
  await v.run(()=>{lab.held=false;lab.stage.slow(8);lab.soon(70,()=>{lab.hold();lab.held=true})})
  await hit(v); await v.p.waitForFunction('lab.held')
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
test('内框边缘的纯色块在两倍像素密度下不露底',async open=>{
  const v=await start(open,'clip')
  await v.p.setViewport({width:1100,height:750,deviceScaleFactor:2})
  await v.rest()
  await play(v,8); await hit(v); await sleep(190)
  const samples=[]
  for(let i=0;i<10;i++) samples.push(await colors(v))
  const sides=samples.map(o=>Math.sqrt(o.pink)/2)
  ok(Math.max(...sides)-Math.min(...sides)>25,'没测到方块长大',sides)
  ok(samples.every(o=>o.pink>2300 && o.green<80),'露出底色',samples)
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

for(const kind of ['tilt','spin']) test('旋转途中同心圆和斜线保持形状，掉头时不换节点 '+kind,async open=>{
  const v=await start(open,kind)
  if(kind==='spin') await v.run(()=>{
    lab.hub=lab.stage.at.body.querySelector('.playing > div')
    lab.animation=lab.hub.getAnimations().find(a=>a instanceof CSSAnimation)
  })
  await v.run(()=>{lab.target=lab.stage.at.body.querySelector('.wheel')})
  const shot=async moving=>{
    const sample=await v.run(async data=>{
      const bitmap=await createImageBitmap(await (await fetch('data:image/png;base64,'+data)).blob())
      const {width:w,height:h}=bitmap
      const ctx=new OffscreenCanvas(w,h).getContext('2d')
      ctx.drawImage(bitmap,0,0)
      const pixels=ctx.getImageData(0,0,w,h).data
      const box=()=>({l:w,t:h,r:0,b:0})
      const wheel=box(),hub=box(),rows=[]
      let labelPixels=0
      for(let y=0;y<h;y++){
        let n=0,total=0
        for(let x=0;x<w;x++){
          const i=4*(y*w+x),r=pixels[i],g=pixels[i+1],b=pixels[i+2]
          if(y>100 && r<110 && g<115 && b>r+30 && b<160){n++;total+=x}
          const o=r<80 && g>150 && b<140 ? wheel : r>200 && g<75 && b>140 ? hub : null
          if(o===hub) labelPixels++
          if(o){o.l=Math.min(x,o.l);o.r=Math.max(x,o.r);o.t=Math.min(y,o.t);o.b=Math.max(y,o.b)}
        }
        if(n) rows.push([y,total/n,n])
      }
      const x=o=>(o.r+o.l+1)/2,y=o=>(o.b+o.t+1)/2
      const a=rows[2],b=rows.at(-3)
      return {center:x(wheel),labelPixels,gap:Math.hypot(x(wheel)-x(hub),y(wheel)-y(hub)),
        diameter:wheel.r-wheel.l+1,round:Math.abs(wheel.r-wheel.l-wheel.b+wheel.t),
        width:Math.max(...rows.map(row=>row[2])),length:rows.length,
        angle:a&&b?Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI:0}
    },await v.p.screenshot({encoding:'base64'}))
    const {center,gap,diameter,round,width,length,angle}=sample
    ok(!moving || center>215 && center<305,'没有量到中途',sample)
    ok(sample.labelPixels > .10*diameter*diameter,'中心的圆形标签被盖住',sample)
    ok(gap<=2 && round<=2 && diameter>=92 && diameter<=222,'圆心或轮廓偏移',sample)
    ok(length>=53 && width<=3 && Math.abs(angle-8)<1.6,'线宽或倾角不对',sample)
  }
  const checkSpin=async()=>{
    if(kind!=='spin') return
    const result=await v.run(async()=>{
      const a=lab.animation,n=lab.hub, start=getComputedStyle(n).transform
      await new Promise(r=>setTimeout(r,75))
      return [n.getAnimations().includes(a),start!==getComputedStyle(n).transform,
        document.querySelectorAll('[data-k-ghost] .playing > [style]').length]
    })
    eq(result,[true,true,0],'自转被固定在一帧，或在替身里留下了样式')
  }
  await shot(false)
  const held=()=>v.p.waitForFunction('lab.held')
  // 圆盘走到半路就停住再拍，不数毫秒：拍得再晚，画面也还是这一格
  const until=(x,out)=>v.run((x,out)=>{
    lab.held=false;lab.stage.slow(4)
    const look=()=>{const r=lab.target.getBoundingClientRect(),c=r.x+r.width/2;if(out?c>x:c<x){lab.hold();lab.held=true}else requestAnimationFrame(look)}
    requestAnimationFrame(look)
  },x,out)
  await until(270,true); await hit(v); await held(); await checkSpin(); await shot(true)
  await until(245,false); await v.back(); await held(); await shot(true)
  await finish(v); await shot(false)
  eq(await v.run(()=>lab.target===lab.stage.at.body.querySelector('.wheel')),true,'掉头换了节点')
  await hit(v); await v.rest(); await shot(false); await checkSpin()
  eq(await v.run(()=>[location.pathname,lab.target===lab.stage.at.body.querySelector('[data-spot] > [data-k-box] .wheel'),lab.target.isConnected,lab.target.closest('[data-k-spot]')!=null]),['/view',true,true,true],'落地换了节点')
  await finish(v)
})

test('旋转封面里的 SVG 文字只画一份',async open=>{
  const v=await start(open,'cover')
  const center=await v.box('.tile')
  await play(v,4); await v.p.mouse.click(center.x+165,center.y+46)
  await sleep(350)
  const pictures=await v.run(()=>[...document.querySelectorAll('[data-k-loft] .poster')]
    .filter(n=>n.checkVisibility({visibilityProperty:true,opacityProperty:true}))
    .map(n=>[n.getBoundingClientRect().width,+getComputedStyle(n).opacity]))
  ok(pictures.length===1 && pictures[0][0]>138 && pictures[0][0]<248 && pictures[0][1]===1,'字样有重影或没有量到途中',pictures)
  await finish(v)
})
test('旋转外框里的圆盘悬停时挪动，底色与自转标签共用圆心',async open=>{
  const v=await start(open,'spin')
  await v.p.addStyleTag({content:`
    .tilt { transform:rotate(-8deg) }
    .wheel { left:auto; right:6%; transform:none; transition:right .6s }
    .tile:hover .wheel,[data-spot] .wheel { left:auto;right:-5% }
    .playing>i {background:#253048}
  `})
  await sleep(720)
  const gaps=await v.run(async()=>{
    const card=lab.stage.at.body.querySelector('.wheel'), label=card.querySelector(':scope>div')
    const center=n=>{const r=n.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}
    const begin=performance.now(), errors=[]
    card.closest('[data-k-door]').querySelector('a').click()
    let back=false
    while(performance.now()-begin<1650){
      await new Promise(requestAnimationFrame)
      for(const bit of document.querySelectorAll('[data-k-bit]')){
        if(getComputedStyle(bit).backgroundColor!=='rgb(0, 207, 69)'||+getComputedStyle(bit).opacity<.05)continue
        const [x,y]=center(label),[a,b]=center(bit)
        errors.push(Math.hypot(x-a,y-b))
      }
      if(!back&&performance.now()-begin>165){history.back();back=true}
    }
    return [errors.length,Math.max(...errors)]
  })
  ok(gaps[0]>10&&gaps[1]<2,'底和标签分开了',gaps)
  await finish(v)
})
