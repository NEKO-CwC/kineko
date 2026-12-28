// 28 的行为检查：不量快慢，只看对不对。由 ../28-stage.mjs 的“对不对”调用，五个浏览器同时跑，约四十秒；机器小就用 JOBS=2 少开几个
import { lab, sleep } from '../../../benchmarks/src/lab.mjs'

const T = new Map(), test = (name, f, ms = 25000) => T.set(name, [f, ms])
const ok = (c, m, x) => { if (!c) throw new Error(m + ' ' + JSON.stringify(x)) }, eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m, [a, b])
const hops = f => f.slice(1).map((x, i) => Math.hypot(x[1] - f[i][1], x[2] - f[i][2]))

// 开一页，带上几样常用的手脚
async function visit(L, url, at = '/') {
  const p = await L.browser.newPage(), bad = [], run = (f, ...a) => p.evaluate(f, ...a)
  p.on('pageerror', e => bad.push(String(e.stack ?? e).slice(0, 400))); p.on('console', m => { if (['error', 'warn'].includes(m.type()) && !/^kineko：.*写了 transition: all/.test(m.text())) bad.push(m.text().slice(0, 400)) }) // 卡片故意写了 transition-all，引擎开发时会提醒一句，不算报错
  await p.goto(url + at); await p.waitForFunction('window.lab?.stage?.begun'); await sleep(200); for (let i = 0; i < 40 && await run(() => lab.stage.beat || lab.stage.R.raf); i++) await sleep(50) // 直接打开的一页自己有进场，等它停稳
  const state = () => run(() => {
    const s = lab.stage, anims = document.getAnimations().filter(a => !(a instanceof CSSAnimation))
    return { at: s.at.key, beat: s.beat, loop: s.R.raf, things: s.things.size, pages: s.pages.size, trays: document.querySelectorAll('[data-k-tray]').length, air: s.air.childNodes.length, anims: anims.length, slots: s.R.slots.size, els: s.E.elements.size, nodes: document.querySelectorAll('*').length, live: { ...lab.live } }
  })
  const still = async (ms = 4000) => { const t = Date.now(); await sleep(60); while (Date.now() - t < ms) { if (!(await run(() => lab.stage.beat || lab.stage.R.raf))) return true; await sleep(40) } return false }
  const rest = async ms => ok(await still(ms), '停不下来', await state())
  // 坐准：和它该在的位子比，中心差不到 0.6 像素，大小差不到千分之四。使用者自己写的位移（-translate-x-0.5）要减掉
  const seated = async (id = 'disc', when = '') => {
    const v = await run(id => {
      const T = lab.stage.things.get(id), n = T?.goal.node; if (!n) return `没有位子：${T?.goal.kind}`
      const c = T.box.querySelector('.disc,.card'), a = c.getBoundingClientRect(), b = n.getBoundingClientRect(), k = Math.min(b.width / T.W, b.height / T.H), own = parseFloat(getComputedStyle(c).translate) || 0
      return [a.x + a.width / 2 - b.x - b.width / 2 - own * k, a.y + a.height / 2 - b.y - b.height / 2, a.width / T.W - k].map(x => +x.toFixed(4))
    }, id); ok(Array.isArray(v) && Math.abs(v[0]) <= .6 && Math.abs(v[1]) <= .6 && Math.abs(v[2]) <= .004, when + '没坐准', v)
  }
  // 点眼前看得见的那一个；loose：正在动，点得到多少算多少
  const tap = async (sel, loose) => {
    const at = await run(sel => {
      const all = [...lab.stage.at.body.querySelectorAll(sel), ...[...document.querySelectorAll(sel)].filter(n => n.closest('[data-k-tray]'))], n = all.find(n => n.getClientRects().length); if (!n) return null
      const r = n.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, h = document.elementFromPoint(x, y); return { x, y, hit: n === h || n.contains(h), on: h?.outerHTML.slice(0, 160) }
    }, sel); ok(at, '找不到 ' + sel, await state()); ok(at.hit || loose, '点不到 ' + sel, at); await p.mouse.click(at.x, at.y)
  }
  // 逐帧记中心和宽
  const film = sel => run(sel => { lab.film = []; lab.cut = false; const f = t => { const r = document.querySelector(sel)?.getBoundingClientRect(); lab.film.push([t, r?.x + r?.width / 2, r?.y + r?.height / 2, r?.width]); if (!lab.cut) requestAnimationFrame(f) }; requestAnimationFrame(f) }, sel), cut = () => run(() => { lab.cut = true; return lab.film })
  const go = to => run(to => { navigation.navigate(to) }, to), menu = async () => { await run(() => lab.menu(true)); await sleep(50); await rest() }
  // 瞄了几次，每次把圆盘往哪放
  const aims = () => run(() => lab.stage.log.map(l => [l.laid, l.goals.find(g => g[0] === 'disc')[1]])), forget = key => run(key => { lab.forget(); lab.stage.pages.delete(key); lab.stage.log.length = 0 }, key)
  return { p, bad, run, state, still, rest, seated, tap, film, cut, go, menu, aims, forget, back: () => p.goBack() }
}

