// 判一份答卷。用法：HEADED=1 node 判.mjs <应用目录> <叫什么，例如 乙-1> [平常,放慢,十遍,别的,随机,慢机器，默认全部] [只走哪几条，例如 1,4]
// 应用要先 npm run build。走法和过线照 判卷.md：真鼠标点，返回用浏览器的后退，只看画面和单子上的名字，不读应用里面的数
// GAP=毫秒：第 4 条里返回以后隔多久再点 c。判卷写的是马上，那是机器的手速，人手要两三百毫秒
// QUICK=1：不先把鼠标停在上面，挪过去就点，像手指
// SHOW=目录：把每一段逐帧的位置存下来，好看清是哪一帧。DRY=1：不写 datasets/29-判卷.json
import { spawn } from 'node:child_process'; import { createHash } from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'
import { lab } from '../../../benchmarks/src/lab.mjs'
import { look, film, shot, follow, jumps, bared, worst, stops, begins, settles, far, median, sleep } from './眼.mjs'

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../datasets/29-判卷.json'), [, , dir, who = path.basename(dir ?? ''), parts = '平常,放慢,十遍,别的,随机,慢机器', only] = process.argv, PORT = 5390 + process.pid % 200, URL0 = `http://127.0.0.1:${PORT}`
const server = spawn('node', ['server/index.mjs', '--dist'], { cwd: dir, env: { ...process.env, PORT }, stdio: ['ignore', 'ignore', 'inherit'] }); process.on('exit', () => server.kill()); for (let i = 0; i < 60; i++) { try { await fetch(URL0); break } catch { await sleep(100) } }
const pace = o => fetch(URL0 + '/__pace', { method: 'POST', body: JSON.stringify(o) }), rows = [], fails = [], r1 = x => x == null ? null : +x.toFixed(1), today = new Date().toLocaleDateString('sv')
// 动完大约多久，等它的上限；录像一次最多存 450 张，满帧是 7.5 秒
const REST = 1500, LIMIT = 7100, GAP = +(process.env.GAP ?? 0), L = await lab({ size: [1200, 860] }), version = L.browser.version().catch(() => null)

// ---- 在页面里问的 ----
// 看得见的那一个：没藏、没淡掉、不在 inert 里、有一截在窗口里。同名的有几份都看得见，要叠在最上面的那份
const SEEN = (id, within) => { const all = (within ? [...document.querySelectorAll(`[data-testid="${within}"]`)] : [document]).flatMap(r => [...r.querySelectorAll(`[data-testid="${id}"]`)]).filter(n => { const r = n.getBoundingClientRect(); return r.width && r.height && (r.bottom > 48 || id === 'topbar') && r.y < innerHeight && n.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true }) && !n.closest('[inert]') }), over = n => { const r = n.getBoundingClientRect(), l = document.elementsFromPoint((r.x + r.right) / 2, (Math.max(r.y, 49) + Math.min(r.bottom, innerHeight)) / 2), i = l.findIndex(x => n.contains(x)); return i < 0 ? 99 : i }, n = all.sort((a, b) => over(a) - over(b) || 1)[0]; if (!n) return null; const r = n.getBoundingClientRect(); return { box: [r.x, r.y, r.right, r.bottom], text: n.textContent, value: n.value ?? null } }
// 跳的那一下，前后两帧隔了多久。平常一格 16.7；隔着六七格往回推，推不准，报出来的多半是整屏卡住，不是跳
const blank = (p, t) => { const l = p.filter(f => f.v), i = l.findIndex(f => f.T === t); return i > 0 ? l[i].T - l[i - 1].T : null }
const cut = b => [Math.max(0, b[0]), Math.max(b[1] < 48 && b[3] > 60 ? 48 : 0, b[1]), Math.min(1200, b[2]), Math.min(860, b[3])]
const URLS = { '/tracks/a': 'track-a-page', '/tracks/b': 'track-b-page', '/tracks/c': 'track-c-page', '/goods/lamp': 'goods-lamp-page', '/goods/chair': 'goods-chair-page', '/posts/1': 'post-page', '/people/lin': 'person-page', '/plain/1': 'plain-page', '/rtl/1': 'rtl-page' }, IDS = ['disc', 'cover-a', 'cover-b', 'cover-c', 'photo-lamp', 'photo-chair', 'headline', 'avatar', 'mark']
// 该在哪：每一页直接打开、东西都到齐、都停稳了，每一样在哪
const REF = {}; { await pace({ scale: 0 }); const p = await look(L.browser, URL0, {}); for (const u of ['/', ...Object.keys(URLS)]) { await p.goto(URL0 + u); await sleep(400); const read = async () => { const o = {}; for (const id of IDS) { const r = await p.evaluate(SEEN, id); if (r) o[id] = r.box } return o }; let was = '', same = 0; for (let i = 0; i < 60 && same < 3; i++) { await sleep(120); const now = JSON.stringify(REF[u] = await read()); same = now === was ? same + 1 : 0; was = now } } await p.close() }

