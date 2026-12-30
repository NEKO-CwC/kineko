// 平常网站都会有的事：键盘翻页、弹窗、一进页就打字、标签页标题、连点两下、目录、没有标签包着的字；同一样东西换七种排法，路上是不是一块、走不走直线；边走边滚；画面一格格接不接得上
// 从旧引擎的 `跟得上.mjs`、`平常事.mjs` 搬来的，哪条去了哪里写在 docs/旧稿/旧库/检查去了哪.md。每条上面一句“抓的是”，说它拦得住什么样的坏
import { apart, eq, ok, sleep } from './lab.mjs'
export const APP = 'site', T = new Map(), test = (name, f, ms = 20000) => T.set(name, [f, ms])
const link = id => `[data-k-door=${id}]>[data-k-link]`, path = v => v.run(() => location.pathname), title = v => v.run(() => document.title), near = (l, m, x) => ok(l.every(x => Math.abs(x) < 1), m, x ?? l), WIDE = [1200, 800]
const key = async (v, ...l) => { for (const k of l) await v.p.keyboard.press(k) }, mid = async (v, q) => { const b = await v.box(q); ok(b, '找不到 ' + q); return [b.x + b.w / 2, b.y + b.h / 2] }
const click = (v, id) => v.run(q => { document.querySelector(q).click() }, link(id)) // 在屏幕外、被别的挡着也点得到；要真鼠标的用 v.tap
// fast：不看路上怎么走的那几条，放快四倍，省时间
const start = async (open, at, { fast, ...o } = {}) => { const v = await open(at, o); await v.run(EYES); if (fast) await slow(v, .25); await v.rest(); return v }
// 读屏听到的：这一种的都叫什么
const heard = async (v, role) => { const c = await v.p.createCDPSession(), { nodes } = await c.send('Accessibility.getFullAXTree'); await c.detach(); return nodes.filter(n => n.role?.value === role && !n.ignored).map(n => n.name?.value ?? '') }

// ---- 眼睛 ----
// 看得见的每一份在哪、露几成：浓淡乘上外面各层；box 扣掉外面裁掉的，whole 没扣；字按真正占的地方量
const EYES = () => {
  lab.words = x => { const l = [], w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); while (w.nextNode()) if (w.currentNode.data.includes(x)) l.push(w.currentNode); return l }
  lab.see = (q, ink) => (typeof q === 'string' ? [...document.querySelectorAll(q)] : q).flatMap(n => {
    let el = n.nodeType === 3 ? n.parentElement : n, o = 1; if (getComputedStyle(el).visibility !== 'visible') return []; while (getComputedStyle(el).display === 'contents') el = el.parentElement
    if (!el.checkVisibility({ contentVisibilityAuto: true })) return []; for (let x = el; x && x !== document.body; x = x.parentElement) o *= +getComputedStyle(x).opacity; if (o < .02) return []
    const g = document.createRange(); g.selectNodeContents(n); const r = (ink || n.nodeType === 3 ? g : n).getBoundingClientRect(), whole = [r.left, r.top, r.right, r.bottom], box = [...whole]
    for (let p = n.parentElement; p && p !== document.body; p = p.parentElement) { const c = getComputedStyle(p); if (c.overflowX === 'visible' || c.display === 'contents') continue; const e = p.getBoundingClientRect(); box[0] = Math.max(box[0], e.left); box[1] = Math.max(box[1], e.top); box[2] = Math.min(box[2], e.right); box[3] = Math.min(box[3], e.bottom) }
    return box[2] > box[0] && box[3] > box[1] ? [{ o, box, whole }] : []
  })
  // 要看的：选择器；[选择器, true] 按字量；{ word } 有这几个字的；{ place } 一块地方现在在哪，不管看不看得见
  const look = x => { if (x.word) return lab.see(lab.words(x.word)); if (!x.place) return Array.isArray(x) ? lab.see(...x) : lab.see(x); const r = [...document.querySelectorAll(x.place)].at(-1)?.getBoundingClientRect(), b = r && [r.left, r.top, r.right, r.bottom]; return b ? [{ o: 1, box: b, whole: b }] : [] }
  lab.shoot = l => { const f = lab.seen = [], go = t => { f.push([t, ...l.map(look)]); if (lab.seen === f) requestAnimationFrame(go) }; requestAnimationFrame(go) }, lab.stop = () => { const f = lab.seen; lab.seen = null; return f }
}
const slow = (v, n) => v.run(n => { lab.stage.slow(n) }, n), HALT = 5000 // 放慢这么多倍，等于停住：还在走，看不出动
const rush = async (v, act) => { await slow(v, .2); await act?.(); await v.rest(); await slow(v, 1) } // 不看的那段路，快进到停稳
// 从动手录到停稳，每一帧 [时间, 每样东西看得见的几份]。enough：看过这么多毫秒，剩下不到千分之二的路就快进
const reel = async (v, l, act, enough) => { await v.run(l => { lab.shoot(l) }, l); await sleep(40); await act(); if (enough) { await sleep(enough); await rush(v) } else await v.rest(); await sleep(80); return v.run(() => lab.stop()) }
const main = l => l.reduce((a, b) => b.o > (a?.o ?? 0) ? b : a, null), sum = l => 1 - l.reduce((p, b) => p * (1 - b.o), 1) // 最实的那一份；几份叠起来露几成
// 拍一张。两张逐块比：B×B 个像素取平均，差过 over 的算一块；字挪了不到一个像素，平均下来会抵掉
const camera = async v => { const c = await v.p.createCDPSession(); await v.p.mouse.move(3, 3); return async () => (await c.send('Page.captureScreenshot', { format: 'png' })).data }
const DIFF = async (x, y, B, over, box) => { // box：只看这一块地方
  const im = async s => { const b = await createImageBitmap(await (await fetch('data:image/png;base64,' + s)).blob()), c = new OffscreenCanvas(b.width, b.height), g = c.getContext('2d'); g.drawImage(b, 0, 0); return g.getImageData(0, 0, b.width, b.height) }, [a, b] = await Promise.all([im(x), im(y)]), k = a.width / innerWidth, [l, t, r, d] = box ? box.map(v => Math.round(v * k)) : [0, 0, a.width, a.height]; let n = 0, most = 0, at = [1e9, 1e9, 0, 0]
  for (let y = t; y + B <= d; y += B) for (let x = l; x + B <= r; x += B) { let e = 0; for (let c = 0; c < 3; c++) { let s = 0; for (let j = 0; j < B; j++) for (let i = 0; i < B; i++) { const p = ((y + j) * a.width + x + i) * 4 + c; s += a.data[p] - b.data[p] } e = Math.max(e, Math.abs(s / B / B)) } most = Math.max(most, e); if (e > over) { n++; at = [Math.min(at[0], x), Math.min(at[1], y), Math.max(at[2], x + B), Math.max(at[3], y + B)] } }
  return { n, most: Math.round(most), at: n ? at.map(v => Math.round(v / k)) : null }
}
const hold = (v, on) => v.run(on => { if (on) lab.stage.doors.tick = () => true; else delete lab.stage.doors.tick }, on) // 拦住“坐下”，好拍它前后两张

