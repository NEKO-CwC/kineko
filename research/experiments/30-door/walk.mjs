// 30 的随机检查：乱点、乱退、乱滚、卡住主线程、改列表，盯着看。由 ../30-door.mjs 的“乱走”调用
// check.mjs 只查想得到的场面，这里找想不到的。种子一样，做的事就一样；赶在第几毫秒做的每次会差一点，有毛病的种子多跑几遍
//
// 盯五样：
//   一、引擎每动一次手（换页、瞄、坐下），前后各量一次页面：挪了多少，得和照动画算出来的一样
//       平常该是不动。算得出来的有两种：另起的几截，头一帧就画出走了一格的样子；主线程的“此刻”一个任务只认一次，
//       任务中途被晾了，动手以后读到的是新放上去那条动画的头一格，比动手以前那一读晚一截
//       脸端起来、放下、换成替身，都算同一样东西，前后照比
//   二、引擎每换一次动画，换的那一刻，旧的画在哪，新的也得画在哪。画面在合成线程上走，跳没跳看的是这一条
//   三、每一帧，账上说在哪，正放着的动画就得画在哪；往后一秒也一样
//       这两条不读页面，直接拿动画和账算，主线程忙不忙都准
//   四、端起来的那一刻，原来在走的，得照原来的快慢接着走。位置对、速度断了，前三样都看不出来，眼睛看着是一顿
//   五、每一帧，眼前这一页看得见的卡片都不空着。每一轮停下来：真的停了，活的那份各归各位，窗、替身、底板、动画都收拾干净，
//       看得见的卡片都点得到；从头到尾，首页那四张卡片里是原来的那几个节点，打过的字还在
// 卡片是点下去就分块，还是过一帧才分，平常看机器快慢。两种都要走到，所以三分之一的种子写死前一种，三分之一写死后一种
// 晾着的时候最会出毛病，所以动手以前有四成的机会先故意堵 20 到 120 毫秒
import { lab, sleep } from '../../../benchmarks/src/lab.mjs'

