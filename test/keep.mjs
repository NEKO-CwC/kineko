// 歌单、一首歌、圆盘来回走：走进去、退回来、连着点；路上内容变了、删了、挪了、晚到了。画面都要接得上，停下来都要对得上
// 旧引擎的 `骨架.mjs`、`半路变.mjs` 搬过来的，哪条去了哪里写在 docs/旧稿/旧库/检查去了哪.md。每条上面那句写的是它照得出什么样的坏
import { eq, ok, sleep } from './lab.mjs'
export const APP = 'keep', T = new Map(), test = (name, f, ms = 20000) => T.set(name, [f, ms])

// ---- 放进页面的眼睛 ----
// 每一帧记下：各页画在哪、画面归谁、这首歌的每样东西在哪。东西按名字（data-part）找，不认是哪个节点
const EYES = () => {
  const css = n => getComputedStyle(n), box = n => { const r = n.getBoundingClientRect(); return [r.x, r.y, r.width, r.height] }, shown = n => n.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true })
  const solid = n => { let o = 1; for (; n?.nodeType === 1; n = n.parentNode) o *= +css(n).opacity; return o }, root = () => { const r = box(document.querySelector('[data-k-root]')); return [r[0], r[1], r[0] + r[2], r[1] + r[3]] }
  const key = b => lab.stage.homes.get(b)?.key, HOW = { '': 1, out: 2, gone: 3 }, doors = k => [...document.querySelectorAll('[data-k-door]>[data-k-link]')].filter(n => n.pathname === k && shown(n)).map(n => n.getBoundingClientRect())
  // 一页画在哪：[左, 上, 右, 下, 多浓, 怎么画的, 差多远]。怎么画的：0 铺满，1 窗正开，2 窗正往回收，3 窗就地淡掉。差多远：窗离通往这一页的卡片还有几个像素，眼前没有这样的卡片是 null。铺满的多一样：这一页自己浮开了几个像素。没露面的、内容还没来的，整个是 null；内容还没掀开、底色先铺上的，算铺满
  const pane = b => {
    const s = b.querySelector('[data-k-sheet]'), how = HOW[b.getAttribute('data-k-win')] ?? 0; if (!how) return s && (s.hasAttribute('data-k-off') ? css(s).backgroundColor !== 'rgba(0, 0, 0, 0)' : [...s.querySelector('[data-k-body]')?.children ?? []].some(n => n.getClientRects().length)) ? [...root(), solid(s), 0, null, Math.hypot(...[0, 1].map(i => box(s)[i] - root()[i]))] : null
    const a = box(b.querySelector('[data-k-pane=tl]>div')), z = box(b.querySelector('[data-k-pane=br]>div')), r = [a[0], a[1], z[0] + z[2], z[1] + z[3]], far = doors(key(b)).map(c => Math.max(...[c.left, c.top, c.right, c.bottom].map((x, i) => Math.abs(x - r[i])))); return [...r, solid(b), how, far.length ? Math.min(...far) : null]
  }
  // 画面归谁：撒八十个点，从最上面那页往下数，各页占几成；'' 是哪一页都没画到的
  const share = l => {
    const [x0, y0, x1, y1] = root(), out = { '': 0 }; for (let i = 0; i < 320; i++) { const x = x0 + (i % 20 + .5) / 20 * (x1 - x0), y = y0 + ((i / 20 | 0) + .5) / 16 * (y1 - y0); let left = 1; for (const [k, p] of l) if (x >= p[0] && x < p[2] && y >= p[1] && y < p[3]) { out[k] = (out[k] ?? 0) + left * p[4] / 320; left *= 1 - p[4] } out[''] += left / 320 } return out
  }
  // 这首歌的每样东西画在哪、多浓：整页露着看整页里的，不然看卡片里的；新旧两份叠着换的，看浓的那份
  const parts = id => {
    const P = lab.stage.pages.get('/songs/' + id)?.box, here = P && pane(P) ? P : document, out = {}, sheets = [...P?.querySelectorAll('[data-k-loft] [data-k-bit]') ?? []].filter(n => n.style.backgroundColor && !n.children.length).sort((a, b) => solid(b) - solid(a)) // 纯色的封面，路上画在另一层底板上，自己是透明的：量看得见的那一层
    for (const n of here.querySelectorAll('[data-part]')) { if ((n.closest('[data-song]')?.dataset.song ?? (here === P ? id : '')) !== id || !shown(n)) continue; const s = sheets.find(s => css(s).backgroundColor === n.style.backgroundColor && css(n).backgroundColor === 'rgba(0, 0, 0, 0)') ?? n, o = solid(s), r = box(s), k = n.dataset.part; if (r[2] && (!out[k] || o > out[k][4] + .01)) out[k] = [...r, o] } return out
  }
  const row = (t, id, more) => {
    const l = [...document.querySelectorAll('[data-k-page]')].map(b => [key(b), pane(b), +b.style.zIndex || 0]).filter(x => x[1]).reverse().sort((a, b) => b[2] - a[2]), d = document.querySelector('#disc')
    return { t, slow: lab.pace ?? 1, soft: document.getAnimations().some(a => a.pending), roll: lab.stage.at.body?.scrollTop ?? 0, panes: Object.fromEntries(l), own: share(l), parts: id ? parts(id) : {}, disc: d && shown(d) ? [...box(d), solid(d)] : null, from: [...lab.stage.doors.faces.values()].filter(F => F.flying && F.goal === 'B').map(F => F.Q.key), ...more?.() }
  }
  const keep = window.keep = { solid, pane,
    film(id, more) { const f = keep.reel = [], go = t => { if (keep.reel !== f) return; if (window.lab?.stage?.at) f.push(row(t, id, more)); requestAnimationFrame(go) }; requestAnimationFrame(go) }, cut() { const f = keep.reel; keep.reel = null; return f },
    // 等去这一页的窗走到几成（照宽度算）；up：正在长大
    pass: (k, u, up = true) => new Promise((yes, no) => {
      const t0 = performance.now(), go = () => { const b = lab.stage.pages.get(k)?.box, p = b?.hasAttribute('data-k-win') && pane(b), w = keep.small ??= doors(k)[0]?.width ?? 432, x = p && (p[2] - p[0] - w) / (innerWidth - w); if (p && (up ? x >= u : x <= u)) yes(x); else if (performance.now() - t0 > 5000) no(new Error('没等到 ' + k)); else requestAnimationFrame(go) }; go()
    }),
    // 眼前这一页里使用者写的每样东西：标签、字、位置、样子
    look() {
      const out = [], walk = n => { for (const c of n.children) { const own = c.className || ![...c.attributes].some(a => a.name.startsWith('data-k-')); if (own && shown(c)) { const s = css(c); out.push([box(c), [c.tagName.toLowerCase() + '.' + c.className, [...c.childNodes].filter(n => n.nodeType === 3).map(n => n.data).join(''), +solid(c).toFixed(2), s.color, s.backgroundColor, s.borderTopColor, s.borderTopLeftRadius, s.fontSize, s.overflowX].join('|')]) } walk(c) } }; walk(lab.stage.at.body); return out
    },
    // 眼前这一页：每张卡片里、每个位子里，露着的正好一份，是点得动的那份，不是拷贝
    dead: () => [...lab.stage.at.body.querySelectorAll('[data-k-door],[data-k-spot]:not([data-k-spot=disc])')].flatMap(n => { const l = [...n.querySelectorAll('.like')].filter(shown), at = n.dataset.kDoor ?? '位子 ' + n.dataset.kSpot; return l.length !== 1 ? [`${at} 里有 ${l.length} 份`] : l[0].closest('[inert]') ? [at + ' 里是拷贝'] : [] }),
    heart: () => { const n = [...lab.stage.at.body.querySelectorAll('.land .like')].filter(shown); if (n.length !== 1) return { n: n.length }; const [x, y, w, h] = box(n[0]); return { n: 1, on: n[0].ariaPressed, x: x + w / 2, y: y + h / 2, hit: n[0].contains(document.elementFromPoint(x + w / 2, y + h / 2)) } },
    // 位子外面那层框（.panel）离飞着的内容多远；停着的框是什么底色；封面被哪一层裁掉了一块
    frame(id) {
      const b = lab.stage.pages.get('/songs/' + id)?.box, seen = q => [...document.querySelectorAll(q)].filter(shown), panel = b && [...b.querySelectorAll('.panel')].find(n => shown(n) && solid(n) > .03), host = b?.querySelector('[data-k-loft] [data-k-host]'), p = panel && box(panel), h = host && box(host), cut = []
      for (const c of seen('[data-k-host] .cover')) { const r = c.getBoundingClientRect(); for (let n = c.parentElement; n && !n.hasAttribute('data-k-loft'); n = n.parentElement) if (css(n).overflowX !== 'visible') { const o = n.getBoundingClientRect(); if (r.left < o.left - 1 || r.top < o.top - 1 || r.right > o.right + 1 || r.bottom > o.bottom + 1) cut.push(n.className || n.getAttributeNames().join()) } }
      return { gap: p && h ? [h[0] - p[0], h[1] - p[1]] : null, paint: [...seen('.panel'), ...seen('.frame').filter(n => !n.closest('[data-k-host]'))].map(n => css(n).backgroundColor), cut }
    },
    // 停稳以后还留着什么；圆盘离它的位子多远（这一页没有它的位子，就不该看得见）
    left() { const d = document.querySelector('#disc'), s = [...lab.stage.at.body?.querySelectorAll('[data-k-spot=disc]') ?? []].at(-1), a = box(d), b = s && box(s); return { moving: lab.stage.flow.moving.size, anims: document.getAnimations().filter(a => !a.animationName && !a.transitionProperty).length, wins: document.querySelectorAll('[data-k-win]').length, copies: document.querySelectorAll('[data-k-ghost],[data-k-twin]').length, off: b ? Math.max(Math.abs(a[0] + a[2] / 2 - b[0] - b[2] / 2), Math.abs(a[1] + a[3] / 2 - b[1] - b[3] / 2), Math.abs(a[2] - b[2])) : shown(d) && solid(d) > 0 ? 999 : 0 } },
  }
}
const link = id => `[data-k-door=${id}]>[data-k-link]`, next = id => '#next ' + link(id), song = id => '/songs/' + id
const begin = async (open, at = '/songs', { before, ...o } = {}) => {
  const v = await open(at, { ...o, before: async p => { await p.evaluateOnNewDocument(EYES); await before?.(p) } }); await v.rest(); const { run } = v
  return Object.assign(v, {
    slow: n => run(n => new Promise(r => { lab.slow(lab.pace = n); requestAnimationFrame(() => requestAnimationFrame(r)) }), n), put: x => run(x => lab.put(x), x), at: () => run(() => location.pathname), jump: n => run(n => { history.go(n) }, n),
    watch: id => run(id => keep.film(id), id), seen: () => run(() => keep.cut()), look: () => run(() => keep.look()), dead: () => run(() => keep.dead()), here: async (q, w) => { await v.tap(q, w ?? [.4, .5]); await v.rest() }, home: async () => { await v.back(); await v.rest() },
    // 整页里露着的那颗心：真鼠标点一下，变没变
    heart: async () => { const a = await run(() => keep.heart()); if (a.n !== 1 || !a.hit) return a; await v.p.mouse.click(a.x, a.y); await sleep(60); const b = await run(() => keep.heart()); await v.p.mouse.click(a.x, a.y); await sleep(30); return b.n === 1 && b.on !== a.on ? '点得动' : [a, b] },
    // 处理器放慢几倍
    lag: async rate => { await (await v.p.createCDPSession()).send('Emulation.setCPUThrottlingRate', { rate }) },
    // 点了一张，隔 60 毫秒又点另一张。第二下由页面自己点：机器再忙，间隔也不会变长
    slip: async (a, b) => { await run(q => addEventListener('click', () => setTimeout(() => document.querySelector(q).click(), 60), { once: true }), link(b)); await v.tap(link(a), [.4, .5]); await sleep(120); await v.rest(); eq(await v.at(), song(b), '最后点的不算') },
    // 等去这一首的窗走到几成，当场改应用的状态：中间不隔一次来回
    midway: (id, u, x, up = true) => run(async (k, u, x, up) => { await keep.pass(k, u, up); keep.turned = performance.now(); lab.put(x) }, song(id), u, x, up),
    // 片子从改的前几帧看起。起步那几帧不在这里看，另有一条
    since: async f => { const t = await run(() => keep.turned); return f.slice(Math.max(0, f.findIndex(r => r.t >= t) - 4)) }
  })
}