// ---- 键盘 ----
const far = async (v, k, q) => { const a = (await v.box(q)).y; await key(v, k); await sleep(450); return Math.round(a - (await v.box(q)).y) }
// 抓的是：新页没拿到焦点，翻页的键按了没反应，非得先点一下页面
test('键盘翻页：直接打开的、从侧栏点进来的，空格、PageDown、下箭头都翻得动', async open => {
  const v = await start(open, '/dishes/c', { size: [1200, 600] }), o = []; for (const k of ['Space', 'PageDown', 'ArrowDown']) o.push(await far(v, k, '#s5')); await v.tap('#side a:nth-child(3)'); await v.rest(); o.push(await far(v, 'Space', '#s5')); ok(o.every(x => x > 20), '按了不动（直接打开按三种键，侧栏进来按空格）', o)
})
// 抓的是：焦点还留在上一页，按键翻的是底下那一页，新的这一页纹丝不动
test('键盘翻页：返回以后翻的是回来的这一页；点卡片进来、还没停稳就按，翻的是新的这一页', async open => {
  const v = await start(open, '/', { size: [1200, 600] }), top = () => v.run(() => lab.stage.at.body.scrollTop); await rush(v, () => v.tap(link('c'), [.9, .5])); await rush(v, v.back); const a = await far(v, 'PageDown', '#add'); ok(a > 50, '返回以后按了不动', a)
  await v.run(() => { lab.stage.at.body.scrollTop = 0 }); await sleep(100); await v.tap(link('c'), [.9, .5]); await sleep(90); await key(v, 'Space'); await v.rest(); await sleep(300); const b = await top(); ok(b > 100, '新的这一页没动', [b, '底下那一页滚了', await v.run(() => lab.stage.pages.get('/').body.scrollTop)])
})
// 抓的是：东西借来借去，Tab 走不到它、读屏念不出、焦点的框画在别处、回车没反应
test('只用键盘走到计时器：读屏念得出它叫什么，焦点的框围着它，回车做这一页写的事', async open => {
  const v = await start(open, '/knob', { fast: 1 }), on = () => v.run(() => document.activeElement.classList.contains('timer')); for (let i = 0; i < 8 && !await on(); i++) await key(v, 'Tab'); ok(await on(), 'Tab 走不到'); eq(await heard(v, 'button'), ['下一道', '计时器'], '读屏念的不对')
  const r = await v.run(() => { const n = document.activeElement, r = n.getBoundingClientRect(), s = lab.stage.at.body.querySelector('[data-k-spot]').getBoundingClientRect(); return [getComputedStyle(n).outlineStyle, r.x - s.x, r.y - s.y, r.width - s.width] }); ok(r[0] !== 'none', '没有框', r); near(r.slice(1), '框没围着它'); await key(v, 'Enter'); await v.rest(); eq(await path(v), '/knob/2', '回车没进去')
})

// ---- 弹窗、打字、标题 ----
// 抓的是：我们的层压在弹窗上面，或者抢走了弹窗挡住的点击，点外面关菜单的时候把底下的按钮也按了
test('弹窗、菜单用 Radix：遮罩盖得住计时器和侧栏；点外面，只关它自己', async open => {
  const v = await start(open, '/pop'), top = q => v.run(q => { const r = document.querySelector(q).getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('[id]')?.id }, q), is = q => v.run(q => !!document.querySelector(q), q), n = () => v.run(() => document.querySelector('#count').textContent)
  await v.tap('#ask'); await sleep(150); eq([await top('.timer'), await top('#side a')], ['mask', 'mask'], '没盖住'); await v.p.mouse.click(...await mid(v, '#side a')); await sleep(200); eq([await path(v), await is('[role=dialog]')], ['/pop', false], '点遮罩不是只关弹窗')
  await v.tap('#more'); await sleep(200); ok(await is('[role=menu]'), '菜单没开，白测'); const c = await mid(v, '#count'); await v.p.mouse.click(...c); await sleep(200); const a = [await n(), await is('[role=menu]')]; await v.p.mouse.click(...c); await sleep(100); eq([...a, await n()], ['0', false, '1'], '点外面不是只关菜单（按钮的数、菜单还在不在、关了再点一下的数）')
})
// 抓的是：页在台上搭好、焦点却被舞台拿走或者没给，进来以后打的字丢了。按字母键：直接塞中文字，焦点丢了浏览器也会自己找回输入框，照不出来
test('一进页就能打字：从卡片、从普通链接进来都行，停稳了还在', async open => {
  const v = await start(open, '/hub'), text = () => v.run(() => [document.activeElement.id, document.querySelector('#kw')?.value]); await sleep(500); await v.tap(link('find')); await sleep(130); await key(v, 'a'); await v.rest(); await key(v, 'b'); eq(await text(), ['kw', 'ab'], '从卡片进来'); await rush(v, v.back); await v.tap('#plainlink'); await sleep(130); await key(v, 'c'); await v.rest(); await key(v, 'd'); eq([(await text())[0], (await text())[1].slice(-2)], ['kw', 'cd'], '从普通链接进来')
})
const tour = async (v, ...l) => { const o = [await title(v)]; for (const f of l) { await f(); await v.rest(); await sleep(150); o.push(await title(v)) } return o }, side = (v, n) => () => v.tap(`#side a:nth-child(${n})`)
// 直接去一页，它的卡片在睡着的列表里：列表会在背后醒过来，把卡片借出去
const wake = async v => { await side(v, 2)(); await v.rest(); await sleep(300); await v.go('/dishes/b'); await v.rest(); await sleep(400); return title(v) }
// 抓的是：底下的、藏着的页也在改标题，标签页上写的不是眼前这一页
test('标签页标题写成 <title>：来回都是眼前这一页的；列表在背后醒来也不抢', async open => {
  const v = await start(open, '/', { fast: 1 }); eq(await tour(v, () => click(v, 'c'), side(v, 3), v.back, v.back, side(v, 2), v.back), ['菜谱', '做番茄炒蛋', '做红烧茄子', '做番茄炒蛋', '菜谱', '搜索', '菜谱'], '来回不对'); eq(await wake(v), '做家常豆腐', '列表在背后醒来，抢了标题')
})
// 抓的是：返回以后标题还是上一页的。页藏起来会清理 effect、露出来再跑，可把卡片借出去的那一页一直不停，它的 effect 也就不重跑（手册规矩四）
test('标签页标题写在 useEffect 里：返回以后也是眼前这一页的', async open => {
  const v = await start(open, '/?effect', { fast: 1 }); eq(await tour(v, () => click(v, 'c'), side(v, 3), v.back, v.back, side(v, 2), v.back), ['菜谱', '做番茄炒蛋', '做红烧茄子', '做番茄炒蛋', '菜谱', '搜索', '菜谱'], '来回不对'); eq(await wake(v), '做家常豆腐', '列表在背后醒来，抢了标题')
})

// ---- 链接和字 ----
const wordAt = (v, x) => v.run(x => { const [s] = lab.see(lab.words(x)); return s && [(s.box[0] + s.box[2]) / 2, (s.box[1] + s.box[3]) / 2] }, x), under = (v, at) => v.run((x, y) => { const n = document.elementFromPoint(x, y); return [!!n?.closest('a[href]'), n && getComputedStyle(n).cursor] }, ...at)
// 抓的是：读屏听到一串没名字的链接；字挡在链接前面，点字没反应，右键也不是链接
test('卡片是链接：读屏念得出名字；点在哪个字上都进得去，字包没包标签都一样', async open => {
  const v = await start(open, '/', { fast: 1 }), a = await heard(v, 'link'); eq(a.slice(-8), ['葱油拌面', '家常豆腐', '番茄炒蛋', '清蒸鱼', '凉拌黄瓜', '红烧茄子', '蛋炒饭', '冬瓜汤'], '卡片的名字不对'); ok(a.every(Boolean), '有链接没名字', a); const bad = []
  for (const [at, word] of [['/', '番茄炒蛋'], ['/talk', '这张没写排法'], ['/talk', '卡片里直接'], ['/talk', '整张卡片']]) { await v.go(at); await v.rest(); const p = await wordAt(v, word), hit = await under(v, p); await v.p.mouse.click(...p); await sleep(100); const to = await path(v); await v.rest(); if (!hit[0] || hit[1] !== 'pointer' || to === at) bad.push([word, '指着的是链接', hit[0], hit[1], '点了去', to]) } eq(bad, [], '有的字点不动')
})
// 抓的是：没包标签的字不算卡片里的一样东西，路上留在旧排法的地方、压在图上，坐下才一下子蹦过去
test('卡片里直接写的字：一路看得见，坐下、收回的那一下不蹦', async open => {
  const v = await start(open, '/talk?empty', { size: WIDE }), o = []; await sleep(400)
  for (const act of [() => click(v, 't1'), v.back]) { const f = await reel(v, [{ word: '卡片里直接' }], act), l = f.map(x => [x[0], main(x[1])]); ok(l.every(x => x[1]?.o > .7), '半路看不清', Math.min(...l.map(x => x[1]?.o ?? 0))); const late = l.filter(x => x[0] - l[0][0] > 700); o.push(Math.round(Math.max(...late.slice(1).map((x, i) => Math.hypot(...[0, 1].map(j => x[1].whole[j] - late[i][1].whole[j])))))) } ok(o.every(x => x < 4), '快停的时候一帧蹦了这么多像素（点开、返回）', o)
})
// 抓的是：位子里先写着的那份（替身）收不干净，同一句话看见两遍，还把真的那份挤到一边
test('位子里的替身直接写字：卡片坐进来以后，那句话只看见一份', async open => {
  const v = await start(open, '/talk', { fast: 1 }); await click(v, 't1'); await v.rest(); const s = await v.run(() => lab.see(lab.words('卡片里直接')).length), p = await v.run(() => lab.see('#beside i.pic').map(b => Math.round(b.box[0] - document.querySelector('[data-k-spot=t1]').getBoundingClientRect().x))); eq([s, p], [1, [0]], '看见的份数、图离位子左边多远')
})
// 抓的是：位子外面没包标签的字被当成别的东西，自己斜着飞；没有位子接的字赖在新页上
test('位子旁边直接写的字和包了标签的一起走；没有位子接的，进去以后淡掉，返回还在', async open => {
  const v = await start(open, '/talk?empty', { size: WIDE }); await sleep(400); const f = await reel(v, [{ word: '位子旁边' }, { word: '包了标签' }], () => click(v, 't1')), gap = f.filter(x => x[1][0] && x[2][0]).map(x => x[1][0].whole[0] - x[2][0].whole[0]); ok(gap.length > 20 && Math.max(...gap) - Math.min(...gap) < 3, '两句左右错开了', [gap.length, Math.min(...gap), Math.max(...gap)])
  await sleep(200); const left = async n => eq(await v.left(), { moving: 0, anims: 0, wins: 0, copies: n }, '停稳了还留着东西'); await left(1); eq(await v.run(() => document.querySelector('#wrapped').hasAttribute('style')), false, '使用者的节点上留着样式'); await rush(v, v.back); await sleep(200); await left(0) // 进去以后的那一份，是列表里给借走的卡片占着地方的
  await click(v, 't2'); await sleep(350); const half = await v.run(() => lab.see(lab.words('整张卡片')).map(b => b.o)); await v.rest(); eq([await path(v), await v.run(() => lab.see(lab.words('整张卡片')).length)], ['/plain', 0], '赖着没走'); ok(!half.length || half[0] < .15, '走了大半还没淡掉', half); await rush(v, v.back); const back = await v.run(() => lab.see(lab.words('整张卡片')).map(b => b.o)); ok(back.length === 1 && back[0] > .99, '返回以后不对', back)
})

