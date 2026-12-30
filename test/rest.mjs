// 其余的：页签、出错、换深浅色、放慢、写过字的页、网址、重活
import { eq, hops, most, ok, sleep } from './lab.mjs'
export const T = new Map(), test = (name, f, ms = 20000) => T.set(name, [f, ms])
const at = v => v.run(() => [lab.stage.at.key, location.pathname]), link = id => `[data-k-door=${id}]>[data-k-link]`

test('页签：新的从自己那边来，旧的往自己那边走；下面的滑过去；旧的不先窜一下', async open => {
  const v = await open('/tools'); await v.rest(); const a = await v.box('#pa'), low = await v.box('#below'); await v.film('#pa', '#pb', '#below'); await sleep(40); await v.run(() => lab.set.tab('b')); await sleep(700); await v.rest(); const f = await v.cut(), b = f.filter(x => x[2]?.[2])
  ok(b[0][2][0] > a.x + 30 && Math.abs(b.at(-1)[2][0] - a.x) < 1, '新的不是从右边来', [a.x, b[0][2], b.at(-1)[2]]); const old = f.filter(x => x[1]?.[2] && x[1][4] > .02 && x[1][4] < 1); const l = f.filter(x => x[1]?.[2]); ok(l.at(-1)[1][0] < a.x - 30, '旧的没往左边走', l.at(-1)[1]); ok(Math.max(...l.map(x => Math.abs(x[1][1] - a.y))) < 1, '旧的窜了一下', l.map(x => x[1][1]).slice(0, 8))
  const d = (await v.box('#below')).y - low.y; ok(d < -80, '白测', d); ok(most(hops(f, 3)) < Math.abs(d) * .35, '下面的跳了', most(hops(f, 3)))
  await v.film('#pa', '#pb'); await v.run(() => lab.set.tab('a')); await sleep(90); await v.run(() => lab.set.tab('b')); await v.rest(); const g = await v.cut(), h = g.filter(x => x[2]?.[2]); ok(most(hops(h, 2, 0)) < 12 && most(hops(h, 2, 1)) < 5, '切到一半切回来，跳了', [most(hops(h, 2, 0)), most(hops(h, 2, 1)), h.slice(0, 12).map(x => x[2].slice(0, 2))])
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
  const v = await open('/tools'); await v.rest(); await sleep(600); const t = await v.run(async () => { const n = document.querySelector('#busy'); let first = 0; const seen = () => { const a = document.getAnimations().find(a => !a.animationName && !a.transitionProperty && a.startTime !== null); if (a && !first) first = performance.now(); else if (!first) requestAnimationFrame(seen) }; let frame = 0; const t0 = performance.now(); requestAnimationFrame(() => { frame = performance.now(); seen() }); n.click(); while (!lab.after) await new Promise(r => setTimeout(r, 5)); return [first - t0, lab.after - t0, frame - t0] }); ok(t[0] > 0 && t[1] >= t[2] && t[1] < 80, '重活不是在头一帧以后才做的', t); await v.rest(); eq((await at(v))[0], '/chip', '没走')
})
test('链接的几种特例：搜索表单归我们，下载和另开一页的不管，离开能拦住', async open => {
  const v = await open('/links'); await v.rest(); await v.run(() => { window.mark = 1 }); await (await v.p.createCDPSession()).send('Browser.setDownloadBehavior', { behavior: 'deny' }); const here = () => v.run(() => [window.mark, lab.stage.at.url.pathname, location.pathname])
  await v.tap('#down'); await sleep(300); eq(await here(), [1, '/links', '/links'], '下载链接被当成换页'); const other = v.p.browser().waitForTarget(t => t.type() === 'page' && new URL(t.url()).pathname === '/flow', { timeout: 5000 }); await v.tap('#blank'); await (await (await other).page()).close(); await v.p.bringToFront(); eq(await here(), [1, '/links', '/links'], '另开一页的，这一页也走了')
  await v.run(() => { window.block = true; navigation.addEventListener('navigate', e => { if (window.block && e.cancelable) e.preventDefault() }) }); await v.tap('#leave'); await sleep(300); await v.rest(); eq(await here(), [1, '/links', '/links'], '没拦住'); eq((await v.left()).anims, 0, '拦住了还在动'); await v.run(() => { window.block = false })
  await v.tap('#search'); await v.rest(); eq([...await here(), await v.run(() => [location.search, lab.stage.at.body.querySelector('#find h1').textContent])], [1, '/find', '/find', ['?q=' + encodeURIComponent('豆腐'), '找“豆腐”']], '搜索表单没归我们')
  eq(await v.run(() => [...lab.stage.pages.values()].find(p => p.url.search === '?q=x')?.body.querySelector('#find h1').textContent), '找“x”', '改写了预备的页')
})
test('滚到才触发的（IntersectionObserver）照常；提前渲染的页里写 autoFocus，不抢眼前这一页的焦点', async open => {
  const v = await open('/links'); await v.rest(); await v.run(() => { document.querySelector('#q').focus(); lab.stage.prepare('/find?q=x') }); await sleep(900); eq(await v.run(() => [document.activeElement.id, !!lab.stage.pages.get('/find')?.laid, lab.n.deep ?? 0]), ['q', true, 0], '没备好，或者抢了焦点'); const n = () => v.run(() => [lab.n.near ?? 0, lab.n.deep ?? 0]); await v.run(() => { const b = document.querySelector('[data-page]:has(#links)'), r = [...b.querySelectorAll('p')].at(-1).getBoundingClientRect(); b.scrollTo(0, r.top - innerHeight - 150) }); await sleep(300); eq(await n(), [1, 0], '差 150 像素露出来：提前 300 的该触发，照窗口的不该'); await v.run(() => { document.querySelector('[data-page]:has(#links)').scrollTo(0, 1e5) }); await sleep(300); eq(await n(), [1, 1], '滚到了没触发')
})
test('眼前的链接多过六个：备离鼠标最近的六页；鼠标挪远了，换成那边的', async open => {
  const v = await open('/many', { size: [1280, 800] }), ready = () => v.run(() => [...lab.stage.pages.values()].filter(P => P.laid && !P.since).map(P => +P.key.slice(6)).sort((a, b) => a - b)), to = async i => { const b = await v.box(`#many a:nth-child(${i})`); await v.p.mouse.move(b.x - 20, Math.min(b.y + b.h / 2, 795)); await sleep(1500) }; await v.rest() // 停在链接旁边的空处（第 20 个有一半在窗口外，夹在里面）：压在链接上，光是“指着的先备”也会带出一轮
  await to(1); const a = await ready(); await to(20); const z = await ready(); eq([a, z], [[1, 2, 3, 4, 5, 6], [15, 16, 17, 18, 19, 20]], '备的不是最近的六页')
})
test('点名要备的，眼前再多链接也不挤掉；用键盘走到哪，备哪附近的六页', async open => {
  const v = await open('/many'), ready = () => v.run(() => [...lab.stage.pages.values()].filter(P => P.laid && !P.since).map(P => P.key.replace('/many/', '')).sort((a, b) => a - b)); await v.rest(); await v.run(() => { lab.stage.prepare('/links') }); const b = await v.box('#many a:nth-child(1)'); await v.p.mouse.move(b.x - 20, b.y + b.h / 2); await sleep(1500)
  await v.run(() => { document.querySelector('#many a:nth-child(19)').focus() }); await v.p.keyboard.press('Tab'); eq(await v.run(() => document.activeElement.textContent), '第 20 个', '没走到，白测'); await sleep(1500); const z = await ready(); eq([z.includes('/links'), z.filter(k => k !== '/links')], [true, ['15', '16', '17', '18', '19', '20']], '不对（点名的还在不在、备了哪几页）')
})
test('写在 Stage 外面的链接，指到了就提前渲染', async open => {
  const v = await open('/parts?aside'), laid = () => v.run(() => !!lab.stage.pages.get('/links')?.laid); await v.rest(); await sleep(1200); eq(await laid(), false, '没指就渲染了'); const b = await v.box('#aside a'); await v.p.mouse.move(b.x + b.w / 2, b.y + b.h / 2); await sleep(900); eq(await laid(), true, '指了也没备')
})
test('链接包着的 Thing：点链接里别处、按回车，它都飞过去；飞过去的身上没有链接', async open => {
  const v = await open('/tools'), seat = () => v.run(() => { const n = document.querySelector('#lidpage [data-k-spot] #lidface'); return [n?.mark, !!n?.closest('a')] }); await v.rest(); await sleep(1200); await v.run(() => { document.querySelector('#lidface').mark = 1 })
  for (const by of ['点空处', '按回车']) { const a = await v.box('#lidface'); await v.film('[data-k-air] #lidface'); if (by === '点空处') await v.tap('#wrap', [.9, .5]); else { await v.run(() => { document.querySelector('#wrap').focus() }); await v.p.keyboard.press('Enter') } await v.rest(); const f = (await v.cut()).filter(x => x[1]), z = await v.box('#lidface'); eq(await seat(), [1, false], by + '：没坐进去'); ok(f.filter(x => Math.hypot(x[1][0] - a.x, x[1][1] - a.y) > 3 && Math.hypot(x[1][0] - z.x, x[1][1] - z.y) > 3).length > 5, by + '：不是飞过去的', [a, z, f.length]); await v.back(); await v.rest() }
})
test('链接包着的 Thing，那一页还没来：点链接里别处，它马上应一下；包了两样的，点哪样哪样应', async open => {
  for (const [at, id] of [[[.9, .5], 'rim'], [null, 'lid']]) { const v = await open('/tools?ahead=no'); await v.rest(); await v.film('[data-k-air] #rimface', '[data-k-air] #lidface'); await (at ? v.tap('#wrap', at) : v.tap('#lidface')); await sleep(200); const f = await v.cut(), up = ['rim', 'lid'].filter((_, i) => f.some(x => x[i + 1])); eq([up, await v.run(() => !!lab.stage.at.laid)], [[id], false], '应的不对，或者那一页已经来了'); const w = f.map(x => x[1 + (id === 'lid')]?.[2]).filter(Boolean); ok(Math.max(...w) / Math.min(...w) > 1.01, '没有应', w); await v.rest() }
})
