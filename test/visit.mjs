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