// ---- 网址、连点两下、目录 ----
// 抓的是：改查询参数被当成换页，页重搭、状态丢；去别页再回来，参数和页对不上
test('改查询参数：还是那一页，点过几下都在；从卡片去别页再一步步返回，参数跟着退', async open => {
  const v = await start(open, '/', { fast: 1 }), now = () => v.run(() => [lab.stage.at.body.querySelector('#sort')?.textContent, lab.stage.at.body.querySelector('#add')?.textContent, location.search]), o = []; await v.tap('#add'); for (const q of ['#byname', '#bytime']) { await v.tap(q); await sleep(200); o.push(await now()) } await click(v, 'c'); await sleep(120); eq(await v.run(() => [lab.stage.at.key, document.querySelector('#home #sort').textContent]), ['/dishes/c', 'time'], '还没走完的那一页，读到的成了下一页的网址'); await v.rest(); for (let i = 0; i < 3; i++) { await v.back(); await v.rest(); await sleep(100); o.push(await now()) }
  eq(o, [['name', '点过 1 下', '?sort=name'], ['time', '点过 1 下', '?sort=time'], ['time', '点过 1 下', '?sort=time'], ['name', '点过 1 下', '?sort=name'], ['没排', '点过 1 下', '']], '不对'); eq(await v.run(() => document.querySelectorAll('#home').length), 1, '同一页搭了好几份')
})
const twice = async (v, at) => { await v.p.mouse.click(...at); await sleep(110); await v.p.mouse.click(...at); await v.rest() }
// 抓的是：习惯双击的人，第二下落在刚换上来的那一页上，又点开、点走一样他没想点的东西
test('连点两下返回：回到列表就停住，第二下不点开底下的卡片', async open => {
  const v = await start(open, '/', { size: WIDE }); await sleep(400); const b = await v.box(link('d')); await twice(v, [b.x + b.w * .7, b.y + b.h * .5]); eq(await path(v), '/dishes/d', '连点两下卡片，没进去'); await twice(v, await mid(v, '#back')); eq(await path(v), '/', '第二下又点开了一张')
})
// 抓的是：一直在的按钮换过一页，第二下就被当成误点吃掉。计时器在舞台上，“下一道”在舞台外面
test('一直在的按钮每 200 毫秒按一下，连按四下：四下都算', async open => {
  const v = await start(open, '/dishes/a'), got = {}; await v.run(() => { const l = 'abcdefgh'; lab.turn = () => { const k = l[(l.indexOf(location.pathname.at(-1)) + 1) % 8]; lab.got.push(k); navigation.navigate('/dishes/' + k) } })
  for (const q of ['.timer', '#skip']) { await v.run(() => { lab.got = [] }); const at = await mid(v, q); for (let i = 0; i < 4; i++) { await v.p.mouse.click(...at); await sleep(200) } await v.rest(); got[q] = [await v.run(() => lab.got.join('')), await path(v)] } eq(got, { '.timer': ['bcde', '/dishes/e'], '#skip': ['fgha', '/dishes/a'] }, '丢了几下')
})
// 抓的是：按住回车不放，进了新页还接着点，点走新页里碰巧得了焦点的东西
test('按住回车不放：只进去一次，不在新页里接着点', async open => {
  const v = await start(open, '/knob'); for (let i = 0; i < 8 && !await v.run(() => document.activeElement.classList.contains('timer')); i++) await key(v, 'Tab'); await v.run(() => { lab.moves = 0; navigation.addEventListener('navigate', () => { lab.moves++ }) }); await v.p.keyboard.down('Enter'); await sleep(300); for (let i = 0; i < 12; i++) { await v.p.keyboard.down('Enter'); await sleep(33) } await v.p.keyboard.up('Enter'); await v.rest(); eq([await v.run(() => lab.moves), await path(v)], [1, '/knob/2'], '走了不止一次'); await key(v, 'Enter'); await v.rest(); eq(await path(v), '/knob', '松开以后再按，不算了')
})
// 抓的是：按下到松开之间，按着的东西被挪走了，浏览器把这一下算给底下换上来的，或者谁也不算
test('按着的时候，上面少了一排，按钮跟着挪走：松开还算按下时的那个；按住拖开的不算', async open => {
  const v = await start(open, '/', { size: WIDE }), n = () => v.run(() => lab.stage.at.body.querySelector('#add').textContent), press = async (ids, far) => { await v.run(() => { lab.set.tick(x => x + 1) }); await v.tap(link('a')); await v.rest(); await slow(v, 2); await v.back(); await sleep(150); const at = await mid(v, '#add'); await v.p.mouse.move(...at); await v.p.mouse.down(); await v.run(ids => { lab.set.ids(ids) }, ids); let now = at; for (let i = 0; i < 20 && Math.hypot(now[0] - at[0], now[1] - at[1]) <= 30; i++) { await sleep(30); now = await mid(v, '#add') } ok(Math.hypot(now[0] - at[0], now[1] - at[1]) > 30, '没挪，白测', [at, now]); if (far) await v.p.mouse.move(at[0] + 60, at[1]); await v.p.mouse.up(); await sleep(60); const s = await n(); await slow(v, 1); await v.rest(); return s }
  const a = [await press(['a', 'b']), await path(v)]; await v.run(() => { lab.set.ids([...'abcdefgh']) }); await v.rest(); eq([...a, await press(['a', 'b'], true), await path(v)], ['点过 1 下', '/', '点过 1 下', '/'], '不对') // 拖开的那次也要少一排，不能多一排：按着的地方换成了链接，浏览器会当成在拖链接，根本不发点击
})
// 抓的是：窗正往回收，点它的空白处没反应；或者底下明明有能点的，也被它抢走
test('正往回收的整页，点它的空白处：掉头打开；那一处底下有能点的，算点底下的', async open => {
  const at = (v, plain) => v.run(plain => {
    const [a, z] = ['tl', 'br'].map(k => document.querySelector(`[data-k-win] [data-k-cut=${k}]`).getBoundingClientRect()), hit = n => n.closest('a,button'), bare = (x, y) => [-14, 0, 14].every(i => [-14, 0, 14].every(j => { const n = document.elementFromPoint(x + i, y + j); return n && !hit(n) && !n.closest('[data-k-host]') })); let best = null, far = 20 // 窗一直在缩：挑离窗边最远的一处。空白的，四周也都要是空白
    for (let y = a.top + 8; y < z.bottom - 8; y += 12) for (let x = a.left + 8; x < z.right - 8; x += 12) { const d = Math.min(x - a.left, z.right - x, y - a.top, z.bottom - y); if (d > far && (plain ? bare(x, y) : document.elementFromPoint(x, y)?.matches('[data-k-door=b]>a'))) { best = [x, y]; far = d } } return best
  }, plain), out = []
  for (const [list, id, plain] of [['/under', 'a', true], ['/', 'c', false]]) { const v = await start(open, list, { size: WIDE }); await sleep(400); await rush(v, () => click(v, id)); await slow(v, 3); await v.back(); await sleep(260); const p = await at(v, plain); ok(p, '找不到这样一处，白测', plain); await v.p.mouse.click(...p); await sleep(80); out.push(await path(v)); await rush(v) } eq(out, ['/under/a', '/dishes/b'], '点到了别处（空白处、底下有能点的）')
})
// 抓的是：在里面换到了别的，返回时窗缩到屏幕外面去；或者明明是从别的链接进来的，返回却把自己滚到的地方弄丢了
test('返回时它的卡片滚在外面：先滚到它，再收进去；不是从卡片、也不是从里面换过来的，还在自己滚到的地方', async open => {
  const v = await start(open, '/', { size: [560, 420] }), seen = id => v.run(q => { const r = document.querySelector(q).getBoundingClientRect(); return [r.top, r.bottom, lab.stage.at.body.scrollTop].map(Math.round) }, `[data-k-door=${id}]`); await rush(v, () => click(v, 'a')); await v.go('/dishes/h', { history: 'replace' }); await v.rest(); ok((await v.run(() => lab.stage.pages.get('/').body.scrollTop)) === 0, '白测')
  const f = await reel(v, [{ place: '[data-k-win] [data-k-cut=tl]' }, { place: '[data-k-win] [data-k-cut=br]' }], v.back), l = f.filter(x => x[1][0]).at(-1), [t, b, top] = await seen('h'); ok(top > 100 && t >= 0 && b <= 420, '没滚到它', [t, b, top]); ok(l && Math.abs(l[1][0].box[1] - t) < 4 && Math.abs(l[2][0].box[3] - b) < 4, '没收进它', [l?.[1][0]?.box, l?.[2][0]?.box, t, b])
  await v.run(() => { lab.stage.at.body.scrollTop = 0 }); await sleep(100); await v.go('/dishes/h'); await v.rest(); await v.back(); await v.rest(); eq((await seen('h'))[2], 0, '自己滚到的地方丢了')
})
// 抓的是：手指划回来，浏览器自己已经演过一遍，我们又演一遍
test('浏览器自己演过了的返回：头两帧就到位，不再演；下一次照常演', async open => {
  const v = await start(open, '/'), back = async ua => { await rush(v, () => click(v, 'd')); await v.run(ua => { const p = NavigateEvent.prototype, own = lab.own ??= Object.getOwnPropertyDescriptor(p, 'hasUAVisualTransition'); Object.defineProperty(p, 'hasUAVisualTransition', { configurable: true, get() { return ua || own.get.call(this) } }) }, ua); await sleep(200); const f = await v.run(async () => { const f = []; history.back(); while (location.pathname !== '/') await new Promise(requestAnimationFrame); for (let i = 0; i < 12; i++) { await new Promise(requestAnimationFrame); const n = document.querySelector('#home'); let o = 1; for (let x = n; x?.nodeType === 1; x = x.parentElement) o *= +getComputedStyle(x).opacity; f.push([n.checkVisibility({ contentVisibilityAuto: true }) ? +o.toFixed(2) : 0, document.querySelectorAll('[data-k-win]').length]) } return f }); await v.rest(); return f }
  const a = await back(true), b = await back(false); eq(a.slice(3).filter(x => x[0] !== 1 || x[1]), [], '又演了一遍'); ok(b.slice(3).every(x => x[1] === 1), '下一次也不演了', b)
  const c = await v.run(async () => { lab.ua = true; const p = NavigateEvent.prototype; Object.defineProperty(p, 'hasUAVisualTransition', { configurable: true, get() { return lab.ua } }); navigation.navigate('/dishes/d'); await new Promise(r => setTimeout(r, 1500)); const f = []; history.back(); while (location.pathname !== '/') await new Promise(requestAnimationFrame); lab.ua = false; document.querySelector('[data-k-door=d]>[data-k-link]').click(); for (let i = 0; i < 12; i++) { await new Promise(requestAnimationFrame); f.push(document.querySelectorAll('[data-k-win]').length) } return f }); ok(c.slice(3).every(x => x === 1), '没等停稳又点开一张，也不演了', c)
})
// 抓的是：视频在拷贝里是空的，路上变成一块透明；停在一格上不放了；每份拷贝都去重新下载一遍
test('卡片里的视频：七种排法，点开、返回的路上一直看得见，一直在放；拷贝里不留地址', async open => {
  const v = await start(open, '/shapes?video', { size: WIDE }), bad = []; await sleep(500); for (const k of [0, 1, 3, 4, 5]) for (const act of [() => click(v, 'k' + k), v.back]) {
    if (act !== v.back) await v.run(k => { document.querySelector(`[data-k-door=k${k}]`).scrollIntoView({ block: 'center' }) }, k); await v.run(k => { const seen = lab.clip = [], p = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), go = () => { if (lab.clip !== seen) return; const l = [...document.querySelectorAll('video,[data-k-loft] canvas')].filter(n => !n.closest('[data-k-ghost],[data-k-twin]') && (n.tagName === 'CANVAS' || n.closest(`[data-k-door=k${k}],[data-k-spot=k${k}],[data-k-loft]`)) && lab.see([n]).some(b => b.o > .5)), n = l[0]; if (n) p.drawImage(n, 0, 0, 1, 1); seen.push([n ? n.tagName : null, n ? p.getImageData(0, 0, 1, 1).data[0] : -1, document.querySelectorAll(':is([data-k-ghost],[data-k-twin]) video[src]').length]); requestAnimationFrame(go) }; requestAnimationFrame(go) }, k); await act(); await v.rest(); const f = await v.run(() => { const f = lab.clip; lab.clip = null; return f })
    const gone = f.filter(x => !x[0]).length, kinds = new Set(f.map(x => x[1])).size; if (gone || kinds < f.length / 4 || f.some(x => x[2])) bad.push([k, act === v.back ? '返回' : '点开', '看不见的帧', gone, '一共', f.length, '换了几格画面', kinds]) } eq(bad, [], '不对')
})
test('连点两下计时器：进去以后，第二下不又退回来', async open => { const v = await start(open, '/knob'); await twice(v, await mid(v, '.timer')); eq(await path(v), '/knob/2', '又退回来了') })
// 抓的是：页内的目录被当成换页；去过别页再返回，又跳到目录那一处，丢了自己滚到的地方
test('页里的目录：点了滚过去；自己再滚开，去别页返回，还在滚到的那里', async open => {
  const v = await start(open, '/dishes/c', { size: WIDE, fast: 1 }), top = () => v.run(() => lab.stage.at.body.scrollTop); await v.tap('#toc'); await sleep(300); const y = await v.run(() => document.querySelector('#s20').getBoundingClientRect().y); ok(Math.abs(y) < 2 && await v.run(() => location.hash) === '#s20', '没滚过去', y); const from = await top(); await v.p.mouse.move(700, 500); await v.p.mouse.wheel({ deltaY: -200 }); await sleep(300); const a = await top(); ok(a < from - 100, '没滚，白测', [from, a])
  await side(v, 2)(); await v.rest(); await v.back(); await v.rest(); await sleep(200); eq(await top(), a, '返回不在滚到的那里')
})
// 抓的是：卡片自己一直在动，收回的那张追着它瞄，永远不算停稳，整页的窗一直不拆
test('往一张自己一直在动的卡片里收：收得完，正好对上', async open => {
  const v = await start(open, '/sway'); await rush(v, () => click(v, 'd')); await v.back(); const done = await v.still(4000), at = await v.run(() => { const [s] = lab.see('img[src*=navy]'), d = document.querySelector('[data-k-door=d]').getBoundingClientRect(); return [s.whole[0] - d.x - 13, s.whole[1] - d.y - 13] }); ok(done, '四秒了还没收完，还落在它后面几像素', at); near(at.map(x => x / 5), '没对上', at)
})

