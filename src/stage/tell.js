// 开发时在控制台说：违反了手册里的规矩、又查得出来的，写明是哪个元素、怎么改。只在停下来的空闲里查，同一件事只说一次。
// 正式构建里，叫它的地方都包在 process.env.NODE_ENV !== 'production' 里，整个文件不进包。
import { copy, LOOK, shell } from './door.js'

const said = new Set(), SHAPE = /^(all|width|height|(min|max)-(width|height|inline|block).*|margin.*|padding.*|top|right|bottom|left|inset.*|gap|row-gap|column-gap|grid.*|flex.*|font-size|line-height)$/
const name = n => { const c = n.getAttribute?.('class'); return `<${n.localName}${c ? ` class="${c.length > 60 ? c.slice(0, 60) + '…' : c}"` : ''}>` }, kebab = k => k.replace(/[A-Z]/g, c => '-' + c.toLowerCase())
export function tell(key, text, node) { if (said.has(key)) return; said.add(key); console.warn('kineko：' + text, ...(node ? [node] : [])) }

// ---- 来去表 ----
const HOW = { grow: '长大', beside: '从旁边', rise: '浮上来', own: '自己写的', fade: '淡' }, how = w => w.kind === 'along' ? `${w.thing} 带路` : HOW[w.kind]
// 整张表开张时印一次，React 的严格模式开张两遍也只印一次。到哪去是反推的：别的页写着能从它来
const shown = new WeakSet()
export function sheet(site) {
  if (shown.has(site)) return; shown.add(site); const { rows, lost, things } = site, all = [...rows.values()], from = (x, n) => x.ways.get(n) ?? x.ways.get('*'), out = {}; for (const r of all) out[r.name] = { 为什么: r.why, 从哪来: [...r.ways].map(([n, w]) => `${n === '*' ? '哪一页都行' : n}（${how(w.in)}）`).join('、') || '只有直接打开', 到哪去: all.filter(x => x !== r ? from(x, r.name) : x.ways.has(r.name)).map(x => `${x.name}（${how(from(x, r.name).in)}）`).join('、') || '没有', 直接打开: how(r.direct.in), 返回: [...r.ways].filter(([, w]) => w.back).map(([n, w]) => `从 ${n} 来的去 ${w.back}`).concat(r.direct.back ? `直接打开的去 ${r.direct.back}` : '最外面一页').join('、') }
  if (lost) out['（网址不对）'] = { 为什么: lost.why, 返回: lost.direct.back }; for (const [id, t] of things) out[`（一直在）${id}`] = { 为什么: t.why, 到哪去: [...t.on].join('、') }
  console.groupCollapsed('kineko：来去表'); console.table(out); console.groupEnd()
}
// 点了没走：表里没写这条路。每点一次都说，不走又不出声，会以为坏了
export function lacks(a, b, by) { console.error(`kineko：从 ${a.name} 去 ${b.name}，来去表里没写，所以没有走。想清楚这两页是什么关系，在 ${b.name} 的 ways 里加一行：${a.name}: grow（点开的卡片长成 ${b.name}）、beside（两页并排，从旁边过来）、rise（浮上来），或者 along、way。正式构建里不拦，只淡进来。`, ...(by ? [by] : [])) }
// 眼前这一页和表对不对得上：有没有返回，一直在的东西有没有位子，卡片去的是不是写着 grow，链接去的有没有写
// 表里写了、页里没找到的位子，等内容到了三秒还没有才说：代码、数据常常晚到。还要再等多少毫秒，0 是查完了
const LATE = 3000
function against(stage, body) {
  const { site, at: P, root } = stage, { row } = P.hit, name = row.name; if (P.broken) return 0; if (!P.laid || body.querySelector('[aria-busy="true"]')) return LATE; let wait = 0
  if (row.direct.back !== null && stage.returns(P) && !root.querySelector('[data-k-back-to]')) tell('返回 ' + name, `页 ${name} 里没有 <Back>，从别处来的、直接打开的，都没有路回去。放一个：<Back>返回</Back>。去哪、怎么回照来去表走。`)
  for (const [id, t] of site.things) { const has = !!body.querySelector(`[data-k-spot="${CSS.escape(id)}"]`); if (t.on.has(name) === has) continue; if (!has && stage.now() - P.came < LATE) { wait = LATE; continue } tell(`位子 ${id} ${name}`, has ? `页 ${name} 里有 ${id} 的位子，来去表里 ${id} 的 on 没写 "${name}"。` : `来去表写着 ${id} 在 ${name} 有位子，页里没找到。在 ${name} 里放 <Spot of="${id}" />，或者从 on 里去掉。`) }
  for (const a of body.querySelectorAll('a[href]')) {
    if (a.target || a.hasAttribute('download') || a.hasAttribute('data-k-back-to')) continue; const to = site.match(a.href), door = a.parentNode.closest?.('[data-k-door]'); if (!to || site.route(a.href) === P.route) continue; const { known, way } = site.step(P.hit, to)
    if (!known) tell(`没写 ${name} ${to.row.name}`, `页 ${name} 里有链接去 ${to.row.name}，来去表里没写这条路，点了不会走。在 ${to.row.name} 的 ways 里加一行 ${name}: …。`, a); else if (door && a.hasAttribute('data-k-link') && way.kind !== 'grow') tell(`卡片 ${name} ${to.row.name}`, `页 ${name} 里有一张去 ${to.row.name} 的 Door，来去表里写的却是“${how(way)}”。Door 是会长成那一页的卡片：把表里改成 grow，或者这里用普通的链接 <a href>。`, a.parentNode)
  } return wait
}

