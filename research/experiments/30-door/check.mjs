// 30 的行为检查：不量快慢，只看对不对。由 ../30-door.mjs 的“对不对”调用，JOBS=2 限住同时开几个浏览器
import { lab, sleep } from '../../../benchmarks/src/lab.mjs'

const T = new Map(), test = (name, f, ms = 25000) => T.set(name, [f, ms])
const ok = (c, m, x) => { if (!c) throw new Error(m + ' ' + JSON.stringify(x)) }, eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m, [a, b])

// 开一页，带上几样常用的手脚
async function visit(L, url, at = '/') {
  const p = await L.browser.newPage(), bad = [], run = (f, ...a) => p.evaluate(f, ...a)
  p.on('pageerror', e => bad.push(String(e.stack ?? e).slice(0, 400))); p.on('console', m => { if (['error', 'warn'].includes(m.type())) bad.push(m.text().slice(0, 400)) })
  await p.goto(url + at); await p.waitForFunction('window.lab?.stage?.begun'); await sleep(200); for (let i = 0; i < 40 && await run(() => lab.stage.beat || lab.stage.R.raf); i++) await sleep(50) // 直接打开的一页自己有进场，等它停稳
  await run(() => {
    // 活的那份：节点记个号。坐在哪、在不在飞，都从它身上看
    lab.mark = id => { const n = lab.stage.at.body.querySelector(`[data-k-door="${id}"]>[data-k-box] .song`); n.mark = id; return true }; lab.of = id => [...document.querySelectorAll(`.song[data-song="${id}"]`)].find(n => n.mark === id)
    lab.look = id => { const n = lab.of(id); if (!n) return '不见了'; const d = n.querySelector('.disc').getAnimations()[0]; return { text: n.querySelector('input').value, liked: n.querySelector('button').ariaPressed, spin: Math.round(d.startTime), n: +n.querySelector('small').textContent } }
    // 坐在哪：位子（或卡片）里面的那块地方，和活的那份比
    lab.seat = id => { const n = lab.of(id); if (!n) return '不见了'; const p = n.parentNode.parentNode, r = n.getBoundingClientRect(), o = p.getBoundingClientRect(), where = p.matches('[data-k-spot]') ? '位子' : p.matches('[data-k-door]') ? '卡片' : '路上'; return { where, off: [r.x - o.x - p.clientLeft, r.y - o.y - p.clientTop, r.width - p.clientWidth].map(x => +x.toFixed(2)), seen: n.checkVisibility({ contentVisibilityAuto: true, opacityProperty: true, visibilityProperty: true }) } }
    lab.left = () => ({
      win: document.querySelectorAll('[data-k-win]').length,
      ghost: document.querySelectorAll('[data-k-ghost]').length,
      twin: document.querySelectorAll('[data-k-twin]').length,
      expected: [...lab.stage.doors.faces.values()].filter(f => !f.wait).length,
      loft: [...document.querySelectorAll('[data-k-loft],[data-k-back]')].reduce((n, x) => n + x.childNodes.length, 0),
      anims: document.getAnimations().filter(a => !(a instanceof CSSAnimation)).length,
      style: document.querySelectorAll('.song[style],.song [style]').length
    })
  })
  const state = () => run(() => { const s = lab.stage; return { at: s.at.key, faces: [...s.doors.faces.values()].map(F => [F.id, F.Q.key, F.P.key, F.goal, F.flying ? '飞' : '坐', F.live]), pages: [...s.pages.values()].map(P => P.key + ':' + P.phase), left: lab.left(), log: s.E.log.filter(l => l.broken || l.error).slice(-2) } })
  const still = async (ms = 6000) => { const t = Date.now(); await sleep(60); while (Date.now() - t < ms) { if (!(await run(() => lab.stage.beat || lab.stage.R.raf || lab.stage.doors.busy))) return true; await sleep(40) } return false }
  const rest = async ms => ok(await still(ms), '停不下来', await state())
  const seated = async (id, where = '位子', when = '') => { const v = await run(id => lab.seat(id), id); ok(v.where === where && v.seen && v.off.every(x => Math.abs(x) <= 1), `${when}${id} 没坐准`, [v, await state()]) }
  const tidy = async (when = '') => {
    const l = await run(() => lab.left())
    ok(!l.win && !l.twin && l.ghost === l.expected && !l.loft && !l.style, when + '没收拾干净', await state())
  }
  // 点眼前这一页里的一张卡片
  const tap = async id => {
    const at = await run(id => { const a = lab.stage.at.body?.querySelector(`[data-k-door="${id}"]>[data-k-link]`), r = a?.getBoundingClientRect(); if (!r?.width) return null; const x = r.x + r.width / 2, y = Math.min(r.y + 30, innerHeight - 6), h = document.elementFromPoint(x, y); return { x, y, hit: h === a, on: h?.outerHTML.slice(0, 120) } }, id); ok(at, '找不到 ' + id, await state()); ok(at.hit, '点不到 ' + id, at); await p.mouse.click(at.x, at.y)
  }
  // 逐帧记活的那份的左上角
  const film = id => run(id => { lab.film = []; lab.cut = false; const f = t => { const r = lab.of(id)?.getBoundingClientRect(); lab.film.push([t, r?.x, r?.y, document.getAnimations().some(a => a.pending)]); if (!lab.cut) requestAnimationFrame(f) }; requestAnimationFrame(f) }, id), cut = () => run(() => { lab.cut = true; return lab.film })
  const go = to => run(to => { navigation.navigate(to) }, to), back = () => run(() => { history.back() }), forward = () => run(() => { history.forward() })
  return { p, bad, run, state, still, rest, seated, tidy, tap, film, cut, go, back, forward }
}
// 用过一阵的样子：打到一半的字、点过喜欢
const use = async (v, id = 'a') => { await v.run(id => lab.mark(id), id); await v.p.click(`.home [data-song=${id}] input`); await v.p.keyboard.type('打到一半'); await v.p.click(`.home [data-song=${id}] button`); eq(await v.run(() => lab.stage.at.key), '/', '点里面的按钮、输入框，不该点开'); return v.run(id => lab.look(id), id) }
const same = async (v, was, id = 'a', when = '') => { const now = await v.run(id => lab.look(id), id); ok(now !== '不见了' && now.text === was.text && now.liked === was.liked && Math.abs(now.spin - was.spin) < 2 && now.n >= was.n, when + '不是原来那个，或者断过', [was, now, await v.state()]) }
// 一段路上有没有哪一帧跳了：这一步比前后两步都大出一截。卡住漏掉的帧照时间折算。浏览器还没说几时开始的那几帧不算：主线程读到的先停着、再往前赶，画面上没有（逐帧量看的是画面）
const jumps = f => { const v = f.slice(1).map((x, i) => Math.hypot(x[1] - f[i][1], x[2] - f[i][2]) / Math.max(16, x[0] - f[i][0]) * 16.7); return v.map((x, i) => [x - Math.max(v[i - 1] ?? 0, v[i + 1] ?? 0), i]).filter(([x, i]) => x > 6 && !f.slice(Math.max(0, i - 2), i + 3).some(x => x[3])).map(([x, i]) => [+x.toFixed(1), f.slice(Math.max(0, i - 1), i + 3)]) }