// ---- 七种排法 ----
// 每样东西从头到尾：在起点和终点围出来的范围里走（没往外拐）；新旧两份落在同一处；合起来一直看得清
// 拐 6 像素以内不算：还没分块的时候，整张脸可能先跟着窗走一帧，约 2.3% 的路，这里最长的一段是 250 像素。机器忙，分块再晚一帧，会拐到 8 像素左右，所以不过的再来一趟，两趟都不过才算
const straight = async (v, parts, act) => {
  const f = await reel(v, parts.map(p => p.look), act, 650), out = []
  parts.forEach(({ name, edge }, i) => {
    const l = f.map(x => [Math.round(x[0] - f[0][0]), x[i + 1]]), a = main(l[0][1])?.box, z = main(l.at(-1)[1])?.box; if (!a || !z) return out.push([name, '找不到']); let bend = [0], two = [0], thin = 1
    for (const [t, s] of l) { const b = main(s)?.box; thin = Math.min(thin, sum(s)); if (!b) continue; for (const j of edge) { const d = Math.max(Math.min(a[j], z[j]) - b[j], b[j] - Math.max(a[j], z[j])); if (d > bend[0]) bend = [Math.round(d * 10) / 10, t] } const [p, q] = s.filter(b => b.o > .05); if (q) { const d = Math.max(...edge.map(j => Math.abs(p.whole[j] - q.whole[j]))); if (d > two[0]) two = [Math.round(d * 10) / 10, t] } }
    if (bend[0] > 6) out.push([name, '往外拐了几像素、第几毫秒', ...bend]); if (two[0] > 1.5) out.push([name, '新旧两份错开', ...two]); if (thin < .7) out.push([name, '最淡', thin])
  }); return out
}
const KIND = ['左图右字，图变大', '左图右字，变成上图下字', '上图下字，图变大', '上图下字，变成左图右字', '字在图上', '图铺满卡片的顶', '图在右边，变成图在上面']
// 抓的是：图、标题、说明、按钮各走各的，路上拐出去再拐回来；换了字号的，新旧两份错开成重影；半路淡得看不清
for (const [name, ks] of [['头四种', [0, 1, 2, 3]], ['后三种', [4, 5, 6]]]) test(`同一张卡片换着排（${name}）：图和字一路走直线，一直是同一份`, async open => {
  const v = await start(open, '/shapes', { size: [1280, 900] }), bad = []; await sleep(400)
  for (const k of ks) {
    await v.run(q => { document.querySelector(q).scrollIntoView({ block: 'center' }) }, `[data-k-door=k${k}]`); await sleep(200); const four = [0, 1, 2, 3], parts = [{ name: '图', look: `img[src$="teal-${600 + k}x900.svg"]`, edge: four }, { name: '名字', look: [`.k${k} .name`, true], edge: [0, 1] }, { name: '说明', look: [`.k${k} .note`, true], edge: [0, 1] }, ...(k === 4 ? [] : [{ name: '按钮', look: `.k${k} .like`, edge: four }])] // 第五种的按钮两头不一样宽，下一条单看
    let left = null; for (let i = 0; i < 2 && (!i || left.length); i++) { const now = []; for (const [way, act] of [['点开', () => click(v, 'k' + k)], ['返回', v.back]]) for (const x of await straight(v, parts, act)) now.push([KIND[k], way, ...x]); left = left ? left.filter(a => now.some(b => a.slice(0, 4).join() === b.slice(0, 4).join())) : now } bad.push(...left)
  } eq(bad, [], '不是一条直线、一直一份')
})
// 画面上这一块纯色占的地方：外框填满了几成；中间和两边的颜色差多少
const PATCH = async x => {
  const i = await createImageBitmap(await (await fetch('data:image/png;base64,' + x)).blob()), c = new OffscreenCanvas(i.width, i.height), g = c.getContext('2d'); g.drawImage(i, 0, 0); const W = i.width, m = g.getImageData(0, 0, W, i.height).data, hot = p => Math.min(m[p], m[p + 2]) - m[p + 1]; let n = 0, b = [1e9, 1e9, 0, 0]
  for (let y = 0; y < i.height; y++) for (let x = 0; x < W; x++) if (hot((y * W + x) * 4) > 24) { n++; b = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x + 1), Math.max(b[3], y + 1)] } const w = b[2] - b[0], h = b[3] - b[1], at = u => hot((Math.floor(b[1] + h / 2) * W + Math.floor(b[0] + w * u)) * 4), k = W / innerWidth; return { full: +(n / w / h).toFixed(2), off: Math.max(...[.08, .92].map(u => Math.abs(at(u) - at(.5)))), size: [Math.round(w / k), Math.round(h / k)] }
}
// 抓的是：封面是纯色、渐变的占位块，或者一颗拉满宽的按钮，两头长宽比不一样：路上是两块形状不同的叠着换，看着多冒出来一块
test('纯色的封面、拉满宽的按钮：换了长宽比，路上也是一整块', async open => {
  const v = await start(open, '/shapes?flat', { size: [1280, 900] }), shot = await camera(v), bad = []; await sleep(400)
  for (const [k, what] of [[1, '封面'], [4, '按钮']]) {
    await v.run((k, what) => { lab.dye?.remove(); document.head.append(lab.dye = Object.assign(document.createElement('style'), { textContent: `a{color:#222!important}.shape>*{display:none!important}.k${k} .shape>${what === '封面' ? '.pic' : '.like'}{display:block!important;background:#d946ef;color:transparent;border-color:#d946ef;border-radius:8px}` })); document.querySelector(`[data-k-door=k${k}]`).scrollIntoView({ block: 'center' }) }, k, what); await sleep(200)
    for (const [way, act] of [['点开', () => click(v, 'k' + k)], ['返回', v.back]]) { await act(); for (const ms of [40, 30, 30]) { await sleep(ms); await slow(v, HALT); await sleep(60); const s = await v.run(PATCH, await shot()); await slow(v, 1); if (s.full < .95 || s.off > 30) bad.push([KIND[k] + '的' + what, way, s]) } await rush(v) }
  } eq(bad, [], '不是一整块（full：外框填满几成；off：中间和两边差多少）')
})

