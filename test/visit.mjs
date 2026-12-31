import {ok,eq,sleep} from './lab.mjs'
export const APP = 'visit', T = new Map()
const test = (name, f, ms = 20000) => T.set(name,[f,ms])
const start = async (open, path = '/') => {
  const v = await open(path)
  await v.rest()
  return v
}
const y = v => v.run(() => lab.stage.at.body.scrollTop)
const scroll = async (v,n) => { await v.run(n => { lab.stage.at.body.scrollTop = n },n); await sleep(80) }
const step = async (v,url) => { await v.go(url); await sleep(100); await v.rest() }
const back = async v => { await v.back(); await sleep(110); await v.rest() }
const note = v => v.run(() => lab.stage.at.body.querySelector('input').value)
const write = v => v.run(() => {
  const el = lab.stage.at.body.querySelector('input')
  el.value = '记在这里'
  el.dispatchEvent(new Event('input',{bubbles:true}))
})
const home = v => v.run(() => [...lab.original].every((n,i) => n.closest('.e'+i) && n.checkVisibility()))
const origin = v => v.run(() => lab.original.indexOf(lab.stage.at.body.querySelector('[data-spot] > [data-k-box] b')))
const remember = v => v.run(() => { lab.original = [...lab.stage.at.body.querySelectorAll('.entry [data-source]')] })
const card = i => '.e' + i + ' > [data-k-link]'
test('页内锚点与筛选的每一步都恢复自己的滚动位置',async open => {
  const v = await start(open,'/search')
  await scroll(v,520); await step(v,'/search#end')
  const end = await y(v); ok(end > 1800,'没有跳到锚点',end)
  await back(v); eq(await y(v),520,'没回原处')
  await v.forward(); await sleep(220); eq(await y(v),end,'前进后位置不对')
  await scroll(v,780); await step(v,'/search?tag=a')
  await scroll(v,1370); await step(v,'/search?tag=b'); await scroll(v,80)
  await back(v); eq(await y(v),1370,'筛选第二步')
  await back(v); eq(await y(v),780,'筛选第一步')
})
test('恢复滚动位置会等内容长高，自己先滚了就让开',async open => {
  for(const own of [false,true]) {
    const v = await start(open,'/search')
    await scroll(v,1760); await step(v,'/search?tag=b')
    await v.run(() => lab.height(false)); await sleep(300); await scroll(v,0)
    await back(v)
    if (own) await scroll(v,165)
    await v.run(() => lab.height(true)); await sleep(500)
    eq(await y(v),own ? 165 : 1760,'重新排版后位置不对')
  }
})
test('打印长页与换页途中打印都只排当前页，结束后还能返回',async open => {
  const v = await start(open)
  await v.run(()=>lab.stage.slow(2))
  await v.go('/search'); await sleep(170)
  for (const ready of [false,true]) {
    if(ready) await v.rest()
    await v.p.emulateMediaType('print')
    const [h,b,n] = await v.run(() => [lab.stage.root.offsetHeight,lab.stage.at.body.offsetHeight,
      [...document.querySelectorAll('[data-k-page]')].filter(p=>p.getClientRects().length).length])
    ok(h>3000 && b>3000 && n===1,'长页截断或叠印了别页',[h,b,n])
    await v.p.emulateMediaType('screen')
  }
  await back(v); eq(await v.run(()=>location.pathname),'/','打印后无法返回')
})
for (const implicit of [true,false]) {
  const path = implicit ? '/?implicit' : '/'
  const how = implicit ? '未声明参数' : '表里声明了参数'
  test(how + '，两件商品各自保留输入和计数，回来第一帧就是后点的商品', async open => {
    const v = await start(open,path)
    await v.p.waitForFunction(() => [...lab.stage.pages.values()].filter(p => p.url.pathname === '/item' && p.laid).length >= 2, {timeout:4000})
    await remember(v); await v.tap(card(0)); await v.rest(); await write(v)
    await v.tap('button'); await sleep(80); await back(v)
    await v.run(() => {
      lab.titles = []
      const check = () => {
        const p=lab.stage.at, h=p.body?.querySelector('h1')
        if (p.url.pathname==='/item' && h && h.checkVisibility()) lab.titles.push(h.textContent)
        if (lab.titles.length<20) requestAnimationFrame(check)
      }; requestAnimationFrame(check)
    })
    await v.tap(card(1)); await v.rest()
    eq(await v.run(()=>[...new Set(lab.titles)]),['2'],'开头看到了另一件')
    eq([await note(v),await origin(v)],['',1],'串了状态')
    await back(v); await v.tap(card(0)); await v.rest()
    eq([await note(v),await v.run(()=>lab.stage.at.body.querySelector('button').textContent)],['记在这里','1'],'丢了原来那份')
  })
  test(how+'，改点另一件，后点的坐进去，返回一次就到列表',async open => {
    const v = await start(open,path)
    await remember(v)
    const [a,b] = await v.run((...l) => l.map(q => { const r=lab.box(q); return [r.x+r.w/2,r.y+r.h/2] }),card(0),card(1))
    await v.twice(a,b,90); await v.rest()
    eq([await origin(v),await v.run(()=>location.search)],[1,'?id=2'],'坐错卡片')
    await back(v); ok(await home(v),'卡片没有各归原处')
  })
  test(how+'，详情页里点下一件',async open => {
    const v = await start(open,path)
    await v.tap(card(0)); await v.rest(); await write(v)
    await v.tap('#next'); await v.rest()
    eq(await note(v),implicit?'记在这里':'','没有按表认页')
    await back(v); eq(await note(v),'记在这里','没有保留上一件')
  })
}
test('两个入口指向完全相同的网址，改点第二个时第一张从途中退回去',async open => {
  const v=await start(open)
  await remember(v)
  await v.tap(card(0)); await sleep(145)
  const track = () => v.run(() => lab.original.map(n=>n.closest('[data-k-door]')?.className??'途中'))
  await v.tap(card(2)); await sleep(35)
  eq((await track()).filter(t=>t==='途中').length,2,'第一张瞬移或第二张没起步')
  await v.rest()
  eq(await origin(v),2,'没有坐进后点的入口')
  await back(v); ok(await home(v),'没有退回各自的入口')
  eq((await v.left()).wins,0,'窗口没有清理')
})
test('筛选改变网址后，从别页按参数找回原份，历史记录仍指向原来的输入',async open => {
  const v=await start(open)
  await step(v,'/search?tag=a'); await write(v); await scroll(v,750)
  await step(v,'/search?tag=b'); eq([await note(v),await y(v)],['记在这里',750],'页内筛选重搭了')
  await step(v,'/'); await step(v,'/search')
  eq(await note(v),'','不带参数串了状态')
  await back(v); await back(v); eq([await note(v),await y(v)],['记在这里',750],'后退找错页')
  await step(v,'/'); await step(v,'/search?tag=b')
  eq(await note(v),'记在这里','按新参数找不到')
  await step(v,'/'); await step(v,'/search?tag=a')
  eq(await note(v),'','旧参数不该再指向这一份')
},30000)
test('参数顺序、直接打开、生成网址和来去表优先级',async open => {
  const v=await start(open,'/item?ref=x&id=2')
  eq(await v.run(()=>[lab.stage.at.hit.row.name,lab.stage.at.hit.params.id,lab.site.match('/item').row.name,lab.site.href('item',{id:'a&b'})]),['item','2','fallback','/item?id=a%26b'],'没对上表')
  await write(v); await step(v,'/'); await step(v,'/item?id=2&ref=y')
  eq(await note(v),'记在这里','额外参数分了页')
  await step(v,'/'); await step(v,'/search?a=1&b=2'); await write(v)
  await step(v,'/'); await step(v,'/search?b=2&a=1')
  eq(await note(v),'记在这里','参数顺序分了页')
},30000)
test('相同网址两次改点，最后又选第一张，保留原来的节点和输入',async open => {
  const v=await start(open)
  await remember(v)
  await v.tap(card(0)); await sleep(135); await write(v)
  await v.tap(card(2)); await sleep(85)
  await v.run(()=>lab.stage.pages.get('/').body.querySelector('.e0 a').click())
  await v.rest()
  eq([await origin(v),await note(v)],[0,'记在这里'],'重新点击没有接上')
  await back(v); ok(await home(v),'连续改点后没回到原处')
  eq(await v.run(()=>document.querySelectorAll('[data-k-return],[data-k-ghost],[data-k-win]').length),0,'没有收干净')
})
test('锚点平滑滚动时立刻后退，最后一帧不多滚一截',async open => {
  const v = await start(open,'/search')
  await v.p.addStyleTag({content:'html{scroll-behavior:smooth}'})
  for (const n of [0,552,1360]) {
    await scroll(v,n)
    await v.run(()=>lab.stage.at.body.querySelector('a[href="#end"]').click())
    await v.p.waitForFunction(y=>lab.stage.at.body.scrollTop > y + 50,{},n)
    await back(v); await sleep(220)
    eq(await y(v),n,'仍有前一次滚动的位移')
  }
})
test('阻塞一秒以后，第二个元素跟同组的第一个一起到位',async open=>{
  const v=await start(open)
  const end=await v.run(async()=>{
    const E=lab.stage.engine, act=E.begin()
    const nodes=['a','b'].map(name=>{
      const o=document.createElement('div'), i=document.createElement('div')
      o.style.cssText='position:absolute;left:0;top:-100px'
      o.append(i);document.body.append(o)
      return E.element('pair '+name,{group:'pair'}).attach(o,i)
    })
    act.to(nodes[0].cell('x'),300)
    const t=performance.now()
    while(performance.now()-t<1100) {}
    act.to(nodes[1].cell('x'),50)
    await new Promise(resolve=>setTimeout(resolve,1550))
    return nodes.map(e=>Math.round(e.inner.getBoundingClientRect().x))
  })
  eq(end,[300,50],'同组动画停住')
})