// ---- 片子怎么看 ----
// 浏览器还没说几时开始的那几帧（soft），主线程读到的先停着、再往前赶，画面上没有这一停。所以一步走了多久，从上一个读得准的那帧算起；卡住漏掉的帧也一样折算
const gaps = f => { let hard = f[0]?.t; return f.map((r, i) => { const n = i ? Math.max(1, (r.t - hard) / 16.7) : 1; if (!r.soft) hard = r.t; return n }) }
// 一帧里画面换掉太多：哪一页忽然铺满、忽然没了、没有动画就在那了。走得最快的一帧，一页也只换一成多
// 从最上面那页往下数，上面的窗盖住的、让出来的，不算在下面那页头上：几扇窗可以同时走
// 点回正收着的那扇，它当场提到最上面，和另一扇叠着的那块就换成了它的。这是换层次，不是闪：照两扇叠着多大减掉（lap）
const lap = (p, r) => {
  const l = Object.keys(p.panes).filter(k => p.panes[k][5] && r.panes[k]?.[5]), now = Object.keys(r.panes), whole = Object.values(r.panes).find(x => !x[5]), over = (a, b) => [0, 1].map(i => Math.max(0, Math.min(a[i + 2], b[i + 2]) - Math.max(a[i], b[i]))).reduce((x, y) => x * y); if (!whole) return 0
  return Math.max(0, ...l.flatMap((a, i) => l.slice(i + 1).filter(b => now.indexOf(a) > now.indexOf(b)).map(b => over(p.panes[a], p.panes[b]) / over(whole, whole))))
}
const pops = f => {
  const n = gaps(f); return f.flatMap((r, i) => {
    if (!i) return []; const p = f[i - 1], by = k => Math.abs((r.own[k] ?? 0) - (p.own[k] ?? 0)); let above = 0, d = 0
    for (const k of [...Object.keys(p.panes).filter(k => !r.panes[k]), ...Object.keys(r.panes)]) { d = Math.max(d, by(k) - above); above += by(k) } return d - lap(p, r) > .17 + .13 * n[i] / Math.min(1, r.slow) ? [[Math.round(r.t - f[0].t), +d.toFixed(2), p.own, r.own]] : []
  })
}
// 窗没收完就没了：没到它的卡片，没淡完，也没被别的盖住
const cuts = f => f.slice(1).flatMap((r, i) => Object.entries(f[i].panes).filter(([k, p]) => p[5] && !r.panes[k] && p[4] > .15 && !(p[6] < 12) && f[i].own[k] > .02).map(([k, p]) => [k, p.map(x => x && +x.toFixed(2))]))
// 窗第一眼就不在它的卡片那里：不是从卡片长出来的
const strays = f => f.slice(1).flatMap((r, i) => Object.entries(r.panes).filter(([k, p]) => p[5] === 1 && !f[i].panes[k] && !(p[6] < 60 + 40 * gaps(f.slice(i, i + 2))[1])).map(([k, p]) => [k, p.map(x => x && +x.toFixed(2))]))
// 一样东西一帧挪的，明显多过前后几帧：跳了；一下子亮起来的也算
const breaks = (f, least = 8) => {
  const n = gaps(f), bad = [], look = (name, get, o) => {
    const far = i => { const a = get(f[i - 1]), z = get(f[i]); return a && z ? Math.hypot(z[0] - a[0], z[1] + f[i].roll - a[1] - f[i - 1].roll) / n[i] : null }
    for (let i = 2; i < f.length; i++) { const v = far(i); if (v === null || Math.min(o(f[i]), o(f[i - 1])) < .05) continue; const near = Math.max(0, ...[-3, -2, -1, 1, 2, 3].map(d => i + d).filter(j => j > 1 && j < f.length).map(far).filter(x => x !== null)); if (v > least && v > near * 1.6) bad.push(`${name} 第 ${i} 帧挪了 ${v.toFixed(0)}，前后最多 ${near.toFixed(0)}`) }
  }
  for (const k of new Set(f.flatMap(r => Object.keys(r.parts)))) {
    look(k, r => r.parts[k], r => r.parts[k]?.[4] ?? 0); for (let i = 1; i < f.length; i++) { const a = f[i - 1].parts[k]?.[4] ?? 0, z = f[i].parts[k]?.[4] ?? 0; if (z - a > .5) bad.push(`${k} 第 ${i} 帧一下子亮起来 ${a.toFixed(2)} → ${z.toFixed(2)}`) }
  }
  for (const k of new Set(f.flatMap(r => Object.keys(r.panes)))) for (const [side, i] of [['左上', 0], ['右下', 2]]) look(k + ' 的窗' + side, r => r.panes[k]?.[5] ? r.panes[k].slice(i, i + 2) : null, r => r.panes[k]?.[4] ?? 0) // 铺满的不看：它不跟着滚
  return bad
}
// 两次看到的一不一样：同样多，样子一样，位置差不到半个像素
const same = (a, z) => { const d = a.flatMap((x, i) => z[i] && x[1] === z[i][1] && x[0].every((v, k) => Math.abs(v - z[i][0][k]) < .5) ? [] : [[x, z[i] ?? '没有']]); return a.length === z.length ? d : [[a.length, z.length], ...d] }
// 停稳以后：动画、窗、拷贝一样不留（away：有几张卡片借在外面，原处各留一份占地方），圆盘正好在它的位子上
const tidy = async (v, away) => { let l; for (let i = 0; i < 30; i++) { l = await v.run(() => keep.left()); if (!l.moving && !l.anims && !l.wins && l.off < .8 && l.copies === (away ?? l.copies)) return; await sleep(60) } ok(false, '没收拾干净', [l, await v.state()]) }
// 收回去的那扇窗，最后一眼正好和卡片现在的位置对上
const closed = (f, id) => { const l = f.filter(r => r.panes[song(id)]?.[5]).at(-1)?.panes[song(id)]; return { how: l?.[5], off: l?.[6] ?? null, dim: l?.[4] } }

