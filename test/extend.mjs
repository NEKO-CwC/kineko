import {eq,ok,sleep} from './lab.mjs'
export const T=new Map(),APP='extend'
const test=(name,f)=>T.set(name,[f,24000])
const start=async(open,url='/')=>{const v=await open(url);await v.rest();return v}
const click=(v,which='a')=>v.tap('.'+which+' > a')
const seats=v=>v.run(()=>[...lab.original].map(n=>[n.textContent,n.closest('.seat')!==null]))
test('详情把数据交给打开的卡片，改点、晚到、换位子和收回都不串',async open=>{
  const v=await start(open,'/?strict')
  await v.run(()=>{lab.original=[...lab.stage.at.body.querySelectorAll('.label')]})
  await click(v); await sleep(115);await click(v,'b');await v.rest()
  eq(await seats(v),[['列表',false],['详情',true]],'没有交给后点的卡片')
  await v.run(()=>lab.set('更新'));await sleep(160)
  eq(await seats(v),[['列表',false],['更新',true]],'更新没有跟上')
  await v.run(()=>lab.toggle(false));await sleep(180)
  eq(await seats(v),[['列表',false],['列表',false]],'拆位子后仍保留数据')
  await v.run(()=>lab.toggle(true));await v.rest();await sleep(300)
  eq(await seats(v),[['列表',false],['更新',true]],'重新出现没接上')
  await v.back();await v.rest();await sleep(120)
  eq(await seats(v),[['列表',false],['列表',false]],'退回后还留着数据')
})
test('直接打开时替身能读整页数据，不把对象写进标签属性',async open=>{
  const v=await start(open,'/view')
  eq(await v.run(()=>[lab.stage.at.body.querySelector('.label')?.textContent,lab.stage.at.body.querySelector('.seat').hasAttribute('data')]),['详情',false],'没有读到数据')
})
test('单页关闭预备，经过、聚焦都不挂载，手动准备有效',async open=>{
  const v=await start(open)
  await v.p.hover('#cold');await v.p.focus('#cold');await sleep(1500)
  eq(await v.run(()=>[lab.ready,!!lab.stage.pages.get('/free')?.laid]),[0,true],'预备范围不对')
  await v.run(()=>{lab.stage.prepare('/costly')});await sleep(800)
  ok(await v.run(()=>lab.ready>0&&lab.stage.pages.get('/costly')?.laid),'主动预备失效')
  await v.tap('#cold');await v.rest();eq(await v.run(()=>location.pathname),'/costly','没打开')
})
test('跟随值静止后停止读取，唤醒时横竖分开缩放，卸载时退订',async open=>{
  const v=await start(open,'/?wake')
  await sleep(900)
  const calls=await v.run(()=>lab.calls)
  await sleep(350)
  eq(await v.run(()=>[lab.calls,lab.events]),[calls,1],'静止时一直读')
  await v.run(()=>{lab.value=2;lab.fire()});await sleep(700)
  const {w,h}=await v.box('#probe')
  ok(Math.abs(w-160)<1&&Math.abs(h-40)<1,'横竖没有分别缩放',[w,h])
  eq(await v.run(()=>lab.renders),1,'跟随触发了渲染')
  await v.run(()=>lab.enable(false));await sleep(200)
  eq(await v.run(()=>[lab.off,!!lab.fire]),[1,false],'没有退订')
})
test('读当前页的滚动，不重新渲染，往返后仍能跟随',async open=>{
  const v=await start(open,'/?scroll')
  const move=async y=>{
    await v.run(y=>{lab.stage.at.body.scrollTop=y},y);await sleep(650)
    ok(Math.abs((await v.box('#probe')).x-y/10)<1,'没跟上滚动',y)
  }
  await move(560);await move(280)
  eq(await v.run(()=>lab.renders),1,'滚动触发了重新渲染')
  await v.go('/free');await v.rest();await v.back();await v.rest();await move(700)
})
test('常驻元素沿弧线飞，半路返回时位置接上，原节点归位',async open=>{
  const v=await start(open,'/?arc')
  await v.run(()=>{lab.original=document.querySelector('#token');lab.stage.slow(3)})
  const a=await v.box('#token')
  await v.p.waitForFunction(()=>lab.stage.pages.get('/view')?.laid)
  await v.go('/view')
  await v.p.waitForFunction(()=>document.querySelector('#token').getBoundingClientRect().x>310,{timeout:4000})
  const b=await v.box('#token')
  ok(b.x>a.x+40&&b.x<630&&b.y<a.y-45,'仍走直线或没有出发',[a,b])
  await v.back();await sleep(35)
  const c=await v.box('#token')
  ok(Math.hypot(c.x-b.x,c.y-b.y)<95,'掉头跳了一截',[b,c])
  await v.run(()=>{lab.stage.slow(.5)});await v.rest()
  const z=await v.box('#token')
  ok(Math.abs(z.x-a.x)+Math.abs(z.y-a.y)<1&&await v.run(()=>lab.original===document.querySelector('#token')),'没有回原处',z)
})
test('半路返回时还看得见底下的列表，不把它突然滚回去',async open=>{
  const v=await start(open)
  await v.run(()=>{lab.source=lab.stage.at.body;lab.stage.slow(4)})
  await click(v);await sleep(165)
  const y=await v.run(()=>{lab.source.scrollTop=900;return lab.source.scrollTop})
  ok(y>500&&await v.run(()=>lab.stage.doors.faces.get(lab.stage.at)?.flying),'没有在途中挪开列表')
  await v.back();await sleep(145)
  eq(await v.run(()=>lab.source.scrollTop),y,'返回时底下的列表跳了')
  await v.run(()=>lab.stage.slow(.2));await v.rest()
})