const play = async (seed, rounds) => {
  let a = seed; const rnd = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }, pick = l => l[Math.floor(rnd() * l.length)]
  const s = lab.stage, D = s.doors, odd = [], acts = [], wait = ms => new Promise(r => setTimeout(r, ms)); D.eager = [undefined, true, false][seed % 3]; for (let i = 0; i < 6; i++) history.pushState(null, '', location.href) // 垫几格：连着退两下，头一下还没走完，数不准还剩几格，退过头就退出应用了
  const base = navigation.currentEntry.index; let ops = 0, cmp = 0, all = 4
  const say = (what, x) => { if (odd.length < 12) odd.push({ what, x, at: s.at.key, pages: [...s.pages.values()].filter(P => P.box && P.phase !== 'asleep' && P.phase !== 'ready').map(P => { const y = P.el.cells.has('y') ? P.el.cell('y') : null, G = D.faces.get(P); return [P.key, P.phase, y ? +y.y(s.E.now()).toFixed(1) : 0, y ? y.top.to : 0, G?.flying ? G.goal : G ? '坐' : ''] }), acts: acts.slice(-6).map(([t, x]) => [Math.round(performance.now() - t), x]) }) }
  const own = new Map(); for (const n of document.querySelectorAll('.home [data-k-door]')) { const l = n.querySelector('.song'), i = l.querySelector('input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, '字' + n.dataset.kDoor); i.dispatchEvent(new Event('input', { bubbles: true })); own.set(n.dataset.kDoor, l) } await wait(50)

  // ---- 画面：正放着的动画 ----
  // 一格在 q 这一刻画在哪：放着的那条，加上另起的几截。几时开始照浏览器说的；还没说的，主线程读到的停在头一格。真的画面从画出来的那一帧算起；一帧都没画过的，从 guess 那一刻算起，和引擎估的一样
  const pic = l => { const { anim, film, was } = l, steps = l.steps.filter(p => p.anim).map(p => [p, p.anim.startTime === null ? null : s.E.tell(p.anim.startTime) - p.lead]); return { steps, from: anim ? l.began : null, still: !anim && !steps.length, new: l.text === null && !anim, at: (n, q, but, guess) => steps.reduce((x, [p, t0]) => but?.has(p) ? x : x + p.at(n, p.t0 + (t0 !== null ? q - t0 : guess === undefined ? p.lead : p.seen ? q - p.seen + p.lead : q - guess)), (anim ? film?.(n, q) : was?.[n]) ?? NaN) } }
  // 引擎自己一帧帧写的：画面停在上次写的数上；往后照账
  const hand = l => { const c = n => l.cells.find(c => c.name === n); return { steps: [], from: Math.max(...l.cells.map(c => c.base.t0 ?? -Infinity)), at: (n, q, but, guess) => guess === undefined ? l.was?.[n] ?? NaN : c(n).y(s.R.time(c(n), q)) } }
  const ours = l => l.css && l.group.path === 'comp', size = { translate: 1, scale: 300, opacity: 50 }, off = (l, d) => Math.abs(d) * (size[l.css] ?? 1) // 大小差千分之三、透明度差百分之二，算差一个像素
  let books = 0, swaps = 0; const bad = new Set(), once = (what, l, c, d, ...x) => { const k = what + c.label; if (!bad.has(k)) { bad.add(k); say(what, [c.label, +d.toFixed(1), ...x]) } }
  // 换动画的那一刻：前后两张画面在同一刻比。页藏着的时候自己摆起点的、从静止起步的、跟着页滚当场挪的不算
  let rolling = false; { const f = s.slide; s.slide = function (...x) { rolling = true; return f.apply(this, x) } }
  { const f = s.R.changed; s.R.changed = function (cells, t) { if (rolling) { rolling = false; return f.call(this, cells, t) }
    const was = new Map(); for (const c of cells) { if (!c.css || !c.element?.node || /^(page|flow)/.test(c.element.key)) continue; // 流动的改起点，是为了抵消版面挪的那一截，画面有没有断在下面比
      const l = this.slots.get(c.element.born + ':' + c.css); if (l && ours(l) && !was.has(l)) was.set(l, pic(l)) } f.call(this, cells, t)
    for (const [l, a] of was) { if (a.still || a.new || !ours(l)) continue; const b = pic(l), wait = [...a.steps, ...b.steps].filter(([, t0]) => t0 === null).map(([p]) => p), both = new Set(wait), lost = a.steps.filter(([p, t0]) => t0 === null && p.seen && !l.steps.includes(p)); for (const c of l.cells) { swaps++; const d = off(l, b.at(c.name, t, both) - a.at(c.name, t, both)); if (d > 1.6) once('换动画那一刻画面断了', l, c, d); for (const [p] of lost) if (off(l, p.d[c.name] ?? 0) > 1.6) once('画过了、还没听到几时开始就撤了', l, c, off(l, p.d[c.name])) } }
  } }
  // 账和画面：说好了还欠着的、还没听到几时开始的先不比
  const audit = () => { const t = s.E.now(); for (const l of s.R.slots.values()) { if (!ours(l) || l.owe || l.steps.some(p => !p.sure)) continue; const a = pic(l); if (l.anim && !l.film) continue; for (const c of l.cells) { books++; const d = Math.max(...[0, 17, 40, 100, 300, 1000].map(x => off(l, a.at(c.name, t + x) - c.y(t + x)))); if (d > 1.6) once('账和画面对不上', l, c, d) } } }
  let on = true; const each = () => { if (on) { audit(); blank(); requestAnimationFrame(each) } }; requestAnimationFrame(each)

  // ---- 动手前后 ----
  const box = n => { const r = n.getBoundingClientRect(); return [r.x, r.y, r.right, r.bottom] }
  // 外面几层正滑着的内容（流动）；排版给的位置，不算滑
  const riding = n => s.flow.over(n).map(([, el], i) => ['流' + i, el]), ranked = (n, end) => { let x = 0, y = 0; for (; n && n !== end; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop } return [x, y] }
  // 从它里面开出去的窗，把它整个盖住了没有
  const under = page => [...D.faces.values()].some(F => { if (!F.flying || !F.placed || F.Q !== page) return false; const [p, q] = F.frame.map(b => box(b.i)); return p[0] < 1 && p[1] < 1 && q[2] > innerWidth - 1 && q[3] > innerHeight - 1 })
  // 一样东西在它那一页里排在哪：和页自己滑到哪没有关系
  const laid = (page, spot) => { if (!spot?.isConnected || !page.nest) return {}; const r = spot.getBoundingClientRect(), o = page.nest.getBoundingClientRect(); return { page, spot, top: page.body.scrollTop, under: under(page), lay: [r.x - o.x, r.y - o.y], rank: ranked(spot, page.body), rides: s.flow.over(spot).length } }
  // 脸不在的卡片，露着的替身
  const stand = n => { const g = n.querySelector(':scope>[data-k-ghost]'); return g && getComputedStyle(g).visibility === 'visible' ? g : null }
  // 套在外面的几层，每层正放着什么。by：左上两条边归哪几层管，右下两条边归哪几层管
  const layers = l => new Map(l.map(([key, el]) => [key, Object.fromEntries([['born', el.born], ...['x', 'y', 'scale'].map(k => { const c = el.cells.get(k), l = c && s.R.slots.get(el.born + ':' + c.css); return [k, l && (ours(l) ? pic(l) : hand(l))] })])]))
  // 跟着滚的那一层：窗往回收时带着整扇窗，往外开时只带着脸。不是内核的动画，数照滚动量算。两边都写上，没挂的是 0，差多少才算得进去
  const roll = (F, all) => { const { ride: r } = F, o = r && (all || r.back) ? r.by : { x: 0, y: 0 }, one = v => ({ at: () => v, steps: [], from: null }); return ['跟', { born: '跟', x: one(o.x), y: one(o.y) }] }
  const eyes = () => {
    const out = new Map(); for (const F of D.faces.values()) {
      if (F.flying && !F.placed) continue; const at = {}, by = {}, spot = F.flying ? null : F.B?.place, page = ['页', (F.live === 'B' ? F.P : F.Q).el], frame = F.flying && F.frame.slice(0, 3).map((b, i) => ['框' + i, b.el]); if (F.flying) { const [p, q] = F.frame.map(b => box(b.i)); at.窗 = [p[0], p[1], q[2], q[3]]; by.窗 = [1, 2].map(n => new Map([...layers(frame.slice(0, n)), roll(F)])) } // 飞着的，窗和脸都在“页自己浮的那几像素”外面，不算那一层
      const l = [...F.box.querySelectorAll('.song>*')], w = F.flying && F.twin ? [...F.twin.querySelectorAll('.song>*')] : [], pane = F.flying && [...F.blocks.values()].find(b => b.pane)?.pane
      l.forEach((n, i) => {
        if (n.tagName === 'SMALL' || n.classList.contains('disc')) return; const k = n.className || n.tagName, t = w[i], cut = n.tagName === 'IMG' && pane, twin = !cut && t?.style.visibility === 'visible' && +getComputedStyle(t).opacity > .5
        if (cut) { const c = pane.bits.slice(-3, -1).map(b => box(b.i.firstElementChild?.hasAttribute('data-k-bit') ? b.i.firstElementChild : b.i)); at[k] = [c[0][0], c[0][1], c[1][2], c[1][3], ''] } else at[k] = box(twin ? t : n).concat(twin ? '换' : '')
        if (F.flying) { const own = [...F.blocks].filter(([, b]) => cut ? b.pane : b.node === (twin ? t : n)).map(([key, b]) => [key, b.el]), all = [...frame, ['脸', F.face]]; const tied = l => new Map([...layers(l), roll(F, true)]); by[k] = cut ? [tied([...all, ...own.slice(0, -2)]), tied([...all, ...own.slice(0, -1)])] : Array(2).fill(tied([...all, ...own])) } else by[k] = Array(2).fill(layers([page, ...(spot ? riding(spot) : [])]))
      }); out.set(F.id + F.P.key + F.Q.key, { F, at, by, el: F.box, flying: F.flying, wait: F.wait, ...laid(F.P, spot) })
    } // 还没端起来的：眼前这一页里的卡片，跟着整页的内容滑
    if (s.at.phase === 'shown' && s.at.sheet && +getComputedStyle(s.at.sheet).opacity > .05) { // 还没进场的不算：React 刚放进来，一次都没画过
      const G = D.faces.get(s.at), slide = layers([['页', s.at.el], ...(G?.flying && G.placed ? [['滑', G.slide], ...G.frame.slice(0, 3).map((b, i) => ['外框' + i, b.el])] : [])]); for (const n of s.at.body?.querySelectorAll('[data-k-door]') ?? []) {
      const b = n.querySelector(':scope>[data-k-box]'), g = b ?? stand(n); if (!g || !n.checkVisibility()) continue; const l = [...g.querySelectorAll('.song>*')].filter(n => n.tagName !== 'SMALL' && !n.classList.contains('disc')).map(n => [n.className || n.tagName, [...box(n), '']])
      out.set((b ? '卡 ' : '替 ') + n.dataset.kDoor, { el: g, door: n, stand: !b, at: Object.fromEntries(l), by: Object.fromEntries(l.map(([k]) => { const all = new Map([...slide, ...layers(riding(n))]); return [k, [all, all]] })), ...laid(s.at, n) })
    } } return out
  }
  // 照动画算，主线程前后两读该差多少。q 是它认的此刻，now 是真的此刻
  // 前后都在的一层：同一刻比，差的是换了动画读出来的不同
  // 换掉的、端起来的、坐下的：新的接着旧的走，从它写起的那一刻（t0）算起。主线程读到的旧的在 q，新的在 t0，所以差的是旧的那层从 q 走到 t0，再加上新的那层另起的一截的头一格
  // slack：大小变了，边跟着挪多少说不准，按最多算。turn：不算奔新去处另起的那几截，新的和旧的往后五十毫秒走的是不是同一条线
  let had = new Set() // 动手以前就在放的那几截
  const due = (A, B, q, now, how) => {
    const at = (l, w, q, ...o) => l ? l.at(w, q, ...o) : +(w === 'scale'), d = [0, 0], all = [...new Set([...A.keys(), ...B.keys()])], swap = new Set(all.filter(k => how || A.get(k)?.born !== B.get(k)?.born)), was = (k, w, q) => at(A.get(k)?.[w], w, q, null, t0), is = (k, w, q) => { const b = B.get(k)?.[w]; return at(b, w, q, new Set(b?.steps.map(([p]) => p).filter(p => !had.has(p))), t0) }
    const from = Math.max(...[...swap].flatMap(k => ['x', 'y', 'scale'].map(w => B.get(k)?.[w]?.from ?? -Infinity))), t0 = how !== '坐下' && from > q - 200 ? from : now; let slack = 0, turn = 0; const add = (w, was, is) => { if (w === 'scale') slack += Math.abs(is / was - 1); else d[+(w === 'y')] += is - was }
    for (const k of all) for (const w of ['x', 'y', 'scale']) { const a = A.get(k)?.[w], b = B.get(k)?.[w]; if (!swap.has(k)) { add(w, at(a, w, q), at(b, w, q)); continue } add(w, at(a, w, q), was(k, w, t0)); if (how !== '坐下') add(w, is(k, w, q), at(b, w, q)) }
    // 点下去以后一帧都没画过、又要换掉的那截，从哪一刻算起，引擎和这里各估各的，差一两毫秒谁也看不见：往前挪四毫秒以内，有一个对得上就算接上了
    if (how !== '坐下') turn = Math.min(...[0, 2, 4].map(g => { const old = (k, w, q) => at(A.get(k)?.[w], w, q, null, t0 - g); return Math.max(...['x', 'y'].flatMap(w => [17, 34, 50].map(s => Math.abs([...swap].reduce((x, k) => x + old(k, w, t0 + s) - old(k, w, t0) - is(k, w, t0 + s) + is(k, w, t0), 0))))) })); return { d, slack, turn }
  }
  // 眼前这一页里，看得见的卡片都得有内容：活的在，或者替身露着。脸正往回飞的，那张本来就空着
  const blank = () => { for (const F of D.faces.values()) if (F.flying && F.S.ghost?.hasAttribute('data-k-seen') && !bad.has('露' + F.id)) { bad.add('露' + F.id); say('脸在飞，拿来量的替身却露着', [F.id, F.Q.key + '→' + F.P.key, F.goal]) }
    for (const F of D.faces.values()) if (F.flying && F.placed && !bad.has('层' + F.clock) && F.frame.slice(0, 3).every(b => s.R.slots.get(b.el.born + ':translate')?.steps.every(p => p.sure) ?? true)) { const t = s.E.now(), d = ['x', 'y'].map(k => F.frame.slice(0, 3).reduce((x, b) => x + b.el.cell(k).y(t), 0)); if (Math.hypot(...d) > 1) { bad.add('层' + F.clock); say('裁窗的三层没对齐', [F.id, F.goal, ...d.map(x => +x.toFixed(1))]) } } // 三层的偏移加起来是 0，窗里的内容才不跟着偏。几时开始还没听到的先不比：每层各估各的，账上会差一格，画面上不差
    // 从同一页里点开的，后点的一开，先点的就得往回退：同时只有一扇在往外开
    { const from = new Map(); for (const F of D.faces.values()) if (F.flying && F.goal === 'B') { const G = from.get(F.Q), k = '两扇' + F.Q.key; if (G && !bad.has(k)) { bad.add(k); say('同一页里有两扇窗在往外开', [F.Q.key, G.id, F.id]) } from.set(F.Q, F) } }
    // 刚离开、又不淡的页，要靠眼前这一页盖住，不能反过来压在它上面
    for (const Q of s.pages.values()) if (Q !== s.at && Q.phase === 'leaving' && Q.leave && (Q.z ?? 0) > (s.at.z ?? 0) && (Q.el.cells.get('opacity')?.top.to ?? 1) > .5 && !bad.has('压' + Q.key + s.at.key)) { bad.add('压' + Q.key + s.at.key); say('不淡的页压在眼前这一页上面', [[Q.key, Q.z], [s.at.key, s.at.z], [...D.faces.values()].map(F => [F.Q.key + '→' + F.P.key, F.goal, F.flying, F.P.z])]) }
    for (const n of s.at.body?.querySelectorAll('[data-k-door]') ?? []) { if (n.querySelector(':scope>[data-k-box]') || stand(n)) continue; const F = [...D.faces.values()].find(F => F.door === n), r = n.getBoundingClientRect(); if (F?.flying && F.goal === 'S' || !(r.width && r.bottom > 0 && r.y < innerHeight && r.right > 0 && r.x < innerWidth)) continue; const k = '空' + n.dataset.kDoor + s.at.key; if (!bad.has(k)) { bad.add(k); say('路上有一张卡片空着', [n.dataset.kDoor, F && [F.Q.key + '→' + F.P.key, F.goal, F.flying]]) } } }
  // 藏一页：要么它已经淡没了，要么上面有一页铺满了盖着它。还看得见就藏，底下那页会一下子露出来
  const clear = P => P.el.cells.has('opacity') ? P.el.cell('opacity').y(s.E.now()) : 1; { const f = D.hid; D.hid = function (Q) { if (clear(Q) > .02 && ![...s.pages.values()].some(P => P !== Q && (P.z ?? 0) > (Q.z ?? 0) && ['shown', 'leaving'].includes(P.phase) && !D.faces.get(P)?.flying && clear(P) > .98)) say('还看得见的页当场没了', [Q.key, +clear(Q).toFixed(2), [...s.pages.values()].filter(P => P.box).map(P => [P.key, P.phase, P.z, !!D.faces.get(P)?.flying])]); return f.call(this, Q) } }
  const jam = ms => { const t = performance.now(); while (performance.now() - t < ms); }, none = [new Map(), new Map()]; let deep = 0, rolled = -1; const watch = (o, k, name) => {
    const f = o[k]; o[k] = function (...x) {
      if (deep) return f.apply(this, x); deep++; const t = document.timeline.currentTime, a = rolled === t ? null : eyes(); had = new Set([...s.R.slots.values()].flatMap(l => l.steps)); audit(); if (Math.random() < .4) jam(20 + Math.random() * 100); try { return f.apply(this, x) } finally {
        deep--; audit(); if (a) { ops++; const b = eyes(), q = s.E.tell(t), now = s.E.now(), byBox = new Map([...b.values()].map(v => [v.el, v])), byDoor = new Map([...b.values()].filter(v => v.door).map(v => [v.door, v])); for (const [id, p] of a) {
          const r = p.stand ? byDoor.get(p.door) : byBox.get(p.el); if (!r || !p.el.isConnected && !p.stand || !r.el.firstElementChild?.checkVisibility({ contentVisibilityAuto: true })) continue
          if (p.F && !p.flying && !p.wait && r.door) { if (p.F.P.phase !== 'asleep') say('还露着就搬走了', [id, p.F.P.phase]); continue } // 坐着的那一页藏起来了，脸还回眼前这一页：原来的地方早被盖住，看得见的是替身，另比
          { const now = p.spot?.isConnected && p.page?.body ? ranked(p.spot, p.page.body) : null; if (now && Math.hypot(now[0] - p.rank[0], now[1] - p.rank[1]) >= 1 && (p.rides || r.rides || s.flow.over(p.spot).length)) continue } // 这一下里版面正好挪了、又由流动接着滑的：test/flow.mjs 逐帧看
          const flow = laid(p.page, p.spot).lay?.map((x, i) => x - p.lay[i]) ?? [0, 0]; const went = p.under && p.page.body ? p.page.body.scrollTop - p.top : 0; if (!(Math.abs(flow[0]) < .5 && (Math.abs(Math.abs(flow[1]) - 96) < .5 || (went && Math.abs(flow[1] + went) < .5)))) flow.fill(0) // 通知正好在这一下里到，整页当场往下挪 96，不是引擎挪的。went：窗还整个盖着，底下那页先滚到要收回去的那张卡片，看不见的。没盖严就滚，那是真跳
          for (const k in p.at) {
            if (p.wait && !r.wait) continue; const u = p.at[k], v = r.at[k], land = p.flying && !r.flying, lift = !p.flying && r.flying; if (!v || (!land && u[4] !== v[4]) || u[0] === u[2] || !(u[2] > 0 && u[3] > 0 && u[0] < innerWidth && u[1] < innerHeight)) continue
            const A = p.by[k] ?? none, B = r.by[k] ?? none, sure = [0, 1].map(i => due(A[i], B[i], q, now, land ? '坐下' : lift ? '端起' : '')), wide = Math.max(u[2] - u[0], u[3] - u[1]); cmp++
            const over = Math.max(...[0, 1, 2, 3].map(i => { const { d, slack } = sure[+(i > 1)]; return Math.abs(v[i] - u[i] - d[i % 2] - flow[i % 2]) - slack * wide })), turn = Math.max(...sure.map(x => x.turn)); if (turn > 1.6) say('速度没接上：' + name, [id, k, lift ? '端起' : '路上', +turn.toFixed(1)]); if (!(over <= 1.6)) say('动手那一下跳了：' + name, [id, k, land ? '坐下' : lift ? '端起' : '路上', +over.toFixed(1), u.map(x => +(+x).toFixed?.(1)), v.map(x => +(+x).toFixed?.(1)), sure.map(x => x.d.map(x => +x.toFixed(1))), Math.round(performance.now() - t)])
          }
        } }
      }
    }
  }; watch(s, 'go', '换页'); watch(s, 'aim', '瞄'); watch(D, 'tick', '坐下')

  // ---- 动作 ----
  const inside = n => { const r = n.getBoundingClientRect(), x = r.x + r.width / 2, y = Math.min(r.y + 20, innerHeight - 4); return r.width && r.y < innerHeight - 10 && r.bottom > 20 && document.elementFromPoint(x, Math.max(y, 4)) === n }
  const act = {
    点卡片: () => { const l = [...document.querySelectorAll('[data-k-link]')].filter(inside); if (!l.length) return '没有露着的'; const n = pick(l), here = n.closest('[data-k-page]') === s.at.box; n.click(); return here ? n.pathname : '下面那页的 ' + n.pathname },
    退: () => { if (navigation.currentEntry.index > base) history.back(); else return '到头了' }, 进: () => { if (navigation.canGoForward) history.forward(); else return '到头了' },
    连退: () => { const n = Math.min(3, navigation.currentEntry.index - base); if (n > 0) history.go(-n); return n },
    直接去: () => { const u = pick(['/', '/songs/a', '/songs/b', '/songs/c', '/plain']); navigation.navigate(u); return u },
    滚: () => { const b = s.at.body; if (!b) return; rolled = document.timeline.currentTime; b.scrollTop += Math.round((rnd() - .4) * 500); return b.scrollTop },
    卡住: () => { const ms = 20 + rnd() * 160; jam(ms); return Math.round(ms) },
    晚到: () => { const l = [...s.pages.values()].filter(P => P.body && ['shown', 'leaving'].includes(P.phase)), P = pick(l), m = P?.body.querySelector('main'); if (!m) return; const y = pick([0, 20, 60, 140]); m.style.paddingTop = y ? y + 'px' : ''; return P.key + ' ' + y }, // 哪一页的内容都可能在哪一刻往下挪，压在下面的也会
    长高: () => { const v = rnd() < .5; lab.grow?.(v); return v }, 删一张: () => { if (all > 3 && rnd() < .5) { all--; lab.list?.(l => l.filter(x => x.id !== 'd')); return 'd' } },
    喜欢: () => { const F = [...D.faces.values()].find(F => F.P === s.at); F?.box.querySelector('button')?.click(); return F?.id }, 快慢: () => { const n = pick([1, 1, 3]); lab.slow(n); return n },
  }, names = ['点卡片', '点卡片', '点卡片', '点卡片', '退', '退', '退', '进', '连退', '直接去', '滚', '滚', '卡住', '晚到', '晚到', '长高', '删一张', '喜欢', '快慢']
  for (let r = 0; r < rounds; r++) {
    for (let i = 0, n = 4 + Math.floor(rnd() * 9); i < n; i++) { const k = pick(names), e = [performance.now(), k]; acts.push(e); const x = act[k](); if (x !== undefined) e[1] += ' ' + x; await wait(rnd() < .3 ? rnd() * 30 : rnd() * 360) }
    lab.slow(1); const t0 = performance.now(); await wait(80); while ((s.beat || s.R.raf || D.busy) && performance.now() - t0 < 8000) await wait(40); if (s.beat || s.R.raf || D.busy) say('停不下来', [!!s.beat, !!s.R.raf, [...D.faces.values()].map(F => [F.id, F.goal, F.flying])]); await wait(60)
    const n = q => document.querySelectorAll(q).length; if (n('[data-k-win]') || n('[data-k-twin]') || n('[data-k-loft]>*') || n('[data-k-back]>*')) say('没收拾干净', [n('[data-k-win]'), n('[data-k-twin]'), n('[data-k-loft]>*'), n('[data-k-back]>*')])
    if (n('[data-k-ghost]') !== [...D.faces.values()].filter(F => !F.wait).length) say('替身数不对', [n('[data-k-ghost]'), [...D.faces.values()].map(F => [F.id, F.Q.key + '→' + F.P.key, F.live, F.door.isConnected, !!F.S.ghost?.isConnected, !!F.box.isConnected, F.B?.place.isConnected])]); if (s.at.sheet?.hasAttribute('data-k-off') || +getComputedStyle(s.at.sheet).opacity < .99) say('眼前的页藏着', s.at.key)
    for (const F of D.faces.values()) if (!F.wait) { const spot = F.box.parentNode, x = box(F.box.firstElementChild), y = box(spot); if (!spot.matches('[data-k-spot]') || Math.abs(x[0] - y[0]) > 1 || Math.abs(x[1] - y[1]) > 1) say('没坐准', [F.id, F.P.key, spot.outerHTML.slice(0, 60)]) }
    for (const l of s.at.body.querySelectorAll('[data-k-door]')) { if (!l.querySelector(':scope>[data-k-box]')) say('卡片空着', [l.dataset.kDoor, [...D.faces.values()].map(F => [F.id, F.P.key, F.Q.key])]) } for (const a of s.at.body.querySelectorAll('[data-k-link]')) { const r = a.getBoundingClientRect(); if (r.y > 0 && r.y + 30 < innerHeight && r.width && !inside(a)) say('点不到', [a.pathname, document.elementFromPoint(r.x + r.width / 2, r.y + 20)?.outerHTML.slice(0, 100)]) }
    for (const [id, l] of own) { const now = [...document.querySelectorAll(`.song[data-song="${id}"]`)].includes(l); if (!now && !(id === 'd' && all < 4)) say('原来那个没了', id); else if (now && l.querySelector('input').value !== '字' + id) say('字丢了', [id, l.querySelector('input').value]) }
  } on = false; return { odd, ops: cmp, acts: acts.length, books, swaps }
}

// 一个种子一个浏览器：同一个浏览器里只有前面那个标签页有帧
export async function walk(srv, count = 20, from = 1) {
  const seeds = Array.from({ length: +count }, (_, i) => +from + i), queue = [...seeds], t0 = Date.now(); let bad = 0, sum = { ops: 0, acts: 0, books: 0, swaps: 0 }
  await Promise.all(Array.from({ length: Math.min(+process.env.JOBS || 4, queue.length) }, async () => { for (let seed; (seed = queue.shift()) !== undefined;) {
    const L = await lab({ alone: false }), errs = []; try {
      const p = await L.browser.newPage(); p.on('pageerror', e => errs.push(String(e.stack ?? e).slice(0, 400))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)) }); await p.goto(srv.url + '/?long'); await p.waitForFunction('window.lab?.stage?.begun'); await sleep(300); await p.waitForFunction('!lab.stage.beat && !lab.stage.R.raf') // 直接打开的那一页自己要浮上来，等它停稳再开始
      const r = await p.evaluate(play, seed, 3).catch(e => ({ odd: [{ what: '页面没了', x: String(e).slice(0, 300) }] })); for (const k in sum) sum[k] += r[k] ?? 0; if (!r.odd.length && !errs.length) continue; bad++; console.log('✗ 种子', seed, errs.slice(0, 2).join('；')); for (const o of r.odd.slice(0, 4)) console.log('   ', JSON.stringify(o).slice(0, 900))
    } finally { await L.close() }
  } })); console.log(`${bad ? '✗' : '✓'} ${seeds.length} 个种子，有毛病的 ${bad}。做了 ${sum.acts} 下，动手前后比了 ${sum.ops} 样，换动画 ${sum.swaps} 次，对账 ${sum.books} 笔，用 ${((Date.now() - t0) / 1000).toFixed(0)} 秒`); return bad
}
