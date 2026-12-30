// 来去表：每一页写明为什么有它、从哪几页来、怎么动、怎么回。这里只管看懂这张表：一个网址归哪一页，从这一页到那一页算哪一种来去，返回去哪。
// 不认识 React，也不认识舞台。写漏、写错的当场报，只在开发时查：正式构建里，查的那几段都不进包。
import { cycle } from './kernel/motion.js'

// ---- 来去 ----
// 一种来去是一条路，两头都在里面。顺着走：新的一页从 enter 那里进来，原来那页退到 leave 那里去。返回倒着走：要回的那页从 leave 那里回来，正看着的退到 enter 那里去
// grow 和 grow({ slow: 1.4 }) 都能写，后一种只调这一条路
const make = (kind, own, feel = {}) => Object.assign(more => make(kind, own, { ...feel, ...more }), { kind, ...own, feel })
export const grow = make('grow')     // 那一页就是这张卡片：点开长成整页，返回收回卡片
export const beside = make('beside') // 两页并排：从旁边过来，返回从旁边回去
export const rise = make('rise')     // 浮上来
export const along = (thing, feel) => make('along', { thing }, feel) // 一样东西带路：原来那页朝它缩下去，新的内容从它旁边散开
export const way = ({ enter = {}, leave = {} }) => make('own', { enter, leave }) // 自己写两头
const FADE = make('fade') // 表里没写的，正式构建里照样走，只淡
// 跟着一个值动：as 收这个值，还它看上去是什么样。写在表里 things 的 moves 上；页里的一块用 <Follow>
export const follow = (value, as) => ({ value, as })
// 拍子：落下的那一刻正好是 1，慢慢落到 0，下一拍前一小会儿再起来，不是到了点才跳上去。同样的写法还同一个，写在渲染里也不会每次换新的
const UP = .12, beats = new Map()
export const beat = (period, origin = 0) => { const key = period + ' ' + origin; if (!beats.has(key)) beats.set(key, cycle(period, p => { const q = p < 1 - UP ? 1 - p / (1 - UP) : (p - 1 + UP) / UP; return q * q * (p < 1 - UP ? 1 : 3 - 2 * q) }, origin)); return beats.get(key) }

// 新的一页从哪里起步，原来那页停到哪里。x、y 是像素，写成 '100%' 的按整页的宽、高算
export function ends({ way, dir, side }, { page, beside, shrink }, W, H) {
  const rest = { x: 0, y: 0, scale: 1, opacity: 0 }, px = (v, l) => typeof v === 'string' ? parseFloat(v) / 100 * l : v, off = px(beside, W), own = o => ({ ...rest, opacity: 1, ...o, x: px(o.x ?? 0, W), y: px(o.y ?? 0, H) })
  if (way.kind === 'beside') return [{ ...rest, x: side * off }, { ...rest, x: -side * off }] // 左右是两页摆在哪定的，倒着走不用再反
  if (way.kind === 'along') return [rest, { ...rest, scale: shrink }]
  const l = way.kind === 'own' ? [own(way.enter), own(way.leave)] : way.kind === 'fade' ? [rest, rest] : [{ ...rest, y: page }, { ...rest, y: -page }]; return dir < 0 ? l.reverse() : l
}

// ---- 表 ----
// /blog 和 /blog/ 是同一页：子目录的首页，链接里写的、直接打开的常常差这一条斜杠
export const tidy = path => path.length > 1 && path.endsWith('/') ? path.replace(/\/+$/, '') || '/' : path
const cut = path => path.split('/').filter(Boolean), whole = url => { try { return new URL(url, location.href) } catch { return null } }, read = s => { try { return decodeURIComponent(s) } catch { return s } }, holes = parts => parts.filter(p => p[0] === ':').map(p => p.slice(1))
function pattern(path = '') {
  const [route, search] = path.split('?')
  const parts = cut(route), query = [...new URLSearchParams(search)]
  return { parts, query, keys: holes([...parts, ...query.map(([, v]) => v)]) }
}
const suffix = pairs => pairs.length ? '?' + new URLSearchParams(pairs) : ''
const row = (name, p, order) => { const { direct, ...ways } = p.ways ?? {}; return { ...p, name, order, ...pattern(p.path), direct, ways: new Map(Object.entries(ways).map(([from, w]) => [from, w?.in ? w : { in: w }])) } }