// ---- 走进去、退回来 ----
// 路上加的样子没撤干净；位子量歪了；直接打开和走进去排出来的不是同一页
test('走进去和直接打开：每样东西都在同一处、同一个样子', async open => {
  const v = await begin(open, '/'), got = {}; await v.slow(.1); for (const [q, at, away] of [['#disc', '/menu', 0], ['#tosongs', '/songs', 0], [link('moon'), song('moon'), 1]]) { await v.here(q); eq(await v.at(), at, '走错了'); await tidy(v, away); got[at] = await v.look() }
  let w; for (const at in got) { w = await begin(open, at); eq(same(got[at], await w.look()).slice(0, 3), [], '走进 ' + at + ' 和直接打开不一样') }
  await w.here('.back'); await tidy(w); eq(same(await w.look(), got['/songs']).slice(0, 3), [], '从直接打开的一首歌走回歌单，和直接打开歌单不一样')
})
// 收完的那一刻整页又闪一下；窗没到卡片就没了；窗外露出空白，看不见底下那页
test('圆盘、卡片、普通链接，三种走法各一个来回：收完不闪，卡片的窗外一直看得见歌单', async open => {
  const v = await begin(open, '/menu'), trip = async go => { await v.watch('moon'); await go(); const a = await v.seen(); await v.watch('moon'); await v.home(); const b = await v.seen(); eq([pops(a), pops(b), cuts(b)], [[], [], []], '闪了，或者没收完就没了'); return [a, b] }; await v.slow(.5)
  await trip(() => v.here('#disc')); await v.here('#disc'); const [a, b] = await trip(() => v.here(link('moon'))), wide = a.filter(r => r.panes[song('moon')]?.[5]), c = closed(b, 'moon')
  ok(wide.length > 20 && wide.every(r => r.panes['/songs']?.[4] > .99), '窗外看不见歌单', wide.map(r => r.panes['/songs']?.[4])); eq([...a, ...b].filter(r => r.own[''] >= .02).slice(0, 4).map(r => [r.t | 0, r.own, r.panes]), [], '露出空白'); ok(c.how === 2 && c.off < 3, '没收进卡片', c); await trip(() => v.here('#barabout')); await tidy(v)
})
// 窗已经往回收了，底下那页还没掀开，窗外空一圈。平常只空一帧，机器忙的时候久一些：让它晚 120 毫秒掀开，不靠运气
test('返回的时候机器正忙，底下那页晚一截才掀开：窗外先看得见它的底色，不空着', async open => {
  const v = await begin(open); await v.here(link('moon')); await v.watch('moon'); await v.run(() => { const soon = window.setTimeout; lab.soon = soon; window.setTimeout = (f, ms, ...a) => soon(f, ms || 120, ...a) }); await v.back(); await sleep(300); await v.run(() => { window.setTimeout = lab.soon }); await v.rest(); const f = await v.seen()
  ok(f.filter(r => r.panes[song('moon')]?.[5] && r.t < f[0].t + 260).length > 6, '没拍到往回收，白测', f.length); eq(f.filter(r => r.own[''] >= .02).slice(0, 4).map(r => [r.t | 0, r.own]), [], '露出空白'); await tidy(v)
})
// 点错了改点旁边那张：头一张赖着不走，两扇窗一起开、返回时一起收；头一扇已经盖住第二张了，第二下就点不到它；后点的窗开在底下
test('点错了，隔 40、150、300 毫秒改点旁边那张：头一张当场掉头退回卡片，后点的照开；返回只收一扇，一次就回到歌单', async open => {
  for (const gap of [40, 150, 300]) {
    const v = await begin(open), at = async id => { const r = await v.box(link(id)); return [r.x + r.w * .4, r.y + r.h / 2] }, a = await at('moon'), b = await at('hill'), wins = f => [...new Set(f.flatMap(r => Object.entries(r.panes).filter(([, p]) => p[5]).map(([k]) => k)))]; await v.watch('hill'); await v.twice(a, b, gap); await v.rest(); const f = await v.seen(), c = closed(f, 'moon')
    eq([await v.at(), pops(f), cuts(f), strays(f)], [song('hill'), [], [], []], `隔 ${gap} 毫秒：不对`); ok(c.how === 2 && c.off < 3 && c.dim > .9, `隔 ${gap} 毫秒：头一张没退回它的卡片`, c); await tidy(v, 1); await v.watch('hill'); await v.home(); eq([await v.at(), wins(await v.seen())], ['/songs', [song('hill')]], `隔 ${gap} 毫秒：返回收的不是这一扇`); await tidy(v, 0); await v.p.close()
  }
}, 30000)
// 改了主意又改回来：头一张正往回退，再点它，要从眼下接着开，另一张退回去
test('点一张，改点旁边那张，又点回头一张：从眼下接着开，旁边那张退回去', async open => {
  const v = await begin(open); await v.watch('moon'); await v.run((a, b) => { const hit = q => document.querySelector(q).click(); hit(a); setTimeout(hit, 90, b); setTimeout(hit, 200, a) }, link('moon'), link('hill')); await sleep(260); await v.rest(); const f = await v.seen(), c = closed(f, 'hill'); eq([await v.at(), pops(f), cuts(f)], [song('moon'), [], []], '不对'); ok(c.how === 2 && c.off < 3, '旁边那张没退回去', c); await tidy(v, 1); await v.home(); eq(await v.at(), '/songs', '返回没到歌单')
})
// 旧页一下子没了，新页还没来，中间空着一段；或者点了以后什么反应也没有
test('点普通链接，新页的代码晚 600 毫秒才到：旧页马上变淡应一声，留着等，新页到了再换；等的时候又点了别的，以后点的为准', async open => {
  const v = await begin(open, '/songs?wait=600'); await v.watch(); await v.tap('#barabout'); await sleep(450); const a = await v.seen(), dim = f => f.map(r => r.panes['/songs']?.[4] ?? 0); await v.watch(); await v.rest(); const b = await v.seen(), l = dim(a)
  ok(l.length > 15 && l.at(-1) < .5 && l.at(-1) > .3, '没变淡，或者淡没了', l.slice(-3)); ok(l.findIndex(x => x < .9) < l.length / 3, '反应太晚', l.map(x => +x.toFixed(2))); ok(Math.max(...b.map(r => r.own[''])) < .7, '空过一段', b.map(r => +r.own[''].toFixed(2))); eq([await v.at(), await v.run(() => lab.stage.pages.get('/songs').phase)], ['/about', 'asleep'], '没换过去'); await tidy(v, 0)
  const w = await begin(open, '/songs?wait=600'); await w.tap('#barabout'); await sleep(200); await w.tap('.bar a[href="/menu"]'); await w.rest(); await sleep(700); await w.rest(); eq([await w.at(), await w.run(() => [...lab.stage.pages.values()].filter(P => P.phase === 'shown').map(P => P.key))], ['/menu', ['/menu']], '停在别处'); await tidy(w, 0)
})
// 没看过的那一页留在记录里，按一次返回到了它那里
test('误点的那张不留在返回记录里：返回一次就回到歌单', async open => { const v = await begin(open); await v.slip('moon', 'hill'); await v.home(); eq(await v.at(), '/songs', '到了没看过的那一页') })
// 引擎把使用者写的那次跳转拦下来另跳一次，他那次就当成失败，控制台冒出一条没人接的“导航被打断”
test('点击里自己写跳转的卡片，误点了马上改点它：网址对，返回一次就回到歌单，控制台不报错', async open => {
  const v = await begin(open); await v.run((a, b, to) => { const n = document.querySelector(b); n.addEventListener('click', e => { e.preventDefault(); navigation.navigate(to) }, { capture: true }); document.querySelector(a).click(); setTimeout(() => n.click(), 60) }, link('moon'), link('hill'), song('hill')); await sleep(200); await v.rest(); eq(await v.at(), song('hill'), '最后点的不算'); await tidy(v, 1); await v.home(); eq(await v.at(), '/songs', '到了没看过的那一页')
})
// 旧页刚开始淡就又要它，圆盘看它还实着就坐了进去，接着跟它一起暗一下。只在变淡的头十几毫秒里会出，所以放慢五倍来看
test('点了普通链接马上又退回来：旧页暗一下，圆盘不跟着暗', async open => {
  const low = []; for (const gap of [6, 12, 15, 18]) {
    const v = await begin(open, '/menu?wait=600'); await v.slow(5); low.push([gap, ...await v.run(async gap => {
      lab.stage.given.answer = 0; const d = document.querySelector('#disc'), page = lab.stage.pages.get('/menu').sheet, wait = ms => new Promise(r => setTimeout(r, ms)), low = [1, 1]; let on = true
      const see = () => { low[0] = Math.min(low[0], keep.solid(d)); low[1] = Math.min(low[1], +getComputedStyle(page).opacity); if (on) requestAnimationFrame(see) }; requestAnimationFrame(see); document.querySelector('#barsongs').click(); await wait(gap); history.back(); await wait(2600); on = false; return low.map(x => +x.toFixed(3))
    }, gap)]); await v.slow(1); await v.rest(); await tidy(v, 0); await v.p.close()
  } ok(low.filter(x => x[2] < .97).length > 1, '旧页没暗，白测', low); eq(low.filter(x => x[1] < .97), [], '圆盘跟着暗了')
}, 30000)
// 往前点，看着像后退：眼前这页缩回去，而不是点的那张长出来
test('绕一圈点回去过的那一首：从点的那张长出来，不像后退', async open => {
  const v = await begin(open); await v.slow(.5); await v.here(link('tide')); await v.here(next('south')); await v.slow(1); await v.watch('tide'); await v.here(next('tide')); const f = await v.seen(), l = f.filter(r => r.panes[song('tide')]), p = l[0].panes[song('tide')]; ok(p[5] === 1 && p[6] < 60, '不是从点的那张长出来', p); ok(l.every(r => !r.panes[song('south')]?.[5]), '底下那页缩回去了'); eq([pops(f), cuts(f)], [[], []], '闪了')
})
// 退的时候收进了别的卡片、整页淡掉，或者反过来从眼前这页长出一张
test('绕回同一首以后一步步退：每一步都收进当初点的那张', async open => {
  const v = await begin(open), got = []; await v.slow(.5); await v.here(link('tide')); await v.here(next('south')); await v.here(next('tide')); for (const id of ['tide', 'south', 'tide']) { await v.watch(id); await v.home(); const c = closed(await v.seen(), id); got.push([id, await v.at(), c.how === 2 && c.off < 6 ? '收进卡片' : [c.how ?? '没有窗', c.off]]) }
  eq(got, [['tide', song('south'), '收进卡片'], ['south', song('tide'), '收进卡片'], ['tide', '/songs', '收进卡片']], '不对')
})
// 里面的到了、正要坐下，点了另一张卡片，上面又晚到一截：刚改过去处，还欠着一次没改，就按旧账坐进新位子，一下跳过去
test('里面的正要坐下，点了另一张，上面又多出一截：滑过去，不跳', async open => {
  const v = await begin(open), got = []; for (const wait of [0, 13, 26, 39]) {
    await v.run(() => { lab.stage.doors.tick = () => true }); await v.tap(link('moon'), [.4, .5]); await sleep(1000); await v.watch('moon'); await sleep(60) // 拦着不让坐，等都走完
    await v.run(async (q, wait) => { await new Promise(r => setTimeout(r, wait)); delete lab.stage.doors.tick; document.querySelector(q).click(); lab.stage.pages.get('/songs/moon').body.querySelector('main').style.paddingTop = '140px' }, next('tide'), wait); await sleep(400); const f = await v.seen(), y = f.map(r => r.parts.name?.[1]).filter(y => y !== undefined), far = y.at(-1) - y[0]
    ok(far > 60 && y.filter(a => a > y[0] + 4 && a < y.at(-1) - 4).length > 3, '没推开，或者不是滑过去的', [wait, far, y.length]); got.push(...breaks(f)); await v.rest(); await v.home(); await v.home(); await v.run(() => { lab.stage.pages.get('/songs/moon').body.querySelector('main').style.paddingTop = '' })
  } eq(got, [], '跳了'); await tidy(v, 0)
}, 30000)
// 点了下一张，底下那一页还露着，它的内容这时才晚到：没有人看着它了，被推开的一下子换了位置
test('点了下一张，窗开到一成、四成，底下那一页才晚到一截：坐着的、旁边的都滑过去，不跳', async open => {
  const v = await begin(open), got = []; for (const u of [.1, .4]) {
    await v.slow(.5); await v.here(link('moon')); await v.slow(2); await v.watch('moon'); await v.tap(next('tide'), [.4, .5]); await v.run(async u => { await keep.pass('/songs/tide', u); lab.stage.pages.get('/songs/moon').body.querySelector('main').style.paddingTop = '140px' }, u); await sleep(350); const f = await v.seen(), y = f.map(r => r.parts.row?.[1]).filter(y => y !== undefined)
    ok(y.at(-1) - y[0] > 30, '没推开，白测', [u, y[0], y.at(-1), y.length]); got.push([u, breaks(f)]); await v.slow(.5); await v.rest(); await v.home(); await v.home(); await v.run(() => { lab.stage.pages.get('/songs/moon').body.querySelector('main').style.paddingTop = '' })
  } eq(got, [[.1, []], [.4, []]], '跳了'); await v.slow(1); await tidy(v, 0); eq(await v.run(() => lab.stage.trail.size), 0, '藏起来的页还有人看着')
})
// 去过、还留着的页，从另一页里的卡片再进去：又搭一份新的，写了一半的字没了；位子里坐的还是上次那张的，点的这张没有长过去
test('从另一首的“接着听”再点回去过的那一首：还是留着的那一页，字还在，位子里换成点的这张', async open => {
  const v = await begin(open), field = '.page label input', now = () => v.run(q => { const b = lab.stage.at.body; return [b.querySelector(q)?.value, [...b.querySelectorAll('.land [data-part=name]')].filter(n => n.checkVisibility()).map(n => n.mark ?? null)] }, field); await v.run(q => { document.querySelector(q + ' h3').mark = '歌单里的' }, '[data-k-door=moon]')
  await v.here(link('moon')); await v.tap('.land ~ label input'); await v.p.keyboard.type('半句'); eq(await now(), ['半句', ['歌单里的']], '头一次就不对'); await v.here(next('tide')); await v.run(q => { lab.stage.at.body.querySelector(q + ' h3').mark = '接着听里的' }, '#next [data-k-door=moon]'); await v.watch('moon'); await v.here(next('moon')); const f = await v.seen()
  eq([await v.at(), await now(), strays(f), breaks(f)], [song('moon'), ['半句', ['接着听里的']], [], []], '不对'); await v.home(); await v.home(); await v.home(); eq([await v.at(), await v.dead()], ['/songs', []], '一路返回以后')
})
// 点得比动画快：哪一下没有动画、忽然铺满，哪一扇没走完就没了
const dice = x => m => (x = x * 48271 % 2147483647) % m
for (const [least, more] of [[90, 200], [40, 420]]) test(`整页里两张卡片来回快点，隔 ${least} 到 ${least + more} 毫秒一下：每一下都从点的那张长出来`, async open => {
  const v = await begin(open, song('tide')), two = await v.run(() => [...lab.stage.at.body.querySelectorAll('#next .card')].map(n => { const r = n.getBoundingClientRect(); return [r.x + r.width * .4, r.y + r.height / 2] })), rnd = dice(least); let hits = 0; await v.watch()
  for (let i = 0; i < 14; i++) { const was = await v.at(); await v.p.mouse.click(...two[i % 2]); await sleep(least + rnd(more)); if (await v.at() !== was) hits++ } await v.rest(); const f = await v.seen(); ok(hits >= 5, '没点着几下，白测', hits); eq([pops(f), cuts(f), strays(f), await v.dead()], [[], [], [], []], '闪了，没走完就没了，不从卡片长出来，或者卡片空了'); await tidy(v)
})

