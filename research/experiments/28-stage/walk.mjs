// 28 的随机检查：乱点、乱退、乱滚、卡住主线程、让内容晚到，逐帧盯着。由 ../28-stage.mjs 的“乱走”调用。
// check.mjs 只查想得到的场面，这里找想不到的。种子一样，做的事就一样；赶在第几毫秒做的每次会差一点，所以有毛病的种子要多跑几遍
//
// 盯四样：
//   一、引擎每动一次手（瞄、看、换动画、撤动画），前后各量一次，同一帧之内画面不许动。只容两样：新起的一截头一帧就走一格（差值的 2.4%），应的那一声
//   二、页面滚了，位子在页里的东西跟着挪同样多。页里长高了、浏览器自己补的滚动不算：坐着的跟着位子走，飞着的不许动
//   三、圆盘从头到尾看得见，不变淡
//   四、每一轮停下来：真的停了，坐准了，借来的有着落，占位和壳都收拾干净
import { lab, sleep } from '../../../benchmarks/src/lab.mjs'

const play = async (seed, rounds) => {
  let a = seed; const rnd = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }, pick = l => l[Math.floor(rnd() * l.length)]
  const s = window.lab.stage, T = s.things.get('disc'), odd = [], acts = [], wait = ms => new Promise(r => setTimeout(r, ms)), base = navigation.currentEntry.index; let on = true, frames = 0, ops = 0, rolls = 0
  const solid = n => { let o = 1; for (; n && n !== document.documentElement; n = n.parentElement) { const c = getComputedStyle(n); o *= +c.opacity; if (c.visibility === 'hidden' || c.display === 'none') return 0 } return o }
  const say = (what, x) => { if (odd.length < 12) odd.push({ what, x, at: s.at.key, acts: acts.slice(-5).map(([t, x]) => [Math.round(performance.now() - t), x]) }) }

  // ---- 动手前后 ----
  // x、y、w 画面上的；ex、ey、ew 要去的；v、vw 照眼下的打算，往后 0.12 秒里最快多快；page 坐在页里的，页滚到哪了；owed：约好的一截还没放上去；wait：浏览器还没说几时开始的，说了以后主线程读到的会往前跳一点，画面没有
  const where = X => {
    const n = X.box.querySelector('.disc,.card') ?? X.box, r = n.getBoundingClientRect(), p = X.tray.parentNode, o = p.getBoundingClientRect(), c = k => X.el.cell(k), now = document.timeline.currentTime, most = f => Math.max(...[0, 16, 33, 50, 80, 120].map(d => f(now + d)))
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, ex: o.x + p.clientLeft + c('x').top.to, ey: o.y + p.clientTop + c('y').top.to, ew: c('scale').top.to * X.W, size: [X.W, X.H, X.box.offsetWidth, X.box.offsetHeight].join(), v: most(t => Math.hypot(c('x').vel(t), c('y').vel(t))), vw: most(t => Math.abs(c('scale').vel(t))) * X.W, page: p !== s.air && s.at.body?.contains(p) ? s.at.body.scrollTop : null, ride: ride(X), owed: [...s.R.slots.values()].some(l => l.element === X.el && (l.owe || l.steps.some(p => !p.anim))), wait: [...X.tray.getAnimations(), ...X.box.getAnimations()].filter(a => a.startTime === null) }
  }
  // 坐着的，位子外面几层正滑着多快（流动）
  const ride = X => { const p = X.tray.parentNode, now = s.E.now(); return p.closest('[data-k-air]') ? 0 : s.flow.over(p).reduce((v, [, el]) => v + Math.max(...[0, 16, 33, 50].map(d => Math.hypot(...['x', 'y'].map(k => el.cells.has(k) ? el.cell(k).vel(now + d) : 0)))), 0) }
  let book = new Map(), stamp = -1, due = false, skip = 0
  const note = () => { stamp = document.timeline.currentTime; book = new Map([...s.things.values()].filter(X => X.on && X.box.isConnected && X.W).map(X => [X, { ...where(X), o: solid(X.box) }])) }
  const compare = why => {
    due = false; if (skip || stamp !== document.timeline.currentTime) return; ops++
    for (const [X, a] of book) {
      if (s.things.get(X.id) !== X || !X.on || a.o < .3) continue; a.kick ||= X.kick; const b = where(X); if (a.size !== b.size || a.owed || a.wait.some(x => x.startTime !== null)) continue
      const ago = performance.now() - stamp, gap = Math.max(0, ago - 34) + (a.wait.length ? Math.min(34, ago) : 0), sp = k => Math.abs(X.el.cell(k).base.vel(performance.now())) // 主线程忙过了头：换上去的那条从 34 毫秒前写起，量的那一刻更早，差的是这段时间里走的。一条还没被画过就被换掉的，主线程读到的是没上过屏的位置，也差这段
      const along = a.page !== null && b.page !== null ? b.page - a.page : 0, far = Math.hypot(a.x - b.x, a.y - b.y - along), wide = Math.abs(a.w - b.w); a.went = Math.max(a.went ?? 0, Math.hypot(a.ex - b.ex, a.ey - b.ey - along)); a.wider = Math.max(a.wider ?? 0, Math.abs(a.ew - b.ew)) // 同一帧里先后动了几次手：前面几次该走的那一格也算上
      const room = 1.5 + gap * 1.1 * (Math.max(a.v, Math.hypot(sp('x'), sp('y'))) + Math.max(a.ride, b.ride)) + (a.ride || b.ride ? 17 * Math.max(a.ride, b.ride) : 0) + .026 * a.went, roomw = 1.5 + gap * 1.1 * Math.max(a.vw, sp('scale') * X.W) + .026 * a.wider + (a.kick ? .05 * a.w : 0)
      if (far > room || wide > roomw) say('动手那一下跳了：' + why, [X.id, X.goal.kind, !!X.tray.closest('[data-k-air]') ? '空中' : '坐着', ...[far, room, wide, roomw].map(x => +x.toFixed(1))])
    }
  }
  const after = why => { if (!due) { due = true; queueMicrotask(() => compare(why)) } }, A = Element.prototype.animate, C = Animation.prototype.cancel
  Element.prototype.animate = function (...a) { after('换动画'); return A.apply(this, a) }; Animation.prototype.cancel = function () { after('撤动画'); return C.call(this) }; for (const k of ['aim', 'look', 'vacate', 'go']) { const f = s[k]; s[k] = function (...a) { after(k); return f.apply(this, a) } }

  // ---- 滚 ----
  let roll = null; const rolled = () => {
    const r = roll; roll = null; for (const [X, a] of r.book) {
      if (s.things.get(X.id) !== X || !X.on || !X.goal.node?.isConnected || X.goal.node !== a.node) continue; const b = where(X); if (a.size !== b.size) continue; rolls++; const tall = s.at.body.scrollHeight !== r.tall, along = a.page !== null && b.page !== null ? b.page - a.page : r.dy; if (tall && a.page === null) continue // 同时长高了：引擎分不清是谁滚的，不跟，慢慢追
      const dt = performance.now() - r.t, sp = k => Math.abs(X.el.cell(k).vel(performance.now())), far = Math.hypot(b.x - a.x, b.y - a.y + along), room = 6 + 2 * dt * Math.max(a.v, Math.hypot(sp('x'), sp('y'))) + .12 * Math.hypot(a.x - a.gx, a.y - a.gy); if (far > room) say('滚的时候跳了', [X.id, X.goal.kind, far, room, r.dy].map(x => typeof x === 'number' ? +x.toFixed(1) : x))
    }
  }
  const frame = () => { frames++; if (roll) rolled(); const o = solid(T.box); if (o < .97) say('圆盘变淡', +o.toFixed(3)); if (skip) skip--; note(); if (on) requestAnimationFrame(frame) }; requestAnimationFrame(frame)

  // ---- 能做的事 ----
  const go = u => { const r = navigation.navigate(u); r.committed.catch(() => {}); r.finished.catch(() => {}) }, URLS = ['/', '/songs', '/settings', '/online', '/about', '/songs/6', '/songs/7', '/slow', '/again', '/six']
  const act = {
    去: () => { const u = pick(URLS); go(u); return u },
    点卡片: () => { const l = [...(s.at.body?.querySelectorAll('.card') ?? [])].filter(n => { const r = n.getBoundingClientRect(); return r.width && r.y > 0 && r.y < innerHeight }); if (!l.length) { if (rnd() < .6) go('/songs'); return '没有，去选歌' } const n = pick(l); n.querySelector('b').click(); return n.dataset.song },
    退: () => { if (navigation.currentEntry.index > base) history.back(); else return '到头了' },
    进: () => { if (navigation.canGoForward) history.forward(); else return '到头了' },
    菜单: () => { const v = rnd() < .5; window.lab.menu?.(v); return v },
    滚: () => {
      const b = s.at.body; if (!b) return '没有页'; skip = 2; const was = b.scrollTop, book = new Map([...s.things.values()].filter(X => X.on && X.box.isConnected && X.W && b.contains(X.goal.node)).map(X => { const g = X.goal.node.getBoundingClientRect(); return [X, { ...where(X), node: X.goal.node, gx: g.x + g.width / 2, gy: g.y + g.height / 2 }] }))
      b.scrollTop += Math.round((rnd() - .4) * 600); if (b.scrollTop !== was) roll = { book, t: document.timeline.currentTime, dy: b.scrollTop - was, tall: b.scrollHeight, ...roll && { book: roll.book, t: roll.t, tall: roll.tall, dy: roll.dy + b.scrollTop - was } }; return b.scrollTop
    },
    卡住: () => { const ms = 20 + rnd() * 160, t = performance.now(); while (performance.now() - t < ms); return Math.round(ms) },
    来了: () => { window.lab.come?.() },
    又挂起: () => { if (s.at.key !== '/again') { go('/again'); return '不在，先去' } window.lab.again?.(Math.round(rnd() * 500)) },
    变高: () => { const id = 1 + Math.floor(rnd() * 12); window.lab.tall?.(id); return id },
    备: () => { const u = pick(URLS); s.prepare(u); return u },
  }, names = ['去', '去', '去', '去', '点卡片', '点卡片', '点卡片', '退', '退', '进', '菜单', '滚', '滚', '卡住', '来了', '来了', '又挂起', '变高', '备']

  for (let r = 0; r < rounds; r++) {
    for (let i = 0, n = 4 + Math.floor(rnd() * 10); i < n; i++) { const k = pick(names), e = [performance.now(), k]; acts.push(e); const x = act[k](); if (x !== undefined) e[1] += ' ' + x; await wait(rnd() < .3 ? rnd() * 30 : rnd() * 380) }
    window.lab.come?.(); const t0 = performance.now(); await wait(60); while ((s.beat || s.R.raf) && performance.now() - t0 < 6000) { window.lab.come?.(); await wait(40) } /* 最后一下刚去 /slow 的，那一页可能还没搭出来，只叫一次就叫早了 */ if (s.beat || s.R.raf) say('停不下来', [!!s.beat, !!s.R.raf]); await wait(50)
    const n = T.goal.node, c = document.querySelector('#disc').getBoundingClientRect(), b = n?.getBoundingClientRect(); if (!n) say('没有位子', T.goal.kind); else { const k = Math.min(b.width / T.W, b.height / T.H), off = [c.x + c.width / 2 - b.x - b.width / 2, c.y + c.height / 2 - b.y - b.height / 2, c.width - T.W * k].map(x => +x.toFixed(2)); if (off.some(x => Math.abs(x) > 1)) say('没坐准', off) }
    if (s.air.childNodes.length) say('空中还有东西', s.air.childNodes.length); for (const X of s.things.values()) if (X !== T && !(X.goal.node && X.tray.parentNode === X.goal.node)) say('借来的没着落', [X.id, X.goal.kind]); for (const n of document.querySelectorAll('[data-k-shell][style]:not([style=""])')) if (!s.things.has(n.dataset.kShell)) say('壳没收拾', n.dataset.kShell)
    const held = document.querySelectorAll('[data-k-held]').length; if (held !== s.things.size) say('占着的位子数不对', [held, s.things.size]); if (!s.at.sheet || s.at.sheet.hasAttribute('data-k-off')) say('眼前的页藏着', s.at.key)
  }
  on = false; return { odd, frames, ops, rolls, acts: acts.length }
}