// ---- 画面一格格接得上 ----
const picked = [['/shapes', 'k1'], ['/shapes', 'k4'], ['/', 'c']]
// 抓的是：点下去那一刻换了一套节点来演，头一格就变了样；收回来以后留下一点点不一样
test('点开的头一格、收回停稳以后：画面和点之前一样', async open => {
  const bad = []; for (const [at, id] of [picked[0], picked[2]]) { const v = await start(open, at, { size: WIDE }), shot = await camera(v); await sleep(500); const a = await shot(); await slow(v, HALT); await click(v, id); await sleep(150); const b = await v.run(DIFF, a, await shot(), 4, 40); await slow(v, 1); await sleep(200); await rush(v, v.back); await sleep(150); const z = await v.run(DIFF, a, await shot(), 4, 40); if (b.n > 16) bad.push([id, '头一格', b]); if (z.n > 4) bad.push([id, '收回以后', z]) } eq(bad, [], '不一样')
})
// 抓的是：飞着的那一套和坐下以后的真东西对不齐，停稳那一下闪一道、挪一像素，字从虚变清楚
// 图的四个圆角各有 13 小块不一样，不算：路上的圆角往外让了一像素，免得漏出细线（src/stage/door.js 的 pane）。一条边差一行，至少 90 小块
test('坐下的那一下、收回落稳的那一下：前后两张画面一样', async open => {
  const bad = []
  for (const [at, id, dense] of [picked[1], picked[2], [...picked[1], true]]) {
    const v = await start(open, at, { size: WIDE })
    if (dense) {
      await v.p.setViewport({ width: WIDE[0], height: WIDE[1], deviceScaleFactor: 2 })
      await v.rest()
      await v.p.mouse.move(3, 3)
    }
    const shot = dense ? async () => {
      const png = await v.p.screenshot({ type: 'png' })
      const header = Buffer.from(png)
      eq([header.readUInt32BE(16), header.readUInt32BE(20)], WIDE.map(x => x * 2), '没有拿到两倍尺寸的截图')
      return header.toString('base64')
    } : await camera(v)
    await sleep(400); await slow(v, .5)
    for (const [way, act] of [['坐下', () => click(v, id)], ['收回', v.back]]) {
      await hold(v, true); await act(); await sleep(700)
      const a = await shot()
      await hold(v, false); await v.rest(); await sleep(100)
      const d = await v.run(DIFF, a, await shot(), 4, 40)
      if (d.n > 60) bad.push([id, way, dense ? '两倍' : '默认', d])
    }
  }
  eq(bad, [], '不一样')
})
// 抓的是：停稳了还留着合成层、零点几像素的偏移，整页的字和边一直是虚的，直接打开就不虚
test('停稳以后的整页，和直接打开的这一页一样清楚', async open => {
  const v = await start(open, '/', { size: WIDE }), shot = await camera(v); await sleep(400); await click(v, 'c'); await v.rest(); await sleep(400); const a = await shot(), w = await start(open, '/dishes/c', { size: WIDE }), pic = await camera(w); await sleep(400); const d = await w.run(DIFF, await pic(), a, 1, 24); ok(d.n < 200, '一个个像素比，差过 24 的有这么多', d)
})
// 抓的是：打断的那一刻换了一套起点，画面跳一下。24 像素见方取平均：一条边挪不到一个像素，最多差 255÷24≈10.6，不算；字和小东西换一种描边，平均下来也抵掉了。删掉以后别的卡片会补上来，只看窗里
test('半路返回、半路又点开、半路把它从列表里删掉：那一刻画面不变；里面的东西自己带过渡的也一样', async open => {
  const bad = []; for (const [k, ease] of [[1], [4], [1, '带过渡']]) { const id = 'k' + k, v = await start(open, '/shapes', { size: WIDE }), shot = await camera(v); if (ease) await v.p.addStyleTag({ content: '.shape,.shape *{transition:all .5s}' }); await v.run(q => { document.querySelector(q).scrollIntoView({ block: 'nearest' }) }, link(id)); await sleep(400); await click(v, id); await sleep(130); await slow(v, HALT); await sleep(60); let a = await shot(); for (const [what, act] of [['返回', v.back], ['又点开', v.forward], ['删掉', () => v.run(k => lab.set.shapes(l => l.filter(x => x !== k)), k)]]) { const win = what === '删掉' && await v.run(() => lab.see('#shape')[0].box.map((x, i) => x + (i < 2 ? 4 : -4))); await act(); await sleep(150); const b = await shot(), d = await v.run(DIFF, a, b, 48, 11, win || null); if (d.n) bad.push([id, ease ?? '', what, d]); a = b } } eq(bad, [], '跳了')
})
// 抓的是：窗的底和边是一条条拼的，接缝处露出底下那一页
test('窗长大、收回的路上：里面不露底下那一页', async open => {
  const v = await start(open, '/', { size: WIDE }), shot = await camera(v), bad = []; await v.run(() => { document.head.append(Object.assign(document.createElement('style'), { textContent: '#home,body{background:rgb(0,200,0)}#dish{background:#fff}.card{background:rgb(255,220,0);border:3px solid rgb(200,0,0)}' })) }); await sleep(400)
  const LEAK = async (x, [l, t, r, b]) => { const i = await createImageBitmap(await (await fetch('data:image/png;base64,' + x)).blob()), c = new OffscreenCanvas(i.width, i.height), g = c.getContext('2d'); g.drawImage(i, 0, 0); const k = i.width / innerWidth, m = g.getImageData(0, 0, i.width, i.height).data; let n = 0, all = 0; for (let y = Math.ceil(t * k) + 1; y < Math.floor(b * k) - 1; y++) for (let x = Math.ceil(l * k) + 1; x < Math.floor(r * k) - 1; x++) { const X = (x + .5) / k, Y = (y + .5) / k; if (Math.hypot(Math.max(l + 16 - X, X - r + 16, 0), Math.max(t + 16 - Y, Y - b + 16, 0)) > 14.5) continue; const p = (y * i.width + x) * 4; all++; if (m[p + 1] - Math.max(m[p], m[p + 2]) > 24) n++ } return [n, all] } // 卡片的圆角是 16，圆角外面和最靠边的一像素半不看；接缝就在角边上，要看得到
  for (const act of [() => click(v, 'c'), v.back]) { await act(); for (const ms of [40, 60, 90]) { await sleep(ms); await slow(v, HALT); await sleep(80); const w = await v.run(() => { const [a, z] = [...document.querySelectorAll('[data-k-win] [data-k-pane]')].map(p => p.firstElementChild.getBoundingClientRect()); return a && [a.left, a.top, z.right, z.bottom] }); ok(w, '没有在走的窗，白测'); const [n, all] = await v.run(LEAK, await shot(), w); ok(all > 1000, '没量到，白测', all); if (n) bad.push([w.map(Math.round), n]); await slow(v, 1) } await rush(v) } eq(bad, [], '露了')
})