// ---- 是不是同一个 ----
test('圆盘从头到尾是同一个：节点、输入的字、转着的动画、计时', async open => {
  const v = await open(); await v.menu(); await v.tap('#name'); await v.p.keyboard.type('neko')
  const now = () => v.run(() => { const d = document.querySelector('#disc'); return { mark: d.mark, text: d.querySelector('input').value, spin: d.querySelector('.spin').getAnimations()[0].startTime, n: +d.querySelector('small').textContent, mounts: lab.mounts.disc } }); await v.run(() => { document.querySelector('#disc').mark = 1 }); const a = await now()
  for (const f of [() => v.tap('#tosongs'), () => v.tap('[data-song="6"] b'), v.back, v.back, () => v.tap('#tosettings'), () => v.tap('.settings #home')]) { await f(); await v.rest(); await v.seated() }
  const b = await now(); eq([b.mark, b.text, b.mounts, b.spin], [1, 'neko', 1, a.spin], '换了一个，或者动画从头来了'); ok(b.n > a.n + 5, '计时停了', [a.n, b.n])
})
test('正在圆盘里打字，换页不丢焦点', async open => {
  const v = await open(); await v.tap('#name'); await v.p.keyboard.type('ab'); for (const to of ['/songs', '/settings', '/']) { await v.go(to); await v.p.keyboard.type('c'); await v.rest(); await v.p.keyboard.type('d') }
  eq(await v.run(() => [document.activeElement.id, document.querySelector('#name').value]), ['name', 'abcdcdcd'], '焦点或字丢了')
})
test('卡片借出去还是那张：节点、点过的心、那一页的 context 和 props、点击往那一页冒', async open => {
  const v = await open('/songs'); await v.tap('[data-song="6"] button'); const cls = await v.run(() => { const c = document.querySelector('[data-song="6"]'); c.mark = 6; return c.className }), n = await v.run(() => lab.bubbled)
  await v.tap('[data-song="6"] b'); await v.rest(); await v.seated('song-6')
  eq(await v.run(() => { const c = document.querySelector('.cover-big [data-song="6"]'); return [c.mark, c.querySelector('button').textContent, c.className, c.getAttribute('style'), lab.seen[6]] }), [6, '♥', cls, null, { page: '选歌页', loud: false }], '变了')
  await v.tap('[data-song="6"] button'); eq(await v.run(() => [document.querySelector('[data-song="6"] button').textContent, lab.bubbled]), ['♡', n + 2], '借出去以后点不动，或者没冒到原来那页')
  await v.run(() => lab.loud(true)); await sleep(80); ok(await v.run(() => document.querySelector('.cover-big [data-song="6"]').classList.contains('loud')), '那一页改了 props，它没跟上')
  await v.tap('#back'); await v.rest(); eq(await v.run(() => { const s = document.querySelector('[data-k-shell="song-6"]'), c = s.querySelector('.card'); return [c?.mark, s.getAttribute('style') || null, s.firstElementChild.getAttribute('style') || null, c?.querySelector('button').textContent, lab.stage.things.size] }), [6, null, null, '♡', 1], '没还干净')
})
test('借出来那一刻，卡片不挪也不变样', async open => {
  const v = await open('/songs'), r = await v.run(() => {
    const c = document.querySelector('[data-song="7"]'), next = document.querySelector('[data-song="8"]'), look = () => { const r = c.getBoundingClientRect(), i = c.querySelector('b').getBoundingClientRect(), s = getComputedStyle(c); return [r.x, r.y, r.width, r.height, i.x, i.y, next.getBoundingClientRect().x].map(x => +x.toFixed(2)).concat(s.color, s.fontSize, s.letterSpacing, s.translate, s.getPropertyValue('--tint')) }
    lab.stage.given.answer = 0; const a = look(); lab.stage.go('/songs/7', { by: c }); return { a, b: look() } // answer 0：不弹那一下，只看借
  }); eq(r.b, r.a, '变了'); await v.rest(); eq(await v.run(() => { const s = getComputedStyle(document.querySelector('[data-song="7"]')); return [s.color, s.fontSize, s.letterSpacing, s.translate, s.getPropertyValue('--tint')] }), r.a.slice(7), '过一会儿变了'); ok(r.a.at(-1), '外层没设变量，白测') // 卡片自己写着渐变，当场看不出
})
test('一进页就要焦点：没备的页写 autoFocus，备好的页写在 effect 里', async open => {
  const v = await open('/thirds'), on = () => v.run(() => document.activeElement.id); await v.go('/thirds/2'); await v.rest(); eq(await on(), 'focus', 'autoFocus 没用'); await v.back(); await v.rest(); await sleep(1800); eq(await v.run(() => lab.stage.pages.get('/thirds/3')?.laid), true, '没备好，白测'); await v.tap('[data-third="3"]'); await v.rest(); eq(await on(), 'asked', 'effect 里要焦点没用')
})
test('宽写成百分比、带外边距的卡片：借出去不缩不挪，还回去也一样', async open => {
  const v = await open('/thirds'), r = await v.run(() => { const c = document.querySelector('[data-third="2"]'), look = () => { const r = c.getBoundingClientRect(), n = document.querySelector('[data-third="3"]').getBoundingClientRect(); return [r.x, r.y, r.width, r.height, n.x, n.width].map(x => +x.toFixed(2)) }; lab.stage.given.answer = 0; const a = look(); lab.stage.go('/thirds/2', { by: c }); return { a, b: look() } }); eq(r.b, r.a, '借出去变了')
  await v.rest(); await sleep(200); const big = await v.run(() => { const a = document.querySelector('[data-third="2"]').getBoundingClientRect(), b = lab.stage.things.get('third-2').goal.node.getBoundingClientRect(); return [a.width / b.width, a.height / b.height] }); ok(Math.abs(Math.max(...big) - 1) < .004, '没放到最大', big)
  await v.run(() => { lab.stage.go('/thirds') }); await v.rest(); await sleep(100); eq(await v.run(() => { const r = document.querySelector('[data-third="2"]').getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(x => +x.toFixed(2)) }), r.a.slice(0, 4), '还回去变了')
})
test('端起来、坐下去、换到新的终点：画面不跳', async open => {
  const v = await open(); await v.menu(); await v.tap('#tosongs'); await v.rest(); await v.tap('.songs #home'); await v.rest(); await sleep(300) // 先走一趟，两头的位子都记得了
  for (const sel of ['#tosongs', '.songs #home']) {
    await v.film('#disc'); await sleep(60); await v.tap(sel); await v.rest(); await sleep(120); const f = await v.cut(), left = f.map(x => Math.hypot(x[1] - f.at(-1)[1], x[2] - f.at(-1)[2])); ok(left[0] > 200, '没走远，白测', left[0])
    // 从静止出发的弹簧，再快一格也只走剩下的路的 1 − e^(−K·格)。多走了就是跳
    hops(f).forEach((h, i) => ok(h <= left[i] * (1 - Math.exp(-.014 * (f[i + 1][0] - f[i][0]) * 1.1)) + .6, '跳了', { 第几格: i, 走了: h, 还剩: left[i] }))
  }
})
test('使用者给圆盘挂了规则（往下 40 像素、放大一成）：等、端起来、坐下，规则只算一遍，也不跳', async open => {
  const v = await open('/?late'); await v.run(() => { const s = lab.stage, a = s.E.begin(), dy = s.E.value('往下', { initial: 40 }), big = s.E.value('放大', { initial: 1.1 }); a.rule({ on: s.cell('disc', 'y'), op: 'add', inputs: [dy], fn: x => x, change: 'now' }); a.rule({ on: s.cell('disc', 'scale'), op: 'mul', inputs: [big], fn: x => x, change: 'now' }) })
  const off = when => v.run(() => { const T = lab.stage.things.get('disc'), a = T.box.querySelector('.disc').getBoundingClientRect(), b = T.goal.node.getBoundingClientRect(); return [a.x + a.width / 2 - b.x - b.width / 2, a.y + a.height / 2 - b.y - b.height / 2, a.width / Math.min(b.width, b.height)] }).then(o => ok(Math.abs(o[0]) < .6 && Math.abs(o[1] - 40) < .6 && Math.abs(o[2] - 1.1) < .004, when + '：规则没算，或者算了两遍', o))
  await v.menu(); await off('停着'); await v.forget('/online')
  for (const [sel, when, wait] of [['#toonline', '等网络', 1], ['.online #home', '回主页'], ['#toonline', '再去']]) {
    await v.film('#disc'); await sleep(60); await v.tap(sel); if (wait) await sleep(900); await v.rest(); await sleep(120); const f = await v.cut(), left = f.map(x => Math.hypot(x[1] - f.at(-1)[1], x[2] - f.at(-1)[2])); await off(when)
    if (wait) { const n = f.filter(x => x[0] < f[0][0] + 400), d = Math.max(...n.map(x => Math.hypot(x[1] - n[0][1], x[2] - n[0][2]))); ok(d < 3, when + '：该在原地等，挪了', d) }
    hops(f).forEach((h, i) => ok(h <= left[i] * (1 - Math.exp(-.014 * (f[i + 1][0] - f[i][0]) * 1.1)) + .6, when + '：跳了', { 第几格: i, 走了: h, 还剩: left[i] }))
  }
})
test('飞的时候改 context：照样更新，照样坐准', async open => {
  const v = await open(); await v.menu(); await v.tap('#tosongs'); await sleep(60); await v.run(async () => { const t = performance.now(); lab.lang('English'); while (lab.seen.disc.lang !== 'English' && performance.now() - t < 400) await new Promise(r => setTimeout(r, 8)) }); eq(await v.run(() => [lab.seen.disc.lang, lab.stage.at.laid]), ['English', true], '没更新'); await v.rest(); await v.seated()
})

