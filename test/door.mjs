// 点开长成整页：各种样子的卡片，和按下去、只在整页里才要的内容
import { eq, hops, most, ok, sleep } from './lab.mjs'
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
test('从右往左排：标题的右边一直贴着它该在的地方，不从左边窜过来', async open => {
  const v = await start(open); const a = await v.run(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector('.k-rtl .line')); return r.getBoundingClientRect().right }); await v.tap(link('rtl'), [.1, .1]); await sleep(40)
  const f = await v.run(async () => { const out = [], F = [...lab.stage.doors.faces.values()][0]; while (F.flying && out.length < 40) { const n = F.box.querySelector('.line'), t = F.twin?.querySelector('.line'), of = n => { const r = document.createRange(); r.selectNodeContents(n); return r.getBoundingClientRect().right }; out.push([of(n), t ? of(t) : null]); await new Promise(requestAnimationFrame) } return out }), z = await v.run(() => { const n = document.querySelector('#kind [data-k-ghost] .line') ?? document.querySelector('#kind .line'), r = document.createRange(); r.selectNodeContents(n); return r.getBoundingClientRect().right })
  const gap = Math.max(...f.filter(x => x[1] !== null).map(x => Math.abs(x[0] - x[1]))); ok(f.some(x => x[1] !== null) && gap < 3, '新旧两份的右边没对齐', [gap, a, z, f.slice(0, 5)]); await v.rest(); await home(v, 'rtl')
})
test('大图点开才下载、半路才到：换上去不跳；返回以后又撤掉', async open => {
  const v = await start(open, '/kinds?img=200'); eq(await v.run(() => document.querySelectorAll('.large').length), 0, '没点开就下载了'); await v.film('.k-goods .small'); await v.tap(link('goods'), [.95, .97]); await sleep(150); eq(await v.run(() => document.querySelectorAll('[data-k-box] .large').length), 1, '点开了还不知道'); await v.rest()
  const n = await v.run(() => { const n = document.querySelector('[data-k-spot=goods]>[data-k-box] .large'), r = n.getBoundingClientRect(); return [n.complete, n.naturalWidth, Math.round(r.width)] }); eq(n, [true, 1600, 480], '大图没换上'); await home(v, 'goods'); await sleep(120); eq(await v.run(() => document.querySelectorAll('.large').length), 0, '回来以后没撤')
})
test('直接打开的整页：useOpen 从一开始就是 true', async open => { const v = await open('/k/goods'); await v.rest(); eq(await v.run(() => document.querySelectorAll('#kind .large').length), 1, '没有大图') })
test('自己写的开关：点它只管它自己；点开以后状态还在', async open => {
  const v = await start(open); await v.tap('.k-person .switch'); await sleep(80); eq(await v.run(() => [lab.stage.at.key, document.querySelector('.k-person .switch').ariaChecked]), ['/kinds', 'true'], '不该点开'); await v.tap(link('person'), [.9, .1]); await v.rest(); eq(await v.run(() => document.querySelector('[data-k-spot=person]>[data-k-box] .switch').ariaChecked), 'true', '状态丢了'); await v.tap('[data-k-spot=person]>[data-k-box] .switch'); eq(await v.run(() => lab.n.spot), 1, '写在位子上的点击没触发'); await home(v, 'person')
})
test('按着：缩一点点；移开松手就回来，什么都不留', async open => {
  const v = await start(open), a = await v.box('.k-inner'); await v.p.mouse.move(a.x + a.w * .9, a.y + a.h * .5); await v.p.mouse.down(); await sleep(180); const b = await v.box('.k-inner'); ok(b.w < a.w * .985 && b.w > a.w * .97, '没缩，或者缩多了', [a.w, b.w]); await v.p.mouse.move(5, 5); await v.p.mouse.up(); await v.rest(); const c = await v.box('.k-inner'); eq([c.w, await v.run(() => lab.stage.at.key), (await v.left()).anims], [a.w, '/kinds', 0], '没回来')
  const w = await start(open, '/kinds?nopress'); const d = await w.box('.k-inner'); await w.p.mouse.move(d.x + d.w * .9, d.y + d.h * .5); await w.p.mouse.down(); await sleep(120); eq((await w.box('.k-inner')).w, d.w, '写了 press: 0 还缩'); await w.p.mouse.move(5, 5); await w.p.mouse.up()
})
test('按住一会儿再松手点开：从按着的样子长大，不先弹回去', async open => {
  const v = await start(open), a = await v.box('.k-inner'); await v.p.mouse.move(a.x + a.w * .9, a.y + a.h * .5); await v.p.mouse.down(); await sleep(250); const b = await v.box('.k-inner'); await v.p.mouse.up(); const f = await v.run(async () => { const out = []; for (let i = 0; i < 12; i++) { const F = [...lab.stage.doors.faces.values()][0]; if (F?.flying) { const n = F.box.querySelector('.inner').getBoundingClientRect(), l = F.P.panes[0].getBoundingClientRect(), r = F.P.panes[2].parentNode.getBoundingClientRect(); out.push([l.x, n.x, n.width]) } await new Promise(requestAnimationFrame) } return out })
  ok(f.length > 5, '没飞起来', f); ok(Math.abs(f[0][0] - b.x) < 6 && Math.abs(f[0][1] - b.x) < 6 && Math.abs(f[0][2] - b.w) < 4, '不是从按着的样子起步', [a, b, f.slice(0, 3)]); await v.rest(); await home(v, 'inner')
})
test('晚到的整页，去过同一种的：内容先朝上次的位子走，到了再接', async open => {
  const v = await open('/'); await v.rest(); await sleep(700); await v.tap(link('a'), [.5, .05]); await v.rest(); const at = await v.box('#song [data-k-spot=a]'); await v.back(); await v.rest(); await v.run(() => { const P = lab.stage.pages.get('/songs/b'); if (P) { lab.stage.pages.delete('/songs/b'); lab.stage.engine; } }); const g = await v.run(() => { const s = lab.stage, P = s.page('/songs/b'), r = s.recall(P, 'b'); return r && [Math.round(r.x), Math.round(r.y)] }); eq(g, [Math.round(at.x), Math.round(at.y)], '没记住同一种页里卡片坐在哪')
})