// ---- 边走边滚 ----
// 收回的、打开的那张图离它要去的地方多远：只许越来越近
const chase = f => { const l = f.map(x => { const a = main(x[1])?.box, b = x[2][0]?.box; return a && b && [x[0] - f[0][0], a[0] - b[0], a[1] - b[1]] }).filter(Boolean); let away = [0]; for (const j of [1, 2]) for (let i = 1; i < l.length; i++) { const d = Math.abs(l[i][j]) - Math.abs(l[i - 1][j]); if (d > away[0]) away = [Math.round(d * 10) / 10, Math.round(l[i][0])] } return { away, last: l.at(-1).slice(1).map(x => Math.round(x)), went: Math.round(Math.hypot(...[0, 1].map(j => f.at(-1)[2][0].box[j] - f[0][2][0].box[j]))), copies: Math.max(...f.map(x => x[1].length)) } }
// 抓的是：列表滚了，收回的那张还朝老地方飞，被甩开再追上来；或者列表里那张提前露出来，看见两张
test('边返回边滚：竖着滚、横排横着滚、横排里页面竖着滚，收回的那张都跟着卡片走，只看见一张', async open => {
  for (const [name, at, k, mouse, dx, dy] of [['竖着滚', '/shapes', 2, [1100, 700], 0, 45], ['横着滚', '/row', 1, [1100, 200], 60, 0], ['横排里竖着滚', '/row', 1, [1100, 600], 0, 24]]) {
    const v = await start(open, at, { size: WIDE }); await sleep(300); await rush(v, () => click(v, 'k' + k)); await sleep(150); await v.p.mouse.move(...mouse); const c = chase(await reel(v, [`img[src$="teal-${600 + k}x900.svg"]`, { place: `[data-k-door=k${k}]` }], async () => { await v.back(); await sleep(110); for (let i = 0; i < 2; i++) { await v.p.mouse.wheel({ deltaX: dx, deltaY: dy }); await sleep(70) } })); ok(c.went > 30, name + '：列表没滚，白测', c); ok(c.away[0] < 4 && c.copies === 1, name + '：没跟着', c); eq(c.last, [13, 13], name + '：没落回卡片里')
  }
})
// 抓的是：点开以后马上往下看，旧样子那份留在原处，和新样子错开；停下来不在位子上。新页点下去一百多毫秒才长到鼠标底下，等它到了再滚，从那一刻看起
test('边打开边滚：图跟着位子走，换字的两份一直叠着，停下来正好在位子上', async open => {
  const v = await start(open, '/shapes', { size: WIDE }); await sleep(300); await v.p.mouse.move(700, 600); const f = await reel(v, ['img[src$="teal-601x900.svg"]', { place: '[data-k-spot=k1]' }, ['.k1 .name', true]], async () => { await click(v, 'k1'); await sleep(100); for (let i = 0; i < 30 && !await v.run(() => !!document.elementFromPoint(700, 600)?.closest('#shape')); i++) await sleep(10); await v.run(() => { lab.from = document.timeline.currentTime }); for (let i = 0; i < 2; i++) { await v.p.mouse.wheel({ deltaY: 24 }); await sleep(60) } }), from = await v.run(() => lab.from), c = chase(f.filter(x => x[0] >= from)), two = Math.max(...f.filter(x => x[3].length > 1).map(x => Math.max(...[0, 1].map(j => Math.abs(x[3][0].whole[j] - x[3][1].whole[j])))))
  eq(await v.run(() => lab.stage.at.body.scrollTop), 48, '没滚，白测'); ok(c.away[0] < 4, '没跟着', c); ok(two < 1.5, '两份错开了', two); eq(c.last, [0, 0], '不在位子上')
})
// 抓的是：滚动在合成线程上走，听到了再去补，画面上已经错开了：主线程闲着差十来个像素，忙着差一百多，列表里真的那张从窗后面露出来。粘在顶上的卡片（position: sticky）列表滚了它不动，窗不能跟着列表跑
const DOT = 'content:"";position:absolute;width:26px;height:26px;background:#f0f'
test('主线程一直忙着，边返回边滚、边打开边滚：录屏里飞着的和页里的一直差那么多；卡片粘在顶上的，窗也不动', async open => {
  const out = {}; for (const [way, css, from, at, dy, top] of [['返回', `#shapes::after{left:900px;top:560px;${DOT}}`, 0, [1130, 400], 300, 200], ['点开', `#shape::after{left:900px;top:560px;${DOT}}`, 0, [700, 500], 160, 330], ['粘在顶上', `[data-k-door=k2]{position:sticky;top:20px;z-index:2;background:#fff}[data-k-door=k2]::before{left:720px;top:20px;${DOT}}`, 340, [1130, 600], 200, 200]]) {
    const v = await start(open, '/shapes', { size: WIDE }), roll = () => v.run(() => lab.stage.at.body.scrollTop); await v.p.addStyleTag({ content: css }); await v.run(y => { lab.stage.at.body.scrollTop = y }, from); await sleep(300); if (way !== '点开') { await rush(v, () => click(v, 'k2')); await v.back(); await sleep(170) } else { await v.p.waitForFunction(() => [...lab.stage.pages.values()].some(P => P.phase === 'ready' && P.key === '/shapes/2'), { timeout: 5000 }); await click(v, 'k2'); await sleep(230) } await slow(v, HALT); await sleep(200)
    await v.run(top => { const F = [...lab.stage.doors.faces.values()][0], n = document.createElement('div'); n.style.cssText = `position:absolute;left:80px;top:${top}px;width:26px;height:26px;background:#0f0;z-index:99`; F.tray.append(n) }, top); const was = await roll(); out[way] = { ...await apart(v, at, dy), 页滚了: await roll() - was }
  } ok(Object.values(out).every(o => o.帧 > 12 && o.页滚了 > 100), '没滚起来，白测', out); eq([out.返回.滚了 > 100, out.点开.滚了 > 100, out.粘在顶上.滚了], [true, true, 0], '贴着的那块没在该在的地方，白测'); ok(Object.values(out).every(o => o.差 < 2), '错开了', out)
})
// 抓的是：从右往左写的横排，滚动是负数，窗往反的一边跑
test('边返回边滚：从右往左排的横排，窗也跟着卡片走', async open => {
  const v = await start(open, '/row', { size: WIDE }); await v.p.addStyleTag({ content: '#scroller{direction:rtl}#scroller>*{direction:ltr}' }); await sleep(300); await rush(v, () => click(v, 'k1')); await sleep(150); await v.p.mouse.move(1100, 200)
  const c = chase(await reel(v, [{ place: '[data-k-win] [data-k-cut=tl]' }, { place: '[data-k-door=k1]' }], async () => { await v.back(); await sleep(110); for (let i = 0; i < 3; i++) { await v.p.mouse.wheel({ deltaX: -60 }); await sleep(70) } })); ok(c.went > 100, '没滚，白测', c); ok(c.away[0] < 2, '没跟对', c); eq(c.last, [0, 0], '没收准')
})
// 抓的是：列表上面多出来一张，浏览器自己把滚动补上同样多，眼前的卡片没动，正收回的窗却当成滚了，跳开那么远
test('边返回，列表上面边多出来一张：浏览器把滚动补上了，窗不跳，收得准', async open => {
  const v = await start(open, '/shapes', { size: WIDE }), at = () => v.run(() => [document.querySelector('[data-k-win] [data-k-cut=tl]').getBoundingClientRect().y, document.querySelector('[data-k-door=k4]').getBoundingClientRect().y, lab.stage.at.body.scrollTop]); await v.run(() => { lab.stage.at.body.scrollTop = 350 }); await sleep(300); await rush(v, () => click(v, 'k4')); await v.back(); await sleep(150); await slow(v, HALT); await sleep(80)
  const a = await at(); await v.run(() => { lab.set.shapes(l => [...l.slice(0, 1), 7, ...l.slice(1)]) }); await sleep(250); const b = await at(); ok(b[2] - a[2] > 60 && Math.abs(b[1] - a[1]) < 1, '浏览器没补滚动，白测', [a, b]); ok(Math.abs(b[0] - a[0]) < 1.5, '窗跳了', [a, b]); await slow(v, 1); await v.rest()
  eq(await v.run(() => { const d = document.querySelector('[data-k-door=k4]').getBoundingClientRect(), i = document.querySelector('[data-k-door=k4] img').getBoundingClientRect(); return [Math.round(i.x - d.x), Math.round(i.y - d.y)] }), [13, 13], '没收回卡片里')
})
// 抓的是：飞着的那张挡在鼠标和页面之间，滚轮滚在它身上，页不动。点开、返回以后鼠标多半就停在那张卡片上
test('鼠标正压着飞的那张滚：点开以后、返回以后，页都滚得动', async open => {
  const o = []; for (const way of ['点开', '返回']) { const v = await start(open, '/shapes', { size: [1200, 700] }); await sleep(300); const c = await v.box('[data-k-door=k1]'), at = [c.x + 60, c.y + 60]; if (way === '点开') await v.p.mouse.click(...at); else { await rush(v, () => v.p.mouse.click(...at)); await sleep(150); await v.back() } await sleep(60); for (let i = 0; i < 4; i++) { await v.p.mouse.wheel({ deltaY: 60 }); await sleep(50) } await v.rest(); await sleep(200); o.push(await v.run(() => lab.stage.at.body.scrollTop)) } ok(o.every(x => x >= 180), '滚了四格共 240，页走了（点开、返回）', o)
})
// 抓的是：收回途中滚过，再点开时照旧的起点重来，窗跳回没滚的地方
test('返回途中滚了列表，又点开正收着的那张：从眼下接着走，不跳', async open => {
  const v = await start(open, '/shapes', { size: WIDE }), img = 'img[src$="teal-602x900.svg"]'; await sleep(300); await rush(v, () => click(v, 'k2')); await slow(v, 5); await v.p.mouse.move(1100, 700); await v.back(); await sleep(600); await v.p.mouse.wheel({ deltaY: 80 }); await sleep(120)
  await v.run(q => { lab.shoot([q]) }, img); await sleep(100); const b = await v.run(q => lab.see(q)[0].box, img); await v.p.mouse.click((b[0] + b[2]) / 2, (b[1] + b[3]) / 2); await sleep(400); const f = (await v.run(() => lab.stop())).filter(x => x[1][0]), h = f.slice(1).map((x, i) => Math.max(...[0, 1, 2, 3].map(j => Math.abs(x[1][0].box[j] - f[i][1][0].box[j]))) / Math.max(16, x[0] - f[i][0]) * 16.7)
  eq(await path(v), '/shapes/2', '没点着'); ok(h.length > 15 && Math.max(...h) < 20, '跳了', h.map(Math.round))
})

