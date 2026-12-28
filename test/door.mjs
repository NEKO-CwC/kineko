// 点开长成整页：各种样子的卡片，和按下去、只在整页里才要的内容
import { eq, handed, hops, most, ok, sleep } from './lab.mjs'
export const T = new Map(), test = (name, f, ms = 20000) => T.set(name, [f, ms])
const face = q => v => v.run(q => { const F = [...lab.stage.doors.faces.values()].find(F => F.id === q); return F && { flying: F.flying, live: F.live, blocks: F.blocks ? [...F.blocks.keys()] : null } }, q)
const link = id => `[data-k-door=${id}]>[data-k-link]`, start = async (open, at = '/kinds') => { const v = await open(at); await v.rest(); await sleep(700); return v }
const seat = (v, id, where) => v.run((id, where) => { const box = [...document.querySelectorAll('[data-k-box]')].find(n => (n.parentNode.dataset.kDoor ?? n.parentNode.dataset.kSpot) === id && n.parentNode.closest('[data-k-page]') === lab.stage.at.box); return !!box && box.parentNode.hasAttribute(where) }, id, where)
const home = async (v, id) => { await v.back(); await v.rest(); ok(await seat(v, id, 'data-k-door'), id + ' 没回到卡片里'); const l = await v.left(); ok(!l.wins && !l.copies && !l.moving, '没收拾干净', l) }