// 开发时只在停稳后取样。命中检测看不到 pointer-events: none，图片、渐变也不能逐点判断透明度。
function solid(n, body) {
  if (!body.contains(n) || n.closest('dialog,[popover],[role=dialog],[role=alertdialog]')) return false
  const css = getComputedStyle(n)
  // Chrome 把带透明度的颜色写成 rgba(...) 或带斜线的 color(...)、oklch(...) 等。
  if (!/^(IMG|VIDEO|CANVAS)$/.test(n.tagName) && css.backgroundImage === 'none' &&
      /^(transparent|rgba\()|\//.test(css.backgroundColor)) return false
  for (let p = n; p && p !== body; p = p.parentElement) if (+getComputedStyle(p).opacity < 1) return false
  return true
}
function lid({ box, tray }, body) {
  const r = box.getBoundingClientRect()
  if (!r.width || !r.height || r.right <= 0 || r.bottom <= 0 || r.left >= innerWidth || r.top >= innerHeight) return null
  const cache = new Map(), hits = new Map()
  let seen = 0, by = null, most = 0
  for (let i = 0; i < 25; i++) {
    const stack = document.elementsFromPoint(r.x + r.width * (i % 5 + .5) / 5, r.y + r.height * (Math.floor(i / 5) + .5) / 5)
    const k = stack.findIndex(n => tray.contains(n))
    if (k < 0) continue
    seen++
    for (let j = 0; j < k; j++) {
      const n = stack[j]
      if (!cache.has(n)) cache.set(n, solid(n, body))
      if (!cache.get(n)) continue
      const count = (hits.get(n) ?? 0) + 1
      hits.set(n, count)
      if (count > most) { most = count; by = n }
      break
    }
  }
  return most >= 5 ? { by, all: most === seen } : null
}

// 眼前这一页查一遍。还 0：查完了；1：有正指着的，这次没查全，下回再查；更大的：过这么多毫秒再来查一次
export function inspect(stage) {
  const { at: P, air } = stage, body = P.body; if (!body) return 0; let left = P.hit ? against(stage, body) : 0
  const doors = [...body.querySelectorAll('[data-k-door]')], shells = [...body.querySelectorAll('[data-k-shell]')]
  const seen = new Set(); for (const n of shells) { const id = n.dataset.kShell; if (seen.has(id)) tell('两个 Thing ' + id, `${P.key} 里有两个 Thing 的 id 都是 "${id}"。一页里不能重复，不然分不清飞的是哪一个。`, n); seen.add(id) } // Door 可以重名：点的是哪一张，就收回哪一张
  for (const T of stage.things.values()) {
    if (T.goal.kind !== 'spot' || T.tray.parentNode !== T.goal.node || !body.contains(T.tray)) continue
    const o = lid(T, body)
    if (o) tell(`盖住 ${T.id} ${P.hit?.row.name}`, `${T.page ? 'Thing' : '一直在的'} "${T.id}" 停在 ${P.hit?.row.name ?? P.key} 的位子上，被 ${name(o.by)} 盖住了${o.all ? '' : '一部分'}。停下以后谁盖着谁，照页里的 CSS：要它在上面，给它的 Spot 写 position: relative 和更大的 z-index，或者去掉盖着它的背景。本来就要它在后面的，不用管。`, o.by)
  }
  // 会动的东西，自己写了改大小、位置的过渡
  const roots = [...doors.map(n => [n, `Door "${n.dataset.kDoor}"`]), ...[...body.querySelectorAll('[data-k-spot]')].map(n => [n, `Spot "${n.dataset.kSpot}"`]), ...[...body.querySelectorAll('[data-k-panel]>[data-k-leaf]>[data-k-wrap]')].map(n => [n, 'Panel']), ...[...shells, ...[...stage.things.values()].map(T => T.tray)].map(n => [n.querySelector(':scope>[data-k-box]')?.firstElementChild, `Thing "${n.dataset.kShell ?? ''}"`])]
  for (const [n, who] of roots.slice(0, 200)) {
    if (!n || n.hasAttribute('data-k-wrap') && who !== 'Panel') continue; const css = getComputedStyle(n), long = css.transitionDuration.split(', ').map(parseFloat), bad = css.transitionProperty.split(', ').filter((p, i) => long[i % long.length] > 0 && SHAPE.test(p))
    if (bad.length) tell('过渡 ' + n.className, `${who} 的 ${name(n)} 写了 transition: ${bad.join('、')}。它的大小和位置由引擎来动，自己再写过渡，会慢一拍、对不准。只留颜色和阴影，例如 Tailwind 的 transition-colors、transition-shadow。`, n)
  }
  // 离开原处以后样子变不变：抄一份放到外面，逐样比。正指着的不比：移上去的样子本来就不一样
  for (const door of doors) {
    const box = door.querySelector(':scope>[data-k-box]'), key = '样子 ' + door.className + box?.firstElementChild?.className; if (!box?.firstElementChild || said.has('查过 ' + key)) continue; if (door.matches(':hover') || !door.offsetWidth) { left ||= 1; continue } said.add('查过 ' + key)
    const host = shell(door, door.offsetWidth, door.offsetHeight, P.vars ??= stage.vars(P)); host.style.visibility = 'hidden'; host.append(copy(box, 'data-k-twin')); air.append(host); const a = [...box.querySelectorAll('*')], z = [...host.firstElementChild.querySelectorAll('*')]
    out: for (let i = 0; i < a.length; i++) { const p = getComputedStyle(a[i]), q = getComputedStyle(z[i]); for (const k of LOOK) if (p[k] !== q[k]) { tell(key, `Door "${door.dataset.kDoor}" 点开以后，里面的 ${name(a[i])} 样子会变：${kebab(k)} 从 ${p[k]} 变成 ${q[k]}。这条样式是靠外层的选择器找到它的，离开原处就失效了，写到它自己身上。`, a[i]); break out } }
    host.remove()
  }
  return left
}