// ---- 是不是同一个 ----
for (const [name, at, slow] of [['', '/', 1], ['，放慢 5 倍', '/?slow=5', 5], ['，严格模式', '/?strict', 1]]) test('从头到尾是同一个：打到一半的字、喜欢、转着的动画、计时' + name, async open => {
  const v = await open(at), was = await use(v); await v.tap('a'); await sleep(160 * slow); await same(v, was, 'a', '路上'); eq((await v.run(() => lab.seat('a'))).where, '路上', '没飞起来'); await v.rest(9000); await v.seated('a'); await same(v, was, 'a', '整页里'); await v.tidy()
  await v.back(); await sleep(120 * slow); await same(v, was, 'a', '回来的路上'); await v.rest(9000); await v.seated('a', '卡片'); await same(v, was, 'a', '回到卡片里'); await v.tidy()
})
test('正在卡片里打字，换页不丢焦点', async open => {
  const v = await open(); await v.run(() => lab.mark('a')); await v.p.click('.home [data-song=a] input'); await v.p.keyboard.type('ab'); await v.go('/songs/a'); await v.p.keyboard.type('c'); await sleep(150); await v.p.keyboard.type('d'); await v.rest(); await v.p.keyboard.type('e'); await v.back(); await sleep(100); await v.p.keyboard.type('f'); await v.rest(); await v.p.keyboard.type('g'); eq(await v.run(() => [lab.look('a').text, document.activeElement === lab.of('a').querySelector('input')]), ['abcdefg', true], '字丢了，或者焦点跑了')
})
test('点开、收回，卡片一次都不重新渲染', async open => {
  const v = await open('/?quiet'); await sleep(1500); const n = () => v.run(() => ({ ...lab.renders })), a = await n(); await v.tap('a'); await v.rest(); await v.back(); await v.rest(); const b = await n(); eq(b, a, '重新渲染了')
})
// ---- 停得准，落得稳 ----
test('通知晚到把位子推下去：路上不跳，停稳坐准', async open => {
  const v = await open(); await v.run(() => lab.mark('a')); await v.film('a'); await v.tap('a'); await v.rest(); await v.seated('a'); const f = await v.cut(); eq(jumps(f), [], '跳了')
})
test('坐下的那一下，每样东西都不挪', async open => {
  const v = await open(), out = []; await v.run(() => { lab.mark('a'); document.head.insertAdjacentHTML('beforeend', '<style>.disc{animation-play-state:paused!important}</style>') })
  // 走到头、还没坐下的那一刻：看得见的那一份在哪（换了样子的看拷贝，图看裁它的四条边）；坐下以后，活的在哪
  for (const [go, name] of [[() => v.tap('a'), '点开'], [v.back, '收回']]) {
    await v.run(() => { lab.stage.doors.tick = () => true }); await go(); await sleep(1500)
    const a = await v.run(() => { const F = [...lab.stage.doors.faces.values()][0], l = lab.live = [...F.box.querySelectorAll('.song :not(small)')], w = F.twin ? [...F.twin.querySelectorAll('.song :not(small)')] : [], pic = [...F.blocks.values()].find(b => b.pane)?.pane, r = n => { const r = n.getBoundingClientRect(); return [r.x, r.y, r.right, r.bottom] }; return l.map((n, i) => { if (n.tagName === 'IMG' && pic) { const c = pic.bits.slice(-3, -1).map(b => b.i.firstElementChild.hasAttribute('data-k-bit') ? b.i.firstElementChild : b.i), [p, q] = c.map(r); return [n.className, [p[0], p[1], q[2], q[3]]] } const t = w[i]; return [n.tagName + '.' + n.className, r(t?.style.visibility === 'visible' && +getComputedStyle(t).opacity > .5 ? t : n)] }) })
    await v.run(() => { delete lab.stage.doors.tick }); await v.rest(); const b = await v.run(() => lab.live.map(n => { const r = n.getBoundingClientRect(); return [r.x, r.y, r.right, r.bottom] })); a.forEach(([n, x], i) => { const d = Math.max(...x.map((q, k) => Math.abs(q - b[i][k]))); if (d > .6) out.push([name, n, +d.toFixed(2)]) })
  } eq(out, [], '挪了')
})
test('打开以后列表滚过：收回到卡片现在的地方', async open => {
  const v = await open('/?long'), was = await use(v); await v.tap('a'); await v.rest(); await v.run(() => { lab.stage.pages.get('/').body.scrollTop = 90 }); await v.film('a'); await v.back(); await v.rest(); const f = await v.cut(); await v.seated('a', '卡片'); await same(v, was); eq(jumps(f), [], '跳了'); ok(Math.abs(await v.run(() => lab.stage.at.body.scrollTop) - 90) < 1, '滚动没留住')
})
test('打开以后改过窗口大小：收回到卡片现在的地方', async open => {
  const v = await open(), was = await use(v, 'c'); await v.tap('c'); await v.rest(); await v.p.setViewport({ width: 820, height: 700, deviceScaleFactor: 2 }); await sleep(150); await v.seated('c', '位子', '改完大小'); await v.film('c'); await v.back(); await v.rest(); const f = await v.cut(); await v.seated('c', '卡片'); await same(v, was, 'c'); eq(jumps(f), [], '跳了'); await v.tidy()
})
test('飞到一半改窗口大小', async open => {
  const v = await open(), was = await use(v); await v.tap('a'); await sleep(120); await v.p.setViewport({ width: 900, height: 680, deviceScaleFactor: 2 }); await v.rest(); await v.seated('a'); await v.back(); await sleep(120); await v.p.setViewport({ width: 1100, height: 760, deviceScaleFactor: 2 }); await v.rest(); await v.seated('a', '卡片'); await same(v, was); await v.tidy()
})
test('返回以后马上滚列表：窗和脸跟着卡片走', async open => {
  const v = await open('/?long'), was = await use(v); await v.tap('a'); await v.rest(); await v.back(); await sleep(130); for (let i = 0; i < 6; i++) { await v.run(() => { lab.stage.at.body.scrollTop += 18 }); await sleep(30) } await v.rest(); await v.seated('a', '卡片'); await same(v, was); await v.tidy()
})
test('窗正在开就滚整页：脸跟着位子走，坐下以后滚到哪还在哪', async open => {
  const v = await open(), was = await use(v), top = () => v.run(() => lab.stage.at.body.scrollTop); await v.run(() => { const D = lab.stage.doors, f = D.tick; lab.tops = []; D.tick = function (...a) { const x = lab.stage.at.body.scrollTop, on = this.busy, r = f.apply(this, a); if (on && !this.busy) lab.tops.push([x, lab.stage.at.body.scrollTop]); return r } })
  await v.tap('a'); await sleep(60); await v.run(() => { lab.stage.at.body.scrollTop += 120 }); await v.rest(); await v.seated('a'); ok(await top() >= 119, '滚动丢了', await top()); await v.back(); await v.rest(); await v.seated('a', '卡片'); await same(v, was); const t = await v.run(() => lab.tops); ok(t.length === 2 && t.every(([a, b]) => a === b), '坐下的时候滚动变了', t)
})
// ---- 打断 ----
test('两张大卡片同时在路上：来回，再半路返回', async open => {
  const v = await open(), was = await use(v); await v.tap('a'); await sleep(260); await v.run(() => lab.stage.at.body.scrollTo(0, 400)); await sleep(60); await v.run(() => lab.mark('b')); await v.tap('b'); eq(await v.run(() => [...lab.stage.doors.faces.values()].filter(F => F.flying).length), 2, '不是两扇都在路上'); await sleep(140); await v.back(); await sleep(120); await v.forward(); await sleep(150); await v.back(); await v.rest(); await v.seated('a'); await v.seated('b', '卡片'); await same(v, was); await v.back(); await v.rest(); await v.seated('a', '卡片'); await same(v, was); await v.tidy()
})
test('点开、收回、点开，一下比一下快', async open => {
  const v = await open(), was = await use(v); for (const ms of [200, 120, 60, 30, 10, 0]) { await v.tap('a').catch(() => v.go('/songs/a')); await sleep(ms); await v.back(); await sleep(ms) } await v.rest(); await v.seated('a', '卡片'); await same(v, was); await v.tidy()
})
test('点正往回收的那张：从眼下掉头再开；点它身上的按钮，还是按钮的事', async open => {
  const v = await open('/?slow=4'), was = await use(v), D = () => v.run(() => [lab.stage.at.key, ...[...lab.stage.doors.faces.values()].map(F => F.goal)]); await v.tap('a'); await v.rest(9000); await v.back(); await sleep(400)
  const hit = async sel => { const at = await v.run(sel => { const n = lab.of('a'), r = n.querySelector(sel).getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2; return { x, y, on: n.contains(document.elementFromPoint(x, y)) } }, sel); ok(at.on, '点不到 ' + sel, at); await v.p.mouse.click(at.x, at.y); await sleep(50) }
  await hit('button'); eq(await D(), ['/', 'S'], '点的是按钮，却掉头了'); eq((await v.run(() => lab.look('a'))).liked, 'false', '按钮没按到'); await hit('button')
  await v.run(() => addEventListener('click', e => { if (e.target.matches('[data-k-link]') && e.shiftKey) { lab.key = true; e.preventDefault() } }, true)); await v.p.keyboard.down('Shift'); await hit('.cover'); await v.p.keyboard.up('Shift'); eq([await v.run(() => lab.key), ...await D()], [true, '/', 'S'], '按着的修饰键没带过去')
  await v.film('a'); await hit('.cover'); eq(await D(), ['/songs/a', 'B'], '点了没反应'); await v.rest(9000); eq(jumps(await v.cut()), [], '跳了'); await v.seated('a'); await same(v, was); await v.tidy()
})
test('连着退两次：要回的那一页自己也在收，它跟着淡掉，不孤零零挂在外面', async open => {
  const v = await open(), was = await use(v); await v.tap('a'); await v.rest(); await v.run(() => lab.stage.at.body.scrollTo(0, 400)); await sleep(80); await v.run(() => lab.mark('b')); await v.tap('b'); await v.rest(); await v.back(); await sleep(120); await v.back(); await sleep(40)
  const b = () => v.run(() => { const n = lab.of('b'), w = n?.closest('[data-k-win]'); if (!w) return { gone: true }; const r = n.getBoundingClientRect(); let see = 1; for (let x = n; x; x = x.parentElement) see *= +getComputedStyle(x).opacity; return { see: +see.toFixed(2), under: !w.contains(document.elementFromPoint(r.x + r.width / 2, Math.min(r.y + 20, innerHeight - 4))) } }), now = await b(); ok(now.gone || now.under, '正在淡掉的窗还挡着下面的点击', now)
  await sleep(240); const l = await b(); ok(l.gone || l.see < .1, '还挂在那里', [l, await v.state()]); await v.rest(); await v.seated('a', '卡片'); await same(v, was); ok(await v.run(() => !!lab.of('b')?.closest('[data-k-door=b]')), 'b 没回到它的卡片里'); await v.tidy(); await v.tap('a'); await v.rest(); await v.seated('a'); await v.seated('b', '卡片'); await same(v, was)
})
test('正往回收，又去了别的页：没有地方可回，跟着淡掉', async open => {
  const v = await open(), was = await use(v); await v.tap('a'); await v.rest(); await v.back(); await sleep(100); await v.go('/plain'); await sleep(300); const see = await v.run(() => { const w = lab.of('a')?.closest('[data-k-win]'); return w ? +getComputedStyle(w).opacity : 0 }); ok(see < .1, '还挂在那里', [see, await v.state()]); await v.rest(); await v.tidy(); await v.back(); await v.rest(); await v.seated('a', '卡片'); await same(v, was)
})
test('刚要离开的整页又往回收：它自己正浮开几像素，脸不跟着偏', async open => {
  const v = await open(), was = await use(v); await v.tap('a'); await v.rest(); await v.go('/plain'); await sleep(70); await v.film('a'); await v.go('/'); await sleep(250); const y = await v.run(() => { const P = lab.stage.pages.get('/songs/a'); return lab.stage.doors.faces.get(P)?.flying ? P.loft.getBoundingClientRect().y : '没在飞' }); ok(Math.abs(y) < .5, '偏了', y); await v.rest(); eq(jumps(await v.cut()), [], '跳了'); await v.seated('a', '卡片'); await same(v, was); await v.tidy()
})
test('整页正当成普通页离开，又从首页的卡片点开它：脸和窗不跟着它浮的那几像素偏', async open => {
  const v = await open(); for (const ms of [150, 40]) {
    await v.tap('a'); await v.rest(); await v.run(() => lab.stage.at.body.scrollTo(0, 400)); await sleep(80); await v.tap('c'); await v.rest() // c 是从 a 那一页开出来的。首页里 c 的卡片这一刻看不见，它就当成普通页离开；看得见的话会收进去
    await v.run(() => {
      document.head.append(Object.assign(document.createElement('style'), {
        id: 'away',
        textContent: '[data-k-door=c]{display:none}.home [data-k-door=d]{grid-column:4}'
      }))
    })
    await v.go('/'); await sleep(ms); await v.run(() => { document.querySelector('#away').remove(); lab.mark('c'); lab.off = []; lab.cut = false; const P = lab.stage.pages.get('/songs/c'), f = () => { if (lab.stage.doors.faces.get(P)?.flying) lab.off.push(Math.abs(P.loft.getBoundingClientRect().y)); if (!lab.cut) requestAnimationFrame(f) }; f() })
    await v.tap('c'); await v.rest(); const [n, most] = await v.run(() => { lab.cut = true; return [lab.off.length, Math.max(...lab.off)] }); ok(n > 20 && most < .5, '偏了', [n, most]); await v.seated('c'); await v.tidy(); await v.go('/'); await v.rest()
  }
})
test('从 a 里点开 b，又从 b 里点回 a：a 里那张 b 的卡片路上不空，活的回来那一下不挪', async open => {
  const v = await open(); await v.run(() => document.head.insertAdjacentHTML('beforeend', '<style>.notice{display:none!important}</style>')); await v.tap('a'); await v.rest(); await v.run(() => lab.stage.at.body.scrollTo(0, 400)); await sleep(80); await v.run(() => lab.mark('b')); await v.tap('b'); await v.rest()
  await v.p.click('[data-k-spot=b]>[data-k-box] input'); await v.p.keyboard.type('在整页里写的'); await v.p.click('[data-k-spot=b]>[data-k-box] button'); const was = await v.run(() => lab.look('b')); await v.run(() => lab.stage.at.body.scrollTo(0, 400)); await sleep(80)
  // 每一帧，a 那一页里 b 的卡片露着几份、在卡片里排在哪、里面是什么（整页的内容会一块块浮进来，所以拿卡片当参照）
  await v.run(() => { const s = lab.stage, P = s.pages.get('/songs/a'), n = P.body.querySelector('[data-k-door=b]'); lab.film = []; lab.cut = false; const f = () => { if (s.at === P && n.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true })) { const l = [...n.querySelectorAll('.song')].filter(x => x.checkVisibility({ visibilityProperty: true })), x = l[0], r = x?.querySelector('.cover').getBoundingClientRect(), o = n.getBoundingClientRect(), q = k => x.querySelector(k); lab.film.push([l.length, ...(x ? [r.x - o.x, r.y - o.y, r.width, !!x.mark, q('.cover').complete, q('input').value, q('button').ariaPressed, Math.round(q('.disc').getAnimations()[0].startTime)] : [])]) } if (!lab.cut) requestAnimationFrame(f) }; requestAnimationFrame(f) })
  await v.tap('a'); await v.rest(); await sleep(80); const f = await v.run(() => { lab.cut = true; return lab.film }), one = f[0]; ok(f.length > 20 && f.every(x => x[0] === 1), '空了', [f.length, f.filter(x => x[0] !== 1).length]); ok(!one[4] && f.at(-1)[4], '没经过替身', [one[4], f.at(-1)[4]])
  const off = f.filter(x => [1, 2, 3].some(i => Math.abs(x[i] - one[i]) > .6) || !x[5] || x[6] !== was.text || x[7] !== was.liked || Math.abs(x[8] - was.spin) > 1); eq(off.slice(0, 2), [], '替身和活的不一样'); await v.seated('b', '卡片'); await same(v, was, 'b'); await v.tidy()
})
test('整页还在走，点开里面的一张：照它眼下的快慢接着走，不顿一下', async open => {
  const v = await open(); await v.tap('d'); await sleep(110); const x = await v.run(async () => {
    const s = lab.stage, D = s.doors, { aim } = s, of = id => D.faces.get(s.pages.get('/songs/' + id)), speed = (l, t) => l.reduce((x, c) => x + c.y(t + 1) - c.y(t), 0); let out = null
    s.aim = function (...a) { const r = aim.apply(this, a), t = s.E.now(), d = of('d'), b = of('b'); if (b?.placed && !out) out = { was: ['x', 'y'].map(k => speed([d.slide.cell(k)], t)), is: ['x', 'y'].map(k => speed([b.face.cell(k)], t)), box: ['x', 'y'].map(k => speed([b.frame[0].el.cell(k)], t)) }; return r } // 动完手再读：账是从那一刻重写的，往前读是平的
    lab.mark('b'); s.at.body.querySelector('[data-k-door=b]>[data-k-link]').click(); for (let i = 0; i < 40 && !out; i++) await new Promise(r => setTimeout(r)); s.aim = aim; return out
  })
  ok(x && Math.hypot(...x.was) > .5, '那一页没在走，查不出来', x); ok([x.is, x.box].every(l => l.every((n, i) => Math.abs(n - x.was[i]) < Math.max(.15, Math.hypot(...x.was) * .15))), '速度断了（像素每毫秒）', x); await v.rest(); await v.seated('b'); await v.tidy()
})
test('首页刚回来、自己还没浮起来，又点开一张：裁窗的三层一起走，窗里的内容不偏', async open => {
  const v = await open(); for (const ms of [0, 20, 60]) {
    await v.go('/plain'); await v.rest(); await sleep(100); await v.go('/'); await sleep(ms); const [n, most] = await v.run(async () => { const s = lab.stage, P = s.page('/songs/a'), off = []; document.querySelector('.home [data-k-door=a]>[data-k-link]').click(); for (let i = 0; i < 60; i++) { await new Promise(requestAnimationFrame); const F = s.doors.faces.get(P), t = s.E.now(); if (F?.flying && F.placed) off.push(Math.hypot(...['x', 'y'].map(k => F.frame.slice(0, 3).reduce((x, b) => x + b.el.cell(k).y(t), 0)))) } return [off.length, Math.max(...off)] })
    ok(n > 20 && most < .5, '偏了', [ms, n, most]); await v.rest(); await v.back(); await v.rest()
  } await v.tidy()
})
// 隔一会儿让一页的内容挪两像素，它那扇窗就一直落不定；up 是要一直等到的事
const HOLD = async ([key, up]) => { const s = lab.stage, D = s.doors, of = k => D.faces.get(s.pages.get(k)), m = s.pages.get(key).body.querySelector('main'), t0 = performance.now(); let i = 0; while (performance.now() - t0 < 4000) { m.style.paddingTop = 48 + ++i % 2 * 2 + 'px'; await new Promise(r => setTimeout(r, 60)); const G = of(up); if (G && !G.flying && of(key)?.flying) return true } return [of(key)?.flying, of(up)?.flying] }, OPEN = id => lab.stage.at.body.querySelector(`[data-k-door="${id}"]>[data-k-link]`).click()
test('三扇窗叠着开，最底下那扇落得最晚：不把压在它上面、还看得见的页藏掉', async open => {
  const v = await open(); await v.tap('a'); await sleep(150); await v.run(OPEN, 'b'); eq(await v.run(HOLD, ['/songs/a', '/songs/b']), true, '没摆成'); await v.run(OPEN, 'c')
  const out = await v.run(async () => { const s = lab.stage, D = s.doors, of = k => D.faces.get(s.pages.get(k)), l = []; for (let i = 0; i < 120 && !(of('/songs/c') && !of('/songs/c').flying); i++) { l.push([of('/songs/a').flying, s.pages.get('/songs/b').phase]); await new Promise(requestAnimationFrame) } return l })
  ok(out.some(([a]) => a) && out.some(([a]) => !a), '底下那扇没在路上落定，查不出来', out.length); eq(out.filter(([, p]) => p === 'asleep').length, 0, '还看得见就藏了'); await v.rest(); await v.go('/'); await v.rest(); await v.tidy()
})
test('去的那一页早被盖住了，从它开出来的窗还在底下飞：当场收回去，停得下来', async open => {
  const v = await open(); await v.tap('a'); await v.rest(); await v.run(() => { lab.mark('b') }); const was = await v.run(() => lab.look('b')); await v.run(OPEN, 'b'); await sleep(150); await v.run(OPEN, 'c'); eq(await v.run(HOLD, ['/songs/b', '/songs/c']), true, '没摆成'); eq(await v.run(() => lab.stage.pages.get('/songs/a').phase), 'asleep', '没盖住'); await v.run(OPEN, 'a'); await v.rest(); await v.seated('b', '卡片'); await same(v, was, 'b'); await v.tidy()
})
test('刚离开的那张又从首页点开，有别的窗正往它身上收：它压在首页上面，那扇窗压在它上面', async open => {
  const v = await open('/songs/b?slow=3'); await sleep(900); await v.run(() => lab.mark('a')); await v.run(OPEN, 'a'); await sleep(300); await v.run(OPEN, 'c'); await sleep(300); await v.go('/'); await sleep(150); await v.run(OPEN, 'a')
  const out = await v.run(async () => { const s = lab.stage, D = s.doors, P = k => s.pages.get(k), f = k => D.faces.get(P(k)), l = []; while (f('/songs/a')?.flying && l.length < 300) { l.push([f('/songs/c')?.flying && f('/songs/c').goal === 'S', +getComputedStyle(P('/').box).zIndex, +getComputedStyle(P('/songs/a').box).zIndex, +getComputedStyle(P('/songs/c').box).zIndex]); await new Promise(requestAnimationFrame) } return l })
  ok(out.length > 20 && out.filter(x => x[0]).length > 5, '没摆成：没有窗正往它身上收', [out.length, out[0]]); eq(out.filter(([on, home, a, c]) => home >= a || (on && a >= c)).length, 0, '压反了 ' + JSON.stringify(out[0])); await v.rest(9000); await v.seated('a'); await v.go('/'); await v.rest(9000); await v.tidy()
})
test('一层层开进去，一下子退回首页', async open => {
  const v = await open(), was = await use(v); await v.tap('a'); await v.rest(); await v.run(() => lab.stage.at.body.scrollTo(0, 400)); await sleep(80); await v.tap('b'); await v.rest(); await v.run(() => { history.go(-2) }); await v.rest(); await v.seated('a', '卡片'); await same(v, was); await v.tidy(); await v.tap('a'); await v.rest(); await v.seated('a'); await same(v, was)
})
// ---- 晚到 ----
test('没备好、搭一次要 300 毫秒的整页：照样是同一个，停稳坐准', async open => { const v = await open('/?late'), was = await use(v); await v.tap('a'); await v.rest(); await v.seated('a'); await same(v, was); await v.back(); await v.rest(); await v.seated('a', '卡片'); await same(v, was); await v.tidy() })
test('没备过的整页，点开只搭一遍', async open => { // 要真鼠标：脚本点的那一下，React 来不及先动手，看不出来
  const v = await open('/?late'), got = {}; for (const id of ['a', 'b', 'c']) { await v.run(id => lab.mark(id), id); await v.tap(id); await v.rest(); await v.seated(id); await v.back(); await v.rest(); got[id] = 1 }
  eq(await v.run(() => lab.built), got, '搭了不止一遍')
})
test('整页来了，位子还没来：等它；来了接上', async open => {
  const v = await open('/?hold'), was = await use(v)
  await v.tap('a'); await sleep(1300)
  eq((await v.run(() => lab.seat('a'))).where, '路上', '没等')
  await v.film('a')
  await v.run(() => lab.stage.at.body.querySelector('[data-late]').come())
  await v.rest()
  const f = await v.cut()
  await v.seated('a'); await same(v, was); eq(jumps(f), [], '跳了')
})
test('整页还没搭，马上又点了另一张：不报错，头一张掉头，后点的照走', async open => {
  const v = await open('/?lazy'), was = await use(v); await v.run(() => lab.mark('b')); const now = await v.run(async () => { const s = lab.stage, tap = id => document.querySelector(`.home [data-k-door="${id}"]>[data-k-link]`).click(); tap('a'); for (let i = 0; i < 99 && s.at.key !== '/songs/a'; i++) await 0; tap('b'); for (let i = 0; i < 99 && s.at.key !== '/songs/b'; i++) await 0; return [s.at.key, ...[...s.doors.faces.values()].map(F => [F.id, F.goal, F.flying && F.placed])] })
  eq(now, ['/songs/b', ['a', 'S', true], ['b', 'B', true]], '没走起来'); await v.rest(); await v.seated('b'); await v.go('/?lazy'); await v.rest(); await v.seated('a', '卡片'); await v.seated('b', '卡片'); await same(v, was); await v.tidy()
})
// ---- 不从卡片走 ----
test('按“前进”：还从那张卡片开', async open => { const v = await open(), was = await use(v); await v.tap('a'); await v.rest(); await v.back(); await v.rest(); await v.forward(); await sleep(80); eq((await v.run(() => lab.seat('a'))).where, '路上', '没从卡片开'); await v.rest(); await v.seated('a'); await same(v, was) })
test('卡片滚到看不见的地方，用别的办法过去：不飞，还是同一个', async open => {
  const v = await open('/?long'), was = await use(v); await v.run(() => { lab.stage.at.body.scrollTop = 900 }); await sleep(80); await v.go('/songs/a'); await v.rest(); await v.seated('a'); await same(v, was); await v.back(); await v.rest(); await v.seated('a', '卡片').catch(async e => { const s = await v.run(() => lab.seat('a')); ok(s.where === '卡片', e.message) }); await same(v, was); await v.tidy()
})
test('去一页，它的卡片在正淡掉的那页里：脸直接坐过去，那张卡片不空出来', async open => {
  const v = await open('/?slow=3'); await v.tap('a'); await v.rest(9000); await v.run(() => lab.mark('c')); const was = await v.run(() => lab.look('c')); await v.go('/plain'); await sleep(90); await v.go('/songs/c') // 是 a 那一页里的 c，不是首页的
  const seen = await v.run(async () => { const Q = lab.stage.pages.get('/songs/a'), n = Q.body.querySelector('[data-k-door=c]'), out = []; for (let i = 0; i < 200 && Q.phase === 'leaving' && +getComputedStyle(Q.sheet).opacity > .05; i++) { out.push([...n.querySelectorAll('.cover')].some(x => x.checkVisibility({ visibilityProperty: true }))); await new Promise(requestAnimationFrame) } return out })
  ok(seen.length > 5 && seen.every(Boolean), '空了', [seen.length, seen.filter(x => !x).length]); await v.rest(9000); await v.seated('c'); await v.go('/songs/a'); await v.rest(9000); await v.seated('c', '卡片'); await same(v, was, 'c'); await v.tidy()
})
test('直接打开一首歌：替身顶着；返回、从别处进来都不出错', async open => {
  const v = await open('/songs/a'); eq(await v.run(() => lab.stage.at.body.querySelectorAll('[data-k-spot] .song').length), 1, '没有替身'); await v.p.click('.back'); await v.rest(); eq(await v.run(() => lab.stage.at.key), '/', '没回去'); await v.tap('b'); await v.rest(); await v.go('/plain'); await v.rest(); await v.p.click('#toa'); await v.rest(); await v.p.click('.page:not([data-k-off] *) .back').catch(() => {}); await v.rest(); await v.tidy()
})
test('开着的时候，列表里把它删了：位子换成替身，返回不留东西', async open => {
  const v = await open(); await v.run(() => lab.mark('a')); await v.tap('a'); await v.rest(); await v.run(() => lab.list(l => l.filter(s => s.id !== 'a'))); await v.rest(); await sleep(100); const n = await v.run(() => { const p = lab.stage.at.body.querySelector('[data-k-spot]'), l = [...p.querySelectorAll('.song')].filter(n => n.checkVisibility()); return [l.length, l[0]?.mark ?? null] }); eq(n, [1, null], '还是那份没人管的，或者空了'); await v.back(); await v.rest(); await v.tidy(); eq(await v.run(() => lab.stage.at.body.querySelectorAll('[data-k-door]').length), 3, '卡片数不对')
})
test('正在打开，列表里把它删了：照样开完，落下换成替身', async open => { const v = await open(); await v.run(() => lab.mark('a')); await v.tap('a'); await sleep(140); await v.run(() => lab.list(l => l.filter(s => s.id !== 'a'))); await v.rest(); eq(await v.run(() => [...lab.stage.at.body.querySelector('[data-k-spot]').querySelectorAll('.song')].filter(n => n.checkVisibility()).map(n => n.mark ?? null)), [null], '还是没人管的那份'); await v.back(); await v.rest(); await v.tidy() })
test('正往回收，列表里把它删了：淡掉，不留东西', async open => { const v = await open(); await v.tap('a'); await v.rest(); await v.back(); await sleep(100); await v.run(() => lab.list(l => l.filter(s => s.id !== 'a'))); await v.rest(); await v.tidy(); eq(await v.run(() => lab.stage.at.body.querySelectorAll('[data-k-door]').length), 3, '卡片数不对') })
// ---- 环境 ----
test('系统里开了“减少动态效果”：不飞，还是同一个', async open => {
  const v = await open(); await v.p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); const was = await use(v); await v.tap('a'); await v.rest(); await v.seated('a'); await same(v, was); await v.back(); await v.rest(); await v.seated('a', '卡片'); await same(v, was); await v.tidy()
})
test('只用键盘：Tab 到卡片，回车点开；返回以后焦点还在那张卡片上', async open => {
  const v = await open(); await v.run(() => lab.mark('a')); await v.p.keyboard.press('Tab'); const on = await v.run(() => [document.activeElement.ariaLabel, document.activeElement.getAttribute('href')]); eq(on, ['夜里开车去看海的那一次', '/songs/a'], '第一个能停的不是卡片'); await v.p.keyboard.press('Enter'); await v.rest(); await v.seated('a'); ok(await v.run(() => lab.stage.at.box.contains(document.activeElement)), '焦点没进整页', await v.run(() => document.activeElement?.outerHTML.slice(0, 120))); await v.back(); await v.rest(); eq(await v.run(() => document.activeElement.getAttribute('href')), '/songs/a', '焦点没回到卡片')
})
test('来回八次，不越积越多', async open => {
  const v = await open(), size = () => v.run(() => ({ nodes: document.querySelectorAll('*').length, anims: document.getAnimations().length, slots: lab.stage.R.slots.size, els: lab.stage.E.elements.size, values: lab.stage.E.values.size, live: { ...lab.live } })), trip = async () => { await v.tap('a'); await sleep(200); await v.back(); await v.rest(); await v.tap('b'); await v.rest(); await v.back(); await v.rest() }; await trip(); await sleep(1800); const a = await size(); for (let i = 0; i < 3; i++) await trip(); await sleep(1800); eq(await size(), a, '多了')
}, 40000)

export async function check(srv, only) {
  const t0 = Date.now(), queue = [...T].filter(([n]) => !only || n.includes(only)).sort((a, b) => b[1][1] - a[1][1]), said = new Map(); let bad = 0
  await Promise.all(Array.from({ length: Math.min(+process.env.JOBS || 4, queue.length) }, async () => {
    const L = await lab({ alone: false }); try {
      for (let q; q = queue.shift();) {
        const [name, [f, ms]] = q, t = Date.now(), open = [], late = sleep(ms).then(() => { throw new Error('超时') }); late.catch(() => {})
        try { await Promise.race([f(async at => { const v = await visit(L, srv.url, at); open.push(v); return v }), late]); for (const v of open) ok(!v.bad.length, '页面报错', v.bad.slice(0, 2)); said.set(name, `✓ ${name} ${Date.now() - t}ms`) } catch (e) { bad++; said.set(name, `✗ ${name} ${String(e.message).slice(0, 1100)}`) }
        console.log(said.get(name)); for (const v of open) await v.p.close().catch(() => {})
      }
    } finally { await L.close() }
  })); console.log(`共 ${said.size}，没过 ${bad}，用 ${((Date.now() - t0) / 1000).toFixed(0)} 秒`); return bad
}