// 点哪张卡片去哪一页
const TO = id => /^(track|goods)-/.test(id) ? id + '-page' : /^next-/.test(id) ? id.replace('next', 'track') + '-page' : ['post', 'person', 'plain', 'rtl'].includes(id) ? id + '-page' : null, KNOWN = { 在了: [], 同一种的去过: [], 没去过: [] }

class Kit {
  constructor(page, slow, flow = '') { Object.assign(this, { page, slow, flow, where: who, last: {}, hits: [], been: new Set() }) }
  see = (id, within) => this.page.evaluate(SEEN, id, within)
  ok(good, what) { if (!good) { fails.push(`${this.where}：${what}`); console.log('  ✗ ' + fails.at(-1)) } return !!good }
  wait = ms => sleep(ms * this.slow)
  // 等到什么都不动。只在录完以后问，不在路上问
  async rest() { await this.wait(REST / 3); let was = '', same = 0; for (let i = 0; i < 90 && same < 4; i++) { const now = await this.page.evaluate(() => [...document.querySelectorAll('[data-testid]')].filter(n => n.checkVisibility()).map(n => { const r = n.getBoundingClientRect(); return n.dataset.testid + r.x.toFixed(1) + ',' + r.y.toFixed(1) + ',' + r.width.toFixed(1) }).join()); same = now === was ? same + 1 : 0; was = now; await sleep(100) } await this.count() }
  // 点下去的时候，要去的那一页：已经在 DOM 里（备好了，或者还留着）、同一种的去过、都没有。只数走法 1 到 8 里点卡片的，头一次点的那十遍不数。等停稳了再问页面
  async count() { const l = await this.page.evaluate(() => window.__clicks?.splice(0) ?? []), hits = this.hits.splice(0); if (l.length !== hits.length || this.quiet) return; for (const [i, id] of hits.entries()) { const to = TO(id), kind = to?.split('-')[0]; if (!to) continue; KNOWN[l[i].includes(to) ? '在了' : this.been.has(kind) ? '同一种的去过' : '没去过'].push(`${this.flow}${this.slow > 1 ? ' 慢' : ''} ${id}`); this.been.add(kind) } }
  // 有的东西换颜色带着过渡，等它变完再录
  async ink(o) { await this.page.evaluate(o => { for (const n of document.querySelectorAll('[data-ink]')) n.removeAttribute('data-ink'); window.__ink(o) }, o); await this.wait(300) }
  // 点一样东西：先把鼠标移过去停一下，和人一样；赶时间的（路上点）直接点
  async tap(id, inner, quick) { const r = (inner && await this.see(inner, id)) ?? await this.see(id); if (!this.ok(r, '点不到 ' + id)) return false; const b = cut(r.box), x = (b[0] + b[2]) / 2, y = (b[1] + b[3]) / 2; if (!quick && !process.env.QUICK) { await this.page.mouse.move(x, y - 1); await sleep(140) } this.hits.push(id); this.hit = performance.now(); await this.page.mouse.click(x, y); return true }
  // 退：后退要等浏览器办完才算数，等网址真的换了、再过一帧，才往下走。不等的话，马上再点的那一下有时点在走之前的那一页上
  back() { this.hit = performance.now(); return this.page.evaluate(() => new Promise(r => { navigation.addEventListener('currententrychange', () => requestAnimationFrame(() => r()), { once: true }); setTimeout(r, 1500); performance.mark('go:退'); history.back() })) }
  async at(url, id) { const p = await this.page.evaluate(() => location.pathname); this.ok(p === url, `网址是 ${p}，该是 ${url}`); if (id) this.ok(await this.see(id), `停稳以后看不见 ${id}`); const t = await this.see('topbar'); this.ok(t && Math.abs(t.box[1]) < 1 && Math.abs(t.box[3] - 48) < 1, '顶栏不在最上面：' + t?.box) }
  // 把一样东西滚进窗口
  async show(id) { this.rolled = await this.page.evaluate(id => { const n = [...document.querySelectorAll(`[data-testid="${id}"]`)].findLast(n => n.checkVisibility() && !n.closest('[inert]')); if (!n) return false; const r = n.getBoundingClientRect(); if (r.bottom < innerHeight - 8 && r.top > 56) return false; n.scrollIntoView({ block: 'center' }); return true }, id); await sleep(400) }
  // 录一段，从停稳到停稳。watch：盯哪一样，在哪张卡片里，从第几下起、到第几下为止；loose：起头在窗口外面，路上看不见不算
  async leg(name, watch, acts) {
    this.where = `${who} ${this.flow}${this.slow > 1 ? ' 慢' : ''} ${name}`; const start = [], home = await this.page.evaluate(() => location.pathname); this.last[home] = {}; for (const w of watch) this.last[home][w.id] = (await this.see(w.id, w.within))?.box ?? null
    let n = 0; const grab = async () => { for (const w of watch) if ((w.from ?? 0) === n) start.push([w, (await this.see(w.id, w.within))?.box]); n++ }
    const { frames, marks, full } = await film(this.page, async () => { const t = performance.now(); for (const a of acts) { if (a[0] === '等') { await sleep(Math.max(0, this.hit + a[1] * this.slow - performance.now())); continue } await grab(); if (a[0] === '点') await this.tap(...a.slice(1)); else await this.back() } await sleep(Math.max(0, Math.min(REST * this.slow, LIMIT - (performance.now() - t)))) }, [...new Set(watch.map(w => w.hue))])
    this.ok(!full, '录像存满了，后半段没量到'); await this.rest(); const t = marks.filter(m => m[0] === '点' || m[0] === '退').map(m => m[1]), come = marks.filter(m => m[0] === '到').map(m => m[1]), url = await this.page.evaluate(() => location.pathname), end = await shot(this.page, [...new Set(watch.map(w => w.hue))]), out = []
    for (const [w, r] of start) {
      const from = t[w.from ?? 0], to = w.to == null ? Infinity : t[w.to], seg = frames.filter((f, i) => (f.t >= from || frames[i + 1]?.t >= from) && f.t < to); if (!seg.length || !r) { this.ok(w.loose, `${w.id} 一开始就看不见`); continue }
      const p = follow(seg, w.hue, r), first = p.findIndex(f => f.v); if (first < 0) { this.ok(w.loose, `${w.id} 整段都没见着`); continue } const veiled = p[0].v ? 0 : p.filter((f, i) => i < first && f.t >= from).length, gone = p.filter((f, i) => !f.v && f.t >= from && (p[0].v || i > first)).length, text = w.id === 'headline', all = jumps(p, this.slow > 1 ? 8 : 6, text), wide = v => (v[2] - v[0]) / (v[3] - v[1]), shapes = [r, REF[url]?.[w.id]].filter(Boolean).map(wide), js = text ? all : all.filter(o => !bared(o[4], o[5], shapes)), any = worst(js), near = js.filter(([, at]) => [...t.slice(1), ...come].some(e => at >= e - 20 && at < e + 400)), hot = worst(near)
      // 停稳后和该在的地方比：退回来的，回到走以前的地方；点开的，和直接打开那一页的一样
      const want = w.to != null ? null : (acts.at(-1)[0] === '退' ? this.last[url]?.[w.id] : null) ?? REF[url]?.[w.id], got = want && end[w.hue].reduce((a, b) => !a || far(b, cut(want)) < far(a, cut(want)) ? b : a, null)
      const row = { who, flow: this.flow, slow: this.slow, leg: name, thing: w.id, jump_px: r1(any[0]), jump_at_ms: any[0] ? r1(any[1] - from) : null, jump_gap_ms: any[0] ? r1(blank(p, any[1])) : null, jump_hot_px: r1(hot[0]), leap_px: r1(worst(js, 3)[3]), kink_px: r1(Math.max(0, ...near.map(o => o[2]))), gone_frames: w.loose ? null : gone, veiled_frames: veiled, end_px: want ? got ? r1(far(got.slice(0, 4), cut(want))) : 999 : null, first_ms: r1(begins(p, from)), stop_ms: r1(stops(p)), settle_ms: r1(settles(p, from)), come_ms: come.map(x => Math.round(x - from)).filter(x => x > 0), page_ms: r1(marks.find(m => m[0].startsWith('进 ') && m[0].slice(3) === URLS[url] && m[1] >= from)?.[1] - from || null), frames: p.length, date: today }
      if (row.end_px > 1 && process.env.SHOW) console.log('    该在', want.map(r1).join(), '，截图里', JSON.stringify(end[w.hue].map(b => b.map(x => Math.round(x)))))
      rows.push(row); out.push(row); if (process.env.SHOW) fs.writeFileSync(path.join(process.env.SHOW, `${who}-${this.flow}${this.slow > 1 ? '慢' : ''}-${name}-${w.id}.json`), JSON.stringify({ row, t: t.map(x => x - from), come: come.map(x => x - from), p: p.map(f => [+(f.t - from).toFixed(1), +(f.T - from).toFixed(1), f.v?.map(r1) ?? null, ...f.lo ? [f.lo.map(r1), f.hi.map(r1)] : []]) }))
      if (!this.quiet) console.log(`  ${row.jump_px > 2 || row.gone_frames || row.end_px > 1 ? '✗' : '✓'} ${this.flow}${this.slow > 1 ? ' 慢' : ''} ${name} ${w.id}：跳 ${row.jump_px}${row.jump_px > 2 ? `（第 ${row.jump_at_ms} 毫秒，那里画面停了 ${row.jump_gap_ms}；改主意和晚到那几刻 ${row.jump_hot_px}）` : ''}，不见 ${row.gone_frames ?? '不管'}${veiled ? `（起头被盖着 ${veiled} 帧，不算）` : ''}，停在 ${row.end_px ?? '—'}，看见动 ${row.first_ms}，停 ${row.stop_ms}，走完 ${row.settle_ms}，到了 ${row.come_ms}`)
    } return out
  }
}
// 图片不涂：地址里的图已经换成纯色，没装进来就是看不见
const disc = { hue: '红', id: 'disc' }, blue = (id, o) => ({ hue: '蓝', id, ...o }), green = (id, o) => ({ hue: '绿', id, ...o }), PHOTOS = { 'photos/lamp': '蓝', 'photos/chair': '绿' }
const TEXT = (id, s) => [...document.querySelectorAll(`[data-testid="${id}"]`)].some(n => n.checkVisibility() && n.textContent.includes(s)), ON = () => { const n = [...document.querySelectorAll('[data-testid=follow]')].filter(n => n.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !n.closest('[inert]')).at(-1); if (!n) return null; const s = n.matches('[role=switch],[aria-checked],[aria-pressed],input') ? n : n.querySelector('[role=switch],[aria-checked],[aria-pressed],input') ?? n, v = s.checked ?? s.getAttribute('aria-checked') ?? s.getAttribute('aria-pressed') ?? s.dataset.state; return [true, 'true', 'checked', 'on'].includes(v) }
// 1 到 8 条，一口气在同一页里走完，不刷新
const FLOWS = {
  1: async k => {
    await k.ink({ 'cover-a': '蓝', disc: '红' }); const [r] = await k.leg('点开', [blue('cover-a', { within: 'track-a' }), disc], [['点', 'track-a', 'cover-a']]); await k.at('/tracks/a', URLS['/tracks/a']); k.ok(await k.see('notice'), '通知没来'); await k.leg('返回', [blue('cover-a'), disc], [['退']]); await k.at('/', 'track-a'); if (!r) return
    // 停稳了才到的，没考到，照这一趟的时间重设，再来一趟，最多三趟
    for (let i = 0, half = r.settle_ms / 2; i < 3; i++) { await pace({ scale: k.slow, fixed: { notice: Math.round(half) } }); const out = await k.leg('通知正好在半路到', [blue('cover-a', { within: 'track-a' }), disc], [['点', 'track-a', 'cover-a']]), x = out.find(o => o.thing === 'cover-a'); if (!x || i === 2 || x.come_ms[0] < x.settle_ms) break; for (const o of out) o.leg = '通知到的时候已经停稳，不算'; half = x.settle_ms / 2; await k.back(); await k.rest() } await pace({ scale: k.slow }); await k.leg('返回，第二回', [blue('cover-a'), disc], [['退']]); await k.at('/', 'track-a')
  },
  2: async k => {
    await k.ink({ 'cover-a': '蓝', 'cover-b': '绿', disc: '红' }); await k.leg('点开 a', [blue('cover-a', { within: 'track-a' }), disc], [['点', 'track-a', 'cover-a']]); await k.show('next-b'); const rolled = k.rolled; await k.leg('在里面点 b', [green('cover-b', { within: 'next-b' }), disc], [['点', 'next-b', 'cover-b']]); await k.at('/tracks/b', URLS['/tracks/b'])
    await k.leg('返回 a', [green('cover-b'), disc], [['退']]); await k.at('/tracks/a', URLS['/tracks/a']); await k.leg('返回首页', [blue('cover-a', { loose: rolled }), disc], [['退']]); await k.at('/', 'track-a')
  },
  3: async k => { await k.ink({ 'cover-a': '蓝', disc: '红' }); await k.leg('点 a，返回，点椅子', [blue('cover-a', { within: 'track-a', to: 2 }), green('photo-chair', { within: 'goods-chair', from: 2 }), disc], [['点', 'track-a', 'cover-a'], ['等', 150], ['退'], ['等', 100], ['点', 'goods-chair', 'photo-chair', true]]); await k.at('/goods/chair', 'goods-chair-page'); await k.leg('返回', [green('photo-chair'), disc], [['退']]); await k.at('/', 'goods-chair') },
  4: async k => {
    await k.ink({ 'cover-b': '绿', 'cover-c': '蓝', disc: '红' }); await k.tap('track-a', 'cover-a'); await k.rest(); await k.at('/tracks/a', URLS['/tracks/a']); await k.show('next-c'); await k.leg('点 b，返回，马上点 c', [green('cover-b', { within: 'next-b', to: 2 }), blue('cover-c', { within: 'next-c', from: 2 }), disc], [['点', 'next-b', 'cover-b'], ['等', 150], ['退'], ...GAP ? [['等', GAP]] : [], ['点', 'next-c', 'cover-c', true]]); await k.at('/tracks/c', URLS['/tracks/c'])
    await k.back(); await k.rest(); await k.at('/tracks/a', URLS['/tracks/a']); await k.back(); await k.rest(); await k.at('/', 'track-a')
  },
  5: async k => { await k.ink({ disc: '红' }); await k.leg('点开', [blue('photo-lamp', { within: 'goods-lamp' }), disc], [['点', 'goods-lamp', 'photo-lamp']]); await k.at('/goods/lamp', 'goods-lamp-page'); k.ok(await k.page.evaluate(TEXT, 'goods-lamp-page', '亚麻'), '说明没来'); await k.leg('返回', [blue('photo-lamp'), disc], [['退']]); await k.at('/', 'goods-lamp') },
  6: async k => {
    await k.ink({ headline: '蓝' }); await k.show('post'); await k.leg('点开', [blue('headline', { within: 'post' })], [['点', 'post', 'headline']]); await k.at('/posts/1', 'post-page'); for (let i = 0; i < 40 && !await k.page.evaluate(TEXT, 'comments', '第 2000 条'); i++) await sleep(100); k.ok(await k.page.evaluate(TEXT, 'comments', '第 2000 条。最后一条在这里'), '找不到第 2000 条评论')
    await k.page.evaluate(() => { let p = document.querySelector('[data-testid=comments]'); while (p && !(p.scrollHeight > p.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(p).overflowY))) p = p.parentElement; (p ?? document.scrollingElement).scrollTo(0, 1e7) }); await sleep(500); await k.leg('滚到底，返回', [blue('headline', { loose: true })], [['退']]); await k.at('/', 'post')
  },
  7: async k => {
    await k.ink({ avatar: '蓝', disc: '红' }); await k.show('person'); k.where = `${who} 7`; if (!await k.page.evaluate(ON)) { await k.tap('follow'); await k.wait(400) } k.ok(await k.page.evaluate(ON), '在卡片上打开关注，没开'); await k.at('/', 'person')
    await k.leg('点开', [blue('avatar', { within: 'person' }), disc], [['点', 'person', 'avatar']]); await k.at('/people/lin', 'person-page'); k.ok(await k.page.evaluate(ON), '打开的页里，关注没开着'); await k.tap('tab-saved'); await k.wait(100); await k.tap('tab-feed', null, true); await k.rest(); k.ok(await k.page.evaluate(TEXT, 'person-page', '把去年的录音整理完了'), '切回来以后，动态没在')
    await k.leg('返回', [blue('avatar'), disc], [['退']]); await k.at('/', 'person'); await k.leg('再点开', [blue('avatar', { within: 'person' }), disc], [['点', 'person', 'avatar']]); k.ok(await k.page.evaluate(ON), '再点开，关注没开着'); await k.back(); await k.rest(); await k.at('/', 'person')
  },
  8: async k => { await k.ink({ mark: '蓝' }); await k.show('plain'); await k.tap('plain'); await k.rest(); await k.at('/plain/1', 'plain-page'); k.ok(!await k.see('disc'), '这一页不该有圆盘'); await k.back(); await k.rest(); await k.at('/', 'plain'); await k.show('rtl'); await k.leg('点开阿拉伯文', [blue('mark', { within: 'rtl' })], [['点', 'rtl', 'mark']]); await k.at('/rtl/1', 'rtl-page'); await k.leg('返回', [blue('mark')], [['退']]); await k.at('/', 'rtl') },
}
// 放慢勾着没有。应用自己记着这一勾，新开的页也带着，不取消的话，后面量的全是放慢的
const TICKED = () => { const n = document.querySelector('[data-testid=slow]'), i = n?.matches('input,[role=checkbox]') ? n : n?.querySelector('input,[role=checkbox]') ?? n?.closest('label')?.querySelector('input,[role=checkbox]'); return i?.checked ?? i?.getAttribute('aria-checked') === 'true' }
let looked = false
const start = async (slow = 1) => { const page = await look(L.browser, URL0, {}, PHOTOS); await sleep(700); if (await page.evaluate(TICKED)) throw new Error('放慢还勾着，量不了平常的'); if (!looked) { looked = true; for (const [h, l] of Object.entries(await shot(page))) for (const b of l) if (h !== '蓝' && h !== '绿') console.log(`  留神：什么都没涂，页面里已经有一块${h}的，在 ${b.slice(0, 4).map(x => x.toFixed(0))}`) } return new Kit(page, slow) }, over = k => { for (const b of new Set(k.page.bad)) { fails.push(`${k.where} 控制台：${b}`); console.log('  ✗ ' + fails.at(-1)) } return k.page.close() }
const pick = Object.keys(FLOWS).filter(n => !only || only.split(',').includes(n)), has = s => parts.split(',').includes(s), sum = []
try {
  for (const slow of [1, 5]) if (has(slow > 1 ? '放慢' : '平常')) {
    await pace({ scale: slow }); const k = await start(); if (slow > 1) { await k.tap('slow'); await sleep(200); k.slow = slow } for (let i = 0; i < 3; i++) { await k.tap('disc', null, true); await sleep(80) } await k.rest()
    for (const n of pick) { k.flow = n; try { await FLOWS[n](k) } catch (e) { k.ok(false, '走不下去：' + String(e.message).slice(0, 160)); await k.page.goto(URL0); await sleep(900) } } k.where = `${who} 9${slow > 1 ? ' 慢' : ''}`; const d = await k.see('disc'); k.ok(d?.text.trim() === '3', `圆盘上是 ${d?.text}，该是 3`)
    if (slow > 1) { k.where = `${who} 12`; await k.page.reload(); await sleep(900); k.ok(await k.page.evaluate(TICKED), '刷新以后，放慢没勾着'); await k.tap('slow'); await sleep(300) } await over(k)
  }
  // 出发和不停：每一遍都是新开的页、头一次点。先照单子的快慢，再全都马上到
  if (has('十遍')) for (const [flow, id, inner] of [['1', 'track-a', 'cover-a'], ['5', 'goods-lamp', 'photo-lamp'], ['6', 'post', 'headline']]) if (pick.includes(flow)) for (const scale of [1, 0]) {
    await pace({ scale }); const l = [], name = scale ? '头一次点' : '头一次点，全都马上到'; for (let i = 0; i < +(process.env.REPS ?? 10); i++) { const k = await start(); k.flow = flow; k.quiet = true; await k.ink(inner.startsWith('photo') ? {} : { [inner]: '蓝' }); await k.show(id); l.push(...await k.leg(name, [blue(inner, { within: id })], [['点', id, inner]])); await over(k) } rows.splice(-l.length)
    const v = key => l.map(o => o[key]).filter(x => x != null), two = key => [r1(median(v(key))), r1(Math.max(...v(key)))]; if (!l.length) continue; const row = { who, flow, slow: 1, leg: name, thing: inner, reps: l.length, date: today }; for (const key of ['first_ms', 'stop_ms', 'jump_px', 'jump_hot_px', 'settle_ms', 'page_ms']) if (v(key).length) [row[key], row[key + '_worst']] = two(key); row.gone_frames_worst = Math.max(...v('gone_frames')); rows.push(row); sum.push(`走法 ${flow} ${name}：看见动 ${row.first_ms}（${row.first_ms_worst}），最长停 ${row.stop_ms}（${row.stop_ms_worst}），跳 ${row.jump_px}（${row.jump_px_worst}），最多不见 ${row.gone_frames_worst} 帧，新页进来 ${row.page_ms ?? '早在了'}，${l.length} 遍`); console.log('  ' + sum.at(-1))
  }
  // 只记不判：处理器放慢 4 倍，点下去、第一格动、新页进到 DOM
  if (has('慢机器')) for (const [flow, id, inner] of [['1', 'track-a', 'cover-a'], ['6', 'post', 'headline']]) if (pick.includes(flow)) { await pace({ scale: 1 }); const k = await start(); k.flow = flow; await k.ink({ [inner]: '蓝' }); await k.show(id); const c = await k.page.createCDPSession(); await c.send('Emulation.setCPUThrottlingRate', { rate: 4 }); await k.leg('处理器放慢 4 倍', [blue(inner, { within: id })], [['点', id, inner]]); await over(k) }
  if (has('别的')) {
    await pace({ scale: 1 }); const k = await start(), { page } = k, wide = () => page.evaluate(() => document.scrollingElement.scrollWidth > innerWidth + 1 || [...document.querySelectorAll('*')].some(n => n.scrollWidth > n.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(n).overflowX) && n.checkVisibility()))
    k.where = `${who} 10`; await k.tap('track-a', 'cover-a'); await k.rest(); await k.show('feel'); await k.tap('feel'); await page.keyboard.type('走到一半'); await k.back(); await k.rest(); await k.tap('goods-lamp', 'photo-lamp'); await k.rest(); await k.back(); await k.rest(); await k.tap('track-a', 'cover-a'); await k.rest(); const f = await k.see('feel'); k.ok(f?.value === '走到一半', `听后感里是“${f?.value}”`)
    k.where = `${who} 11`; const size = w => page.setViewport({ width: w, height: 860, deviceScaleFactor: 2 }); await size(800); await sleep(700); await k.back(); await k.rest(); const got = await k.see('track-a'); await page.reload(); await sleep(900); const want = await k.see('track-a'); k.ok(got && want && far(got.box, want.box) <= 1, `缩窗口再返回，卡片在 ${got?.box}，刷新以后在 ${want?.box}`)
    for (const w of [1200, 900, 700]) { await size(w); await sleep(300); k.ok(!await wide(), `${w} 宽，首页有横向滚动条`) } for (const [url, id] of Object.entries(URLS)) { await page.goto(URL0 + url); await sleep(1300); await k.at(url, id); k.ok(!await wide(), `700 宽，${url} 有横向滚动条`) }
    await size(1200); await page.goto(URL0 + '/tracks/b'); await sleep(1200); await k.at('/tracks/b', URLS['/tracks/b']); await page.goto(URL0); await sleep(600); await k.at('/', 'track-b'); await page.goto(URL0 + '/no/such'); await sleep(600); k.ok(await k.see('missing'), '不存在的网址，没有“没有这一页”')
    // 走法里没有、单子上写了的：喜欢只管它自己，两处一样
    k.where = `${who} 单子`; await page.goto(URL0); await sleep(700); const liked = () => page.evaluate(() => { const n = [...document.querySelectorAll('[data-testid="like-a"]')].filter(n => n.checkVisibility() && !n.closest('[inert]')).at(-1); return n && [n.ariaPressed, n.ariaChecked, n.dataset.state, n.ariaLabel, getComputedStyle(n).color, n.querySelector('svg') && getComputedStyle(n.querySelector('svg')).fill].join() }), a = await liked(); await k.tap('like-a'); await sleep(500); await k.at('/', 'track-a'); const b = await liked(); k.ok(a !== b, '点了喜欢，看不出变化'); await k.tap('track-a', 'cover-a'); await k.rest(); const c = await liked(); k.ok(c && c.split(',')[0] === b.split(',')[0], `卡片上点过喜欢，打开以后是 ${c}`); await over(k)
  }
  // 随机走：停稳以后，网址、眼前的页、圆盘的数对得上
  if (has('随机')) for (let seed = 1; seed <= 20; seed++) {
    let s = seed * 2654435761 >>> 0; const rnd = () => { s = s + 0x6d2b79f5 >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return (t ^ t >>> 14) >>> 0 }, one = l => l[rnd() % l.length], k = await start(), { page } = k, log = []; let n = 0; await pace({ scale: one([0, 1, 1, 3]) }); const size = one([1200, 1200, 900, 760]); await page.setViewport({ width: size, height: 860, deviceScaleFactor: 2 })
    for (let i = 0; i < 12; i++) {
      const act = one(['点', '点', '点', '点', '退', '退', '进', '滚', '圆盘', '窗']); log.push(act); try {
        if (act === '点') { const l = await page.evaluate(() => [...document.querySelectorAll('[data-testid^=track-],[data-testid^=next-],[data-testid^=goods-],[data-testid=post],[data-testid=person],[data-testid=plain],[data-testid=rtl]')].filter(n => !/-page$/.test(n.dataset.testid) && !n.closest('[inert]') && n.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map(n => { const r = n.getBoundingClientRect(); return [r.x + r.width * .4, r.y + r.height / 2, n.dataset.testid] }).filter(([x, y]) => x > 0 && x < innerWidth && y > 60 && y < innerHeight - 180)); if (l.length) { const [x, y, id] = one(l); log.push(id); await page.mouse.click(x, y) } }
        else if (act === '退') await page.evaluate(() => { if (navigation.currentEntry.index > 1) history.back() }); else if (act === '进') await page.evaluate(() => { if (navigation.canGoForward) history.forward() }); else if (act === '滚') { await page.mouse.move(600, 400); await page.mouse.wheel({ deltaY: one([-600, 300, 900]) }) } else if (act === '窗') await page.setViewport({ width: one([1200, 900, 760]), height: 860, deviceScaleFactor: 2 })
        else { const d = await k.see('disc'); if (d) { const was = +d.text, b = d.box; await page.mouse.click((b[0] + b[2]) / 2, (b[1] + b[3]) / 2); await sleep(60); const now = await k.see('disc'); if (now && +now.text === was + 1) n = was + 1 } }
      } catch (e) { log.push('!' + e.message.slice(0, 60)) } await sleep(one([0, 30, 90, 200, 420]))
    }
    k.where = `${who} 13 种子 ${seed}`; await sleep(600); await k.rest(); await sleep(1200); await k.rest(); const o = await page.evaluate(() => { const on = n => !n.closest('[inert]') && n.checkVisibility({ opacityProperty: true, visibilityProperty: true }); return { url: location.pathname, pages: [...new Set([...document.querySelectorAll('[data-testid$="-page"]')].filter(on).map(n => n.dataset.testid))], home: [...document.querySelectorAll('[data-testid="track-a"]')].some(on) } }), want = URLS[o.url] ?? ({ '/tracks/d': 'track-d-page' })[o.url], d = await k.see('disc')
    k.ok(want ? o.pages.join() === want : !o.pages.length && o.home, `网址 ${o.url}，眼前是 ${o.pages.join() || (o.home ? '首页' : '空的')}（${log.join(' ')}）`); if (d) k.ok(+d.text === n, `圆盘 ${d.text}，该是 ${n}（${log.join(' ')}）`); await over(k); process.stdout.write(seed % 10 ? '.' : `随机走完 ${seed} 个\n`)
  }
} finally { await L.close(); server.kill() }
// 12：放慢以后用的时间是平常的几倍，只比头尾都录全的。走到一半有东西到的不比，走多久要看它几时到
const saved = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT)) : [], key = r => [r.who, r.flow, r.slow, r.leg, r.thing].join(), had = new Set(rows.map(key)), all = [...saved.filter(r => !had.has(key(r))), ...rows]
if (has('放慢')) { const calm = r => !r.come_ms.some(t => t < r.settle_ms), l = rows.filter(r => r.slow > 1 && r.flow === '1' && calm(r)).flatMap(r => { const o = all.find(x => key(x) === key({ ...r, slow: 1 })); return o?.settle_ms > 200 && calm(o) ? [[`${r.leg} ${r.thing}`, (r.settle_ms - r.first_ms) / (o.settle_ms - o.first_ms)]] : [] }); for (const [n, x] of l) if (x < 4.5 || x > 5.5) fails.push(`${who} 12：${n} 放慢以后是平常的 ${x.toFixed(2)} 倍`); if (l.length) sum.push('放慢是平常的几倍：' + l.map(([n, x]) => `${n} ${x.toFixed(2)}`).join('，')) }
if (!process.env.DRY) {
  fs.writeFileSync(OUT, '[\n' + all.map(r => JSON.stringify(r)).join(',\n') + '\n]\n')
  // 逐条的毛病和小结另存一份：哪一份、判了哪几段、装的是哪一版引擎（没装就是空的）
  const BAD = OUT.replace('判卷', '毛病'), book = fs.existsSync(BAD) ? JSON.parse(fs.readFileSync(BAD)) : {}, src = path.join(dir, 'node_modules/kineko/src'), files = fs.existsSync(src) ? fs.readdirSync(src, { recursive: true }).filter(f => /\.(js|ts)$/.test(f)).sort() : []
  const engine = files.length ? files.reduce((h, f) => h.update(fs.readFileSync(path.join(src, f))), createHash('sha256')).digest('hex').slice(0, 16) : null
  book[who] = { ...book[who], [parts + (only ? ` 只走 ${only}` : '')]: { date: today, engine, chrome: await version, fails, sum, known: Object.fromEntries(Object.entries(KNOWN).map(([k, l]) => [k, l.length])) } }; fs.writeFileSync(BAD, JSON.stringify(book, null, 1) + '\n')
}
console.log(`\n${who}：${rows.length} 行，跳过 2 像素的 ${rows.filter(r => r.jump_px > 2).length} 行（正在改主意或者有东西到的那一刻跳的 ${rows.filter(r => r.jump_hot_px > 2).length} 行），不见过的 ${rows.filter(r => r.gone_frames || r.gone_frames_worst).length} 行，停稳后偏的 ${rows.filter(r => r.end_px > 1).length} 行；别的毛病 ${fails.length} 处`); console.log('  点卡片的时候，要去的那一页：' + Object.entries(KNOWN).map(([k, l]) => `${k} ${l.length}`).join('，') + (KNOWN.没去过.length ? `（没去过的：${KNOWN.没去过.join('，')}）` : '')); for (const s of sum) console.log('  ' + s); for (const f of fails) console.log('  · ' + f); process.exit(0)
