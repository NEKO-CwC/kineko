// 流动：晚到的东西把别的推开时一起滑、新来的淡进来、整页内容先后进场
import { apart, eq, handed, hops, most, ok, sleep } from './lab.mjs'
export const T = new Map(), test = (name, f, ms = 20000) => T.set(name, [f, ms])
// 停稳以后，使用者的节点上什么都不留。away：有几张脸还坐在整页里（原来那张卡片里替它占地方的那份留着）
const clean = async (v, away = 0) => { let l; for (let i = 0; i < 30; i++) { l = await v.left(); if (!l.moving && !l.anims && !l.wins && l.copies === away) return; await sleep(60) } ok(false, '没收拾干净', l) }
const calm = (f, k, all, m) => { const h = hops(f, k); ok(most(h) < Math.max(4, Math.abs(all) * .35), m + '跳了', [most(h), all, f.slice(0, 12).map(x => x[k]?.[1])]) } // 默认弹簧走得最快的一帧约是全程的 9%，掉一两帧也到不了三成

test('上面来了一条：下面的从原来的地方滑下去，里面的搭车；新来的淡进来', async open => {
  const v = await open('/flow'); await v.rest(); const a = await v.box('#title'), b = await v.box('#inner'); await v.film('#title', '#inner', '#last', '#notice-1'); await sleep(60); await v.run(() => lab.set.top([1])); await sleep(120); const n = await v.run(() => [...lab.stage.flow.moving.keys()].map(n => n.id)); await v.rest(); const f = await v.cut(), c = await v.box('#title'), d = await v.box('#inner')
  eq([Math.round(c.y - a.y), Math.round(d.y - b.y)], [112, 112], '没推到位'); for (const k of [1, 2, 3]) calm(f, k, 112, k + ' '); ok(!n.includes('inner') && n.includes('outer') && n.includes('title'), '该搭车的自己也在滑，或者该滑的没滑', n)
  const o = f.filter(x => x[4]).map(x => x[4][4]); ok(o[0] < .2 && o.at(-1) === 1 && o.some(x => x > .3 && x < .8), '不是淡进来的', o.slice(0, 10)); await clean(v)
})
test('推开的、滑过去的、新来的：每一样都交给了合成线程', async open => {
  const v = await open('/flow'); await v.rest(); const h = await handed(v, async () => { await v.run(() => lab.set.top([1])); await sleep(200); await v.run(() => { lab.set.top([2]); lab.set.mid(true) }); await v.rest() }); ok(h.all > 6, '白测', h); eq(h.bad, [], '留在主线程上画')
})
test('路上又来一条，再撤掉一条：都从眼下接着走', async open => {
  const v = await open('/flow'); await v.rest(); const a = await v.box('#title'); await v.film('#title', '#last'); await sleep(40); await v.run(() => lab.set.top([1])); await sleep(110); await v.run(() => lab.set.top([1, 2])); await sleep(130); await v.run(() => lab.set.top([2])); await v.rest(); const f = await v.cut(); eq(Math.round((await v.box('#title')).y - a.y), 112, '没到位'); calm(f, 1, 112, '标题'); calm(f, 2, 112, '最后一块'); await clean(v)
})
test('一块里面插了一段：外面的不动，里面和后面的滑', async open => {
  const v = await open('/flow'); await v.rest(); const t = await v.box('#title'), a = await v.box('#inner'); await v.film('#title', '#inner', '#last'); await sleep(40); await v.run(() => lab.set.mid(true)); await sleep(60); const n = await v.run(() => [...lab.stage.flow.moving.keys()].map(n => n.id)); await v.rest(); const f = await v.cut(), d = (await v.box('#inner')).y - a.y
  ok(d > 20, '白测', d); eq((await v.box('#title')).y, t.y, '标题不该动'); ok(!n.includes('title') && !n.includes('outer') && n.includes('inner') && n.includes('mid'), '滑的不对', n); calm(f, 2, d, '里面一段'); calm(f, 3, d, '最后一块'); await clean(v)
})
// 抓的是：别人家的小部件（图表、编辑器）里面自己会动，引擎又来滑一遍，使用者没有口子关
test('写了 data-still 的一块：里面的不滑、新来的不淡，外面的照样滑', async open => {
  const v = await open('/flow'); await v.rest(); await v.run(() => document.querySelector('#outer').setAttribute('data-still', '')); await v.rest(); await sleep(60); const a = await v.box('#last'); await v.run(() => lab.set.mid(true)); await sleep(60); const n = await v.run(() => [[...lab.stage.flow.moving.keys()].map(n => n.id), getComputedStyle(document.querySelector('#mid')).opacity]); await v.rest()
  ok((await v.box('#last')).y - a.y > 20, '白测'); ok(n[0].includes('last') && !n[0].some(x => ['inner', 'mid'].includes(x)) && n[1] === '1', '里面的也动了', n); await clean(v)
})
test('坐着的圆盘跟着它的位子一起滑，一步不差', async open => {
  const v = await open('/flow'); await v.rest(); eq(await v.run(() => lab.stage.things.get('disc').tray.parentNode.dataset.kSpot), 'disc', '没坐下'); await v.film('.disc', '#seatrow [data-k-spot]'); await sleep(40); await v.run(() => lab.set.top([1])); await v.rest(); const f = await v.cut(), gap = Math.max(...f.filter(x => x[1] && x[2]).map(x => Math.abs(x[1][1] - x[2][1])))
  calm(f, 1, 112, '圆盘'); ok(gap < 1, '圆盘和位子散开了', gap); await clean(v)
})
test('朝一个自己也正在滑的位子飞：照它停稳以后的地方去，只改一次主意', async open => {
  const v = await open('/'); await v.rest(); await sleep(700); await v.tap('#toflow'); await sleep(110); const n = await v.run(() => { lab.set.top([1]); return lab.stage.log.length }); await v.film('.disc'); await v.rest(); const f = await v.cut(), l = await v.run(n => lab.stage.log.slice(n).length, n); ok(l >= 1 && l <= 2, '改了好几次主意', l); ok(most(hops(f)) < 90, '跳了', most(hops(f))); const a = await v.box('.disc'), b = await v.box('.seat'); ok(Math.hypot(a.x - b.x, a.y - b.y) < 1, '没落在位子上', [a, b]); await clean(v)
})
test('圆盘钉在窗口角上：下面的被推开，它一动不动', async open => {
  const v = await open('/flow?fixed'); await v.rest(); await v.film('.disc'); await sleep(40); await v.run(() => { lab.set.top([1]); lab.set.mid(true) }); await v.rest(); const f = await v.cut(); ok(most(hops(f)) < .6, '圆盘动了', most(hops(f))); await clean(v)
})
test('朝钉在窗口上的位子飞，路上又滚了页：不跟着滚走', async open => {
  const v = await open('/?pinned'); await v.rest(); await sleep(700); await v.tap('#toscroll'); await sleep(90); await v.film('.disc'); await v.p.mouse.move(600, 400); for (let i = 0; i < 3; i++) { await v.p.mouse.wheel({ deltaY: 300 }); await sleep(50) } await v.rest(); const f = await v.cut(), a = f[0][1], z = await v.box('.pinned'); ok(await v.run(() => lab.stage.at.body.scrollTop) > 500, '白测，没滚起来'); ok(Math.hypot(a[0] - z.x, a[1] - z.y) > 200, '白测，已经到了', [a, z])
  ok(most(hops(f, 1, 1)) < 90, '跟着滚走了一截', f.map(x => Math.round(x[1][1]))); const b = await v.box('.disc'); ok(Math.hypot(b.x - z.x, b.y - z.y) < 1, '没落在位子上', [b, z]); await clean(v)
})
// 位子挪了，引擎还欠着一次没瞄，就在旧地方坐下：一下跳到新地方。钉在窗口上的位子，流动那一层不替它滑
test('圆盘正要坐下，它那个钉在窗口上的位子换了地方：从眼下滑过去，不跳', async open => {
  const v = await open('/flow'); await v.rest(); await v.run(() => { lab.stage.doors.sways = () => true }); await v.go('/'); await sleep(1300); eq(await v.run(() => !!document.querySelector('.disc').closest('[data-k-air]')), true, '已经坐下了，白测') // 拦着不让坐，等它走完
  await v.film('.disc'); await sleep(60); await v.run(() => { delete lab.stage.doors.sways; lab.stage.aim(); lab.stage.at.body.querySelector('.corner').style.bottom = '224px' }); await v.rest(); const f = await v.cut(), l = f.map(x => x[1][1]), all = l.at(-1) - l[0]; ok(Math.abs(all + 200) < 1, '没换地方，白测', [l[0], l.at(-1)]); calm(f, 1, all, '圆盘'); await clean(v)
})
test('两千行的页：量一遍、晚到一条，都不到一帧', async open => {
  const v = await open('/scroll?lazy&rows=2000'); await v.rest(); await v.run(() => { lab.stage.at.body.scrollTop = 30000 }); await sleep(600); const t = await v.run(async () => { const F = lab.stage.flow, go = f => { const l = []; for (let i = 0; i < 9; i++) { void document.body.offsetHeight; const t = performance.now(); f(); l.push(performance.now() - t) } return l.sort((a, b) => a - b)[4] }; const scan = go(() => F.take()); let check = 0; const own = F.check; F.check = function () { const t = performance.now(), r = own.call(this); check = Math.max(check, performance.now() - t); return r }; lab.set.top([1]); await new Promise(r => setTimeout(r, 300)); delete F.check; return [scan, check] }); ok(t[0] < 8 && t[1] < 16, '太慢', t)
})
test('列表换了次序：各自滑到新的地方', async open => {
  const v = await open('/flow'); await v.rest(); const a = await v.box('#li-一'); await v.film('#li-一'); await sleep(40); await v.run(() => lab.set.order(['四', '三', '二', '一'])); await v.rest(); const f = await v.cut(), b = await v.box('#li-一'); ok(Math.hypot(a.x - b.x, a.y - b.y) > 60, '白测', [a, b]); ok(most(hops(f, 1, 0)) < Math.max(4, Math.abs(a.x - b.x) * .35) && most(hops(f, 1, 1)) < Math.max(4, Math.abs(a.y - b.y) * .35), '跳了', [most(hops(f, 1, 0)), most(hops(f, 1, 1))]); await clean(v)
})
test('小部件只用 CSS 换地方：选中的线、开关里的圆点自己滑过去；挨着字的不滑', async open => {
  const v = await open('/parts'); await v.rest(); await sleep(500)
  const go = async (q, press, far) => { const a = await v.box(q); await v.film(q); await sleep(40); await v.tap(press); await v.rest(); const f = await v.cut(), d = (await v.box(q)).x - a.x; ok(Math.abs(d) > far, q + ' 白测', d); const h = hops(f, 1, 0); ok(most(h) < Math.max(1.6, Math.abs(d) * .35), q + ' 跳了', [most(h), d]); ok(h.filter(x => Math.abs(x) > .05).length > 5, q + ' 没滑', h.length) }
  await go('#line', '#tb', 20); await go('#line', '#ta', 20); await go('#knob', '#flip', 10); await go('#knob', '#flip', 10); await go('#bead', '#box', 10)
  const a = await v.box('#heart'); await v.film('#heart'); await sleep(40); await v.tap('#count'); await v.rest(); const f = await v.cut(), d = (await v.box('#heart')).x - a.x; ok(Math.abs(d) > 5, '白测', d); ok(hops(f, 1, 0).filter(x => Math.abs(x) > .05).length === 1, '挨着字的图标自己滑了，会盖住字', hops(f, 1, 0).filter(Boolean)); await clean(v)
})
test('字变长，旁边的按钮滑过去', async open => {
  const v = await open('/flow'); await v.rest(); const a = await v.box('#after'); await v.film('#after'); await sleep(40); await v.run(() => lab.set.text('这一次长了很多很多')); await v.rest(); const f = await v.cut(), d = (await v.box('#after')).x - a.x; ok(d > 60, '白测', d); ok(most(hops(f, 1, 0)) < d * .35, '跳了', most(hops(f, 1, 0))); await clean(v)
})
test('滚下去以后，上面来了一条：眼前的不动，滚动补上', async open => {
  const v = await open('/scroll'); await v.rest(); await v.run(() => { lab.stage.at.body.scrollTop = 1500 }); await sleep(400); const s = await v.run(() => lab.stage.at.body.scrollTop); await v.film('[data-row="35"]'); await sleep(40); await v.run(() => lab.set.top([1])); await sleep(500); const f = await v.cut(); ok(most(hops(f)) < 1, '眼前的动了', most(hops(f))); eq(await v.run(() => lab.stage.at.body.scrollTop) - s, 112, '滚动没补上')
})
test('屏幕外先估高矮的长列表：来回滚，眼前的不跳', async open => {
  const v = await open('/scroll?lazy'); await v.rest(); await v.run(() => { lab.stage.at.body.scrollTop = 6000 }); await sleep(500); await v.p.mouse.move(400, 400); const bad = []
  for (let i = 0; i < 10; i++) { const a = await v.run(() => { const n = [...document.querySelectorAll('[data-row]')].find(n => { const r = n.getBoundingClientRect(); return r.top > 300 && r.top < 500 }); return [n.dataset.row, n.getBoundingClientRect().y, lab.stage.at.body.scrollTop] }); await v.p.mouse.wheel({ deltaY: -120 }); await sleep(350); const y = await v.run(r => document.querySelector(`[data-row="${r}"]`).getBoundingClientRect().y, a[0]); if (Math.abs(y - a[1] - 120) > 2) bad.push([a, y]) } eq(bad, [], '滚一格，眼前的没有正好挪一格')
})
test('使用者自己用 CSS 过渡改高：跟着它走，不另外滑', async open => {
  const v = await open('/flow', { size: [1200, 640] }); await v.rest(); const y = (await v.box('#last')).y, off = await v.run(async () => { const n = document.querySelector('#last'), out = []; lab.set.fold(true); for (const end = performance.now() + 500; performance.now() < end;) { await new Promise(requestAnimationFrame); out.push(getComputedStyle(n).translate) } return out }); eq(off.filter(x => x !== 'none'), [], '另外滑了'); ok((await v.box('#last')).y - y > 60, '白测'); await v.rest(); await clean(v)
})
test('别人一帧一帧地改高：不掺和，不落在后面', async open => {
  const v = await open('/flow'); await v.rest(); const off = await v.run(async () => { const n = document.querySelector('#tall'), l = document.querySelector('#last'), out = []; for (let i = 0; i < 40; i++) { n.style.height = 40 + i * 4 + 'px'; await new Promise(requestAnimationFrame); const t = getComputedStyle(l).translate; out.push(t === 'none' ? 0 : parseFloat(t.split(' ')[1])) } return out }); ok(Math.max(...off.slice(20).map(Math.abs)) < 3, '一直落在后面', off); await v.rest(); await clean(v)
})
test('改窗口大小：当场换，不滑', async open => {
  const v = await open('/flow', { size: [1200, 800] }); await v.rest(); await v.p.setViewport({ width: 760, height: 800 }); await sleep(80); const n = await v.run(() => lab.stage.flow.moving.size); eq(n, 0, '滑了'); await v.p.setViewport({ width: 1200, height: 800 }); await sleep(300); await clean(v)
})
test('系统里开了“减少动态效果”：不滑，只淡', async open => {
  const v = await open('/flow', { before: p => p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]) }); await v.rest(); await v.run(() => lab.set.top([1])); await sleep(50); const n = await v.run(() => [...lab.stage.flow.moving.keys()].map(n => n.id)); eq(n, ['notice-1'], '不对'); await v.rest(); await clean(v)
})
test('整页跟着窗进来：位子以外的一块块进来，离得越远越晚', async open => {
  const v = await open('/'); await v.rest(); await sleep(900); await v.run(() => { lab.stage.slow(4); lab.soon(60, () => lab.film('#s1', '#s2', '#s3')) }); await v.tap('[data-k-door=a]>[data-k-link]', [.5, .1]); await v.p.waitForFunction(() => lab.reel?.at(-1)?.[3]?.[4] > .9); await v.run(() => { lab.stage.slow(1) }); const f = await v.cut(), at = k => f.find(x => x[k]?.[4] > .5)?.[0]; ok(f[0].slice(1).every(x => x?.[4] < .5), '一开头就露出来了，没有分先后；也可能是录晚了', f[0].slice(1).map(x => x?.[4])); ok(at(1) && at(2) && at(3) && at(1) <= at(2) && at(2) <= at(3) && at(3) > at(1), '没有先后', [at(1), at(2), at(3), f.slice(0, 4)]); await v.rest(); await clean(v, 1)
})
test('歌曲页开着，通知晚到：位子和下面的一起滑；路上到的、停稳了到的都一样', async open => {
  for (const ms of [120, 1600]) { const v = await open('/?late=' + ms); await v.rest(); await sleep(600); await v.tap('[data-k-door=a]>[data-k-link]', [.5, .1]); await sleep(ms > 1000 ? 1400 : 30); await v.film('#s1', '#s2'); await sleep(ms > 1000 ? 800 : 700); await v.rest(); const f = (await v.cut()).slice(1); if (ms > 1000) { calm(f, 1, 112, '段落'); calm(f, 2, 112, '听后感') } else ok(most(hops(f, 1).slice(3)) < 40, '段落跳了', most(hops(f, 1).slice(3))); const s = await v.run(() => { const at = lab.stage.at.body, n = at.querySelector('[data-k-spot=a] [data-k-box] [data-face=a]').getBoundingClientRect(), p = at.querySelector('[data-k-spot=a]').getBoundingClientRect(); return [n.x - p.x, n.y - p.y] }); ok(s.every(x => Math.abs(x) < 1), '没坐准', s); await clean(v, 1) }
})
test('主线程一直忙着，主视觉还在飞就滚：录屏里主视觉和页里的一直差那么多', async open => {
  const v = await open('/', { size: [1200, 800] }); await v.p.addStyleTag({ content: '#flow{min-height:3000px}#flow::after{content:"";position:absolute;left:900px;top:560px;width:26px;height:26px;background:#f0f}' }); await v.rest(); await v.go('/flow'); await sleep(230); await v.run(() => { lab.stage.slow(5000) }); await sleep(200)
  eq(await v.run(() => { const T = lab.stage.things.get('disc'), n = document.createElement('div'); n.style.cssText = 'position:absolute;left:120px;top:30px;width:26px;height:26px;background:#0f0'; T.tray.append(n); return [T.goal.kind, !!T.tray.closest('[data-k-air]')] }), ['spot', true], '没在路上，白测'); const o = await apart(v, [1130, 400], 300); ok(o.帧 > 12 && o.滚了 > 100, '没滚起来，白测', o); ok(o.差 < 2, '错开了', o)
})