// ---- 晚到的都接得上 ----
test('页等网络：先动，来了再接上；去过的朝上次的地方走', async open => {
  const v = await open('/?late'); await v.menu(); await v.forget('/online'); await v.film('#disc'); await v.tap('#toonline'); await sleep(1400); const f = await v.cut(), l = await v.aims()
  eq([l[0], l.at(-1)], [[false, 'wait'], [true, 'spot']], '没有先应一声'); const small = Math.min(...f.filter(x => x[0] < f[0][0] + 300).map(x => x[3])); ok(small < 360 * .95, '没应声', small); await v.rest(); await v.seated()
  await v.tap('.online #home'); await v.rest(); await sleep(600); await v.forget('/online'); await v.tap('#toonline'); await sleep(200); eq((await v.aims())[0], [false, 'guess'], '去过的页没有朝上次的地方走'); await sleep(900); await v.rest(); await v.seated()
})
test('内容晚到把位子顶开：滑过去，不跳', async open => {
  const v = await open('/?disk=700&late'); await v.menu(); await v.tap('#tosettings'); await sleep(500); await v.film('#disc'); await sleep(900); const f = await v.cut(), all = Math.hypot(f.at(-1)[1] - f[0][1], f.at(-1)[2] - f[0][2]), most = Math.max(...hops(f))
  await v.seated(); ok(all > 30, '位子没被顶开，白测', all); ok(most < all * .35, '跳了', [most, all])
})
test('位子所在的那块又挂起：圆盘不丢，回来坐准', async open => {
  const v = await open('/again'); await sleep(500); await v.rest(); await v.film('#disc'); await v.run(() => lab.again(300)); await sleep(900); const f = await v.cut(), most = Math.max(...hops(f)), lost = f.filter(x => !(x[3] > 1)).length; await v.rest(); await v.seated(); ok(most < 20, '跳了', most); ok(lost <= 1, '不见了几帧', lost)
  await v.run(() => lab.again(3200)); await sleep(2300); eq(await v.run(() => lab.stage.things.get('disc').on), false, '位子一直不回来，它该淡掉'); await sleep(1800); await v.rest(); await v.seated('disc', '过了很久回来')
})
test('直接打开一首歌：替身顶着；回去', async open => {
  const v = await open('/songs/7'); eq(await v.run(() => document.querySelector('.cover-big .card b').textContent), '第 7 首', '替身没出来'); await v.tap('#back'); await v.rest(6000); const s = await v.state(); eq([s.at, s.things], ['/songs', 1], '没回去'); await v.seated()
})
test('自己备：停下来就把眼前四页备好；链接多的，备离鼠标最近的六页，指到哪个备哪个', async open => {
  const v = await open(), ready = () => v.run(() => [...lab.stage.pages.values()].filter(P => P.phase === 'ready' && P.laid).map(P => P.key).sort()); await v.menu(); await sleep(2500); eq(await ready(), ['/about', '/online', '/settings', '/songs'], '没备齐')
  const w = await open('/songs'); await w.tap('.songs #home', true); await w.rest(); await w.go('/songs'); await w.rest(); await w.p.mouse.move(640, 520); await sleep(2500); const has = key => w.run(key => lab.stage.pages.get(key)?.laid ?? false, key); eq(await w.run(() => [...lab.stage.pages.keys()].filter(k => k.startsWith('/songs/')).length), 6, '500 个链接，备的不是六页')
  const at = await w.run(() => { const r = document.querySelector('[data-song="6"] b').getBoundingClientRect(); return [r.x + 5, r.y + 5] }); await w.p.mouse.move(...at); await sleep(900); eq(await has('/songs/6'), true, '指着的没备')
})

// ---- 打断 ----
test('途中返回、连着换：以最后一次为准，停下来干干净净', async open => {
  const v = await open(); await v.menu(); await v.tap('#tosongs'); await sleep(120); await v.back(); await sleep(80); eq((await v.state()).at, '/', '没回来'); await v.rest(); await v.seated()
  for (const to of ['/songs', '/settings', '/about', '/songs/3', '/online', '/songs']) { await v.go(to); await sleep(45) } await v.rest(6000); await sleep(1100); const s = await v.state(); eq([s.at, s.things, s.trays, s.anims], ['/songs', 1, 1, 0], '没收干净'); await v.seated()
})
test('来回二十次，不越积越多', async open => {
  const v = await open('/songs'), go = async n => { for (let i = 0; i < n; i++) { await v.tap(`[data-song="${2 + i % 4}"] b`, true); await sleep(i % 3 ? 90 : 500); await v.tap('#back', true); await sleep(i % 2 ? 70 : 450) } await v.rest(); await sleep(900) }
  await go(6); const a = await v.state(); await go(20); const b = await v.state(); eq([b.things, b.trays, b.air, b.anims], [1, 1, 0, 0], '没还'); ok(b.pages <= 12, '页越来越多', b.pages); ok(b.slots <= a.slots + 2 && b.els <= a.els + 1 && b.nodes < a.nodes * 1.1, '越积越多', [a, b])
}, 60000)
test('菜单连着开关：以最后一次为准', async open => {
  const v = await open(); for (let i = 0; i < 5; i++) { await v.tap('#disc small'); await sleep(70) } await v.rest(); eq(await v.run(() => { const m = document.querySelector('.menu'), b = m.closest('[data-k-panel]'); return [b.hasAttribute('data-k-off'), +(+getComputedStyle(b.firstElementChild).opacity).toFixed(2), m.offsetWidth] }), [false, 1, 260], '菜单不对'); await v.seated(); await v.tap('#disc small'); await v.rest(); await v.seated('disc', '合上')
})
test('改窗口大小：停着、飞着都落在位子上', async open => {
  const v = await open(), size = (width, height) => v.p.setViewport({ width, height, deviceScaleFactor: 2 }); await v.menu(); await size(900, 700); await sleep(200); await v.rest(); await v.seated('disc', '停着改'); await v.tap('#tosongs'); await sleep(100); await size(1280, 800); await v.rest(); await sleep(100); await v.seated('disc', '飞着改')
})