export function pages(table, { base = '/', missing, broken, things = {} } = {}) {
  if (process.env.NODE_ENV !== 'production') check(table, { missing, broken, things })
  const rows = new Map(Object.entries(table).map(([name, p], i) => [name, row(name, p, i)])), root = cut(base)
  // 都对得上的，固定的字先算：/dishes/new 不会被 /dishes/:id 抢走
  const order = [...rows.values()].sort((a, b) => { for (let i = 0; i < a.parts.length; i++) { const d = (a.parts[i][0] === ':') - (b.parts[i]?.[0] === ':'); if (d) return d } return b.query.length - a.query.length })
  const lost = missing && row('missing', { ...missing, ways: { '*': rise, direct: { in: missing.in ?? rise, back: missing.back } } }, rows.size)
  return {
    rows, lost, broken, things: new Map(Object.entries(things).map(([id, t]) => [id, { ...t, on: new Set(t.on), leads: [...rows.values()].some(r => [r.direct, ...r.ways.values()].some(w => w?.in?.thing === id)) }])),
    // 这个网址是哪一页，网址里的那几样是什么。不归这张表管的、写坏了的还 null
    match(url) {
      const u = whole(url); if (!u || u.origin !== location.origin) return null; const l = cut(u.pathname).map(read); if (root.some((p, i) => p !== l[i])) return null; l.splice(0, root.length)
      const row = order.find(r => r.parts.length === l.length
        && r.parts.every((p, i) => p[0] === ':' || p === l[i])
        && r.query.every(([k, v]) => v.startsWith(':') ? u.searchParams.has(k) : u.searchParams.get(k) === v))
      if (!row) return null
      const params = row.parts.flatMap((p, i) => p[0] === ':' ? [[p.slice(1), l[i]]] : [])
      for (const [k, v] of row.query) if (v.startsWith(':')) params.push([v.slice(1), u.searchParams.get(k)])
      return { row, params: Object.fromEntries(params) }
    },
    href(name, params = {}) {
      const { parts, query } = rows.get(name)
      const fill = p => p[0] === ':' ? params[p.slice(1)] : p
      return '/' + [...root, ...parts.map(p => encodeURIComponent(fill(p)))].join('/') + suffix(query.map(([k, v]) => [k, fill(v)]))
    },
    // 卡片和位子用同一个名字。表中声明的参数按声明顺序排列，忽略其余参数和锚点。
    route(url) {
      const u = url instanceof URL ? url : whole(url)
      if (!u) return null
      const path = tidy(u.pathname)
      if (!u.search) return path
      const query = this.match(u)?.row.query
      return query?.length ? path + suffix(query.map(([k]) => [k, u.searchParams.get(k)])) : path
    },
    // 从 a 到 b 照哪一行走。一条路只在一头写：b 写了从 a 来，是顺着走；a 写了从 b 来，就是倒着回去。按“前进”、点链接的先看顺的，返回的先看倒的
    // 都没写，而 b 在 a 的上面（顺着 direct.back 一层层往上找得到）：也是往回走，照 a 写的“从哪来都行”那一行倒着来，没写就照它直接打开时的那一种。顶栏里的“首页”，从多深的页点都算
    // dir：1 顺着，-1 倒着。side：并排的时候，新的一页在右边还是左边。不同的页照表里的先后，同一种页由叫它的说
    // known：表里写着。往前走的，“从哪来都行”只算去的那一页写的：谁都能来眼前这一页，不等于从这里去的那些页都写了从它来
    step(a, b, { back = false, side = 1 } = {}) {
      const [x, y] = [a.row, b.row], look = k => { const l = [[y.ways.get(k ?? x.name), 1], [x.ways.get(k ?? y.name), -1]]; return (back ? l.reverse() : l).find(([w]) => w) }, on = x === y ? side : Math.sign(y.order - x.order), up = () => { for (let r = x, n = 0; r?.direct.back && n++ <= rows.size; r = rows.get(r.direct.back)) if (r.direct.back === y.name) return [x.ways.get('*') ?? x.direct, -1] }
      const [w, dir] = look() ?? up() ?? (back ? look('*') ?? [null, -1] : [y.ways.get('*'), 1]); return { way: w?.in ?? (back ? x.direct.in : FADE), dir, side: on, known: !!w }
    },
  }
}