test('收回途中仍显示详情，到家再换回列表',async open=>{
  const v=await start(open)
  await click(v);await v.rest()
  await v.run(()=>{lab.original=document.querySelector('.seat [data-name=甲]');lab.stage.slow(3)})
  await v.back();await sleep(240)
  eq(await v.run(()=>lab.original.textContent),'详情','半路变了')
  await v.run(()=>lab.stage.slow(.2));await v.rest()
  eq(await v.run(()=>lab.original.textContent),'列表','没有清掉数据')
})
test('换掉值的来源，旧的退订，新的一唤醒就动',async open=>{
  const v=await start(open,'/?wake')
  await v.p.waitForFunction(()=>lab.fire)
  await v.run(()=>lab.swap(true))
  await v.p.waitForFunction(()=>lab.next)
  eq(await v.run(()=>[lab.off,!!lab.fire]),[1,false],'旧的没退订')
  await v.run(()=>{lab.newValue=3;lab.next()});await sleep(800)
  ok(Math.abs((await v.box('#probe')).w-240)<1,'没有跟上新的值')
})
test('弧线落地后只弹一次，减弱动态时不跳',async open=>{
  const v=await start(open,'/?bounce')
  await v.p.waitForFunction(()=>lab.stage.pages.get('/view')?.laid)
  const travel=()=>v.run(async ()=>{
    const frames=[],el=document.querySelector('#token')
    const start=performance.now()
    navigation.navigate('/view')
    while(performance.now()-start<1550){
      await new Promise(requestAnimationFrame)
      frames.push(Math.round(340-el.getBoundingClientRect().y))
    }
    return frames
  })
  const f=await travel()
  const up=f.findIndex(y=>y>65), land=f.findIndex((y,i)=>i>up&&y<3),again=f.findIndex((y,i)=>i>land&&y>15)
  ok(up!==-1&&land>up&&again>land&&Math.max(...f.slice(land))<=25&&Math.abs(f.at(-1))<=1,'没有走完弧线和回弹',f)
  await v.back();await v.rest()
  await v.p.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}])
  await sleep(200)
  const calm=await travel()
  ok(calm.every(y=>Math.abs(y)<2),'减弱动态时还在跳',calm)
})

test('另一项一直在动，静止的值仍能独立休息和唤醒',async open=>{
  const v=await open('/?wake&busy')
  // 这里故意留着一项逐帧运行，不能等全页静止。
  await v.p.waitForFunction(()=>lab.ticks>15&&lab.stage.at.phase==='shown')
  await sleep(900)
  const [reads,frames]=await v.run(()=>[lab.calls,lab.ticks])
  await sleep(500)
  ok(await v.run(frames=>lab.ticks>frames+5,frames),'另一项没有动')
  eq(await v.run(()=>[lab.calls,lab.events]),[reads,1],'静止后仍在读')
  await v.run(()=>{lab.value=2;lab.fire()});await sleep(400)
  ok(Math.abs((await v.box('#probe')).w-160)<1,'没有再次唤醒')
})
test('从已经安排转向的页面再点卡片，接住接下来几帧的位移',async open=>{
  const v=await start(open)
  const delta=await v.run(async()=>{
    const s=lab.stage,page=s.at,c=page.el.cell('y')
    s.doors.eager=false
    s.act.to(c,180,{delay:120})
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
    // 同步点击和量排版也会花时间。把两条轨迹放在转向前 24 毫秒的同一时刻比较。
    const before=c.base, previous=s.E.at, start=before.t0-24
    if(!before.make||s.R.owes(c))return ['转向没有交给浏览器']
    s.E.at=start
    try{
      page.body.querySelector('.a > a').click()
      const f=s.doors.faces.get(s.at)
      if(!f?.face) return ['未出发']
      const dy=l=>l.at(start+48)-l.at(start)
      return [dy(before),dy(f.face.cell('y').base)]
    }finally{s.E.at=previous}
  })
  ok(delta[0]>4&&Math.abs(delta[0]-delta[1])<1.6,'接下一段时丢了已安排的转向',delta)
  await v.rest()
})