for (const id of ['dash', 'rtl', 'post', 'inner', 'goods', 'person']) test(`${id}：点开、停稳、返回，两头坐准，什么都不留`, async open => {
  const v = await start(open); await v.tap(link(id), [.9, .08]); await sleep(120); ok((await face(id)(v))?.flying, '没飞起来'); await v.rest(); if (id !== 'dash') ok(await seat(v, id, 'data-k-spot'), '没坐进位子'); await home(v, id)
})
test('虚线边框：路上画的也是虚线；整页里没有位子的，卡片里的内容马上淡掉', async open => {
  const v = await start(open); await v.tap(link('dash')); await sleep(60); const a = await v.run(() => { const F = [...lab.stage.doors.faces.values()][0], s = new Set(F.frame.slice(3).flatMap(b => ['Top', 'Right', 'Bottom', 'Left'].filter(k => parseFloat(getComputedStyle(b.i)[`border${k}Width`])).map(k => k + getComputedStyle(b.i)[`border${k}Style`]))); return { s: [...s].sort(), strip: F.frame.slice(3).some(b => getComputedStyle(b.i).backgroundImage !== 'none') } }); eq([a.s, a.strip], [['Bottomdashed', 'Leftdashed', 'Rightdashed', 'Topdashed'], false], '边框不对')
  await sleep(330); const o = await v.run(() => { const F = [...lab.stage.doors.faces.values()][0]; return F.flying ? +getComputedStyle(F.tray).opacity : 0 }); ok(o < .15, '还没淡掉', o); await v.rest(); await home(v, 'dash')
})
test('底色、边框、裁切写在里面那一层：窗照它长大，里面的各走各的，不整块混着换', async open => {
  const v = await start(open); await v.tap(link('inner'), [.9, .1]); await sleep(120); const a = await v.run(() => { const F = [...lab.stage.doors.faces.values()][0], n = F.box.firstElementChild, c = getComputedStyle(n), back = [...F.P.back.querySelectorAll('[data-k-bit]')].map(b => getComputedStyle(b).backgroundColor); return { bg: c.backgroundColor, over: c.overflowX, back: back.includes('rgb(236, 254, 255)'), whole: F.blocks.has('b0 a'), mark: [...F.blocks.keys()].length } })
  eq([a.bg, a.over, a.back, a.whole], ['rgba(0, 0, 0, 0)', 'visible', true, false], '不对'); ok(a.mark >= 3, '没有分开走', a); await v.rest(); eq(await v.run(() => { const c = getComputedStyle(document.querySelector('[data-k-spot=inner] .inner')); return [c.backgroundColor, c.overflowX] }), ['rgb(236, 254, 255)', 'hidden'], '停稳以后没还原'); await home(v, 'inner')
})
test('底色、边框、裁切写了 !important，还带过渡：路上照样藏得住，回来以后还原，不闪', async open => {
  const v = await start(open); await v.p.addStyleTag({ content: '.inner{background:#ecfeff!important;border-color:#cbd5e1!important;overflow:hidden!important;transition:background-color .3s,border-color .3s}.inner .mark{background:#facc15!important;transition:background-color .3s}' }); await v.rest()
  const see = () => v.run(() => { const F = [...lab.stage.doors.faces.values()][0], n = F?.flying ? F.box.firstElementChild : document.querySelector('.k-inner .inner'), c = getComputedStyle(n); return [c.backgroundColor, c.borderTopColor, c.overflowX, getComputedStyle(n.querySelector('.mark')).backgroundColor] }), bare = ['rgba(0, 0, 0, 0)', 'rgba(0, 0, 0, 0)', 'visible'], own = ['rgb(236, 254, 255)', 'rgb(203, 213, 225)', 'hidden', 'rgb(250, 204, 21)']
  eq(await see(), own, '白测'); await v.tap(link('inner'), [.9, .1]); await sleep(150); eq((await see()).slice(0, 3), bare, '路上没藏住'); await v.rest(); await v.back(); await sleep(120); eq((await see()).slice(0, 3), bare, '收回时没藏住')
  const f = await v.run(async () => { const out = []; for (let i = 0; i < 90; i++) { if (!lab.stage.doors.busy) { const n = document.querySelector('.k-inner .inner'), c = getComputedStyle(n); out.push([c.backgroundColor, c.borderTopColor, c.overflowX, getComputedStyle(n.querySelector('.mark')).backgroundColor].join()) } await new Promise(requestAnimationFrame) } return out }); ok(f.length > 3 && f.every(x => x === own.join()), '还原的时候慢慢变，或者没还原', [f.length, f.find(x => x !== own.join())]); await v.rest(); const l = await v.left(); ok(!l.anims && !l.copies && !(await v.run(() => document.querySelector('[data-k-bare],[data-k-free]'))), '没收拾干净', l)
})
test('从右往左排：标题的右边一直贴着它该在的地方，不从左边窜过来', async open => {
  const v = await start(open); const a = await v.run(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector('.k-rtl .line')); return r.getBoundingClientRect().right }); await v.tap(link('rtl'), [.1, .1]); await sleep(40)
  const f = await v.run(async () => { const out = [], F = [...lab.stage.doors.faces.values()][0]; while (F.flying && out.length < 40) { const n = F.box.querySelector('.line'), t = F.twin?.querySelector('.line'), of = n => { const r = document.createRange(); r.selectNodeContents(n); return r.getBoundingClientRect().right }; out.push([of(n), t ? of(t) : null]); await new Promise(requestAnimationFrame) } return out }), z = await v.run(() => { const n = lab.stage.at.body.querySelector('[data-k-ghost] .line') ?? lab.stage.at.body.querySelector('.line'), r = document.createRange(); r.selectNodeContents(n); return r.getBoundingClientRect().right })
  const gap = Math.max(...f.filter(x => x[1] !== null).map(x => Math.abs(x[0] - x[1]))); ok(f.some(x => x[1] !== null) && gap < 3, '新旧两份的右边没对齐', [gap, a, z, f.slice(0, 5)]); await v.rest(); await home(v, 'rtl')
})
for (const id of ['rtl', 'goods', 'post', 'person', 'side']) test(`${id}：路上动的每一样都交给了合成线程，新旧两份才对得齐`, async open => {
  const v = await start(open), h = await handed(v, async () => { await v.tap(link(id), [.6, .08]); await v.rest(); await v.back(); await v.rest() }); ok(h.all > 12, '白测', h); eq(h.bad, [], '留在主线程上画')
})
// 卡片什么时候分块，看上一次花了多久。两种都要走，所以写死。头一回也要查：停着的时候排练过一遍，代码已经热了，块不会晚两三格才画出来
for (const eager of [true, false]) test(`靠右的按钮，${eager ? '点下去就分块' : '过一帧才分块'}：点开、收回，一路不落在窗的右边外面`, async open => {
  const v = await start(open); await sleep(1500); ok(await v.run(() => lab.stage.doors.runs) === 3, '停下来没有排练'); await v.run(on => { const s = lab.stage, go = s.go; s.doors.eager = on; s.go = function (...a) { const P = go.apply(this, a); lab.cutAt = [...s.doors.faces.values()][0]?.blocks.size > 0; return P } }, eager); // cutAt：点下去的那个任务里分好了没有。隔一次来回再看，早就过了一帧
  const film = () => v.run(async () => { const out = [], F = [...lab.stage.doors.faces.values()][0]; for (let i = 0; i < 60 && F?.flying; i++) { const b = F.box.querySelector('.like').getBoundingClientRect(), w = F.P.panes[1].getBoundingClientRect(); if (!document.getAnimations().some(a => a.pending)) out.push(Math.round(w.x - b.right)); await new Promise(requestAnimationFrame) } return out }) // 还没开始的那几格，主线程看到的和画出来的不是同一刻，不算
  for (let i = 0; i < 3; i++) { const at = await v.box(link('side')); await v.p.mouse.move(at.x + at.w / 2, at.y + at.h / 2); await sleep(500); await v.tap(link('side'), [.5, .5]); // 先指着，整页才搭得好
    eq(await v.run(() => lab.cutAt), eager, eager ? '点下去没分块' : '点下去就分了，白测')
    const a = await film(); await v.rest(); await sleep(500); await v.back(); await sleep(20); const b = await film(); await v.rest(); ok(a.length > 15 && b.length > 15, '白测', [a, b]); ok(Math.min(...a, ...b) > 0, `第 ${i + 1} 回被窗的边裁掉了`, [a.slice(0, 20), b.slice(0, 20)]); await sleep(300) }
})
test('大图点开才下载、半路才到：换上去不跳；返回以后又撤掉', async open => {
  const v = await start(open, '/kinds?img=200'); eq(await v.run(() => document.querySelectorAll('.large').length), 0, '没点开就下载了'); await v.film('.k-goods .small'); await v.tap(link('goods'), [.95, .97]); await sleep(150); eq(await v.run(() => document.querySelectorAll('[data-k-box] .large').length), 1, '点开了还不知道'); await v.rest()
  const n = await v.run(() => { const n = document.querySelector('[data-k-spot=goods]>[data-k-box] .large'), r = n.getBoundingClientRect(); return [n.complete, n.naturalWidth, Math.round(r.width)] }); eq(n, [true, 1600, 480], '大图没换上'); await home(v, 'goods'); await sleep(120); eq(await v.run(() => document.querySelectorAll('.large').length), 0, '回来以后没撤')
})
test('晚到的大图：路上不露出没裁过的那张，圆角一直在', async open => {
  const v = await start(open, '/kinds?img=150'); await v.run(() => lab.stage.slow(3)); await v.tap(link('goods'), [.95, .97]); const see = () => v.run(() => { const F = [...lab.stage.doors.faces.values()][0], n = F.box.querySelector('.large'); return n && [n.complete && n.naturalWidth > 0, +getComputedStyle(n).opacity, F.flying, [...F.blocks?.values() ?? []].some(b => b.pane?.src === n.currentSrc)] }), l = []
  for (let i = 0; i < 30; i++) { const s = await see(); if (s) l.push(s); if (s && !s[2]) break; await sleep(40) } const on = l.filter(s => s[0] && s[2]); ok(on.length > 5, '白测', l); ok(on.every(s => s[1] === 0), '没裁过的露出来了', l); ok(on.slice(3).every(s => s[3]), '没有照圆角裁着走', on); await v.rest(); eq((await see()).slice(0, 3), [true, 1, false], '停稳以后不对'); await home(v, 'goods')
})
for (const [name, late] of [['路上到', 120], ['停稳了才到', 1300]]) test('点开才有的一段字，' + name + '：在卡片那头不占地方，返回时淡掉，旁边的一动不动', async open => {
  const v = await start(open, '/kinds?more=' + late), a = await v.box('.k-more'), low = await v.box('#home'); await v.tap(link('more'), [.95, .95]); await v.rest(); for (let i = 0; i < 60 && !(await v.box('[data-k-spot=more] .tell')); i++) await sleep(50); await v.rest(); ok((await v.box('[data-k-spot=more] .tell'))?.h > 10, '整页里没有那段字'); await v.film('.k-more', '#home'); await v.back(); await sleep(60)
  const o = await v.run(() => { const F = [...lab.stage.doors.faces.values()][0], n = F.box.querySelector('.tell'); return n && n.getAnimations().length }); ok(o, '那段字没有自己淡掉', o); await v.rest(); await sleep(700); const f = await v.cut(), off = Math.max(...f.map(x => Math.max(Math.abs(x[1][3] - a.h), Math.abs(x[2][1] - low.y)))); ok(off < 1, '卡片高了一截，旁边的被挤走了', [off, a.h, f.at(-1)]); eq(await v.run(() => document.querySelectorAll('.tell').length), 0, '没撤掉'); const l = await v.left(); ok(!l.anims && !l.copies, '没收拾干净', l)
})
test('点开以后多出来、收回去也不走的：落回去以后才在卡片上出现', async open => {
  const v = await start(open, '/kinds?more=120&stay'), a = await v.box('.k-more'); await v.tap(link('more'), [.95, .95]); await v.rest(); await v.back(); await v.rest(); await sleep(900); await v.rest(); await sleep(200); const b = await v.box('.k-more'); ok(b.h > a.h + 15, '真的多出来的那段没露面', [a.h, b.h]); ok(await v.run(() => document.querySelector('.k-more .tell').checkVisibility()), '还藏着'); const l = await v.left(); ok(!l.anims && !l.copies, '没收拾干净', l)
})
test('Door 上写 overflow: hidden 裁贴边的图：路上照两头的圆角变', async open => {
  const v = await start(open); await v.tap(link('flush'), [.5, .2]); await sleep(150); const s = await v.run(() => { const F = [...lab.stage.doors.faces.values()][0]; return [...F.blocks.values()].find(b => b.pane)?.pane.shape }); eq(s, '19,19,0,0,24,24,24,24', '圆角不对'); await v.rest(); await home(v, 'flush')
})
test('圆盘在两页的同一个角上：点开、返回，路上一动不动', async open => {
  const v = await open('/'); await v.rest(); await sleep(600); const still = async (go, m) => { const a = await v.box('.disc'); await v.film('.disc'); await sleep(40); await go(); await sleep(120); await v.rest(); const f = (await v.cut()).filter(x => x[1]), off = Math.max(...f.map(x => Math.hypot(x[1][0] - a.x, x[1][1] - a.y))); ok(f.length > 20, '白测', f.length); ok(off < 1, m + '，圆盘走开了', [off, f.filter(x => Math.abs(x[1][1] - a.y) > 1).slice(0, 6).map(x => x[1])]) }
  for (const id of ['c', 'a']) { await still(() => v.tap(`[data-k-door=${id}]`), '点开 ' + id); await still(() => v.back(), '返回') }
  await v.run(() => { document.documentElement.style.setProperty('--late', 1) }); await still(() => v.tap('[data-k-door=b]'), '点开 b'); await still(() => v.tap('#s3 [data-k-door=c]'), '在里面点 c'); await still(() => v.back(), '返回 b')
})
test('圆盘在两页的同一个角上，放慢 3 倍点开、返回：一直看得见，不被往回收的窗压住，也不被正长大的窗裁掉', async open => {
  const v = await open('/'); await v.rest(); await v.run(() => { document.head.append(Object.assign(document.createElement('style'), { textContent: '#home h1{display:none}' })) }); await sleep(300); await v.rest(); await sleep(600); await v.run(() => lab.stage.slow(3)) // 标题拿掉，第一张卡片和整页里的位子正好重合：内容不用挪，窗还要长很久
  const seen = async (go, m) => {
    await v.run(() => {
      const out = lab.veiled = [], z = n => +n.style.zIndex || 0; lab.looked = 0; const see = () => {
        if (lab.veiled !== out) return; requestAnimationFrame(see); const d = document.querySelector('.disc'), P = d.closest('[data-k-page]'), r = d.getBoundingClientRect(); lab.looked++; if (!P) return // 不在哪一页里，就在最上面那层
        for (const w of document.querySelectorAll('[data-k-page][data-k-win]')) { const [a, b] = ['tl', 'br'].map(k => w.querySelector(`[data-k-cut=${k}]`).getBoundingClientRect()), cut = r.x < a.x - 1 || r.y < a.y - 1 || r.right > b.right + 1 || r.bottom > b.bottom + 1, under = r.x < b.right && r.right > a.x && r.y < b.bottom && r.bottom > a.y; if (w === P ? cut : z(w) > z(P) && under) out.push([a.x, a.y, b.right, b.bottom].map(Math.round)) }
      }; see()
    }); await go(); await sleep(200); await v.still(20000); const [l, n] = await v.run(() => { const l = lab.veiled; lab.veiled = null; return [l, lab.looked] }); ok(n > 60, '白测', n); eq(l, [], m + '：圆盘给挡住了')
  }
  await seen(() => v.tap('[data-k-door=a]'), '点开 a，内容几乎不用挪，窗还在长'); await seen(() => v.tap('#s3 [data-k-door=c]'), '在里面点 c'); await seen(() => v.back(), '返回 a'); await seen(() => v.back(), '返回首页')
}, 40000)
test('内容正好不用挪的卡片，点开：整页里钉在角上的，路上也在角上', async open => {
  const v = await open('/'); await v.rest(); await v.run(() => { document.head.append(Object.assign(document.createElement('style'), { textContent: '#home h1{display:none}' })) }); await sleep(300); await v.rest(); await sleep(600)
  const film = v.run(() => new Promise(done => { const out = [], t0 = performance.now(), see = () => { const F = [...lab.stage.doors.faces.values()].find(F => F.flying), n = F?.P.body?.querySelector('[data-k-spot=disc]'); if (F && n) { const r = n.getBoundingClientRect(); out.push([Math.round(r.x), Math.round(r.y), F.slid ? F.slide.cells.size : -1]) } performance.now() - t0 < 1500 ? requestAnimationFrame(see) : done(out) }; see() })); await sleep(50); await v.tap('[data-k-door=a]'); const f = await film; await v.rest(); const end = await v.box('#song [data-k-spot=disc]')
  ok(f.length > 20, '白测', f.length); eq(f.filter(([x, y]) => Math.abs(x - end.x) > 1 || Math.abs(y - end.y) > 13).slice(0, 4), [], `该在 ${end.x},${end.y}`)
})
test('整页里没给它留位子：停稳了再返回，也收回那张卡片，里面的淡回来；直接打开的也一样', async open => {
  const shut = async (v, go) => {
    const c = await v.box('.k-dash'); await v.film('[data-k-win] [data-k-cut=tl]', '[data-k-win] [data-k-cut=br]', '[data-k-loft]>[data-k-peg]', '[data-k-loft]>[data-k-peg]>[data-k-bit]'); await sleep(40); await go(); await v.rest(); const f = (await v.cut()).filter(x => x[1]?.[2] && x[2]?.[2]), size = x => [x[1][0], x[1][1], x[2][0] + x[2][2], x[2][1] + x[2][3]], l = size(f.at(-1)), first = size(f[0]), lit = f.map(x => (x[3]?.[4] ?? 0) * (x[4]?.[4] ?? 0))
    ok(f.length > 10, '没有收，直接没了', f.length); ok(first[2] - first[0] > innerWide * .6, '不是从整页开始收', first); ok(Math.max(Math.abs(l[0] - c.x), Math.abs(l[1] - c.y), Math.abs(l[2] - c.x - c.w), Math.abs(l[3] - c.y - c.h)) < 2, '没收到卡片上', [l, c]); ok(lit[0] < .4 && lit.at(-1) > .97, '卡片里的没有淡回来', [lit[0], lit.at(-1)])
    ok(await v.run(() => { const n = document.querySelector('[data-k-door=dash]>[data-k-box] .star'); return !!n && n.checkVisibility({ opacityProperty: true }) }), '卡片空了'); const o = await v.left(); ok(!o.wins && !o.copies && !o.moving, '没收拾干净', o)
  }, innerWide = 1280
  const v = await start(open); await v.tap(link('dash')); await v.rest(); await sleep(300); await shut(v, () => v.back()); await v.tap(link('dash')); await sleep(150); await v.back(); await v.rest(); const o = await v.left(); ok(!o.wins && !o.copies, '半路返回，没收拾干净', o)
  const w = await open('/k/dash'); await w.rest(); await w.run(() => { lab.stage.prepare('/kinds') }); await sleep(900); await shut(w, () => w.go('/kinds'))
})
test('一页里有两张一样的卡片：点哪张，就从哪张长出来，收回哪张', async open => {
  const v = await start(open, '/twice'), every = '#every [data-k-door=a]', recent = '#recent [data-k-door=a]'
  for (const q of [every, recent]) {
    const c = await v.box(q); await v.film('[data-k-win] [data-k-cut=tl]', '[data-k-win] [data-k-cut=br]'); await sleep(40); await v.tap(q + '>[data-k-link]'); await v.rest(); const f = (await v.cut()).filter(x => x[1]?.[2]); ok(Math.abs(f[0][1][0] - c.x) < c.w * .4 && Math.abs(f[0][1][1] - c.y) < 60, '不是从点的那张长出来', [f[0], c])
    await v.film('[data-k-win] [data-k-cut=tl]', '[data-k-win] [data-k-cut=br]'); await sleep(40); await v.back(); await v.rest(); const l = (await v.cut()).filter(x => x[1]?.[2]).at(-1); ok(Math.hypot(l[1][0] - c.x, l[1][1] - c.y) < 2, '没收回点的那张', [l, c]); eq(await v.run(() => ['#every', '#recent'].map(q => document.querySelector(q + ' [data-k-door=a]>[data-k-box] h2')?.checkVisibility())), [true, true], '有一张空了')
  }
})
test('卡片里不带控制条的视频算封面，点它就点开', async open => { const v = await start(open); await v.run(() => { document.querySelector('.k-film').scrollIntoView({ block: 'center' }) }); await sleep(300); await v.rest(); const b = await v.box('.k-film .clip'); await v.p.mouse.click(b.x + b.w / 2, b.y + b.h / 2); await v.rest(); eq(await v.run(() => lab.stage.at.key), '/k/film', '没点开'); await home(v, 'film') })
test('manners 后来改了也生效：不再缩', async open => {
  const v = await start(open), press = async () => { const a = await v.box('.k-inner'); await v.p.mouse.move(a.x + a.w * .9, a.y + a.h * .5); await v.p.mouse.down(); await sleep(180); const b = await v.box('.k-inner'); await v.p.mouse.move(5, 5); await v.p.mouse.up(); await v.rest(); return b.w / a.w }; ok(await press() < .985, '本来就不缩，白测'); await v.run(() => { lab.set.press(0) }); await sleep(60); eq(await press(), 1, '改了还缩')
})
test('直接打开的整页：useOpen 从一开始就是 true', async open => { const v = await open('/k/goods'); await v.rest(); eq(await v.run(() => document.querySelectorAll('#kind .large').length), 1, '没有大图') })
// 抓的是：同一个组件在页里有两份，藏着的那份也当自己开着，说明和大图取两遍
test('从卡片点进来：藏着的替身里 useOpen 是 false，大图只挂一张；收回去就没了', async open => {
  const v = await start(open), n = () => v.run(() => ['.photo', '.large'].map(q => document.querySelectorAll('[data-k-spot=goods] ' + q).length)); await v.tap(link('goods')); await v.rest(); eq(await n(), [2, 1], '位子里该有两份内容、一张大图'); await home(v, 'goods'); eq(await v.run(() => document.querySelectorAll('.large').length), 0, '收回去大图还在')
})
// 横和竖写在同一条动画里：这一回只有竖的要晚三格转，横的上一回早就转完了，不能跟着再约一次
test('半路返回，快落下时卡片里的图又往下挪了一点：横着的不退回整页里的位置重走一遍', async open => {
  const id = 'goods', v = await start(open); await v.tap(link(id), [.95, .9]); await sleep(300); await v.back(); await sleep(260); ok((await face(id)(v))?.flying, '已经落下了，白测'); await v.p.addStyleTag({ content: '.goods{padding-top:9px}' })
  const f = await v.run(async () => { const F = [...lab.stage.doors.faces.values()][0], out = []; while (F.flying && out.length < 120) { out.push(Object.fromEntries([...F.blocks].map(([k, b]) => [k, b.node.getBoundingClientRect().x]))); await new Promise(requestAnimationFrame) } return out })
  const back = Object.keys(f.at(-1)).map(k => { const l = f.map(o => o[k]).filter(x => x !== undefined), z = l.at(-1); return [k, Math.max(0, ...l.slice(1).map((x, i) => Math.abs(x - z) - Math.abs(l[i] - z)))] }); ok(f.length > 12 && back.length > 1, '白测', [f.length, back]); ok(back.every(([, d]) => d < 8), '退回去了', back); await v.rest(); ok(await seat(v, id, 'data-k-door'), '没回到卡片里'); const l = await v.left(); ok(!l.wins && !l.copies && !l.moving, '没收拾干净', l)
})
test('自己写的开关：点它只管它自己；点开以后状态还在', async open => {
  const v = await start(open); await v.tap('.k-person .switch'); await sleep(80); eq(await v.run(() => [lab.stage.at.key, document.querySelector('.k-person .switch').ariaChecked]), ['/kinds', 'true'], '不该点开'); await v.tap(link('person'), [.9, .1]); await v.rest(); eq(await v.run(() => document.querySelector('[data-k-spot=person]>[data-k-box] .switch').ariaChecked), 'true', '状态丢了'); await v.tap('[data-k-spot=person]>[data-k-box] .switch'); eq(await v.run(() => lab.n.spot), 1, '写在位子上的点击没触发'); await home(v, 'person')
})
test('按着：缩一点点；移开松手就回来，什么都不留；按着里面的按钮不缩', async open => {
  const v = await start(open), a = await v.box('.k-inner'); await v.p.mouse.move(a.x + a.w * .9, a.y + a.h * .5); await v.p.mouse.down(); await sleep(180); const b = await v.box('.k-inner'); ok(b.w < a.w * .985 && b.w > a.w * .97, '没缩，或者缩多了', [a.w, b.w]); await v.p.mouse.move(5, 5); await v.p.mouse.up(); await v.rest(); const c = await v.box('.k-inner'); eq([c.w, await v.run(() => lab.stage.at.key), (await v.left()).anims], [a.w, '/kinds', 0], '没回来')
  const s = await v.box('.k-side'), t = await v.box('.k-side .like'); await v.p.mouse.move(t.x + t.w / 2, t.y + t.h / 2); await v.p.mouse.down(); await sleep(180); eq((await v.box('.k-side')).w, s.w, '按着里面的按钮，卡片也缩了'); await v.p.mouse.move(5, 5); await v.p.mouse.up()
  const w = await start(open, '/kinds?nopress'); const d = await w.box('.k-inner'); await w.p.mouse.move(d.x + d.w * .9, d.y + d.h * .5); await w.p.mouse.down(); await sleep(120); eq((await w.box('.k-inner')).w, d.w, '写了 press: 0 还缩'); await w.p.mouse.move(5, 5); await w.p.mouse.up()
})
test('按住一会儿再松手点开：从按着的样子长大，不先弹回去', async open => {
  const v = await start(open), a = await v.box('.k-inner'); await v.p.mouse.move(a.x + a.w * .9, a.y + a.h * .5); await v.p.mouse.down(); await sleep(250); const b = await v.box('.k-inner'), film = v.run(async () => { const out = []; for (let i = 0; i < 200 && out.length < 12; i++) { const F = [...lab.stage.doors.faces.values()][0]; if (F?.flying) { const n = F.box.querySelector('.inner').getBoundingClientRect(), l = F.P.panes[0].getBoundingClientRect(), r = F.P.panes[2].parentNode.getBoundingClientRect(); out.push([l.x, n.x, n.width]) } await new Promise(requestAnimationFrame) } return out }); await sleep(30); await v.p.mouse.up(); const f = await film // 先看着再松手：松了手再去看，机器一忙就错过头几格
  ok(f.length > 5, '没飞起来', f); ok(Math.abs(f[0][0] - b.x) < 6 && Math.abs(f[0][1] - b.x) < 6 && Math.abs(f[0][2] - b.w) < 4, '不是从按着的样子起步', [a, b, f.slice(0, 3)]); await v.rest(); await home(v, 'inner')
})
test('晚到的整页，去过同一种的：内容先朝上次的位子走，到了再接', async open => {
  const v = await open('/'); await v.rest(); await sleep(700); await v.tap(link('a'), [.5, .05]); await v.rest(); const at = await v.box('#song [data-k-spot=a]'); await v.back(); await v.rest(); await v.run(() => { const P = lab.stage.pages.get('/songs/b'); if (P) { lab.stage.pages.delete('/songs/b'); lab.stage.engine; } }); const g = await v.run(() => { const s = lab.stage, P = s.page('/songs/b'), r = s.recall(P, 'b'); return r && [Math.round(r.x), Math.round(r.y)] }); eq(g, [Math.round(at.x), Math.round(at.y)], '没记住同一种页里卡片坐在哪')
})
test('返回的同一刻就点下来：点到的是底下那一页，不是正往回收的这一页', async open => {
  const v = await start(open, '/'); await v.tap('[data-k-door=a]'); await v.rest(); await sleep(300); await v.run(() => { const s = lab.stage, after = s.after; s.after = f => setTimeout(() => after(f), 300) }); await v.back() // 让位那一步推后，点击一定赶在它前头
  const at = await v.run(async () => { while (lab.stage.at.key !== '/') await new Promise(requestAnimationFrame); for (const id of ['b', 'c']) { const r = lab.stage.at.body.querySelector(`[data-k-door=${id}]`).getBoundingClientRect(); for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) { const x = r.x + r.width * i / 10, y = r.y + r.height * j / 10, n = document.elementFromPoint(x, y); if (n?.closest('[data-k-body]') === lab.stage.pages.get('/songs/a').body && !n.closest('[data-k-host]')) return [x, y, id] } } return null }); ok(at, '白测：找不到一处还被盖着的'); const [x, y, id] = at
  await v.p.mouse.click(x, y); for (let i = 0; i < 20 && await v.run(() => lab.stage.at.key) === '/'; i++) await sleep(30); eq(await v.run(() => lab.stage.at.key), '/songs/' + id, '没点到底下的卡片'); await v.rest(); ok(await seat(v, id, 'data-k-spot'), id + ' 没坐进位子'); await home(v, id)
})
test('几千个节点的整页：点开的一路、返回的头一帧，都不把整页的样式重算一遍', async open => {
  const v = await start(open, '/'); await v.p.addStyleTag({ content: ':root{--line:#ccc}*{border-color:var(--line)}' }); // shadcn 的起手式。这样写，外面传进来的东西一变，每个节点都要重算
  await v.tap('[data-k-door=a]'); await v.rest(); await v.run(() => { const n = document.createElement('div'); n.innerHTML = '<p><b>一</b><i>句</i>话</p>'.repeat(1500); lab.stage.at.body.querySelector('#song').append(n); const s = lab.stage, go = s.go.bind(s); s.go = (...a) => { performance.mark('k-go'); s.after(() => performance.mark('k-one')); return go(...a) } }); await sleep(600)
  const count = async (act, all) => { await v.p.tracing.start({ categories: ['-*', 'devtools.timeline', 'blink.user_timing'] }); await act(); await v.rest(); const { traceEvents: l } = JSON.parse(Buffer.from(await v.p.tracing.stop()).toString()), when = k => l.find(e => e.name === k)?.ts, from = when('k-go'), to = all ? Infinity : when('k-one'), n = l.filter(e => e.name === 'UpdateLayoutTree' && e.ts >= from && e.ts < to).map(e => e.args.elementCount ?? 0); ok(from && to && n.length, '白测', [from, to, n]); return Math.max(...n) }
  const shut = await count(() => v.back()); await sleep(900); await v.rest(); const open1 = await count(() => v.tap('[data-k-door=a]'), true); ok(shut < 1000 && open1 < 1000, '整页重算了', [shut, open1]); await v.back(); await v.rest()
})
// 抓的是：点错了，马上按返回再点对的那张，那一处还被正收着的图盖着，结果又开了点错的那张
test('刚按了返回就点下来，那一处还被正收着的图盖着：算点底下那张；过了一会儿再点它，算又点开它', async open => {
  const out = []; for (const wait of [40, 420]) {
    const v = await start(open, '/'); await v.tap('[data-k-door=a]'); await v.rest(); await v.run(() => { lab.stage.slow(6) }); await v.back()
    const at = await v.run(async wait => { while (lab.stage.at.key !== '/') await new Promise(requestAnimationFrame); await new Promise(r => setTimeout(r, wait)); for (const id of ['b', 'c', 'd']) { const r = lab.stage.at.body.querySelector(`[data-k-door=${id}]`)?.getBoundingClientRect(); for (let i = 1; r && i < 12; i++) for (let j = 1; j < 12; j++) { const x = r.x + r.width * i / 12, y = r.y + r.height * j / 12, n = document.elementFromPoint(x, y); if (n?.closest('[data-k-host]>[data-k-box]') && !n.closest('a,button,input')) { n.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window, detail: 1, clientX: x, clientY: y })); return id } } } return null }, wait)
    ok(at, '白测：找不到一处被正收着的图盖着的', wait); await sleep(60); const key = await v.run(() => lab.stage.at.key); await v.run(() => { lab.stage.slow(1) }); await v.rest(); out.push([key === '/songs/' + at ? '底下那张' : key === '/songs/a' ? '正收着的' : key, !!await seat(v, key.slice(7), 'data-k-spot')]); await home(v, key.slice(7)); await v.p.close()
  } eq(out, [['底下那张', true], ['正收着的', true]], '点到了别处，或者没坐进位子')
})
// 抓的是：窗靠三层套着裁，外面两层挪多少，最里面那层就要倒着挪多少。底下那一页自己还浮着的时候点开，几层起步差了几格，窗里的内容就跟着偏；凑齐了再一起走，又白等三格
test('刚到这一页、它自己还浮着，就点开一张：窗当场就长，不多等三格；裁窗的几层同一刻走，窗里的内容不偏', async open => {
  const v = await start(open), out = []; for (const id of ['goods', 'inner']) for (const ms of [60, 90]) {
    await v.go('/'); await v.rest(); await sleep(150); await v.go('/kinds'); await sleep(ms); out.push([id, ms, ...await v.run(async id => {
      const s = lab.stage, y0 = Math.abs(s.at.el.cell('y').y(s.E.now())), off = []; document.querySelector(`[data-k-door=${id}]>[data-k-link]`).click(); const t = s.E.now(); let wide = 0; for (let i = 0; i < 40; i++) {
        await new Promise(requestAnimationFrame); const F = [...s.doors.faces.values()].find(F => F.id === id && F.goal === 'B'); if (!F?.flying || !F.placed) continue
        const R = i => F.frame[i].i.getBoundingClientRect(), o = s.root.getBoundingClientRect(), r = R(2); off.push(Math.hypot(r.x - o.x, r.y - o.y)); if (!wide && R(1).right - R(0).left > F.S.w + 24) wide = s.E.now() - t
      } return [+y0.toFixed(1), off.length, +Math.max(...off).toFixed(1), Math.round(wide)] }, id)]); await v.rest(); await v.back(); await v.rest()
  } ok(out.every(([, , y0, n]) => y0 > 2 && n > 20), '底下那一页没浮着，或者没飞起来，白测', out); ok(out.every(([, , , , off, wide]) => off < 1 && wide > 0 && wide < 55), '偏了，或者走晚了（哪张、点以前隔几毫秒、底下浮着几像素、量了几帧、最多偏多少、几毫秒长出 24 像素）', out)
}, 30000)
// 抓的是：头一帧还没交出去就滚了，要跟着挪的只有外面、里面两层，中间那层不用动；挪的两层重新起步，就比中间那层慢了一格
test('刚按返回、头一帧还没出去，底下那页就滚了一下：裁窗的几层还是同一刻走，窗里的内容不偏', async open => {
  const v = await start(open), out = []; for (const [id, by] of [['goods', 71], ['person', -40]]) {
    await v.run(() => { lab.stage.at.body.scrollTop = 60 }); await sleep(80); await v.run(id => document.querySelector(`[data-k-door=${id}]>[data-k-link]`).click(), id); await v.rest(); await sleep(200); out.push([id, by, ...await v.run(async (id, by) => {
      const s = lab.stage, D = s.doors, go = D.go, off = []; let F = null, top = 0; D.go = function () { go.call(this); if (F) return; F = [...this.faces.values()].find(F => F.id === id && F.goal === 'S' && F.placed) ?? null; if (F) { const b = s.at.body; top = b.scrollTop; b.scrollTop += by; top = b.scrollTop - top } }; history.back()
      for (let i = 0; i < 50; i++) { await new Promise(requestAnimationFrame); if (!F?.flying) continue; const r = F.frame[2].i.getBoundingClientRect(), o = F.P.box.getBoundingClientRect(); off.push(Math.hypot(r.x - o.x, r.y - o.y)) } delete D.go; return [Math.round(top), off.length, +Math.max(...off).toFixed(1)]
    }, id, by)]); await v.rest()
  } ok(out.every(([, by, top, n]) => top === by && n > 15), '没滚动，或者没飞起来，白测', out); ok(out.every(x => x[4] < 1), '偏了（哪张、滚多少、真滚了多少、量了几帧、最多偏多少）', out)
}, 30000)
// 抓的是：窗当场掉头，里面的块晚三格才掉头，左右一反，图甩到窗外面，被切掉一截
// 图在整页里排在最右边：它的右边和窗的右边挨着，一路跑得一样快
test('点开到一半返回，几个时刻都试：卡片里的图不跑出窗', async open => {
  const out = []; for (const ms of [90, 140, 200]) {
    const v = await start(open); await v.p.addStyleTag({ content: '[data-spot] .goods{grid-template-columns:1fr 480px}[data-spot] .photo{order:2}' }); await v.rest(); await sleep(400); await v.tap(link('goods'), [.95, .9]); await sleep(ms); out.push([ms, ...await v.run(async () => {
      let far = 0, n = 0; history.back(); for (let i = 0; i < 60; i++) {
        await new Promise(requestAnimationFrame); const w = document.querySelector('[data-k-win]'), pic = [...w?.querySelectorAll('[data-k-loft] img') ?? []].find(n => !n.closest('[data-k-host]')); if (!pic) continue; const R = n => n.getBoundingClientRect(), a = R(w.querySelector('[data-k-cut=tl]')), z = R(w.querySelector('[data-k-cut=br]')), r = R(pic); n++; far = Math.max(far, a.left - r.left, a.top - r.top, r.right - z.right, r.bottom - z.bottom)
      } return [Math.round(far), n] })]); await v.rest()
  } ok(out.every(([, far, n]) => far <= 1 && n > 4), '跑出去了（几毫秒后退、多少像素、量了几帧）', out)
}, 30000)
