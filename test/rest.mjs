// 其余的：页签、出错、换深浅色、放慢、写过字的页、网址、重活
import { eq, hops, most, ok, sleep } from './lab.mjs'
export const T = new Map(), test = (name, f, ms = 20000) => T.set(name, [f, ms])
const at = v => v.run(() => [lab.stage.at.key, location.pathname]), link = id => `[data-k-door=${id}]>[data-k-link]`

test('页签：新的从自己那边来，旧的往自己那边走；下面的滑过去；旧的不先窜一下', async open => {
  const v = await open('/tools'); await v.rest(); const a = await v.box('#pa'), low = await v.box('#below'); await v.film('#pa', '#pb', '#below'); await sleep(40); await v.run(() => lab.set.tab('b')); await sleep(700); await v.rest(); const f = await v.cut(), b = f.filter(x => x[2]?.[2])
  ok(b[0][2][0] > a.x + 8 && Math.abs(b.at(-1)[2][0] - a.x) < 1, '新的不是从右边来', [a.x, b[0][2], b.at(-1)[2]]); const old = f.filter(x => x[1]?.[2] && x[1][4] > .02 && x[1][4] < 1); const l = f.filter(x => x[1]?.[2]); ok(l.at(-1)[1][0] < a.x - 6, '旧的没往左边走', l.at(-1)[1]); ok(Math.max(...l.map(x => Math.abs(x[1][1] - a.y))) < 1, '旧的窜了一下', l.map(x => x[1][1]).slice(0, 8))
  const d = (await v.box('#below')).y - low.y; ok(d < -80, '白测', d); ok(most(hops(f, 3)) < Math.abs(d) * .35, '下面的跳了', most(hops(f, 3)))
  await v.film('#pa', '#pb'); await v.run(() => lab.set.tab('a')); await sleep(90); await v.run(() => lab.set.tab('b')); await v.rest(); const g = await v.cut(), h = g.filter(x => x[2]?.[2]); ok(most(hops(h, 2, 0)) < 5 && most(hops(h, 2, 1)) < 5, '切到一半切回来，跳了', [most(hops(h, 2, 0)), most(hops(h, 2, 1)), h.slice(0, 12).map(x => x[2].slice(0, 2))])
})
test('先开的那块排在前面：后关的那块还钉在原处', async open => {
  const v = await open('/tools'); await v.rest(); await v.run(() => lab.set.tab('b')); await v.rest(); const b = await v.box('#pb'); await v.film('#pb'); await sleep(40); await v.run(() => lab.set.tab('a')); await v.rest(); const f = (await v.cut()).filter(x => x[1]?.[2]); ok(Math.max(...f.map(x => Math.abs(x[1][1] - b.y))) < 1, '被先开的挤下去了一截', f.map(x => x[1][1]).slice(0, 8))
})
test('新页出错：卡片收回去，网址退回，不留空页；修好了再点照样开', async open => {
  const v = await open('/tools', { quiet: true }); await v.rest(); await sleep(700); await v.tap(link('boom'), [.9, .5]); await sleep(1500); await v.rest(); eq(await at(v), ['/tools', '/tools'], '没退回来'); ok(await v.run(() => document.querySelector('[data-k-door=boom]>[data-k-box] #boomface').checkVisibility()), '卡片空了'); ok(v.said.some(x => x.includes('这一页写坏了')), '错误没有照常打印', v.said); const l = await v.left(); ok(!l.wins && !l.copies, '没收拾干净', l)
  await v.run(() => { lab.fixed = true }); await v.tap(link('boom'), [.9, .5]); await v.rest(); eq(await at(v), ['/boom', '/boom'], '修好了还打不开')
})
test('新页出错，是换掉历史进去的、是前进进去的：都退得回来；直接打开的留在原地', async open => {
  const v = await open('/tools', { quiet: true }); await v.rest(); await sleep(500); await v.go('/boom', { history: 'replace' }); await sleep(1200); eq(await at(v), ['/tools', '/tools'], '换掉历史的没退回来'); await v.go('/boom'); await sleep(1200); eq(await at(v), ['/tools', '/tools'], '没退回来'); await v.forward(); await sleep(1200); eq(await at(v), ['/tools', '/tools'], '前进的没退回来')
  const w = await open('/boom', { quiet: true }); await sleep(800); eq(await at(w), ['/boom', '/boom'], '直接打开的不该走'); await w.go('/tools'); await w.rest(); eq(await at(w), ['/tools', '/tools'], '走不出去')
})
test('借出去以后外面换深浅色：跟着换', async open => {
  const v = await open('/tools'); await v.rest(); await sleep(500); await v.tap('.chip'); await v.rest(); const look = () => v.run(() => { const c = getComputedStyle(document.querySelector('.chip')); return [c.color, c.backgroundColor] }), a = await look(); eq(await v.run(() => lab.stage.things.get('chip')?.page?.key), '/tools', '没借出来'); await v.run(() => document.documentElement.classList.add('dark')); await sleep(60); const b = await look(); eq([a, b], [['rgb(34, 34, 34)', 'rgb(253, 230, 138)'], ['rgb(255, 255, 255)', 'rgb(30, 58, 138)']], '没跟着换')
})
test('放慢 5 倍：自己写的 CSS 动画、过渡也慢 5 倍；关掉就还原', async open => {
  const v = await open('/tools'); await v.rest(); const rate = () => v.run(() => document.querySelector('.spin').getAnimations()[0].playbackRate); eq(await rate(), 1, '本来就不对'); await v.run(() => lab.set.slow(5)); await sleep(60); eq(await rate(), .2, '动画没慢'); await v.p.hover('#fade'); await sleep(90); eq(await v.run(() => document.querySelector('#fade').getAnimations().map(a => a.playbackRate)), [.2], '新起的过渡没慢'); await v.run(() => lab.set.slow(1)); await sleep(60); eq(await rate(), 1, '没还原')
})
test('写过字的页不拆；没写过的照旧拆', async open => {
  const v = await open('/chip?keep=0'); await v.rest(); await v.tap('#field'); await v.p.keyboard.type('写了一半'); await v.go('/tools'); await v.rest(); await v.go('/kinds'); await v.rest(); await sleep(1500); const k = await v.run(() => [...lab.stage.pages.values()].filter(P => P.since).map(P => P.key).sort()); eq(k, ['/chip', '/kinds'], '留错了'); await v.go('/chip'); await v.rest(); eq(await v.run(() => document.querySelector('#field').value), '写了一半', '字丢了')
})
test('useUrl：写在外面的侧栏跟着换，换一次只渲染一回', async open => {
  const v = await open('/tools?where'); await v.rest(); const a = await v.run(() => [document.querySelector('#where').textContent, lab.n.where]); await v.go('/kinds'); await sleep(200); const b = await v.run(() => [document.querySelector('#where').textContent, lab.n.where]); eq([a[0], b[0], b[1] - a[1]], ['/tools', '/kinds', 1], '不对'); await v.back(); await sleep(200); eq(await v.run(() => document.querySelector('#where').textContent), '/tools', '返回没跟上')
})
test('点击里的重活交给 after：动起来的头一帧先出去', async open => {
  const v = await open('/tools'); await v.rest(); await sleep(600); const t = await v.run(async () => { const n = document.querySelector('#busy'); let first = 0; const seen = () => { const a = document.getAnimations().find(a => !a.animationName && !a.transitionProperty && a.startTime !== null); if (a && !first) first = performance.now(); else if (!first) requestAnimationFrame(seen) }; const t0 = performance.now(); requestAnimationFrame(seen); n.click(); while (!lab.after) await new Promise(r => setTimeout(r, 5)); return [first - t0, lab.after - t0] }); ok(t[0] > 0 && t[1] > 10 && t[1] < 80, '不对', t); await v.rest(); eq((await at(v))[0], '/chip', '没走')
})