// ---- 计时器：每一页都在的东西 ----
const gap = v => v.run(() => { const a = document.querySelector('.timer').getBoundingClientRect(), s = [...lab.stage.at.body.querySelectorAll('[data-k-spot=timer]')].at(-1).getBoundingClientRect(); return [a.x - s.x, a.y - s.y, a.width - s.width] })
// 抓的是：滚过的页，位子已经不在原处，东西还去老地方；钉在角上的跟着页滚走
test('写成 fixed 的位子照 Stage 的边摆，不照浏览器窗口：旁边有侧栏也对', async open => {
  const v = await open('/'); await v.rest(); const [at, x, left, y, top] = await v.run(() => { const r = lab.stage.root.getBoundingClientRect(), n = lab.stage.at.body.querySelector('.corner'), q = n.getBoundingClientRect(), c = getComputedStyle(n); return [r.x, q.x, parseFloat(c.left), q.y - r.y, parseFloat(c.top)] }); ok(at > 50, '旁边没有侧栏，白测', at); eq([x, y], [at + left, top], '不是从 Stage 的边算起')
})
test('计时器：页滚它跟着，去别页落在新的角上，那里怎么滚都不动；再返回滚过的页，还在位子上', async open => {
  const v = await start(open, '/under/a', { size: WIDE, fast: 1 }), scroll = async y => { await v.p.mouse.move(700, 600); await v.p.mouse.wheel({ deltaY: y }); await sleep(300); return v.run(() => lab.stage.at.body.scrollTop) }; near(await gap(v), '一进来就不在位子上'); eq(await scroll(130), 130, '没滚，白测'); near(await gap(v), '滚了没跟着'); await side(v, 3)(); await v.rest(); near(await gap(v), '没落在角上'); const a = await v.box('.timer'); eq(await scroll(200), 200, '没滚，白测'); const b = await v.box('.timer'); near([a.x - b.x, a.y - b.y], '钉在角上的动了'); await v.back(); await v.rest(); eq(await v.run(() => lab.stage.at.body.scrollTop), 130, '返回不在滚到的地方'); near(await gap(v), '返回以后不在位子上')
})
// 抓的是：东西比页晚来，没人告诉它位子在哪，停在左上角，或者看不见
test('计时器晚些才挂上、撤掉再挂上：一来就在位子上', async open => {
  const v = await start(open, '/?late'), seen = () => v.run(() => lab.see('.timer').length); eq(await seen(), 0, '本来就在，白测'); for (let i = 0; i < 2; i++) { await v.run(() => lab.set.timer(true)); await sleep(60); await v.rest(); eq(await seen(), 1, '来了看不见'); near(await gap(v), '不在位子上'); await v.run(() => lab.set.timer(false)); await sleep(60); eq(await seen(), 0, '撤不掉') }
})
// 抓的是：每一页都在的东西里出一个错，整个网站连页面带侧栏一起变成空白
test('计时器里出错：页面、侧栏都还在，照样点得开', async open => {
  const v = await start(open, '/', { quiet: true, fast: 1 }); await v.run(() => lab.set.sour(true)); await sleep(300); ok(v.said.concat(v.bad).some(x => x.includes('计时器坏了')), '错没有照常报出来', v.said); eq(await v.run(() => [!!document.querySelector('#side'), !!document.querySelector('#home')]), [true, true], '侧栏、页面没了'); await click(v, 'c'); await v.rest(); eq(await path(v), '/dishes/c', '点不开了')
})
// 抓的是：打错的网址落到空白，或者报错，没有路回来；这一页没有位子的东西还赖在上面
test('不认识的网址，直接打开、从别页过去：看得见“找不到”，计时器不乱露，点侧栏回得来', async open => {
  const seen = v => v.run(() => ['#missing', '#home', '.timer'].map(q => [...document.querySelectorAll(q)].filter(n => n.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && n.getBoundingClientRect().width).length)) // 表里没有的网址，从别页过去是整页重新打开的，先前装的把手都不在了
  for (const way of ['直接打开', '从别页过去']) { const v = await start(open, way === '直接打开' ? '/nope' : '/'); if (way !== '直接打开') { await Promise.all([v.p.waitForNavigation(), v.run(() => { location.href = '/nope' })]); await v.p.waitForFunction('window.lab?.stage?.begun'); await v.rest() } eq(await seen(v), [1, 0, 0], way + '，不对'); await v.p.click('#side a'); await v.rest(); eq([await path(v), await seen(v)], ['/', [0, 1, 1]], way + '，回不来') }
})
// 抓的是：位子排在卡片下面，卡片一坐进来位子往下挪，计时器先飞去错的地方再折回来
test('计时器的位子排在卡片的位子下面：一次走到，不折返。写没写替身都一样', async open => {
  for (const way of ['', '?empty']) { const v = await start(open, '/under' + way, { size: WIDE }); await sleep(400); await v.film('.timer'); await sleep(40); await click(v, 'a'); await v.rest(); const f = (await v.cut()).map(x => x[1]), back = [0, 1].map(j => { const way = Math.sign(f.at(-1)[j] - f[0][j]); return Math.max(0, ...f.slice(1).map((x, i) => (f[i][j] - x[j]) * way)) }); ok(Math.max(...back) < 2, (way || '写了替身') + '：折回来了', [back, f[0], f.at(-1)]); near(await gap(v), '没坐准') }
})
// 抓的是：跟着拍子动的，换页时停一下、和飞的那段打架；停了不回原样；每一拍都重新渲染
test('计时器跟着拍子放大缩小：换页照跳；停下就回原样，再来接着跳；从头到尾不重新渲染', async open => {
  const v = await start(open, '/', { size: WIDE }); await sleep(300); const wide = async (act, ms = 900) => { await v.film('.timer'); await act?.(); await sleep(ms); const l = (await v.cut()).slice(2).map(x => x[1][2]); return [Math.min(...l), Math.max(...l)] }, pace = async ms => { await v.run(ms => lab.set.every(ms), ms); await sleep(500) }, n = () => v.run(() => lab.n.render) // 刚起头从眼下接过去，半秒以后再量
  await pace(400); const a = await n(), one = await wide(), two = await wide(side(v, 3), 480), more = await n() - a; await pace(0); await v.rest(); const rest = (await v.box('.timer')).w; await pace(300); const again = await wide(); ok([one, again].every(([a, b]) => Math.abs(a - 64.8) < 1 && Math.abs(b - 79.2) < 1), '该在 64.8 到 79.2 之间来回', [one, again]); ok(two[0] > 60 && two[0] < 66 && two[1] > 74 && two[1] < 80, '换页的时候没接着跳', two); near([(rest - 72) * 3], '停下没回原样', rest) // 换页只看头 480 毫秒，一拍多一点，正飞着；头一下它先缩一点应一声，最多百分之六，所以两边放到 60 和 74；不跳的话一直在 72 以下
  eq(more, 0, '跳着、换页的时候重新渲染了')
})