// ---- 写得对不对 ----
const list = l => l.map(x => `"${x}"`).join('、'), TAKEN = ['direct', 'missing', '*'], PROPS = ['key', 'ref', 'children']
function check(table, { missing, broken, things }) {
  const bad = [], names = Object.keys(table), say = s => bad.push(s), why = (who, w) => { if (typeof w !== 'string' || !w.trim()) say(`${who} 没写 why：访客为什么要来这里，写一句`) }, part = (who, c) => { if (!c || !/function|object/.test(typeof c)) say(`${who} 没有给组件`) }
  const shape = new Map(), said = new Map(), once = (who, w) => { if (!w) return; const old = said.get(w.trim()); if (old) say(`${old} 和 ${who} 的 why 一模一样：“${w}”。两处为的是同一件事，就只留一处；不是，就写出不同在哪`); else said.set(w.trim(), who) }
  for (const name of names) {
    const { path, why: w, page, ways } = table[name], who = `页 ${name}`, { parts, query, keys } = pattern(typeof path === 'string' ? path : ''); if (TAKEN.includes(name)) say(`页不能叫 "${name}"，这个名字有别的用处`)
    if (path?.[0] !== '/') say(`${who} 的 path 要从 / 写起，现在是 ${JSON.stringify(path)}`); why(who, w); once(who, w); part(`${who} 的 page`, page); for (const k of keys) if (PROPS.includes(k)) say(`${who} 的网址里不能用 :${k}，React 自己要用这个名字`)
    if (table[name].ahead !== undefined && typeof table[name].ahead !== 'boolean') say(`${who} 的 ahead 要写 true 或 false`)
    if (new Set(keys).size !== keys.length || new Set(query.map(([k]) => k)).size !== query.length) say(`${who} 的网址有重复参数`)
    if (query.some(([k, v]) => !k || v === ':') || path?.includes('#')) say(`${who} 的网址写法不对，查询参数写成 ?id=:id，不写锚点`)
    const shapeOf = p => p[0] === ':' ? ':' : p
    const key = parts.map(shapeOf).join('/') + suffix(query.map(([k, v]) => [k, shapeOf(v)]).sort()), twin = shape.get(key); if (twin) say(`${twin} 和 ${name} 的网址分不开：${table[twin].path} 和 ${path}`); shape.set(key, name)
    if (!ways?.direct?.in || ways.direct.back === undefined) say(`${who} 没写直接打开网址时怎样：ways 里加一行 direct: { in: rise, back: "上一级那一页" }。最外面的一页，back 写 null`)
    for (const [from, to] of Object.entries(ways ?? {})) {
      if (from !== 'direct' && from !== '*' && !names.includes(from)) say(`${who} 写着从 "${from}" 来，表里没有这一页。有的是 ${list(names)}`); const back = to?.back; if (from !== 'direct' && !(to?.in ?? to)?.kind) say(`${who} 从 ${from} 来的那一行，写的不是 grow、beside、rise、along、way 里的一种`)
      for (const part of ['enter', 'leave']) for (const k of ['x', 'y']) { const v = (to?.in ?? to)?.[part]?.[k]; if (typeof v === 'string' && !/^-?[\d.]+%$/.test(v)) say(`${who} 的 ${from} 那一行，way 的 ${part}.${k} 写的是 "${v}"。写数字就是像素，写字只认 "100%" 这样的百分数`) }
      if (back == null) continue; if (!names.includes(back)) { say(`${who} 返回去 "${back}"，表里没有这一页。有的是 ${list(names)}`); continue } const need = pattern(table[back].path).keys.filter(k => !keys.includes(k)); if (need.length) say(`${who} 返回去 ${back}，那一页的网址要 ${need.map(k => ':' + k).join('、')}，${name} 的网址里没有`)
    }
    for (const w of Object.values(ways ?? {})) { const id = (w?.in ?? w)?.thing; if (id && !things[id]) say(`${who} 由 along("${id}") 带路，things 里没有 ${id}`); else if (id && !things[id].on?.includes(name)) say(`${who} 由 ${id} 带路，可 things 里 ${id} 的 on 没写 "${name}"`) }
  }
  for (const n of names) { const way = [n]; let b = table[n].ways?.direct?.back; while (b && table[b] && !way.includes(b)) { way.push(b); b = table[b].ways?.direct?.back } if (b === n) { say(`返回绕了一圈，回不到最外面：${[...way, n].join(' → ')}。每一页的 direct.back 写上一级，最外面那页写 null`); break } }
  if (names.length && !names.some(n => table[n].ways?.direct?.back === null)) say('没有一页是最外面的：总有一页再往上没有了，把它的 direct 写成 back: null')
  for (const [id, t] of Object.entries(things)) {
    const a = t.arc
    if (a !== undefined && !Number.isFinite(a) && !(Number.isFinite(a?.height) && (a.bounce === undefined || (Number.isFinite(a.bounce) && a.bounce >= 0)))) say(`一直在的 ${id} 的 arc 要写像素数，或写 { height, bounce }，回弹高度不能是负数`)
    why(`一直在的 ${id}`, t.why); once(`一直在的 ${id}`, t.why); part(`一直在的 ${id} 的 thing`, t.thing); if (!t.on?.length) say(`一直在的 ${id} 没写 on：它在哪几页有位子`); for (const n of t.on ?? []) if (!names.includes(n) && !(missing && n === 'missing')) say(`一直在的 ${id} 的 on 写着 "${n}"，表里没有这一页。有的是 ${list(names)}`); if (t.moves && !(t.moves.value && typeof t.moves.as === 'function')) say(`一直在的 ${id} 的 moves 要写成 follow(值, 函数)，例如 follow(beat(1000), b => ({ scale: 1 + 0.02 * b }))`) }
  if (missing) { why('missing', missing.why); part('missing 的 page', missing.page); if (!names.includes(missing.back)) say(`missing 返回去 "${missing.back}"，表里没有这一页`); else if (pattern(table[missing.back].path).keys.length) say(`missing 返回去 ${missing.back}，可是它的网址里有要填的，不知道填什么`) }
  if (broken) { why('broken', broken.why); part('broken 的 page', broken.page) }
  if (bad.length) throw new Error(`kineko：来去表有 ${bad.length} 处没写对\n` + bad.map((s, i) => `  ${i + 1}. ${s}`).join('\n'))
}