const rows = async open => {
  const v=await start(open,'/search')
  await v.run(()=>{
    const list=lab.stage.at.body.querySelector('section')
    list.style.height='auto'
    list.innerHTML='<div data-still><i style="display:block;height:24px">图</i></div>'+Array.from({length:500},(_,i)=>'<div style="height:48px">'+i+'</div>').join('')
    lab.list=list
  })
  await sleep(500);await v.rest()
  return v
}
test('改一处数字不重复量所有行，末尾批量添加不两两比较',async open=>{
  const v=await rows(open)
  const counts=await v.run(async()=>{
    const w=Object.getOwnPropertyDescriptor(HTMLElement.prototype,'offsetWidth')
    const fn=Node.prototype.contains
    let reads=0, pairs=0
    try {
      Object.defineProperty(HTMLElement.prototype,'offsetWidth',{...w,get(){reads++;return w.get.call(this)}})
      Node.prototype.contains=function(c){if(this.localName==='div' && c.localName==='div')pairs++;return fn.call(this,c)}
      lab.list.children[4].firstChild.data='7'
      await new Promise(requestAnimationFrame)
      const one=reads
      lab.list.insertAdjacentHTML('beforeend','<div>新</div>'.repeat(1000))
      await new Promise(requestAnimationFrame)
      return [one,pairs]
    }finally{
      Object.defineProperty(HTMLElement.prototype,'offsetWidth',w)
      Node.prototype.contains=fn
    }
  })
  ok(counts[0]<8 && counts[1]<3000,'局部改动或批量添加引发重复测量',counts)
})
test('data-still 里面逐帧平移不量外面，长高后外面仍跟着滑',async open=>{
  const v=await rows(open)
  const read=await v.run(async()=>{
    const w=Object.getOwnPropertyDescriptor(HTMLElement.prototype,'offsetWidth')
    let reads=0
    try {
      Object.defineProperty(HTMLElement.prototype,'offsetWidth',{...w,get(){reads++;return w.get.call(this)}})
      const node=lab.list.querySelector('i')
      for(let i=1;i<=20;i++){
        node.style.transform='translateX('+i+'px)'
        await new Promise(requestAnimationFrame)
      }
      return reads
    }finally{Object.defineProperty(HTMLElement.prototype,'offsetWidth',w)}
  })
  const move=await v.run(async()=>{
    const next=lab.list.children[1], y=()=>next.getBoundingClientRect().y
    const first=y()
    lab.list.querySelector('i').style.height='120px'
    await new Promise(requestAnimationFrame)
    return [Math.abs(y()-first),next.getAnimations().length]
  })
  ok(read<8 && move[0]<32 && move[1]>0,'平移反复测量或外面跳了',[read,move])
})
test('拖动排序按松手位置接着走，别的行仍然滑过去',async open=>{
  const v=await rows(open)
  const [x,y]=await v.run(()=>{
    const root=lab.list, row=lab.drag=root.children[1]
    row.style.transform='rotate(2deg) scale(.97)'
    row.onpointerdown=e=>{
      row.setPointerCapture(e.pointerId)
      row.onpointermove=m=>{row.style.transform='translateY('+(m.clientY-e.clientY)+'px) rotate(2deg) scale(.97)'}
      row.onpointerup=()=>{
        row.style.transform='rotate(2deg) scale(.97)'
        root.insertBefore(row,root.children[4])
      }
    }
    const r=row.getBoundingClientRect()
    return [r.x+45,r.y+20]
  })
  await v.p.mouse.move(x,y);await v.p.mouse.down();await v.p.mouse.move(x,y+96,{steps:6})
  const top=()=>v.run(()=>lab.drag.getBoundingClientRect().y)
  const at=await top()
  await v.p.mouse.up();await sleep(45)
  const after=await top(), other=await v.run(()=>lab.list.children[1].getAnimations().length)
  ok(Math.abs(after-at)<3 && other>0,'松手弹回或相邻行没有动',[at,after,other])
})
test('滚动跟随延后启用前，落点已经从页面移走',async open=>{
  const v=await start(open)
  const result=await v.run(async()=>{
    const s=lab.stage, end=document.createElement('div'), spot=document.createElement('div'), rail=document.createElement('div')
    end.setAttribute('data-k-off','')
    s.root.append(end,rail); end.append(spot)
    const pending=s.ride(rail,spot,end)
    spot.remove()
    await new Promise(r=>setTimeout(r,180))
    const result=rail.getAnimations().length
    pending.cut(); rail.remove(); end.remove()
    return result
  })
  eq(result,0,'挂到了已离开的页面')
})
test('预备列表以后自己改筛选，从另一个页面进来找用过的那份，清空再退也不串',async open=>{
  const v=await start(open)
  await v.p.waitForFunction(()=>[...lab.stage.pages.values()].some(p=>p.url.search==='?tag=b' && p.laid))
  await step(v,'/search?tag=a'); await write(v)
  await step(v,'/search?tag=b'); await step(v,'/')
  await sleep(1200); await step(v,'/search?tag=b')
  eq(await note(v),'记在这里','预备好的空页挤掉了用过的那份')
  await step(v,'/search'); eq(await note(v),'记在这里','清筛选重挂了')
  await back(v); eq(await note(v),'记在这里','退回时丢了状态')
})
test('历史中的页被拆后按原网址重搭，等内容到齐恢复位置',async open=>{
  const v=await start(open,'/search?tag=c#discard')
  const old=await v.run(()=>lab.stage.at.n)
  await scroll(v,1230)
  eq(await v.run(()=>lab.stage.keep),0,'没有按设置拆页')
  await step(v,'/item?id=1')
  await v.p.waitForFunction(n=>![...lab.stage.pages.values()].some(p=>p.n===n),{timeout:5000},old)
  await back(v)
  ok(await v.run(n=>lab.stage.at.n!==n,old),'仍然用着原来的页')
  eq([await y(v),await v.run(()=>lab.stage.at.url.search)],[1230,'?tag=c'],'没有按历史重建')
})
test('同网址的额外历史记录没存位置，退一步不把眼前的页拉回顶部',async open=>{
  const v=await start(open,'/search#extra')
  await scroll(v,970)
  await back(v)
  eq(await y(v),970,'把没有记录当成了滚到顶部')
  await scroll(v,0)
  await step(v,'/search?tag=a')
  await scroll(v,380); await back(v)
  eq(await y(v),0,'记下的零也该恢复')
})
test('从第一张卡片进页再筛成第二件，下一次从第二张卡片进来沿用筛选后的输入',async open=>{
  const v=await start(open,'/?implicit')
  await remember(v)
  await v.tap(card(0)); await v.rest(); await write(v)
  const original=await v.run(()=>lab.stage.at.n)
  await v.tap('#next'); await v.rest()
  await step(v,'/?implicit')
  await v.tap(card(1)); await v.rest()
  eq([await v.run(()=>lab.stage.at.n),await note(v),await origin(v)],[original,'记在这里',1],'没有用筛选后的页或第二张卡片')
  await back(v); ok(await home(v),'收错了入口')
})
test('刚挂上滚动就滚，第一帧跟上，后面不重复计算位移',async open=>{
  const v=await start(open)
  const rows=await v.run(async()=>{
    const s=lab.stage,rows=[],frame=()=>new Promise(requestAnimationFrame)
    for(const base of [0,12340]){
      const end=document.createElement('div'),spot=document.createElement('div'),rail=document.createElement('div')
      end.style.cssText='position:fixed;inset:0;width:130px;height:100px;overflow:auto'
      spot.style.cssText='height:18000px;width:100px'
      rail.style.cssText='position:fixed;top:0;left:0;width:10px;height:10px'
      end.append(spot);s.root.append(end,rail)
      end.scrollTop=base
      await frame();await frame()
      await new Promise(r=>setTimeout(r, 0))
      const ride=s.ride(rail,spot,end)
      const read=()=>Math.round(rail.getBoundingClientRect().top)
      end.addEventListener('scroll',()=>ride.sync())
      end.scrollTop=base+56
      await frame()
      const a=read()
      await frame()
      const b=read()
      end.scrollTop=base+96
      await frame()
      const c=read()
      spot.style.height='24000px'
      await frame();await frame()
      const d=read()
      ride.cut()
      await frame()
      rows.push([a,b,c,d,read()])
      rail.remove();end.remove()
    }
    return rows
  })
  eq(rows,[[-56,-56,-96,-96,0],[-56,-56,-96,-96,0]],'第一帧落后、第二帧多走或撤销后没有复原')
})