// ---- 直接打开、刷新、晚到 ----
// 内容先出来、圆盘后冒出来；圆盘从别处飞过来
test('直接打开一首歌：圆盘不比内容晚，头一眼就在它的位子上', async open => {
  const v = await begin(open, song('rain'), { before: p => p.evaluateOnNewDocument(() => addEventListener('DOMContentLoaded', () => keep.film('rain'))) }); await sleep(300); const f = await v.seen(), disc = f.findIndex(r => r.disc?.[4] > .05), name = f.findIndex(r => r.parts.name?.[4] > .1), end = f.at(-1).disc
  ok(f[disc] && disc <= name, '圆盘比内容晚', [disc, name]); ok(f.slice(disc).every(r => r.disc?.every((x, i) => Math.abs(x - end[i]) < 1)), '圆盘不是一开始就在位子上', f.slice(disc, disc + 5).map(r => r.disc)); await tidy(v, 0)
})
// 等代码来了窗才动；没来的时候卡片里的东西先没了；来了以后跳一下，或者排歪了
test('整页的代码晚 600 毫秒才到：窗当场长大，卡片里的东西一直在，到了不跳，停稳和直接打开一样', async open => {
  const v = await begin(open, '/songs?wait=600'), see = q => v.run(q => new Promise((yes, no) => { const t = performance.now(), go = () => document.querySelector(q) ? yes() : performance.now() - t > 3000 ? no(new Error('没等到 ' + q)) : requestAnimationFrame(go); go() }), q); await see('.card'); await v.rest(); await v.slow(3); await v.watch('tide'); await v.tap(link('tide'), [.4, .5]); await see('.land'); await sleep(400); const f = await v.seen(); await v.slow(.1); await v.rest(); await tidy(v, 1)
  const at = g => f.find(r => g(r.panes[song('tide')] ?? [], r))?.t, on = at(p => p[5]), k = f.findIndex(r => r.parts.row); ok(at(p => p[2] - p[0] > 800) - on < 450 && f[k].t - on > 500, '窗在等代码，或者代码没有晚到', [at(p => p[2] - p[0] > 800) - on, f[k]?.t - on]); ok(f.slice(0, k).every(r => ['cover', 'name', 'like'].every(n => r.parts[n]?.[4] > .9)), '没到以前，卡片里的东西不全'); eq([breaks(f), pops(f)], [[], []], '跳了')
  const l = await v.look(), w = await begin(open, song('tide')); eq(same(l, await w.look()).slice(0, 3), [], '和直接打开不一样')
})
// 里面的内容一直等到整页来了才动；或者一点都不等，还没分好块就整个走
test('整页的代码晚 600 毫秒才到，主线程空着：窗先长，卡片里的东西停一小会儿，不等整页就先走', async open => {
  const v = await begin(open, '/songs?wait=600'), see = q => v.run(q => new Promise((yes, no) => { const t = performance.now(), go = () => document.querySelector(q) ? yes() : performance.now() - t > 3000 ? no(new Error('没等到 ' + q)) : requestAnimationFrame(go); go() }), q); await see('.card'); await v.rest(); await v.watch('tide'); await v.tap(link('tide'), [.4, .5]); await see('.land'); const f = await v.seen()
  const on = f.find(r => r.panes[song('tide')]?.[5])?.t, l = f.filter(r => r.t >= on && r.parts.cover), far = r => Math.hypot(r.parts.cover[0] - l[0].parts.cover[0], r.parts.cover[1] - l[0].parts.cover[1]), went = l.find(r => far(r) > 12)?.t - on, came = f.find(r => r.parts.row)?.t - on; ok(went > 60 && went < 260 && !(came < went + 200), '走早了，或者在等整页', [went, came, l.slice(0, 20).map(r => [Math.round(r.t - on), Math.round(far(r))])])
})
// 滚动丢了，从头看起
test('开着一首歌，滚下去再刷新：还在这一首，还滚在原处', async open => {
  const v = await begin(open, '/songs?tall'); await v.slow(.1); await v.here(link('noon')); await v.run(() => { lab.stage.at.body.scrollTop = 140 }); await sleep(200); await v.p.reload(); await v.p.waitForFunction('window.lab?.stage?.begun'); await sleep(500); eq([await v.at(), await v.run(() => lab.stage.at.body.scrollTop)], [song('noon'), 140], '没留在原处')
})
// 刷新以后退回去，卡片空了，或者里面是拷贝；再前进，整页里两份或者没有
test('开着一首歌刷新，返回，再前进：歌单里每张都点得动，整页里正好一份', async open => {
  const v = await begin(open); await v.here(link('moon')); await v.p.reload(); await v.p.waitForFunction('window.lab?.stage?.begun'); await v.rest(); await sleep(300); await v.slow(.5); await v.watch('moon'); await v.home(); eq([await v.at(), await v.dead(), pops(await v.seen())], ['/songs', [], []], '返回不对'); await tidy(v, 0); await v.forward(); await v.rest(); eq([await v.at(), await v.dead(), await v.heart()], [song('moon'), [], '点得动'], '前进不对'); await tidy(v)
})
// 这一次没有点过卡片，退回去就只会整页淡掉
test('直接打开一首歌，点“歌单”回去；开着一首歌刷新，再返回：都收进歌单里它自己那张', async open => {
  const got = []; for (const [id, reload] of [['tide', false], ['moon', true]]) {
    const v = await begin(open, reload ? '/songs' : song(id)); if (reload) { await v.here(link(id)); await v.p.reload(); await v.p.waitForFunction('window.lab?.stage?.begun') } await v.p.waitForFunction("lab.stage.pages.get('/songs')?.laid"); await v.rest()
    await v.watch(id); await (reload ? v.back() : v.tap('.back')); await v.rest(); const f = await v.seen(), c = closed(f, id); got.push([await v.at(), c.how === 2 && c.off < 3 ? '收进卡片' : c, pops(f), cuts(f)]); await tidy(v, 0); await v.p.close()
  } eq(got, [1, 2].map(() => ['/songs', '收进卡片', [], []]), '不对')
})
// 退着退着没有动画了、收进了别人那里
test('一层层点进去五首，再一层层退回来：每一步都收进当初点的那张', async open => {
  const v = await begin(open), way = ['tide', 'south', 'hill', 'noon', 'rain'], got = []; await v.slow(.4); for (const [i, id] of way.entries()) await v.here(i ? next(id) : link(id)); for (const [i, id] of way.toReversed().entries()) { await v.watch(id); await v.home(); const f = await v.seen(), c = closed(f, id); got.push([await v.at(), c.how === 2 && c.off < 6 ? '收进卡片' : [c.how ?? '没有窗', c.off], pops(f), cuts(f)]) }
  eq(got, ['noon', 'hill', 'south', 'tide', null].map(id => [id ? song(id) : '/songs', '收进卡片', [], []]), '不对'); eq(await v.dead(), [], '卡片不活'); await tidy(v, 0)
})
// 去过的页越积越多，里面的计时、订阅都还在跑
test('写明最多留两页：一层层点进去五首，去过的只留两页', async open => {
  const v = await begin(open, '/songs?keep=2'); await v.slow(.1); for (const [i, id] of ['tide', 'south', 'hill', 'noon', 'rain'].entries()) await v.here(i ? next(id) : link(id)); await sleep(1500); const l = await v.run(() => [...lab.stage.pages.values()].filter(P => P.since && P !== lab.stage.at).map(P => P.key)); ok(l.length <= 2, '留多了', l)
})

