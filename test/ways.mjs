// 来去表：照哪一行走、返回去哪、漏写当场报；单独调一条路；跟着一个值动；停稳的通知；认不全的浏览器照样能用
import { eq, ok, serve, sleep } from './lab.mjs'
export const APP = 'ways', T = new Map(), test = (name, f, ms = 20000) => T.set(name, [f, ms])
const at = v => v.run(() => [location.pathname, navigation.currentEntry.index, navigation.entries().length]), back = v => v.run(() => document.querySelector('[data-k-page] #back') && lab.stage.at.body.querySelector('#back')?.textContent)
// 停稳：不管一直跟着值动的那几样，它们本来就不停
const start = async (open, url = '/', o) => { const v = await open(url, { size: [1200, 800], ...o }); v.rest = async (ms = 6000) => { await sleep(60); const t = Date.now(); while (await v.run(() => lab.stage.beat || lab.stage.doors.busy)) { ok(Date.now() - t < ms, '停不下来', await v.state()); await sleep(40) } }; await v.rest(); return v }
// 路上：旧的、新的那一页的 main，头几帧各在哪、多淡
const main = id => `main#${id}`, frames = (f, k) => f.filter(x => x[k]?.[2]), go = async (v, a, b, act) => { await v.film(main(a), main(b)); await sleep(30); await act(); await v.rest(); const f = await v.cut(), i = f.findIndex(x => x[2]?.[2] && x[2][4] !== undefined && f.length); return { f, old: frames(f, 1), fresh: frames(f, 2), i } }
const page = (v, key) => v.run(key => { const P = lab.stage.pages.get(key), t = lab.stage.now(); return P && Object.fromEntries(['x', 'y', 'scale', 'opacity'].map(k => [k, P.el.cells.has(k) ? P.el.cell(k).y(t) : null])) }, key)