// ---- 页自己的事 ----
test('滚到下面点一张，回来还在那里', async open => {
  const v = await open('/songs'), top = () => v.run(() => lab.stage.at.body.scrollTop), y = id => v.run(id => document.querySelector(`[data-k-shell="${id}"] .card`).getBoundingClientRect().y, id); await v.run(() => { lab.stage.at.body.scrollTop = 9000 }); await sleep(200)
  const id = await v.run(() => [...document.querySelectorAll('[data-k-shell^="song-"]')].find(s => s.querySelector('.card').getBoundingClientRect().y > 200).dataset.kShell), was = await y(id); await v.tap(`[data-k-shell="${id}"] .card b`); await v.rest(); await sleep(300); await v.back(); await v.rest(); eq([await top(), await y(id)], [9000, was], '滚动没了')
})
test('藏着的页：里面的 effect 停了，Tab 也走不进去', async open => {
  const v = await open('/songs'); await v.tap('.songs #home'); await v.rest(); await sleep(300); eq((await v.state()).live.card, 0, '卡片的 effect 没停'); for (let i = 0; i < 8; i++) { await v.p.keyboard.press('Tab'); ok(!(await v.run(() => !!document.activeElement.closest('.songs'))), 'Tab 走进藏着的页了', i) }
})
test('同一页只改查询参数：还是那一页，输入的字在；标题跟着眼前的页', async open => {
  const v = await open('/find?q=a'), title = () => v.run(() => document.title); await v.tap('#q'); await v.p.keyboard.type('留着'); await v.tap('#b'); await sleep(150); eq(await v.run(() => [document.querySelector('#what').textContent, document.querySelector('#q').value, document.title, lab.stage.pages.size]), ['b', '留着', '找 b', 1], '不对')
  await v.back(); await sleep(150); eq(await v.run(() => [document.querySelector('#what').textContent, document.title]), ['a', '找 a'], '后退不对'); for (const [f, name] of [[() => v.go('/songs'), '选歌'], [() => v.go('/'), '主页'], [v.back, '选歌']]) { await f(); await v.rest(); await sleep(200); eq(await title(), name, '标题没跟上') }
})
test('没有一页要它：淡掉、停下，回来还是那一个', async open => {
  const v = await open(); await v.tap('#name'); await v.p.keyboard.type('x'); await v.go('/none'); await v.rest(); await sleep(150); eq(await v.run(() => [lab.live.disc, document.querySelector('[data-k-tray]').hasAttribute('data-k-off')]), [0, true], '没停'); await v.back(); await v.rest(); eq(await v.run(() => [lab.live.disc, document.querySelector('#name').value]), [1, 'x'], '没回来'); await v.seated()
})
test('借出去的卡片被原来那页删了：淡掉，不留尸体', async open => {
  const v = await open('/songs'); await v.tap('[data-song="6"] b'); await v.rest(); await v.run(() => lab.drop(6)); await sleep(80); await v.rest(); await sleep(60); const s = await v.state(); eq([s.things, s.trays, await v.run(() => document.querySelectorAll('[data-song="6"]').length)], [1, 1, 0], '还留着'); await v.tap('#back'); await v.rest(); await v.seated()
})
test('一页写坏了：照常报出来，按来路退回去，别的照走', async open => {
  const v = await open(); await v.go('/bad'); await sleep(900); await v.rest(3000); ok(v.bad.length > 0, '没报出来'); v.bad.length = 0; eq(await v.run(() => [lab.stage.at.key, location.pathname]), ['/', '/'], '没退回来'); await v.seated('disc', '回来'); await v.run(() => { lab.fixed = true }); await v.go('/bad'); await v.rest(); ok(await v.run(() => !!document.querySelector('#fixed')), '修好了，再来还是空的')
})
test('不会多出横向滚动，圆盘旁边的东西点得到', async open => {
  const v = await open('/songs/3'); await v.rest(); eq(await v.run(() => { const b = lab.stage.at.body; return [b.scrollWidth - b.clientWidth, b.scrollHeight - b.clientHeight] }), [0, 0], '撑出滚动了'); await v.tap('#back'); await v.rest(6000); await v.tap('.songs #home'); await v.rest(); eq((await v.state()).at, '/', '返回点不到')
})