// ---- 渲染、主线程、键盘、减少动态 ----
// 值变一次整页都渲染；换一次页，不相干的也跟着渲染
test('渲染几次：改一下节拍只有圆盘；点开、返回，顶栏、圆盘、歌单都不渲染；停着一次都没有', async open => {
  const v = await begin(open), count = async f => { await v.run(() => { lab.n = {} }); await f(); await sleep(80); return v.run(() => lab.n) }, none = (n, ...l) => l.every(k => !n[k]), ids = ALL.slice(0, 6)
  await v.slow(.3); await v.put({ ids })
  await v.p.waitForFunction(ids => ids.every(id => lab.stage.pages.get('/songs/' + id)?.laid), { timeout: 6000 }, ids)
  const beat = await count(() => v.tap('#faster')), go = await count(() => v.here(link('moon'))), z = await count(v.home); await sleep(400); const idle = await count(() => sleep(500))
  eq(beat, { Disc: 1 }, '改一下节拍'); ok(none(go, 'TopBar', 'Disc', 'Songs'), '点开', go); ok(none(z, 'TopBar', 'Disc', 'Songs', 'Song'), '返回', z); eq(idle, {}, '停着')
})
// 垫在下面的那一页还收得到焦点。它在网页里排在整页前面，所以要倒着走出去才碰得到
test('按 Tab 走到卡片，回车打开，接着按 Tab：走不进垫在下面的那一页', async open => {
  const v = await begin(open), key = k => v.p.keyboard.press(k); for (let i = 0; i < 12 && !(await v.run(() => document.activeElement.closest('[data-k-door=tide]') && document.activeElement.matches('[data-k-link]'))); i++) await key('Tab'); await key('Enter'); await v.rest(); eq(await v.at(), song('tide'), '没打开')
  const out = [], walk = async n => { for (let i = 0; i < n; i++) { await key('Tab'); out.push(await v.run(() => { const a = document.activeElement, b = a.closest('[data-k-page]'); return b ? b === lab.stage.at.box ? '整页' : a.outerHTML.slice(0, 80) : a.closest('.bar') ? '顶栏' : '别处' })) } }; await walk(4); await v.p.keyboard.down('Shift'); await walk(10); await v.p.keyboard.up('Shift')
  ok(out.includes('整页') && out.includes('顶栏'), '没走出整页，白测', out); eq(out.filter(x => !['整页', '顶栏', '别处'].includes(x)), [], '走进去了')
})
// 系统里关了动态效果，还在挪、在缩；离开的那页先窜一下再淡
test('系统里开了“减少动态效果”：卡片、圆盘、整页都只淡，不挪不缩', async open => {
  const v = await begin(open, '/menu', { before: p => p.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]) }), bad = [], places = l => [...new Set(l.filter(Boolean).map(p => p.slice(0, 4).map(Math.round).join()))]
  for (const [name, go] of [['圆盘带到歌单', () => v.here('#disc')], ['点开卡片', () => v.here(link('moon'))], ['返回歌单', v.home], ['返回菜单', v.home]]) { await sleep(300); await v.watch('moon'); await sleep(50); await go(); const f = await v.seen(); for (const [what, l] of [['圆盘', places(f.map(r => r.disc))], ['封面', places(f.map(r => r.parts.cover))], ['名字', places(f.map(r => r.parts.name))]]) if (l.length > 2) bad.push([name, what, l]); ok(f.some(r => Object.values(r.panes).some(p => p[4] > .2 && p[4] < .8)), name + '：没有淡', f.length); if (f.some(r => Object.values(r.panes).some(p => p[5]))) bad.push([name, '开了窗']); const away = Math.max(...f.flatMap(r => Object.values(r.panes).map(p => p[7] ?? 0))); if (away > .5) bad.push([name, '整页挪了', away]) } eq(bad, [], '路上还停过别的地方')
})
// 有一样没交给显卡：主线程一忙它就停住，放开了又一下子跳到头。看录屏，不看页面里读到的位置：主线程卡着的时候什么也读不到
const stuck = async (v, act) => {
  const c = await v.p.createCDPSession(), l = []; c.on('Page.screencastFrame', e => { l.push([e.metadata.timestamp * 1000, e.data]); c.send('Page.screencastFrameAck', { sessionId: e.sessionId }).catch(() => {}) }); await c.send('Page.startScreencast', { format: 'png', everyNthFrame: 1, maxWidth: 1280, maxHeight: 800 }); await sleep(150)
  await act(); await sleep(90); const [a, z] = await v.run(() => { const now = () => performance.timeOrigin + performance.now(), a = now(), t = performance.now(); while (performance.now() - t < 400); return [a, now()] }); await v.rest(); await sleep(150); await c.send('Page.stopScreencast'); await c.detach(); const f = l.filter(x => x[0] > a + 30 && x[0] < z - 10); if (!f.length) return { 换了: 0 }
  // 和停稳以后的那一张比，差得多的点占百分之几
  const far = x => v.run(async (...l) => { const [a, b] = await Promise.all(l.map(async d => { const i = new Image; i.src = 'data:image/png;base64,' + d; await i.decode(); const g = new OffscreenCanvas(i.width, i.height).getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height).data })); let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 48) n++; return +(n / a.length * 400).toFixed(2) }, x[1], l.at(-1)[1])
  return { 换了: new Set(f.map(x => x[1])).size, 开头差: await far(f[0]), 末尾差: await far(f.at(-1)) }
}
test('点下去以后主线程卡住 400 毫秒：圆盘、卡片、返回、普通链接，画面自己走到头', async open => {
  const v = await begin(open, '/menu'), out = {}, go = async (name, act) => { out[name] = await stuck(v, act); await sleep(100) }; await go('圆盘', () => v.tap('#disc')); await go('卡片', () => v.tap(link('moon'), [.4, .5])); await go('返回', v.back); await go('普通链接', () => v.tap('#barabout'))
  for (const k in out) ok(out[k].换了 >= 8 && out[k].末尾差 < 3 && out[k].末尾差 < out[k].开头差 / 2, k + '：停住了', out) // 走到那时还差最后几个像素。整页没备好的，里面的要等它来了才出发，差得多一点
})
// 要去的那页本来就露在底下，又把它提到最上面：盖着它的窗一下子没了，整个画面换掉
test('卡片正开着就去了别的页，马上退回来，快盖满时又去那一页：底下那页不会一下子跳到上面', async open => {
  for (const [n, more] of [[430, ''], [250, ''], [430, '/about']]) { const v = await begin(open); await v.watch(); await v.run(q => document.querySelector(q).click(), link('rain')); await sleep(150); await v.go('/menu'); await sleep(70); await v.back(); await sleep(n); if (more) { await v.go(more); await sleep(120); await v.back(); await sleep(120) } await v.go('/menu'); const hit = () => v.run(() => { const r = lab.stage.pages.get('/menu').body.querySelector('.menu a').getBoundingClientRect(); return !!document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('.menu a') }); await sleep(90); eq(await hit(), true, '上面的还在淡，点不到底下'); await v.rest(); const f = await v.seen(); eq([pops(f), cuts(f)], [[], []], '闪了'); eq([await v.at(), await hit(), await v.run(() => document.querySelectorAll('[data-k-past]').length)], ['/menu', true, 0], '停下来对不上'); await tidy(v) }
})
// ---- 乱来 ----
// 停不下来、网址和画面对不上、留下东西；哪一扇忽然铺满、没走完就没了
for (const [seed, at, how] of [[5, '/songs', ''], [23, '/songs?strict', '，严格模式']]) test(`乱点、乱退、乱进二十四下（第 ${seed} 组${how}）：路上不闪，停得下来，画面和网址对得上`, async open => {
  const v = await begin(open, at), rnd = dice(seed); await v.watch(); for (let i = 0; i < 24; i++) {
    const k = rnd(10), n = rnd(997); if (k < 6) { const at = await v.run(n => { const l = [...document.querySelectorAll('[data-k-door],.bar a,.back,.row button,#disc,.menu a')].filter(e => e.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true }) && !e.closest('[inert]')).map(e => e.getBoundingClientRect()).filter(r => r.width && r.top > 0 && r.bottom < innerHeight), r = l[n % l.length]; return r && [r.x + r.width * .4, r.y + r.height / 2] }, n); if (at) await v.p.mouse.click(...at) } else if (k < 9) await v.run(() => { if (navigation.currentEntry.index > 1) history.back() }); else await v.forward(); await sleep(20 + rnd(180))
  } await v.rest(); const f = await v.seen(); eq([pops(f), cuts(f)], [[], []], '闪了，或者没走完就没了'); eq(f.filter(r => new Set(r.from).size < r.from.length).slice(0, 2).map(r => [r.t | 0, r.from]), [], '同一页里有两扇窗在往外开'); eq(await v.run(() => [location.pathname + location.search === lab.stage.at.url.pathname + lab.stage.at.url.search, [...document.querySelectorAll('[data-k-page]')].filter(b => !b.querySelector('[data-k-sheet][data-k-off]') && b.querySelector('[data-k-body]')).length]), [true, 1], '对不上'); eq(await v.dead(), [], '卡片空了'); await tidy(v)
})
// 整页正在淡、没有窗的时候掉头。时机照画面走到哪算，不数毫秒，快慢机器走到的是同一格
// 整页还铺在眼前，就从卡片那么大重新开一扇窗，画面一下空了
test('整页刚开始淡，列表一排好就退回来：从眼下的浓淡接着回来，不缩成卡片重开', async open => {
  for (const more of [0, 60, 200]) {
    const v = await begin(open, '/songs?strict'); await v.here(link('spark')); await v.slow(4); await v.watch()
    const [o, phase] = await v.run(async more => { const s = lab.stage, P = s.at; navigation.navigate('/songs'); while (s.at === P || !s.at.laid) await new Promise(requestAnimationFrame); await new Promise(f => setTimeout(f, more)); const o = s.E.state(P.el.cell('opacity')).y; history.back(); return [o, P.phase] }, more)
    ok(o > .1 && phase === 'leaving', '已经淡完了，白测', [o, phase]); await sleep(120); await v.rest(); const f = await v.seen(); eq([await v.at(), pops(f), cuts(f), await v.dead()], [song('spark'), [], [], []], `晚 ${more} 毫秒：闪了`); await v.p.close()
  }
}, 40000)
// 窗接手时丢了整页的浓淡，底板和脸一下全浓；底下那页当成给窗盖严了，一下画实，从半透明的窗里跳出来
test('整页淡进来一成、三成、六成就去列表：带着眼下的浓淡收回卡片，底下那页也不突然画实', async open => {
  for (const to of [.1, .3, .6]) {
    const v = await begin(open); await v.here(link('spark')); await v.go('/about'); await sleep(80); await v.rest(); await v.slow(4); await v.watch()
    const [t, o] = await v.run(async to => { const s = lab.stage, o = () => s.E.state(s.at.el.cell('opacity')).y; history.back(); while (!/spark/.test(s.at.url.pathname)) await new Promise(requestAnimationFrame); while (o() < to) await new Promise(requestAnimationFrame); const l = [performance.now(), o()]; navigation.navigate('/songs'); return l }, to)
    await sleep(120); await v.rest(); const f = await v.seen(), r = f.find(r => r.t > t && r.panes['/songs']); eq([await v.at(), pops(f), cuts(f), await v.dead()], ['/songs', [], [], []], `到 ${to}：闪了`); ok(r.t - t < 200 && r.panes['/songs'][4] < o + .2, `到 ${to}：底下那页一露面就画实了`, [r.t - t, r.panes['/songs'][4], o]); await v.p.close()
  }
}, 40000)
// 随便换页、随时掉头，不认次序，也不认隔多久。间隔由网页自己数
for (const [seed, at, how] of [[1, '/songs', ''], [1, '/songs?strict', '，严格模式'], [12, '/songs?strict', '，严格模式']]) test(`放慢四倍，随便换页、随时掉头十四下（第 ${seed} 组${how}）：哪一刻都接得上`, async open => {
  const v = await begin(open, at), rnd = dice(seed), steps = Array.from({ length: 14 }, () => [rnd(10), rnd(997), 60 + rnd(900)]); await v.slow(4); await v.watch()
  await v.run(async steps => { for (const [k, n, gap] of steps) {
    const to = ['/songs', '/about', '/menu', ...[...lab.stage.at.body?.querySelectorAll('[data-k-door]>[data-k-link]') ?? []].map(a => a.pathname)]
    if (k < 5) navigation.navigate(to[n % to.length]); else if (k > 7) history.forward(); else if (navigation.currentEntry.index > 1) history.back()
    await new Promise(f => setTimeout(f, gap))
  } }, steps); await v.slow(1); await v.rest(); const f = await v.seen(); eq([pops(f), cuts(f)], [[], []], '闪了，或者没走完就没了'); eq(await v.dead(), [], '卡片空了'); await tidy(v)
}, 40000)
// 开发的时候 React 会把每个组件拆了马上又装一遍，圆盘被当成新出现的，刚打开又淡进来一次
test('严格模式下直接打开：圆盘只出来一次', async open => {
  const v = await begin(open, '/songs?strict', { before: p => p.evaluateOnNewDocument(() => { const f = window.dawn = [], t0 = performance.now(), go = () => { const d = document.querySelector('#disc'); if (d?.checkVisibility({ visibilityProperty: true })) { let o = 1; for (let n = d; n?.nodeType === 1; n = n.parentNode) o *= +getComputedStyle(n).opacity; f.push(+o.toFixed(2)) } if (performance.now() - t0 < 2500) requestAnimationFrame(go) }; go() }) }); await sleep(500); const f = await v.run(() => window.dawn); ok(f.length > 20, '没拍到，白测', f.length); eq(f.slice(f.findIndex(x => x === 1)).filter(x => x < .99), [], '又淡了一遍'); ok(f.findIndex(x => x === 1) < 3, '是淡进来的', f.slice(0, 12))
})
// 前一张还没走完就点下一张，前面的被掐掉
for (const [n, slow, gap] of [[6, 5, 150], [8, 1, 50]]) test(`${slow > 1 ? `放慢 ${slow} 倍` : '正常速度'}连点 ${n} 张，再一下退回歌单：没有一张被掐掉`, async open => {
  const v = await begin(open), l = ['night', 'moon', 'tide', 'south', 'hill', 'noon', 'rain', 'spark'].slice(0, n); await v.slow(slow); await v.watch(); for (const id of l) { await v.run(q => document.querySelector(q).click(), link(id)); await sleep(gap) } await sleep(100 * slow); eq(await v.at(), song(l.at(-1)), '最后点的不算'); await v.jump(-1); await sleep(200 * slow); await v.slow(1); await v.rest(); const f = await v.seen()
  eq([await v.at(), pops(f), cuts(f), strays(f), await v.dead()], ['/songs', [], [], [], []], '不对'); await tidy(v, 0)
})
// ---- 路上内容变了 ----
// 放慢一倍走到几成（照窗的宽度算），当场改应用的状态，再看十几帧有没有断；看完加快走到头，end 是走到头的那一段
const ALL = ['night', 'moon', 'tide', 'south', 'hill', 'noon', 'rain', 'spark'], less = (...x) => ALL.filter(k => !x.includes(k))
const halfway = async (v, id, u, x, { up = true, more = 250 } = {}) => { await v.slow(2); await v.watch(id); await (up ? v.tap(link(id), [.4, .5]) : v.back()); await v.midway(id, u, x, up); await sleep(more); const f = await v.seen(); await v.slow(.3); await sleep(50); await v.watch(id); await v.rest(); await sleep(60); const end = await v.seen(); return { f, end, bad: [...breaks(await v.since(f)), ...breaks(end), ...pops(f), ...pops(end)] } }
// 删掉来源，整页跟着空了、挪了；返回的时候收进了别人那里
test('开着的时候从歌单里把它删掉：整页一点没动，返回整页淡掉，不收进别人那里', async open => {
  const v = await begin(open); await v.slow(.1); await v.here(link('moon')); const a = await v.look(); await v.tap('.toss'); await sleep(150); await v.rest(); eq(same(a, await v.look()).filter(([x]) => !x[1].startsWith('button.toss')), [], '整页动了'); eq(await v.heart(), '点得动', '整页里那份是死的'); await v.slow(1); await v.watch('moon'); await v.home(); const f = await v.seen()
  eq([pops(f), f.some(r => r.panes[song('moon')]?.[5] === 2), await v.at(), await v.dead()], [[], false, '/songs', []], '返回不对'); await tidy(v, 0)
})
// 窗里的东西跳到别处、突然没了；落下以后是一份点不动的拷贝
test('开到三成、六成、九成、快停稳时，歌单里把它删了：接着走原来的路，换上来的那份点得动', async open => {
  const v = await begin(open); for (const u of [.3, .6, .93, .997]) { const { bad } = await halfway(v, 'moon', u, { ids: less('moon') }); eq([bad, await v.heart()], [[], '点得动'], '开到 ' + u); await v.home(); await v.put({ ids: ALL }); await v.rest() } await tidy(v, 0)
})
// 歌单重新取了一遍，每张卡片都换成新的：路上断了；返回时不认得新的那张
test('开到一半，歌单整个重来一遍：路上不断', async open => { const v = await begin(open), { bad } = await halfway(v, 'moon', .5, { ver: 1 }); eq([bad, await v.heart()], [[], '点得动'], '断了') })
test('开着的时候歌单重来过一遍：返回收进新的那张', async open => { const v = await begin(open); await halfway(v, 'moon', .5, { ver: 1 }); await v.slow(1); await v.watch('moon'); await v.home(); const c = closed(await v.seen(), 'moon'); ok(c.how === 2 && c.off < 3, '没收进新的那张', c); await tidy(v, 0) })
test('正往回收，歌单重来一遍：收进新的那张', async open => { const v = await begin(open); await v.slow(.1); await v.here(link('moon')); const { end, bad } = await halfway(v, 'moon', .5, { ver: 1 }, { up: false }), c = closed(end, 'moon'); ok(c.how === 2 && c.off < 3, '没收进新的那张', c); eq(bad, [], '断了'); await tidy(v, 0) })
// 骨架一换成真内容，飞着的跟着跳；真内容、后来才有的一块一下子冒出来
test('正文晚到，开到二成、五成、八成五才来，再多出来一块，后两次用 startTransition 放：飞着的不跳，新来的淡进来', async open => {
  const v = await begin(open, '/songs?kind=body'); for (const u of [.2, .5, .85]) { const { f, bad } = await halfway(v, 'moon', u, { ready: true, more: u === .5, soft: u !== .2 }), first = k => f.find(r => r.parts[k])?.parts[k][4]; eq(bad, [], '开到 ' + u); ok(first('row') < .15 && (u !== .5 || first('more') < .15), '一下子冒出来', [u, first('row'), first('more')]); await v.home(); await v.put({ ready: false, more: false }); await v.rest() }
})
// 整页里先没有它的位子，后来才到：封面和名字没了，或者两份；路上到的，一下子跳过去；返回以后卡片空了
for (const [kind, name] of [['spot', '写了 aria-busy'], ['bare', '没写 aria-busy']]) test(`整页先出来、里面还没有它的位子（${name}）：停稳了才到，开到四成才到，封面和名字都在，返回以后卡片完整`, async open => {
  const v = await begin(open, '/songs?kind=' + kind), full = () => v.run(() => [...lab.stage.at.body.querySelectorAll('.land [data-part=name]')].filter(n => n.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true })).map(n => +keep.solid(n).toFixed(2)))
  const back = async () => { await v.slow(.3); await v.home(); eq(await v.dead(), [], '返回以后'); await tidy(v, 0); await v.put({ ready: false }); await v.rest() }, mid = async (id, how) => { const { bad } = await halfway(v, id, .4, { ready: true }); eq([bad, await full(), await v.heart()], [[], [1], '点得动'], how + '，开到四成才到的'); await back() }
  await mid('south', '没去过'); await v.slow(.4); await v.tap(link('moon'), [.4, .5]); await sleep(700); eq(await full(), [], '位子已经在了，白测'); await v.slow(1); await v.watch('moon'); await v.put({ ready: true }); await sleep(120); await v.rest(); await sleep(60); eq([breaks(await v.seen()), await full(), await v.heart()], [[], [1], '点得动'], '停稳了才到的'); await back(); await mid('moon', '去过') // 去过的，引擎记得位子在哪，先朝那里走，和没去过的不是一条路
})
// 等一个不会来的位子：卡片里的内容一直挂在整页上面，主线程也一直歇不下来
test('去过的页，这一次里面没有它的位子，也没写 aria-busy：过一会儿就淡掉，不一直挂着', async open => {
  const v = await begin(open, '/songs?kind=bare'); await v.put({ ready: true }); await v.slow(.1); await v.here(link('moon')); await v.home(); await v.put({ ready: false }); await v.slow(1); await v.tap(link('moon'), [.4, .5]); await sleep(2500); const o = await v.run(() => [...document.querySelectorAll('[data-k-host] .cover')].filter(n => n.checkVisibility({ visibilityProperty: true })).map(n => +keep.solid(n).toFixed(2))); eq([o, await v.run(() => !!lab.stage.beat)], [[], false], '两秒半了还挂着')
})
// 换了一套排版，位子跟着换：路上跳；停稳以后换的，坐着的那份丢了状态，返回收不进卡片
test('开到四成，整页换了一套排版，它的位子也换了：跟过去，还是同一个', async open => {
  const v = await begin(open, '/songs?kind=swap'); await v.run(() => { document.querySelector('[data-k-door=moon] .cover').mark = 1 }); const { bad } = await halfway(v, 'moon', .4, { ready: true }), mark = await v.run(() => [...document.querySelectorAll('.lower .cover')].filter(n => n.checkVisibility()).map(n => n.mark)); eq([bad, mark, await v.heart()], [[], [1], '点得动'], '没跟过去'); await v.home(); eq(await v.dead(), [], '返回以后'); await tidy(v, 0)
})
test('停稳以后，整页换了一套排版，它的位子也换了：跟过去，还是同一个，返回收进卡片', async open => {
  const v = await begin(open, '/songs?kind=swap'); await v.run(() => { document.querySelector('[data-k-door=moon] .cover').mark = 1 }); await v.slow(.4); await v.here(link('moon')); await v.put({ ready: true }); await sleep(120); await v.rest(); const mark = await v.run(() => [...document.querySelectorAll('.lower .cover')].filter(n => n.checkVisibility()).map(n => n.mark)); await v.slow(1); await v.watch('moon'); await v.home(); const c = closed(await v.seen(), 'moon'); eq([mark, c.how === 2 && c.off < 3, await v.dead()], [[1], true, []], '不对'); await tidy(v, 0)
})
// 收回去的时候，按点开那会儿的地方、那会儿的大小收：窗停在别处，或者里面的东西落下那一刻跳一下
for (const [what, l] of [['少了一张', [['hill', .35, { ids: less('night') }], ['tide', .7, { ids: less('night') }]]], ['从两栏换成一栏', [['tide', .7, { cols: 1 }], ['hill', .35, { cols: 1 }]]]]) test(`开到一半，歌单${what}，马上返回：收进卡片现在的地方，里面的不跳`, async open => {
  const v = await begin(open), got = []; for (const [id, u, x] of l) {
    await v.slow(2); await v.watch(id); await v.tap(link(id), [.4, .5]); await v.midway(id, u, x); await sleep(50); await v.back(); await sleep(350); const a = await v.since(await v.seen()); await v.slow(.5); await sleep(50); await v.watch(id); await v.rest(); await sleep(60); const b = await v.seen(), c = closed(b, id); got.push([id, u, [...breaks(a), ...breaks(b)], c.how === 2 && c.off < 3 ? '收准了' : c]); await v.put({ ids: ALL, cols: 2 }); await v.rest()
  } eq(got, l.map(([id, u]) => [id, u, [], '收准了']), '不对'); await tidy(v, 0)
})
// 没有卡片可收了，还照样缩，缩进了别人那里
test('没开完就把它删了，马上返回：就地淡掉', async open => {
  const v = await begin(open); for (const u of [.4, .8]) { await v.slow(2); await v.watch('moon'); await v.tap(link('moon'), [.4, .5]); await v.midway('moon', u, { ids: less('moon') }); await sleep(80); await v.back(); await sleep(400); const a = await v.since(await v.seen()); await v.slow(.5); await sleep(50); await v.watch('moon'); await v.rest(); const b = await v.seen(), c = closed([...a, ...b], 'moon'); eq([[...breaks(a), ...breaks(b), ...pops(a), ...pops(b)], c.how, c.dim < .15], [[], 3, true], '开到 ' + u); await v.put({ ids: ALL }); await v.rest() } await tidy(v, 0)
})
// 正往回收的时候列表变了：窗去了旧地方，或者一下子跳过去
const TURNS = { 前面少了一张: [{ ids: less('night') }, 'hill'], 上面多了一条通知: [{ note: true }, 'hill'], 倒过来排: [{ ids: ALL.toReversed() }, 'tide'], 从两栏换成一栏: [{ cols: 1 }, 'hill'] }, BACK = { ids: ALL, note: false, cols: 2 }
for (const what in TURNS) test(`正往回收，歌单${what}：跟过去，收进卡片现在的地方，里面的不跳`, async open => {
  const v = await begin(open), [x, id] = TURNS[what], got = []; for (const u of [.8, .3]) { await v.slow(.1); await v.here(link(id)); const { end, bad } = await halfway(v, id, u, x, { up: false }), c = closed(end, id); got.push([u, bad, c.how === 2 && c.off < 3 ? '收准了' : c]); await v.put(BACK); await v.rest() } eq(got, [[.8, [], '收准了'], [.3, [], '收准了']], '不对'); await tidy(v, 0)
})
test('正往回收，滚歌单：跟着卡片走，收准，里面的不跳', async open => {
  const v = await begin(open, '/songs?tall'), got = []; await v.p.mouse.move(640, 700); for (const u of [.8, .3]) {
    await v.slow(.1); await v.run(() => { lab.stage.at.body.scrollTop = 0 }); await v.rest(); await v.here(link('tide')); await v.slow(2); await v.watch('tide'); await v.back(); await v.run((k, u) => keep.pass(k, u, false), song('tide'), u); await v.p.mouse.move(640, 700); for (let i = 0; i < 6; i++) { await v.p.mouse.wheel({ deltaY: 30 }); await sleep(30) }
    await sleep(150); const f = await v.seen(); await v.slow(.3); await sleep(50); await v.watch('tide'); await v.rest(); const end = await v.seen(), c = closed([...f, ...end], 'tide'); ok(f.at(-1).roll > 100, '没滚动，白测', f.at(-1).roll); got.push([u, [...breaks(f), ...breaks(end)], c.how === 2 && c.off < 3 ? '收准了' : c])
  } eq(got, [[.8, [], '收准了'], [.3, [], '收准了']], '不对'); await tidy(v, 0)
})
// 列表连着被挤，去处一直在改，被当成“卡片自己一直在动、追不上”，没飞到就放了进去
test('慢放三倍，正往回收，上面那条通知来了又走、走了又来：飞到了才放下，不半路跳进去', async open => {
  const v = await begin(open); await v.slow(.1); await v.here(link('hill')); await v.slow(3); await v.watch('hill'); await v.back(); for (let i = 1; i < 9; i++) { await sleep(200); await v.put({ note: i % 2 > 0 }) } await v.rest(); const f = await v.seen(), c = closed(f, 'hill'); ok(f.filter(r => r.panes[song('hill')]?.[5]).length > 70, '路太短，白测'); eq([breaks(f), c.how === 2 && c.off < 3 ? '收准了' : c], [[], '收准了'], '半路跳进去了'); await tidy(v, 0)
})
test('正往回收，歌单里把它删了：就地淡掉，不收进别人那里', async open => {
  const v = await begin(open); for (const u of [.8, .3]) { await v.slow(.1); await v.here(link('moon')); const { f, end, bad } = await halfway(v, 'moon', u, { ids: less('moon') }, { up: false }), c = closed([...f, ...end], 'moon'); eq([bad, c.how, c.dim < .15], [[], 3, true], '还剩 ' + u); await v.put({ ids: ALL }); await v.rest() } await tidy(v, 0)
})
// 滑的路上伸出页面右边，页底冒出一条横向滚动条
test('歌单从两栏换成一栏：卡片滑过去的路上，不冒出横向滚动条', async open => {
  const v = await begin(open), l = await v.run(async () => { const b = lab.stage.at.body, out = []; lab.put({ cols: 1 }); for (let i = 0; i < 40; i++) { await new Promise(requestAnimationFrame); out.push(getComputedStyle(b).overflowX === 'hidden' ? 0 : b.scrollWidth - b.clientWidth) } return out }); ok(Math.max(...l) <= 0, '伸出去了', [Math.max(...l), l.filter(x => x > 0).length])
})
// 框留在原地、里面的先走了；封面被框裁掉一块；停稳那一下底色从透明慢慢变回来
const apart = l => Math.max(0, ...l.filter(r => r.gap && !r.soft).flatMap(r => r.gap.map(x => Math.abs(x - 33)))) // 框的内边距加边框正好 33：多出来的，就是框和里面的错开了多少
for (const [kind, what] of [['panel', '整页里它的位子外面有一层带底色的框，半路还换了一个'], ['clip', '位子外面那层框会裁'], ['inner', '卡片里封面外面有一层带底色的框']]) test(`${what}：框和里面的一起走，封面不缺，停稳那一下底色就对`, async open => {
  const v = await begin(open, '/songs?kind=' + kind), a = await v.look(), film = () => v.run(() => keep.film('hill', () => keep.frame('hill'))); await v.slow(.1); await v.here(link('hill')); await v.home(); await v.slow(1); await film(); await v.tap(link('hill'), [.4, .5]); if (kind === 'panel') await v.midway('hill', .5, { ready: true }); await v.rest(); await sleep(60); const f = await v.seen(), z = await v.look(); await film(); await v.home(); await sleep(60); const all = [...f, ...await v.seen()]
  if (kind !== 'inner') ok(all.filter(r => r.gap).length > 20 && apart(all) < 1.5, '框和里面的错开了', apart(all)); eq([[...new Set(all.flatMap(r => r.paint))], all.flatMap(r => r.cut)], [[kind === 'inner' ? 'rgb(219, 234, 254)' : 'rgb(224, 242, 254)'], []], '底色闪了，或者封面缺了一块'); eq(same(a, await v.look()).slice(0, 3), [], '卡片没还原'); await tidy(v, 0)
  const w = await begin(open, song('hill') + '?kind=' + kind); if (kind === 'panel') { await w.put({ ready: true }); await w.rest() } eq(same(z, await w.look()).slice(0, 3), [], '整页没还原')
})
// 整页的内容和卡片里的各走各的：头一次打开的页来得晚一两帧，接上去的时候差一截。机器慢的，晚得更多，差得也更多
test('头一次打开的整页（平常、机器慢四倍）：它的内容和卡片里的连成一体，一起过来', async open => {
  const out = {}; for (const rate of [1, 4]) { const v = await begin(open, '/songs?kind=clip'); await v.lag(rate); out['慢 ' + rate] = []; for (const id of ['moon', 'hill', 'spark']) { await v.slow(1); await v.run(id => keep.film(id, () => keep.frame(id)), id); await v.tap(link(id), [.4, .5]); await sleep(500); const f = await v.seen(); ok(f.filter(r => r.gap).length > 10, '没看见框，白测', id); out['慢 ' + rate].push(+apart(f).toFixed(1)); await v.slow(.1); await v.rest(); await v.home() } }
  ok(Math.max(...Object.values(out).flat()) < 2, '错开了这么多像素', out)
})
// 头一次点开，里面的各块要现算，晚两三帧才出发：这几帧里整块先往左走，靠右的被带出去一截，再掉头回来
test('新开的网页头一次点开右边那张（平常、机器慢四倍）：靠右的标签和心不先往左冲', async open => {
  const out = {}; for (const [id, rate] of [['moon', 1], ['south', 1], ['moon', 4]]) { const v = await begin(open); await v.lag(rate); await v.watch(id); await v.tap(link(id), [.4, .5]); await sleep(500); const l = (await v.seen()).filter(r => r.parts.like).map(r => r.parts.like[0]); ok(l.length > 12, '没看见心，白测', l.length); out[`慢 ${rate} ${id}`] = Math.round(l[0] - Math.min(...l)) } ok(Math.max(...Object.values(out)) < 12, '往左冲了这么多像素', out)
})
// 窗的四个角露出方的
test('整页带着滚动条：路上窗的四个角还是圆的', async open => {
  const v = await begin(open, '/songs?tall'); await v.run(() => { const s = document.createElement('style'); s.textContent = '.card[data-song=tide],.page:has(.land){background:#c00000!important}[data-k-body]::-webkit-scrollbar{width:15px}'; document.head.append(s) }); await v.slow(12); await v.tap(link('tide'), [.4, .5]); await v.run(k => keep.pass(k, .35), song('tide')); const d = await v.p.screenshot({ encoding: 'base64' })
  const r = await v.run(async d => {
    const i = new Image; i.src = 'data:image/png;base64,' + d; await i.decode(); const { width: w, height: h } = i, g = new OffscreenCanvas(w, h).getContext('2d'); g.drawImage(i, 0, 0); const p = g.getImageData(0, 0, w, h).data, red = (x, y) => { const o = (y * w + x) * 4; return p[o] > 140 && p[o + 1] < 80 && p[o + 2] < 80 }, X = Array(w).fill(0), Y = Array(h).fill(0); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (red(x, y)) { X[x]++; Y[y]++ }
    const end = l => { const on = l.map((v, i) => v > 40 ? i : -1).filter(i => i >= 0); return [on[0], on.at(-1)] }, [x0, x1] = end(X), [y0, y1] = end(Y), at = m => [[x0 + m, y0], [x1 - m, y0], [x0 + m, y1], [x1 - m, y1]].map(([x, y], i) => red(x, i < 2 ? y + n : y - n)), k = devicePixelRatio, n = Math.round(2 * k), b = lab.stage.at.body; return { corner: at(n), inside: at(Math.round(30 * k)), bar: b.offsetWidth - b.clientWidth }
  }, d); ok(r.bar > 0, '没有滚动条，白测', r); eq([r.corner, r.inside], [[false, false, false, false], [true, true, true, true]], '角不对')
})
// ---- 隔着跳、睡着的时候变了 ----
// 中间那页睡着，卡片没还回来；整页里是拷贝，点不动
test('一次退两步、进两步、隔着跳：歌单里每张、整页里那份，都点得动', async open => {
  const v = await begin(open, '/menu'); await v.slow(.1); await v.here('#tosongs'); await v.here(link('moon')); for (const [n, at] of [[-2, '/menu'], [2, song('moon')], [-2, '/menu'], [1, '/songs'], [-1, '/menu'], [2, song('moon')], [-1, '/songs']]) { await v.jump(n); await v.rest(); eq([n, await v.at(), await v.dead()], [n, at, []], '不对'); if (at === song('moon')) eq(await v.heart(), '点得动', '点不动') } await tidy(v, 0)
})
// 藏着的页里 React 拆东西不通知舞台：醒过来还照原来的算
test('一首歌藏着的时候，圆盘的位子没了，它那张卡片也删了：回来都对得上', async open => {
  const v = await begin(open, '/menu'); await v.slow(.1); await v.here('#tosongs'); await v.here(link('moon')); await v.jump(-2); await v.rest(); await v.put({ disc: false }); await sleep(200); await v.jump(2); await v.rest(); eq(await v.run(() => !!lab.stage.at.body.querySelector('[data-k-spot=disc]')), false, '位子还在，白测'); await tidy(v)
  await v.jump(-2); await v.rest(); await v.put({ disc: true, ids: less('moon') }); await sleep(200); await v.jump(2); await v.rest(); eq([await v.at(), await v.dead(), await v.heart()], [song('moon'), [], '点得动'], '不对'); await tidy(v)
})