// 一个种子一个浏览器：同一个浏览器里只有前面那个标签页有帧
export async function walk(srv, seeds, { rounds = 5, extra = '', at = +process.env.JOBS || 6 } = {}) {
  srv.net = 300; const queue = [...seeds], t0 = Date.now(); let bad = 0, sum = { frames: 0, ops: 0, rolls: 0, acts: 0 }
  await Promise.all(Array.from({ length: Math.min(at, queue.length) }, async () => { for (let seed; (seed = queue.shift()) !== undefined;) {
    const L = await lab({ alone: false }), errs = []; try {
      const p = await L.browser.newPage(); p.on('pageerror', e => errs.push(String(e.stack ?? e).slice(0, 400))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)) }); await p.goto(srv.url + '/?busy&n=60&p=60&disk=120' + extra); await p.waitForFunction('window.lab?.stage?.begun'); await sleep(300); await p.waitForFunction('!lab.stage.beat && !lab.stage.R.raf') // 直接打开的那一页自己要浮上来，等它停稳再开始
      const r = await p.evaluate(play, seed, rounds).catch(e => ({ odd: [{ what: '页面没了', x: String(e).slice(0, 300) }] })); for (const k in sum) sum[k] += r[k] ?? 0; if (!r.odd.length && !errs.length) continue; bad++; console.log('✗ 种子', seed, errs.slice(0, 2).join('；')); for (const o of r.odd.slice(0, 5)) console.log('   ', JSON.stringify(o).slice(0, 700))
    } finally { await L.close() }
  } })); console.log(`${bad ? '✗' : '✓'} ${seeds.length} 个种子，有毛病的 ${bad}。做了 ${sum.acts} 下，看了 ${sum.frames} 帧，动手前后比了 ${sum.ops} 次，滚的时候比了 ${sum.rolls} 次，用 ${((Date.now() - t0) / 1000).toFixed(0)} 秒`); return bad
}