test('两个位子都要它：坐后面那个；后面的拆了，飞回前面那个', async open => {
  const v = await open('/two'), at = () => v.run(() => lab.stage.things.get('disc').goal.node?.className); await v.rest(); eq(await at(), 'corner', '没坐后面那个'); await v.seated(); await v.film('#disc'); await sleep(60); await v.run(() => lab.both(false)); await v.rest(); const f = await v.cut(); eq(await at(), 'small', '没回前面那个'); await v.seated()
  const far = Math.hypot(f.at(-1)[1] - f[0][1], f.at(-1)[2] - f[0][2]), fast = Math.max(...hops(f).map((d, i) => d / Math.max(16, f[i + 1][0] - f[i][0]))); ok(far > 200 && fast < far * .0075, '跳了', [far, fast]) // 弹簧最快每毫秒走全程的 0.00515
})
// 画出来的每一帧：位置要绘制那一步的。requestAnimationFrame 里量，比这一帧里后来的改动早；等一个任务再量，又会把还没画的量进来。IntersectionObserver 报的正好是画的那一刻
const shot = (v, sel, ms, what) => v.run(async (sel, ms, what) => { const out = [], t0 = performance.now(); what && eval(what); while (performance.now() - t0 < ms) { const at = await new Promise(r => requestAnimationFrame(r)), n = document.querySelector(sel), r = await new Promise(ok => { const o = new IntersectionObserver(([e]) => { o.disconnect(); ok(e.boundingClientRect) }); o.observe(n) }); let o = 1; for (let x = n; x; x = x.parentElement) o *= +getComputedStyle(x).opacity; out.push([at, r.x, r.y, r.width, r.height, o]) } return out }, sel, ms, what)
test('图片晚到、没写大小：停着时来，直接摆进位子；飞着时来，就在要去的地方出场', async open => {
  let v = await open('/pic?pic&late'); const off = () => v.run(() => { const a = document.querySelector('#pic').getBoundingClientRect(), b = lab.stage.things.get('pic').goal.node.getBoundingClientRect(); return [a.x + a.width / 2 - b.x - b.width / 2, a.y + a.height / 2 - b.y - b.height / 2, Math.max(a.width / b.width, a.height / b.height) - 1].map(x => +x.toFixed(2) + 0) })
  await v.rest(); ok(await v.run(() => ['x', 'y', 'scale'].every(k => Number.isFinite(lab.stage.E.state(lab.stage.cell('pic', k)).y))), '还没有大小的，账上算出了无穷大'); const a = await shot(v, '#pic', 400, 'lab.pic(true)'), seen = a.filter(x => x[3] > 0); ok((await off()).every(x => Math.abs(x) < .1), '没摆准', await off()); ok(seen.length > 5 && seen.every(x => Math.hypot(x[1] - seen.at(-1)[1], x[2] - seen.at(-1)[2]) < 1), '先出现在别处', seen.slice(0, 3))
  v = await open('/pic?pic&late'); await v.rest(); const b = (await shot(v, '#pic', 900, "navigation.navigate('/pic/far'); setTimeout(() => lab.pic(true), 150)")).filter(x => x[3] > 0 && x[5] > .02), mid = x => [x[1] + x[3] / 2, x[2] + x[4] / 2], end = mid(b.at(-1)); await v.rest(); ok((await off()).every(x => Math.abs(x) < .1), '飞到以后没摆准', await off()); ok(b.length > 10 && b.every(x => Math.hypot(mid(x)[0] - end[0], mid(x)[1] - end[1]) < 1.5), '在路上出场了', b.slice(0, 3))
})
test('借出去的卡片自己变高，正飞着：左上角不跳，停准了；列表里替它占的空也跟着变，还回去旁边的不动', async open => {
  const v = await open('/songs'), below = () => v.run(() => document.querySelector('[data-song="10"]').getBoundingClientRect().y), y0 = await below(); await v.tap('[data-song="6"] b')
  const hop = await v.run(async () => { // 变高的那一刻，上边和原来那条线上同一刻的差多少
    await new Promise(r => setTimeout(r, 110)); const T = lab.stage.things.get('song-6'), H = T.H, y = T.el.cell('y'), k = T.el.cell('scale'), t = performance.now(), old = Array.from({ length: 200 }, (_, i) => [t - 40 + i, y.y(t - 40 + i) + (1 - k.y(t - 40 + i)) * H / 2])
    return new Promise(r => { new ResizeObserver((_, o) => { if (T.H === H) return; o.disconnect(); const at = document.timeline.currentTime; r({ now: document.querySelector('[data-song="6"]').getBoundingClientRect().y, was: old.find(([t]) => t >= at)?.[1], k: k.y(at), air: !!T.tray.closest('[data-k-air]') }) }).observe(T.box); lab.tall(6) })
  }); ok(hop.air && hop.k > 1.05 && hop.k < 1.7, '不是在路上变高的，白测', hop); ok(Math.abs(hop.now - hop.was) < 5, '变高的那一刻，上边跳了', hop)
  const l = await shot(v, '[data-song="6"]', 1100), d = hops(l.filter(x => x[0] - l[0][0] > 250)); ok(await v.run(() => !lab.stage.things.get('song-6').tray.closest('[data-k-air]')), '还没落地，白测'); ok(d.length > 20 && d.every(d => d < 6), '落地那一下跳了', d.filter(d => d >= 6)); await v.rest(); await v.seated('song-6')
  await v.tap('#back'); await sleep(60); const y1 = await below(); await v.rest(); await sleep(60); const y2 = await below(); ok(y1 > y0 + 60 && Math.abs(y1 - y2) < 13, '还回去的时候旁边的挪了', [y0, y1, y2]) // 页自己进场还有 12 像素
})
test('回到列表：借出来的那张马上动，不排在圆盘后面', async open => {
  const v = await open('/songs'); await v.tap('[data-song="6"] b'); await v.rest(); await v.run(() => { lab.stage.log.length = 0 }); await v.tap('#back'); eq(await v.run(() => { const l = lab.stage.log[0]; return [l.goals.find(g => g[0] === 'song-6')[1], l.delay['song-6']] }), ['spot', 0], '排在后面了'); await v.rest()
})
test('自己写的 kind 只管网址：没去过的那首歌，卡片照样先朝上一首的地方走', async open => {
  const v = await open('/songs?route&late'); await v.tap('[data-song="5"] b'); await v.rest(); await v.tap('#back'); await v.rest(); await v.run(() => { lab.stage.log.length = 0 }); await v.tap('[data-song="6"] b'); eq(await v.run(() => lab.stage.log[0].goals.find(g => g[0] === 'song-6')[1]), 'guess', '没朝上一首的地方走'); await v.rest(); await v.seated('song-6')
})
test('用 GET 提交的表单：不刷新，还是那一页，网址收到新的查询参数', async open => {
  const v = await open('/find?q=a'); await v.run(() => { document.querySelector('#disc').mark = 1 }); await v.tap('#ask'); await v.p.keyboard.type('c'); await v.p.keyboard.press('Enter'); await sleep(200); await v.rest(); eq(await v.run(() => [document.querySelector('#disc').mark, location.search, document.querySelector('#what').textContent]), [1, '?q=c', 'c'], '刷新了，或者没换')
})
// 圆盘露出来的浓淡：自己和外面各层的透明度乘起来。连同它在哪、它要去的位子在哪，逐帧记
const seen = (v, ms, what) => v.run(async (ms, what) => { const n = document.querySelector('#disc'), out = [], t0 = performance.now(); eval(what); while (performance.now() - t0 < ms) { const at = await new Promise(r => requestAnimationFrame(r)); let o = 1; for (let x = n; x; x = x.parentElement) o *= +getComputedStyle(x).opacity; const r = n.getBoundingClientRect(), g = lab.stage.things.get('disc').goal.node?.getBoundingClientRect(); out.push([o, r.x + r.width / 2, r.y + r.height / 2, g ? g.y + g.height / 2 : null, at]) } return out }, ms, what), low = f => Math.min(...f.map(x => x[0]))
test('两页的位子在同一处：圆盘一动不动，也不跟着新页变淡', async open => {
  const v = await open('/songs'); await v.run(() => { lab.stage.prepare('/about') }); await sleep(600); for (const to of ['/about', '/songs']) { const f = await seen(v, 900, `navigation.navigate('${to}')`); ok(low(f) > .99, '跟着变淡了', low(f)); ok(f.every(x => Math.hypot(x[1] - f[0][1], x[2] - f[0][2]) < .6), '挪了', f.find(x => Math.hypot(x[1] - f[0][1], x[2] - f[0][2]) >= .6)) } await v.rest(); await v.seated()
})
test('刚点完就滚：飞着的不跟着新页变淡，滚多少跟多少，照样坐准', async open => {
  const v = await open(); await v.menu(); await v.run(() => { lab.stage.prepare('/songs') }); await sleep(600); const f = seen(v, 900, `navigation.navigate('/songs')`); await sleep(60); await v.p.mouse.move(700, 500); await v.p.mouse.wheel({ deltaY: 400 }); const g = await f; ok(low(g) > .985, '跟着变淡了', low(g)); ok(await v.run(() => lab.stage.at.body.scrollTop) === 400, '没滚')
  const gap = g.filter(x => x[3] !== null).map(x => [x[4], x[2] - x[3]]), hop = Math.max(...gap.slice(1).map((x, i) => Math.abs(x[1] - gap[i][1]) / Math.max(1, (x[0] - gap[i][0]) / 16.7))); // 少出了一格的，按两格的路算
  ok(gap.length > 20 && hop < 45, '没跟着页滚', hop); await v.rest(); await v.seated()
})
test('刚回到列表就滚：还没落稳的那张卡片跟着列表走，不跳开', async open => {
  const v = await open('/songs'); for (const [i, soon] of [[6], [11, 'look']]) { // 滚动事件要等到下一帧，引擎可能先看了一眼
    await v.tap(`[data-song="${i}"] b`); await v.rest(); await v.go('/songs'); await sleep(560); const r = await v.run(async (i, soon) => {
      const T = lab.stage.things.get('song-' + i), body = lab.stage.at.body; if (!T || !T.tray.closest('[data-k-air]')) return { early: true }; body.scrollTop += 60; if (soon) lab.stage[soon](); let most = 0, n = 0; const t0 = performance.now(), c = document.querySelector(`[data-song="${i}"]`), shell = document.querySelector(`[data-k-shell="song-${i}"]`)
      while (performance.now() - t0 < 500) { await new Promise(r => requestAnimationFrame(r)); const a = c.getBoundingClientRect(), b = (shell.getClientRects().length ? shell : c).getBoundingClientRect(); most = Math.max(most, Math.hypot(a.x + a.width / 2 - b.x - b.width / 2, a.y + a.height / 2 - b.y - b.height / 2)); n++ } return { most, n }
    }, i, soon); ok(!r.early, '卡片已经落稳了，白测', r); ok(r.n > 15 && r.most < 12, '跳开了', [i, soon, r]); await v.rest()
  }
})
test('上面长高了、浏览器把滚动补上同样多：眼前的没动，正飞着的也不跳', async open => {
  const v = await open('/songs'); await v.run(() => { lab.stage.at.body.scrollTop = 400 }); await sleep(100); await v.go('/'); await v.rest(); const f = (await shot(v, '#disc', 700, "navigation.navigate('/songs'); setTimeout(() => lab.tall(2), 300)")).filter((x, i, l) => x[0] - l[0][0] > 280)
  const at = await v.run(() => lab.stage.at.body.scrollTop); ok(at > 500, '浏览器没补，白测', at); ok(f.length > 15, '没录到', f.length); const most = Math.max(...hops(f)); ok(most < 45, '跳了', most); await v.rest(); await v.seated()
})
test('位子在粘住的顶栏里：飞的路上滚，位子没动，圆盘也不跟着滚', async open => {
  const v = await open(); await v.menu(); await v.run(() => { const s = document.createElement('style'); s.textContent = '.bar{position:sticky;top:0;z-index:1}'; document.head.append(s); lab.stage.prepare('/songs') }); await sleep(600)
  const f = await shot(v, '#disc', 700, "navigation.navigate('/songs'); setTimeout(() => { lab.stage.at.body.scrollTop = 300 }, 150)"), most = Math.max(...hops(f)); eq(await v.run(() => lab.stage.at.body.scrollTop), 300, '没滚'); ok(f.length > 25 && most < 150, '跟着滚了', most); await v.rest(); await v.seated()
})
test('新页先画“在读”、里面没有位子：去过的先朝上次的位子走；写了 aria-busy 的没去过也等着，来了才飞', async open => {
  let v = await open('/slow'); await v.run(() => lab.come()); await v.rest(); await v.seated()
  for (const built of [false, true]) { // 没备过；备好了，备好的样子也是“在读”
    await v.go('/songs'); await v.rest(); await v.forget('/slow'); if (built) { await v.run(() => { lab.stage.prepare('/slow') }); await sleep(700) }
    const a = await seen(v, 900, `navigation.navigate('/slow'); setTimeout(() => lab.come(), 500)`); ok(low(a) > .985, '去过的：路上变淡了', [built, low(a)]); eq((await v.aims())[0], [built, 'guess'], '没朝上次的位子走'); await v.rest(); await v.seated()
  }
  v = await open('/songs?busy'); const b = await seen(v, 1500, `navigation.navigate('/slow'); setTimeout(() => lab.come(), 1000)`); ok(low(b) > .985, '没去过的：没等，淡掉了', low(b)); ok(b.slice(-1)[0][1] - b[0][1] > 300, '没飞过去', [b[0], b.at(-1)]); await v.rest(); await v.seated()
  await v.go('/songs'); await v.rest(); await v.forget('/slow'); await v.run(() => { lab.stage.memory.clear() }); await v.go('/slow'); await sleep(1200); await v.run(() => document.querySelector('[aria-busy]').removeAttribute('aria-busy')); await v.rest(); ok(await v.run(() => !lab.stage.things.get('disc').on), '说好了没有位子，还不走')
})
test('加载的记号写在里层（页里的 Suspense）：没去过也等着，来了才飞', async open => {
  const v = await open('/songs?deep'); await v.run(() => lab.hold(900)); const a = await seen(v, 1500, "navigation.navigate('/again')"); ok(low(a) > .985, '没等，淡掉了', low(a)); ok(a.at(-1)[1] !== a[0][1] || a.at(-1)[2] !== a[0][2], '没飞过去'); await v.rest(); await v.seated()
})
test('别的监听把这次离开拦下来：舞台也不走；放行以后照走', async open => {
  const v = await open('/?guard'); await v.menu(); for (const early of [true, false]) { // 登记得比舞台早的、晚的
    await v.run(early => { lab.no = early; if (!early) navigation.addEventListener('navigate', lab.stop = e => e.preventDefault()) }, early); await v.tap('#tosongs'); await sleep(120); eq(await v.run(() => [location.pathname, lab.stage.at.key, lab.stage.beat]), ['/', '/', 0], '拦下来了还走'); await v.seated('disc', '拦下来以后'); await v.run(() => { lab.no = false; navigation.removeEventListener('navigate', lab.stop) })
  } await v.tap('#tosongs'); await v.rest(); eq(await v.run(() => lab.stage.at.key), '/songs', '放行了却没走'); await v.seated()
})
test('舞台不占满一屏、外面还有别的：照样坐准，借出来不挪', async open => {
  const v = await open('/?frame'); await v.menu(); await v.seated(); await v.tap('#tosongs'); await v.rest(); await v.seated(); const at = await v.run(() => { const n = document.querySelector('[data-song="6"]'), look = () => { const r = n.getBoundingClientRect(); return [r.x, r.y, r.width].map(x => +x.toFixed(1)) }; lab.stage.given.answer = 0; const a = look(); lab.stage.go('/songs/6', { by: n }); return [a, look()] }); eq(at[1], at[0], '借出来挪了'); await v.rest(); await v.seated('song-6'); await v.go('/songs'); await v.rest(); await v.seated()
  eq(await v.run(() => { const r = document.querySelector('[data-k-root]').getBoundingClientRect(); return [r.x, r.y, Math.round(r.height)] }), [180, 30, Math.round(.8 * await v.run(() => innerHeight))], '没照使用者写的大小'); ok(await v.run(() => { const r = document.querySelector('#side').getBoundingClientRect(); return document.elementFromPoint(r.x + 5, r.y + 5).id === 'side' }), '外面的点不到')
})
test('每一页都有的顶栏：换页时一动不动，也不变淡；滚下去还粘在顶上', async open => {
  const v = await open('/songs?bar'); await v.run(() => { document.querySelector('.top').mark = 1 }); const still = async (code, why) => { const l = await shot(v, '.top', 900, code), off = l.map(x => Math.hypot(x[1] - l[0][1], x[2] - l[0][2])); ok(l.length > 20 && Math.max(...off) < .6 && Math.min(...l.map(x => x[5])) > .985, why, [Math.max(...off), Math.min(...l.map(x => x[5]))]) }
  await still("navigation.navigate('/settings')", '去设置动了'); await v.rest(); await v.run(() => { lab.stage.at.body.scrollTop = 500 }); await sleep(100); eq(await v.run(() => Math.round(document.querySelector('.top').getBoundingClientRect().y)), 0, '没粘住'); await still("navigation.navigate('/songs')", '滚下去以后再走，动了'); await v.rest(); await v.tap('#topsettings'); await v.rest(); eq(await v.run(() => [lab.stage.at.key, document.querySelector('.top').mark]), ['/settings', 1], '点不动，或者换了一个')
})
test('按“前进”、直接去下一首：列表里那张照样飞过去，不用替身', async open => {
  const v = await open('/songs'); await v.run(() => { for (const i of [6, 7]) document.querySelector(`[data-song="${i}"]`).mark = i }); await v.tap('[data-song="6"] b'); await v.rest(); await v.back(); await v.rest(); const from = await v.run(() => document.querySelector('[data-song="6"]').getBoundingClientRect().y)
  await v.run(() => { lab.stage.log.length = 0 }); const g = await shot(v, '[data-song="6"]', 700, 'navigation.forward()'); eq(await v.run(() => lab.stage.log[0].delay['song-6']), 0, '没马上动'); ok(Math.abs(g[1][2] - from) < 60 && g.every(x => x[5] > .98), '不是从列表里飞出来的', [from, g.slice(0, 4)]); await v.rest(); await v.seated('song-6'); const real = i => v.run(i => document.querySelector(`.cover-big [data-k-box] [data-song="${i}"]`)?.mark, i); eq(await real(6), 6, '前进：用的是替身')
  const h = (await shot(v, '[data-song="7"]', 700, "navigation.navigate('/songs/7')")).filter(x => x[3] > 0 && x[5] > .05), mid = x => [x[1] + x[3] / 2, x[2] + x[4] / 2]; ok(h.every(x => Math.hypot(mid(x)[0] - mid(h.at(-1))[0], mid(x)[1] - mid(h.at(-1))[1]) < 3), '列表已经藏起来了，还从那里飞', h.slice(0, 2)); await v.rest(); await v.seated('song-7'); eq(await real(7), 7, '下一首：用的是替身'); await v.go('/settings'); await v.rest(); ok(!(await v.run(() => lab.stage.pages.get('/songs').live)), '列表该睡了，不然下面白测'); await v.go('/songs/8'); await v.rest(); await v.seated('song-8', '列表睡着'); ok(await v.run(() => lab.stage.pages.get('/songs').live), '借走了卡片，列表那页还睡着'); await v.tap('#back'); await v.rest(); eq(await v.run(() => [lab.stage.things.size, document.querySelectorAll('[data-k-shell] .card').length]), [1, 500], '没都还回去')
})
test('新页先画“在读”，位子晚到，又不是点卡片来的：到了照样借列表里那张，替身一帧不露', async open => {
  const v = await open('/songs'); await v.run(() => { document.querySelector('[data-song="7"]').mark = 7 }); await v.go('/slow/7'); await v.rest(); const shown = await v.run(async () => {
    lab.come(); let n = 0; const t0 = performance.now(); while (performance.now() - t0 < 600) { await new Promise(r => requestAnimationFrame(r)); await new Promise(r => setTimeout(r)); const s = document.querySelector('#standin'); if (s && getComputedStyle(s).visibility !== 'hidden') n++ } return [!!document.querySelector('#standin'), n]
  }); eq(shown, [true, 0], '替身露出来了'); await v.rest(); await v.seated('song-7'); eq(await v.run(() => document.querySelector('.cover-big [data-song="7"]')?.mark), 7, '用的是替身')
})
test('新页晚一秒半才来：旧页淡着等它，来了再换；焦点照样跟到新页；位子没写大小、没有替身，也借得到列表里那张', async open => {
  const v = await open('/songs'); await v.run(() => { document.querySelector('[data-song="9"]').mark = 9 }); await v.p.focus('#home'); await v.go('/hang'); await sleep(1500); eq(await v.run(() => [!!lab.stage.at.body?.querySelector('#hang'), lab.stage.pages.get('/songs').phase, +getComputedStyle(lab.stage.pages.get('/songs').sheet).opacity]), [false, 'leaving', .4], '旧页没淡着等'); await v.run(() => { lab.arrive() }); await sleep(100); await v.rest()
  ok(await v.run(() => lab.stage.at.body.contains(document.activeElement)), '焦点没跟过来', await v.run(() => document.activeElement.outerHTML.slice(0, 80))); eq(await v.run(() => document.querySelector('[data-k-spot="song-9"] [data-song="9"]')?.mark), 9, '没借到'); await v.seated('song-9')
})
test('位子上写的点击：借来的卡片、替身，点了都响', async open => {
  let v = await open('/songs'); await v.tap('[data-song="6"] b'); await v.rest(); const n = await v.run(() => lab.bubbled); await v.tap('.cover-big [data-song="6"] b'); eq(await v.run(() => [lab.hit, lab.bubbled]), [1, n + 1], '借来的卡片'); v = await open('/songs/6'); await v.tap('.cover-big b'); eq(await v.run(() => lab.hit), 1, '替身')
})
test('眼前正好六个链接：备好以后就停下，去过的那页还在、写了一半的字没丢', async open => {
  const v = await open('/find?q=a&keep=1'); await v.tap('#q'); await v.p.keyboard.type('写了一半'); await v.go('/six'); await sleep(2500); const now = () => v.run(() => [lab.stage.ids, [...lab.stage.pages.keys()].join()]), a = await now(); await sleep(900); eq(await now(), a, '拆了又备，停不下来'); ok(a[1].split(',').filter(k => k.startsWith('/six/')).length === 6, '没都备好', a)
  await v.go('/find?q=a&keep=1'); eq(await v.run(() => document.querySelector('#q').value), '写了一半', '去过的那页被拆了')
})
test('view 还 null 的网址不归舞台：不提前备，点了照浏览器原来的走', async open => {
  const v = await open('/two'); await sleep(900); await v.run(() => { document.querySelector('#disc').mark = 1 }); ok(!(await v.run(() => lab.stage.pages.has('/file.txt'))), '提前备了'); await Promise.all([v.p.waitForNavigation(), v.tap('#file')]); eq(await v.run(() => [location.pathname, document.querySelector('#disc')?.mark ?? null]), ['/file.txt', null], '被接管了')
})
test('带 # 的网址：滚到那一处，换页去和直接打开都一样', async open => {
  const top = v => v.run(() => Math.round(document.querySelector('#p-200').getBoundingClientRect().y)); let v = await open('/'); await v.go('/about#p-200'); await v.rest(); eq(await top(v), 0, '换页去'); await v.seated(); v = await open('/about#p-200'); await v.rest(); eq(await top(v), 0, '直接打开')
})
test('位子的 ref 拿得到节点；面板没写排法也占地方；规则可以比东西先挂上', async open => {
  let v = await open('/two'); eq(await v.run(() => [lab.ref?.dataset.kSpot, document.querySelector('.bare').getClientRects().length]), ['disc', 1], 'ref 或面板'); v = await open('/?early'); await sleep(700); eq(await v.run(() => { const T = lab.stage.things.get('disc'); return +(document.querySelector('#disc').getBoundingClientRect().width / T.goal.node.getBoundingClientRect().width).toFixed(3) }), 1.1, '规则没生效')
})
// ---- 环境 ----
test('使用者写了全局的 transition: all：飞的时候不落后，也不先闪到终点', async open => {
  const v = await open('/?ease'); await v.menu(); await sleep(700); const far = await v.run(async () => {
    const T = lab.stage.things.get('disc'), n = document.querySelector('#disc'), out = [], frame = () => new Promise(r => requestAnimationFrame(r)), t0 = performance.now(), from = n.getBoundingClientRect().x; navigation.navigate('/settings')
    while (performance.now() - t0 < 900) { await frame(); if (!T.tray.closest('[data-k-air]')) continue; const c = T.el.cell('x'), k = T.el.cell('scale'), t = document.timeline.currentTime, r = n.getBoundingClientRect(); out.push(Math.abs(r.x + r.width / 2 - c.y(t) - T.W / 2)) } return { n: out.length, most: Math.max(...out), way: Math.abs(n.getBoundingClientRect().x - from) }
  }); ok(far.n > 10 && far.way > 100 && far.most < far.way * .05, '和账上差太多', far); await v.rest(); await v.seated()
})
test('系统里开了“减少动态效果”：不飞，直接到', async open => {
  const v = await open(); await v.p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); await v.menu(); await v.tap('#tosongs'); await sleep(60); await v.rest(); await v.seated()
})
test('严格模式：照样是一个，照样坐准', async open => {
  const v = await open('/?strict'); await v.menu(); await v.seated(); await v.tap('#tosongs'); await v.rest(); await v.tap('[data-song="6"] b'); await v.rest(); await v.seated('song-6', '卡片'); await v.back(); await v.rest(); const s = await v.state(); eq([s.things, s.trays, s.live.disc], [1, 1, 1], '多了')
})

export async function check(srv, only) {
  srv.net = 500; const t0 = Date.now(), queue = [...T].filter(([n]) => !only || n.includes(only)).sort((a, b) => b[1][1] - a[1][1]), said = new Map(); let bad = 0
  await Promise.all(Array.from({ length: Math.min(+process.env.JOBS || 5, queue.length) }, async () => {
    const L = await lab({ alone: false }); try {
      for (let q; q = queue.shift();) {
        const [name, [f, ms]] = q, t = Date.now(), open = [], late = sleep(ms).then(() => { throw new Error('超时') }); late.catch(() => {})
        try { await Promise.race([f(async at => { const v = await visit(L, srv.url, at); open.push(v); return v }), late]); for (const v of open) ok(!v.bad.length, '页面报错', v.bad.slice(0, 2)); said.set(name, `✓ ${name} ${Date.now() - t}ms`) } catch (e) { bad++; said.set(name, `✗ ${name} ${String(e.message).slice(0, 900)}`) }
        console.log(said.get(name)); for (const v of open) await v.p.close().catch(() => {})
      }
    } finally { await L.close() }
  })); console.log(`共 ${said.size}，没过 ${bad}，用 ${((Date.now() - t0) / 1000).toFixed(0)} 秒`); return bad
}