// 记住了同类页的落点。实际位子来得晚时，卡片和整页不能各起一只钟。
test('记得落点的卡片和整页共用第一帧，位子晚到也不重启',async open=>{
  const v=await begin(open,'/songs?kind=spot')
  await v.put({ready:true});await v.rest()
  await v.slow(.25);await v.here(link('moon'));await v.home()
  await v.put({ready:false});await v.rest();await v.slow(3)
  await v.run(()=>{
    const s=lab.stage, recall=s.recall.bind(s)
    s.recall=(page,id)=>{
      const r=recall(page,id)
      if(r&&id==='hill') window.expected=[r.x,r.y]
      return r
    }
  })
  await v.tap(link('hill'),[.4,.5]);await sleep(260)
  const gaps=await v.run(()=>{
    const s=lab.stage,F=s.doors.faces.get(s.at),r=window.expected
    if(!r||F.B||!F.flying) return []
    const a=F.peg.getBoundingClientRect(), b=F.P.slide.firstElementChild.getBoundingClientRect()
    return [a.x-b.x-r[0],a.y-b.y-r[1]]
  })
  ok(gaps.length===2&&gaps.every(d=>Math.abs(d)<2),'两边没有一起出发',gaps)
  await v.put({ready:true});await v.slow(.3);await v.rest()
  eq(await v.heart(),'点得动','位子来了没接上')
})