test('并排：新的从右边来，旧的往左边走；返回反着；同一种页照 rel=prev', async open => {
  const v = await start(open), x0 = 0, a = await go(v, 'home', 'search', () => v.tap('#to-search')); eq(await at(v), ['/search', 1, 2], '没过去'); ok(Math.max(...a.fresh.map(x => x[2][0])) > 60 && Math.min(...a.old.map(x => x[1][0])) < -20 && Math.abs(a.fresh.at(-1)[2][0] - x0) < .5, '不是从右边来', [a.fresh[0], a.old.at(-1)])
  const b = await go(v, 'search', 'home', () => v.tap('#back')); eq(await at(v), ['/', 0, 2], '没回去，或者多添了一步'); ok(Math.min(...b.fresh.map(x => x[2][0])) < -60 && Math.max(...b.old.map(x => x[1][0])) > 20, '返回不是反着的', [b.fresh[0], b.old.at(-1)])
  await v.tap('.card:nth-child(2) h2'); await v.rest(); const x = async f => { await f(); await sleep(50); const p = await v.run(() => { const s = lab.stage; return s.at.el.cell('x').y(s.now()) }); await v.rest(); return Math.sign(p) }; eq([await x(() => v.tap('#next')), await x(() => v.tap('#prev')), await x(() => v.back()), await x(() => v.back())], [1, -1, 1, -1], '左右不对')
})
test('长大：卡片和整页是同一份，表上只写一次；从整页点首页的链接，也收回那张卡片', async open => {
  const v = await start(open), card = '[data-k-door="/dishes/tofu"]', a = await v.box(card); eq(await v.run(q => [document.querySelectorAll('.card .face').length, document.querySelector(q + ' h2').textContent], card), [3, '家常豆腐'], '卡片没照表画'); await v.tap(card + ' .like'); await v.tap(card + ' h2'); await v.rest()
  eq(await v.run(() => { const n = [...lab.stage.at.body.querySelectorAll('.big .like')].find(n => n.checkVisibility({ visibilityProperty: true })); return [location.pathname, n?.textContent, getComputedStyle(lab.stage.at.body.querySelector('.big h2')).fontSize] }), ['/dishes/tofu', '赞 1', '44px'], '整页里不是同一份'); await v.film(card, '[data-k-win]>[data-k-pane=tl]'); await v.tap('#to-home'); await sleep(60); eq(await v.run(() => document.querySelectorAll('[data-k-win]').length), 1, '没有收回去'); await v.rest(); const b = await v.box(card); ok(Math.abs(a.x - b.x) < 1 && Math.abs(a.w - b.w) < 1, '没收回原处', [a, b])
  const w = await start(open, '/dishes/tofu'); eq(await w.run(() => [lab.stage.at.body.querySelectorAll('.big .face').length, lab.stage.at.body.querySelector('.big h2').textContent, lab.stage.at.body.querySelector('#back').textContent]), [1, '家常豆腐', '回home'], '直接打开的不对')
})
test('带路：旧页朝它缩，它从这一处走到那一处，新的内容从它旁边由近到远；返回也是', async open => {
  const v = await start(open, '/dishes/noodles'); await v.film('.timer', '#cook h1', '#cook .step:last-child'); await sleep(30); await v.tap('#to-cook'); await sleep(120); const mid = await page(v, '/dishes/noodles'); await v.rest(); const f = await v.cut(), first = f.filter(x => x[2]?.[2] && x[3]?.[2]).map(x => x[2][4] - x[3][4]) // 每一帧里，近的比远的多显出来多少
  ok(mid.scale < .99 && mid.scale > .93, '旧页没有缩', mid); const w = f.map(x => x[1][2]); ok(w.at(-1) > w[0] * 2.5 && w.filter(x => x > w[0] * 1.2 && x < w.at(-1) * .9).length > 4, '计时器没有走过去', [w[0], w.at(-1)]); ok(Math.max(...first) > .04 && Math.min(...first) > -.02, '近的没有先来', [Math.max(...first), Math.min(...first)]); const t0 = await v.box('.timer'); ok(Math.abs(t0.w - 360) < 1, '没坐进位子', t0)
  await v.film('.timer'); await v.tap('#back'); await sleep(100); const out = await page(v, '/dishes/noodles/cook'); await v.rest(); const g = (await v.cut()).map(x => x[1][2]); ok(out.scale < .995, '返回时正走的那页没有缩', out); ok(Math.abs(g.at(-1) - 120) < 1 && g.filter(x => x > 130 && x < 350).length > 4, '计时器没走回去', [g[0], g.at(-1)])
})
test('自己写两头：从 enter 进来，退到 leave；返回倒着，正走的压在上面', async open => {
  const v = await start(open), a = await go(v, 'home', 'note', () => v.tap('#to-note')); ok(a.fresh[0][2][0] > 900 && Math.min(...a.old.map(x => x[1][0])) < -250, '两头不对', [a.fresh[0][2], a.old.at(-1)[1]])
  await v.tap('#back'); await sleep(130); const s = await v.run(() => { const z = k => +lab.stage.pages.get(k).box.style.zIndex, n = lab.stage.pages.get('/notes/salt').box.querySelector('main').getBoundingClientRect(); return [z('/notes/salt') > z('/'), n.x > 20, document.elementFromPoint(n.x + 30, 400)?.closest('main')?.id, lab.stage.at.key] }); eq(s, [true, true, 'home', '/'], '返回时盖反了，或者点不到要回的那页'); await v.rest(); ok(Math.abs((await v.box(main('home'))).x) < .1, '没停到原处')
})
test('返回：从哪来回哪去；直接打开的照 direct；付完款回首页；最外面没有返回；字能写成函数', async open => {
  const v = await start(open); eq(await back(v), null, '最外面一页有返回'); await v.tap('#to-search'); await v.rest(); await v.tap('[data-k-door="/dishes/soup"] h2'); await v.rest(); eq(await back(v), '回search', '不认得从哪来'); await v.tap('#back'); await v.rest(); eq(await at(v), ['/search', 1, 3], '没退那一步')
  await v.go('/dishes/tofu'); await v.rest(); await v.tap('#to-pay'); await v.rest(); await v.tap('#to-done'); await v.rest(); await v.tap('#back'); await v.rest(); eq(await at(v), ['/', 0, 5], '付完款没回首页')
  const w = await start(open, '/dishes/tofu/cook'); await w.tap('#back'); await w.rest(); eq([await at(w), await back(w)], [['/dishes/tofu', 0, 1], '回home'], '直接打开的，没回上一级，或者多添了一步'); await w.tap('#back'); await w.rest(); eq(await at(w), ['/', 0, 1], '再往上不对'); eq(await w.run(() => lab.stage.returns()), null, '最外面还能返回')
})
test('顶栏回首页：从深一层的页点，不用另写，算往回走；首页从哪都能来，不催它放返回', async open => {
  const v = await start(open, '/dishes/tofu'); await v.tap('#to-cook'); await v.rest(); await v.film(main('cook'), main('home')); await v.go('/'); await sleep(60); eq(await v.run(() => [lab.stage.step.way.kind, lab.stage.step.dir]), ['rise', -1], '不是往回走'); await v.rest(); const f = await v.cut(); eq(await v.run(() => location.pathname), '/', '没过去'); ok(Math.max(...frames(f, 1).map(x => x[1][1])) > 2, '走的那页没有沉下去', frames(f, 1).at(-1)); await sleep(1200); eq(v.said, [], '说了不该说的')
})
test('没写的路：开发时点了不走，说缺哪一行；正式构建里照走，只是淡', async open => {
  const v = await start(open, '/?stray', { quiet: true }); await v.tap('#to-share'); await sleep(200); eq((await at(v))[0], '/', '走了'); ok(v.said.some(s => s.includes('在 share 的 ways 里加一行：home:')), '没说缺哪一行', v.said)
  eq(await v.run(() => { const m = u => lab.site.match(u), k = (a, b, o) => lab.site.step(m(a), m(b), o).known; return [k('/bad', '/search'), k('/bad', '/search', { back: true }), k('/search', '/bad'), k('/bad', '/')] }), [false, true, true, true], '写着哪一页都能来的，从它去的那些页没写也不说')
  const srv = await serve(process.argv[2], { app: 'ways', dev: false }); try { const w = await start(open, srv.url + '/?stray'), a = await go(w, 'home', 'share', () => w.tap('#to-share')); eq((await at(w))[0], '/share', '正式构建里走不了'); ok(a.fresh.every(x => Math.abs(x[2][0]) < .5 && Math.abs(x[2][1]) < .5), '不只是淡', a.fresh[0]); } finally { srv.close() }
}, 30000)
test('表写错了：几处一次报全；没放返回、位子和表对不上，停稳以后说', async open => {
  const v = await start(open, '/', { quiet: true }), s = await v.run(() => lab.wrong()); for (const w of ['13 处', '只认 "100%"', '绕了一圈', '页 home 没写 why', '从 / 写起', '没写直接打开网址时怎样', '从 "nowhere" 来', '一模一样', '要 :x', '没有给组件', '写的不是 grow', 'things 里没有 clock', '没有一页是最外面的']) ok(s.includes(w), '没报：' + w, s)
  const told = async (url, act, word) => { const v = await start(open, url, { quiet: true }); await act?.(v); await v.rest(); for (let i = 0; i < 50 && !v.said.some(s => s.includes(word)); i++) await sleep(100); ok(v.said.some(s => s.includes(word)), `没说“${word}”`, v.said) }; await told('/share?noback', null, '页 share 里没有 <Back>'); await told('/search?shy', null, 'timer 在 search 有位子，页里没找到')
}, 30000)
test('网址不对、一页出错：换成表里写的那一页，都有路回去', async open => {
  const v = await start(open, '/nothing/here'); eq(await v.run(() => lab.stage.at.body.querySelector('main').id), 'missing', '不是那一页'); await v.tap('#back'); await v.rest(); eq(await at(v), ['/', 0, 1], '回不去')
  const w = await start(open, '/', { quiet: true }); await w.tap('#to-bad'); await w.rest(); eq(await w.run(() => [location.pathname, lab.stage.at.body.querySelector('main').id]), ['/bad', 'broken'], '没换成出错页'); await w.tap('#back'); await w.rest(); eq(await at(w), ['/', 0, 2], '出错页回不去')
  const x = await start(open, '/?nobroken', { quiet: true }); await x.tap('#to-bad'); await sleep(1200); await x.rest(); eq((await at(x))[0], '/', '没写出错页的，没退回来')
}, 30000)
test('漏写为什么：开合的一块、会飞的一样，开发时报', async open => {
  for (const [q, word] of [['nowhy', 'Panel 没写 why'], ['nowhy2', 'Thing "x" 没写 why']]) { const v = await open('/tools?' + q, { quiet: true }); await sleep(300); ok(v.said.some(s => s.includes(word)), '没报：' + word, v.said) }
})
test('只调一条路：写了 slow 的慢，别的照旧；写了 shrink 的缩得多；glide 起步更缓', async open => {
  const time = async (url, tap) => { const v = await start(open, url); await sleep(900); const t = Date.now(); await v.tap(tap); await v.rest(9000); const a = Date.now() - t; const u = Date.now(); await v.tap('#back'); await v.rest(9000); return [a, Date.now() - u] }
  const [a, b] = [await time('/', '#to-search'), await time('/?slowly', '#to-search')]; ok(b[0] > a[0] * 1.8 && b[1] > a[1] * 1.8, '没慢下来', [a, b]); const [c, d] = [await time('/', '#to-tools'), await time('/?slowly', '#to-tools')]; ok(d[0] < c[0] * 1.5, '没写的那条也慢了', [c, d]); const e = await time('/?allslow', '#to-tools'); ok(e[0] > c[0] * 1.8 && e[1] > c[1] * 1.8, '写在 manners 上的 slow 没管用', [c, e])
  const far = async q => { const v = await start(open, '/dishes/noodles' + q); await v.tap('#to-cook'); let m = 1; for (let i = 0; i < 12; i++) { m = Math.min(m, (await page(v, '/dishes/noodles')).scale ?? 1); await sleep(25) } await v.rest(9000); return m }; const [s, z] = [await far(''), await far('?shrink')]; ok(s > .93 && z < .75, 'shrink 没管用', [s, z])
  // 计时器可能晚醒，三次都从各自的轨迹起点量。等到这一页实际开始进场再取样。
  const early = async q => {
    const v = await start(open, '/' + q)
    await sleep(900)
    return v.run(() => new Promise(resolve => {
      const s = lab.stage, aim = s.aim, c = s.pages.get('/').el.cell('x')
      s.aim = function (...args) {
        const result = aim.apply(this, args)
        if (s.at.key === '/search' && s.at.phase === 'shown') {
          delete s.aim
          resolve([40, 400].map(d => c.y(c.base.t0 + d) / -96))
        }
        return result
      }
      document.querySelector('#to-search').click()
    }))
  }
  const [p, g, h] = [await early(''), await early('?glide'), await early('?allglide')]; ok([g, h].every(g => g[0] < p[0] * .8 && g[1] > .85), 'glide 没管用', [p, g, h])
}, 60000)
test('连点：平常第二下不算；写了 repeat 的算', async open => {
  const twice = async q => { const v = await start(open, '/' + q); await sleep(900); const b = await v.box('#to-tools'); const n = await v.run(() => { window.hits = 0; addEventListener('click', () => { window.hits++ }) }); void n; await v.p.mouse.click(b.x + 5, b.y + 5); await sleep(140); await v.p.mouse.click(b.x + 5, b.y + 5); await v.rest(); return v.run(() => window.hits) }; eq([await twice(''), await twice('?repeat')], [1, 2], '算得不对')
})
// 抓的是：新页还偏在旁边，第二下落在空白上，被当成习惯双击，连按“下一天”丢一半
test('并排的页连按“下一天”：新页还偏在旁边，也按一下算一下；写了 repeat 的一样', async open => {
  const l = [], gaps = [90, 120, 160, 200, 300]; for (const gap of gaps) { const v = await start(open, '/days/1'), b = await v.box('#next'), at = [b.x + b.w / 2, b.y + b.h / 2]; await v.run(() => { for (const n of [2, 3, 4, 5]) lab.stage.prepare('/days/' + n) }); await sleep(900); for (let i = 0; i < 4; i++) { await v.p.mouse.click(...at); await sleep(gap) } await v.rest(); l.push(await v.run(() => location.pathname)) } eq(l, gaps.map(() => '/days/5'), '丢了几下')
  const v = await start(open, '/days/1'), b = await v.box('#buy'); await sleep(600); await v.p.mouse.click(b.x + 20, b.y + b.h / 2); await sleep(120); await v.p.mouse.click(b.x + 20, b.y + b.h / 2); await v.rest(); eq(await v.run(() => location.pathname), '/pay', '习惯双击的，第二下又点走了')
}, 40000)
test('跟着拍子动：一起一伏，不重新渲染；主线程忙着也照走；藏起来、系统少动就停', async open => {
  const v = await start(open, '/tools'), n0 = await v.run(() => lab.drawn); await v.film('#beat', '#wave'); await sleep(1300); const f = await v.cut(), h = f.map(x => x[1][3]), y = f.map(x => x[1][1] + x[1][3]), w = f.map(x => x[2][2]); ok(Math.max(...h) > 92 && Math.min(...h) < 82 && Math.max(...h) < 97, '大小没跟着', [Math.min(...h), Math.max(...h)]); ok(Math.max(...y) - Math.min(...y) > 6, '位置没跟着', [Math.min(...y), Math.max(...y)]); ok(Math.max(...w) > 90 && Math.min(...w) < 82, '没有转', [Math.min(...w), Math.max(...w)]); eq(await v.run(() => lab.drawn), n0, '重新渲染了')
  eq(await v.run(() => document.querySelector('#beat').getAnimations().length > 0), true, '没交给浏览器放'); const n = () => v.run(() => lab.stage.E.values.size), had = await n(); await v.run(() => lab.set.on(false)); await sleep(60); eq(await n(), had - 1, '拿走以后没收拾')
  await v.tap('#back'); await v.rest(); await sleep(300); eq(await v.run(() => [lab.stage.E.values.size, lab.stage.E.sources.size]), [0, 0], '那一页藏起来了，还在跟着'); await v.tap('#to-tools'); await v.rest(); await v.film('#beat'); await sleep(700); const g = (await v.cut()).map(x => x[1][3]); ok(Math.max(...g) > 92, '回来以后不跟了', Math.max(...g))
  const calm = await start(open, '/tools', { before: p => p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]) }); await calm.film('#beat'); await sleep(600); const c = (await calm.cut()).map(x => x[1][3]); ok(Math.max(...c) - Math.min(...c) < .1, '系统设了少动，还在动', [Math.min(...c), Math.max(...c)])
}, 30000)
test('跟着每帧读的值、跟着一个数；路上才多出来的一种变化，也接得上', async open => {
  const v = await start(open, '/tools'), look = q => v.run(q => { const n = document.querySelector(q), c = getComputedStyle(n), r = n.getBoundingClientRect(); return [Math.round(r.width), c.filter, +(+c.opacity).toFixed(2), Math.round(r.x)] }, q), a = await look('#live'), x0 = (await look('#num'))[3], y0 = (await v.box('#more')).y; eq(a.slice(0, 3), [80, 'brightness(1)', 1], '起头不对'); await v.run(() => { lab.level = .5 }); await sleep(400); eq((await look('#live')).slice(0, 3), [120, 'brightness(1.5)', .75], '没跟上'); const y = (await v.box('#more')).y - y0; ok(y > 15 && y < 20.5, '后来才多出来的那样没有动', y)
  await v.film('#num'); await v.run(() => lab.set.n(100)); await sleep(700); const f = (await v.cut()).map(x => x[1][0] - x0); ok(Math.abs(f.at(-1) - 100) < 1 && f.filter(x => x > 5 && x < 95).length > 5, '数变了没有滑过去', [f[0], f.at(-1)])
})
test('一直在的东西跟着拍子，换页也不断；没有它的页上停下', async open => {
  const v = await start(open, '/?moves'), n = () => v.run(() => lab.stage.E.values.size); await v.film('.timer'); await sleep(900); const f = (await v.cut()).map(x => x[1][2]); ok(Math.max(...f) > 138 && Math.min(...f) < 124, '没跟着', [Math.min(...f), Math.max(...f)]); eq(await n(), 1, '')
  await v.tap('[data-k-door="/dishes/noodles"] h2'); await v.rest(); await v.film('.timer'); await sleep(900); const g = (await v.cut()).map(x => x[1][2]); ok(Math.max(...g) > 138, '换了页就不跟了', Math.max(...g)); await v.tap('#to-pay'); await v.rest(); await sleep(200); eq(await n(), 0, '看不见了还在跟')
})
test('停稳的通知：到了、停稳了才是；离开就不是；背后备着的不是', async open => {
  const v = await start(open), on = () => v.run(() => [...document.querySelectorAll('.arrived')].map(n => [n.closest('main').id, n.dataset.on].join())); await sleep(900); eq(await on(), ['home,1', 'tools,0'], '起头不对'); await v.tap('#to-tools'); await sleep(90); eq(await on(), ['home,0', 'tools,0'], '路上就算到了'); await v.rest(); await sleep(60); eq(await on(), ['home,0', 'tools,1'], '停稳了没说'); await v.back(); await v.rest(); await sleep(60); eq(await on(), ['home,1', 'tools,0'], '回来不对')
})
test('整个站放在子目录下', async open => {
  const v = await start(open, '/blog/?base=/blog/', { quiet: true }); eq(await v.run(() => [lab.stage.at.hit.row.name, lab.stage.site.href('dish', { id: 'a b' }), lab.stage.site.match('/dishes/tofu')]), ['home', '/blog/dishes/a%20b', null], '前缀不对'); await v.go('/blog/dishes/tofu?base=/blog/'); await v.rest(); eq(await v.run(() => [lab.stage.at.hit.row.name, new URL(lab.stage.returns().href).pathname]), ['dish', '/blog/'], '返回没带前缀')
  await v.run(() => { window.kept = document.querySelector('main#home') }); await v.go('/blog'); await v.rest(); eq(await v.run(() => [[...lab.stage.pages.keys()].filter(k => /^\/blog\/?$/.test(k)), kept === lab.stage.at.body.querySelector('main#home')]), [['/blog'], true], '少一条斜杠，成了另一份首页')
})
const POOR = p => p.evaluateOnNewDocument(() => { delete Element.prototype.moveBefore; delete window.ScrollTimeline; delete Element.prototype.computedStyleMap; delete URL.parse; delete window.scheduler; Object.defineProperty(window, 'navigation', { value: undefined, configurable: true }); const go = Element.prototype.animate; window.played = 0; Element.prototype.animate = function (...a) { window.played++; return go.apply(this, a) } })
test('认不全的浏览器：每一页照常显示，东西坐在位子里，链接照普通网页打开，返回去对，没有动画、不报错', async open => {
  const v = await open('/', { size: [1200, 800], before: POOR }), now = () => v.run(() => { const s = lab.stage, t = document.querySelector('.timer')?.getBoundingClientRect(), n = document.querySelector('main'); return { id: n.id, plain: s.plain, played: window.played, timer: t && Math.round(t.width), back: document.querySelector('#back')?.textContent ?? null, ready: s.pages.size } }), load = f => Promise.all([v.p.waitForNavigation(), f()]).then(() => v.p.waitForFunction('window.lab?.stage?.begun')).then(() => sleep(150)), click = q => load(() => v.tap(q))
  await sleep(800); eq(await now(), { id: 'home', plain: true, played: 0, timer: 120, back: null, ready: 1 }, '首页不对'); await click('[data-k-door="/dishes/tofu"] h2'); eq([await v.run(() => location.pathname), await now()], ['/dishes/tofu', { id: 'dish', plain: true, played: 0, timer: 120, back: '回home', ready: 1 }], '卡片点不进去'); eq(await v.run(() => document.querySelector('.big .face h2').textContent), '家常豆腐', '整页里没有内容')
  await click('#to-cook'); eq(await now(), { id: 'cook', plain: true, played: 0, timer: 360, back: '返回', ready: 1 }, '带路的那页不对'); await click('#back'); eq(await v.run(() => location.pathname), '/dishes/tofu', '返回去错了'); await load(() => v.p.goto(v.p.url().replace('/dishes/tofu', '/tools'))); await v.run(() => lab.set.open(true)); await sleep(80); const sheet = () => v.run(() => [document.querySelector('.sheet').offsetHeight, window.played]); eq(await sheet(), [120, 0], '开合不对'); await v.run(() => lab.set.open(false)); await sleep(300); eq(await sheet(), [0, 0], '关不上'); await load(() => v.p.goto(v.p.url().replace('/tools', '/pay'))); await click('#paid'); eq(await v.run(() => location.pathname), '/done', '自己写的跳转走不了')
}, 30000)
// 抓的是：刷新以后首页先备好了，记着的滚动位置反而丢了，返回时回到顶上，卡片收进屏幕外面
test('滚下去点开一张，刷新，返回：首页头一帧就在原来滚到的地方，收回那张卡片', async open => {
  const v = await start(open, '/?tall'), card = '[data-k-door="/dishes/tofu"]'; await v.run(() => { lab.stage.at.body.scrollTop = 700 }); await sleep(100); const y = (await v.box(card)).y; await v.tap(card + ' h2'); await v.rest(); await v.p.reload(); await v.p.waitForFunction(() => window.lab?.stage?.begun && [...lab.stage.pages.values()].some(p => p.body && p.url.pathname === '/' && p.url.search === '?tall' && p.phase === 'ready')); await v.rest()
  const f = await v.run(async () => { const out = []; history.back(); for (let i = 0; i < 50; i++) { await new Promise(requestAnimationFrame); const P = lab.stage.at; if (P.url.pathname === '/' && P.url.search === '?tall') out.push([P.body.scrollTop, document.querySelectorAll('[data-k-win]').length]) } return out }); ok(f.length > 20 && f.every(x => x[0] === 700), '没在原来的地方', f.map(x => x[0]).slice(0, 6)); ok(f.some(x => x[1]), '没有收回卡片'); await v.rest(); ok(Math.abs(await v.run(q => lab.stage.at.body.querySelector(q).getBoundingClientRect().y, card) - y) < 1, '卡片不在原处')
})
// 抓的是：顶栏的“首页”在首页上点了没反应；同一个 #，滚走以后再点不动
test('点的链接去的就是眼前这一页：不带 # 的回到顶上，带 # 的再点还滚，只换查询参数的留在原处；html 写了平滑的照它', async open => {
  const v = await start(open, '/guide?bar'), top = () => v.run(() => Math.round(lab.stage.at.body.scrollTop)), roll = y => v.run(y => { lab.stage.at.body.scrollTop = y }, y), tap = async (id, ms = 150) => { await v.tap('#bar-' + id); await sleep(ms) }
  await tap('knife'); const k = await top(); ok(k > 800, '没滚到那一节', k); await roll(200); await tap('knife'); eq(await top(), k, '网址没变，再点就不滚了'); await tap('fish'); eq([await top(), await v.run(() => location.search)], [k, '?only=fish'], '只换了查询参数，不该滚'); await tap('knife'); await roll(1200); await tap('guide', 1200); eq([await top(), await v.run(() => location.hash)], [0, ''], '没回到顶上'); eq((await at(v))[0], '/guide', '走了')
  await v.p.addStyleTag({ content: 'html{scroll-behavior:smooth}' }); await tap('knife', 60); const mid = await top(); await sleep(1200); eq(await top(), k, '平滑的没滚到'); ok(mid < k - 100, 'html 写的平滑没管用', mid); await roll(300); eq(await top(), 300, '平滑留在页上了，直接设的位置也慢慢滚')
})
test('网页刚打开：头一下 Tab 走到外面的顶栏；翻页的键不用先点一下就翻得动；换了页，焦点跟过来', async open => {
  const v = await start(open, '/guide?bar'); eq(await v.run(() => document.activeElement.localName), 'body', '一打开焦点就让人拿走了'); await v.p.keyboard.press('Tab'); eq(await v.run(() => document.activeElement.id), 'bar-home', '跳过了顶栏'); await v.p.keyboard.press('Enter'); await v.rest(); eq([(await at(v))[0], await v.run(() => lab.stage.at.body.contains(document.activeElement))], ['/', true], '换了页，焦点没跟过来')
  for (const k of ['Space', 'PageDown', 'End']) { const w = await start(open, '/guide?bar'); await w.p.keyboard.press(k); await sleep(700); ok(await w.run(() => lab.stage.at.body.scrollTop) > 300, k + ' 翻不动') }
}, 30000)
// 抓的是：链接上写着下一页的名字，每一页都不同，连按就丢一半
test('每一页写着不同名字的“下一个”，按几下走几步；一排相关的，头一下换了页，第二下不算', async open => {
  for (const gap of [150, 300]) { const v = await start(open, '/days/1?named'), b = await v.box('#next'); for (let i = 0; i < 4; i++) { await v.p.mouse.click(b.x + b.w / 2, b.y + b.h / 2); await sleep(gap) } await v.rest(); eq((await at(v))[0], '/days/5', `隔 ${gap} 毫秒，丢了几下`) }
  const w = await start(open, '/days/1?also'), b = await w.box('.also'); for (let i = 0; i < 2; i++) { await w.p.mouse.click(b.x + 40, b.y + 10); await sleep(200) } await w.rest(); eq((await at(w))[0], '/days/3', '习惯双击的人，多走了一步')
}, 30000)
test('严格模式里来去表只印一遍；一直在的东西能放进“网址不对”那一页；并排的能整页推', async open => {
  let n = 0; await start(open, '/?strict', { before: p => p.on('console', m => { if (m.text().includes('来去表')) n++ }) }); eq(n, 1, '印的次数不对')
  const v = await start(open, '/nothing/here?lostclock'), b = await v.box('.timer'); ok(b && b.y < 200 && await v.run(() => +getComputedStyle(document.querySelector('.timer').closest('[data-k-tray]')).opacity) === 1, '网址不对那一页里没有', b)
  const w = await start(open, '/?full'), a = await go(w, 'home', 'search', () => w.tap('#to-search')); ok(Math.max(...a.fresh.map(x => x[2][0])) > 800, '没有从整页宽外面来', a.fresh[0])
})
// 抓的是：严格模式把舞台收一次再开一次，心跳没接上，直接打开的那一页永远不算停稳
test('严格模式：直接打开的那一页也会停稳，停稳以后心跳自己停下', async open => {
  const v = await open('/?strict&alone', { size: [1200, 800] }), see = () => v.run(() => [document.querySelector('.arrived').dataset.on, !!lab.stage.beat]); let s; for (let i = 0; i < 60 && (s = await see()).join() !== '1,false'; i++) await sleep(50); eq(s, ['1', false], '三秒还没停稳')
})
// 画面上几个点是什么颜色：[红, 绿, 蓝]
const dots = async (v, l) => v.run(async (d, l) => { const b = await createImageBitmap(await (await fetch('data:image/png;base64,' + d)).blob()), g = new OffscreenCanvas(b.width, b.height).getContext('2d', { willReadFrequently: true }), k = b.width / innerWidth; g.drawImage(b, 0, 0); return l.map(([x, y]) => [...g.getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data.slice(0, 3)]) }, await v.p.screenshot({ encoding: 'base64' }), l)
const far = (a, b) => Math.max(...a.map((x, i) => Math.abs(x - b[i])))
// 抓的是：整页的底是方方的一张，淡进来的时候从卡片的圆角外面露出来，四个角各多一块半透明的
test('圆角的卡片长成整页、收回去：四个角外面还是底下那一页；到了是方的，铺满。页和卡片同色、不同色都一样', async open => {
  const out = []; for (const [name, color] of [['不同色', '#003366'], ['同色', '#ffffff']]) {
    const v = await start(open, '/?slow=3'); await v.p.addStyleTag({ content: `.card{border-radius:40px}#home{background:#ffcc00}#dish{background:${color}}` }); await sleep(900); const corners = () => v.run(async () => { const l = document.getAnimations(); for (const a of l) a.pause(); await Promise.all(l.map(a => a.ready)); const R = q => document.querySelector(q).getBoundingClientRect(), a = R('[data-k-win] [data-k-cut=tl]'), z = R('[data-k-win] [data-k-cut=br]'); return [[a.left, a.top], [z.right, a.top], [z.right, z.bottom], [a.left, z.bottom]].map(([x, y], i) => [x + (i === 0 || i === 3 ? 3 : -3), y + (i < 2 ? 3 : -3)]) })
    // 走到两三成停住，看四个角里面三个像素的地方，和把窗藏起来以后同一处的颜色比。停住要等一帧，停好了再量
    const look = async (what, act, ms) => { await act(); await sleep(ms); const l = (await corners()).filter(([x, y]) => x > 0 && y > 0 && x < 1200 && y < 800), on = await dots(v, l); await v.run(() => { document.querySelector('[data-k-win]').style.visibility = 'hidden' }); await sleep(60); const under = await dots(v, l); await v.run(() => { document.querySelector('[data-k-win]').style.visibility = ''; for (const a of document.getAnimations()) a.play() }); out.push([name + what, l.length, Math.max(...on.map((c, i) => far(c, under[i])))]); await v.rest(20000) }
    await look('点开', () => v.tap('[data-k-door="/dishes/tofu"] h2'), 210); const [a, b] = await dots(v, [[3, 3], [600, 790]]), want = color === '#ffffff' ? [255, 255, 255] : [0, 51, 102]; ok(far(a, want) < 3 && far(b, want) < 3, name + '：到了没铺满', [a, b]); await look('收回', () => v.back(), 450)
  } ok(out.every(([, n, d]) => n > 1 && d < 12), '角外面露出来了（看了几个角、差多少）', out)
}, 60000)
// 抓的是：滚动条自己占一条的时候，路上整页的底是满的，落下那一刻右边忽然多出一条白
test('滚动条占一条的：那一条也是这一页的底色，换了深浅跟着换；使用者给页自己写了底色的不动', async open => {
  const strip = async v => (await dots(v, [[1192, 300]]))[0], css = '[data-page]{scrollbar-gutter:stable}[data-page]::-webkit-scrollbar{width:16px}[data-page]::-webkit-scrollbar-track{background:transparent}#dish{background:#003366}.dark #dish{background:#111111}'
  const v = await start(open); await v.p.addStyleTag({ content: css }); await sleep(600); await v.tap('[data-k-door="/dishes/tofu"] h2'); await v.rest(); ok(await v.run(() => { const b = lab.stage.at.body; return b.offsetWidth - b.clientWidth }) > 10, '滚动条没占地方，白测'); eq(await strip(v), [0, 51, 102], '右边是别的颜色'); await v.run(() => document.documentElement.classList.add('dark')); await sleep(900); eq(await strip(v), [17, 17, 17], '换了深色，那一条没跟')
  const w = await start(open); await w.p.addStyleTag({ content: css + '[data-page]{background:#ff0000}' }); await sleep(600); await w.tap('[data-k-door="/dishes/tofu"] h2'); await w.rest(); eq(await strip(w), [255, 0, 0], '把使用者写的底色盖掉了')
}, 40000)
// 抓的是：自己写的规律，停下的时刻写早了，页停在半路不动，控制台也不出声
test('自己写的规律停早了：还是到得了去处，开发时说差了多少', async open => {
  const v = await start(open, '/?early', { quiet: true }); await v.tap('#to-search'); await v.rest(); ok(Math.abs(await v.run(() => lab.stage.at.body.querySelector('main').getBoundingClientRect().x)) < .5, '停在半路了', await v.run(() => lab.stage.at.body.querySelector('main').getBoundingClientRect().x)); ok(v.said.some(s => s.includes('停早了')), '没说', v.said)
})