// ---- 提前搭好的页、按着的时候 ----
// 抓的是：提前搭的那一页，当真去过一样跑了 effect（多发请求、多记一次访问）；点了以后跑两遍；跑的时候网址还是旧的
test('提前搭好的页不跑 effect；点了跑一次，那时网址已经是新的；离开就清理，再进再跑', async open => {
  const v = await start(open, '/', { size: WIDE, fast: 1 }), fx = () => v.run(() => lab.fx); { const b = await v.box(link('c')); await v.p.mouse.move(b.x + b.w * .9, b.y + b.h / 2) } for (let i = 0; i < 40 && !await v.run(() => document.querySelectorAll('#dish').length); i++) await sleep(50); ok(await v.run(() => document.querySelectorAll('#dish').length), '没有提前搭，白测'); await sleep(300); eq(await fx(), [], '还没点就跑了')
  await v.tap(link('c'), [.9, .5]); await v.rest(); eq(await fx(), ['进 c /dishes/c'], '点了以后'); await v.back(); await v.rest(); await sleep(400); eq(await fx(), ['进 c /dishes/c', '出 c'], '离开以后'); await v.tap(link('c'), [.9, .5]); await v.rest(); eq((await fx()).at(-1), '进 c /dishes/c', '再进没再跑')
})
// 抓的是：按下到松开之间页面变了，松开没反应、打开的不是它，或者按着的样子留在页上
test('按着的时候列表一直在变：松开照样点开；按着的时候它自己被删了：什么都不留', async open => {
  const v = await start(open, '/', { size: WIDE, fast: 1 }), press = async id => { const b = await v.box(link(id)); await v.p.mouse.move(b.x + b.w * .8, b.y + b.h * .5); await v.p.mouse.down(); await sleep(200) }; await sleep(300); await v.run(() => { let n = 0; lab.t = setInterval(() => lab.set.tick(++n), 16) }); await press('c'); await v.p.mouse.up(); await sleep(300); eq(await path(v), '/dishes/c', '没点开'); await v.run(() => { clearInterval(lab.t) }); await v.rest(); await v.back(); await v.rest()
  await press('d'); await v.run(() => lab.set.ids(l => l.filter(x => x !== 'd'))); await sleep(150); await v.p.mouse.up(); await sleep(200); await v.rest(); const l = await v.left(); eq([await path(v), l.wins, l.copies, l.anims], ['/', 0, 0, 0], '留下了东西')
})
// 抓的是：手指按下去就当成要点，列表滚不动、滑完点开了；手指被浏览器收去滚页，没人松开，卡片一直缩着
test('手指按在卡片上滑：列表滚得动，不点开，卡片不留缩着的样子；点一下照样点开', async open => {
  const v = await start(open, '/', { size: [1200, 600], fast: 1 }), c = await v.p.createCDPSession(), touch = (type, x, y) => c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }), wide = async () => (await v.box('[data-k-door=c]')).w; await c.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 }); await sleep(300)
  const b = await v.box('[data-k-door=c]'), x = b.x + b.w * .7, y = b.y + b.h / 2; await touch('touchStart', x, y); await sleep(120); ok(await wide() < b.w - 2, '按着没缩，白测', [b.w, await wide()]); for (let i = 1; i <= 12; i++) { await touch('touchMove', x, y - i * 14); await sleep(16) } await touch('touchEnd'); await v.rest(); await sleep(200)
  eq([await path(v), await wide() === b.w, (await v.left()).anims], ['/', true, 0], '滑完不对（网址、原样大小、留着的动画）'); ok(await v.run(() => lab.stage.at.body.scrollTop) > 80, '列表没滚动'); const d = await v.box('[data-k-door=e]'); await touch('touchStart', d.x + d.w * .7, d.y + d.h / 2); await sleep(60); await touch('touchEnd'); await v.rest(); eq(await path(v), '/dishes/e', '点一下没点开')
})
