// 协调：只看每样东西的角色和位置，定谁带头、谁隔多久跟、谁让位、全场怎么一起反应。纯计算，不碰页面，不认识内核。
// 它定次序，不定内容：主视觉在这一页要不要来、来了在哪，由页面说（to 给不给、给哪里）。
// 整套规矩可以换：传别的 manners，或者整个换掉 coordinate。
export const ROLES = ['anchor', 'primary', 'secondary', 'control', 'backdrop'] // 主视觉、主要内容、次要内容、控件、背景
export const MANNERS = {
  head: 50,    // 带头的先走多久，第一个跟的才动（毫秒）
  speed: 6,    // 往外传的速度（像素每毫秒）
  cap: 160,    // 最晚的也得在这以内出发
  gap: 16,     // 让位要让出的空（像素）
  shift: 0.05, // 有东西盖上来，整场跟着挪它宽度的几成
  dim: 1,      // 有东西盖上来，整场的“变暗”走到几成
}
const mid = r => [r.x + r.w / 2, r.y + r.h / 2]
const near = ([x, y], r) => Math.hypot(Math.max(r.x - x, 0, x - r.x - r.w), Math.max(r.y - y, 0, y - r.y - r.h)) // 一点到一块的最近距离
export const hits = (a, b, gap = 0) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap
const inside = (r, v) => r.x >= v.x && r.y >= v.y && r.x + r.w <= v.x + v.w && r.y + r.h <= v.y + v.h
const same = (a, b) => a && b && a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h
const shift = (r, d) => ({ ...r, x: r.x + d.x, y: r.y + d.y })

// items：{ id, role, group, from, to, over, moving }。from、to 是前后两刻的方块 { x, y, w, h }（不含规则带来的缩放和晃动），没有就是看不见；
//   over：盖在别的上面、要占地方；moving：这一刻已经在动
// 还给：leader；trigger；delay（每样几时出发）；give（谁让位：{ x, y } 挪开，{ hide } 收起，{ above } 挪不开也不能藏，浮在上面）；scene（全场一起的反应）
export function coordinate({ items, trigger = null, view, manners = {} }) {
  const M = { ...MANNERS, ...manners }, claim = items.filter(i => i.over && i.to && (i.role === 'primary' || i.role === 'anchor'))
  const c = claim.length ? claim.reduce((a, b) => a.to.w * a.to.h >= b.to.w * b.to.h ? a : b).to : null, scene = { delay: 0, dim: c ? M.dim : 0, x: c ? Math.sign(mid(view)[0] - mid(c)[0]) * c.w * M.shift : 0 } // 全场的反应和带头的同时起步，大家读同一个值
  const give = room(items, claim, scene, view, M)
  const moves = items.filter(i => i.role !== 'backdrop' && (!i.from !== !i.to || (i.from && !same(i.from, i.to)) || give[i.id] || i.moving))
  const at = i => i.from ?? i.to, centre = mid(view), first = l => l.length ? l.reduce((a, b) => near(centre, at(a)) <= near(centre, at(b)) ? a : b) : null
  const leader = first(moves.filter(i => i.role === 'anchor' && at(i))) ?? items.find(i => i.id === trigger && at(i)) ?? first(moves.filter(i => i.role === 'primary' && at(i))) ?? first(moves.filter(at)), delay = {}
  if (leader) {
    const team = i => i.group ?? '#' + i.id, o = mid(at(leader)), teams = new Map(), hot = new Set(items.filter(i => i === leader || i.id === trigger).map(team)); delay[leader.id] = 0 // 带头的、被点的自己不动，同组要动的也马上动
    for (const i of moves) { const k = team(i), g = teams.get(k) ?? { d: Infinity, seen: false, now: false }; teams.set(k, g); if (at(i)) g.d = Math.min(g.d, near(o, at(i))); g.seen ||= [i.from, i.to].some(r => r && hits(r, view)); g.now ||= hot.has(k) || !!give[i.id] || !!i.moving }
    // 马上动的：带头的、被点的、要让位的（不然先被盖住）、已经在动的（不许朝作废的方向再跑）。其余停着的，等波传到
    const far = Math.max(0, ...[...teams.values()].filter(g => !g.now && g.seen).map(g => g.d)), v = Math.max(M.speed, far / Math.max(1e-9, M.cap - M.head)) // 太远就传快一点；只算看得见的，屏幕外的不许把波压扁
    for (const i of moves) { const g = teams.get(team(i)); delay[i.id] = g.now ? 0 : Math.min(M.cap, M.head + g.d / v) }
  }
  return { leader: leader?.id ?? null, trigger, delay, give, scene }
}

// 让位：一样一样来，控件先挑；沿一个方向挪到不挡、还在画面里、也不压着别人的最近处。都不行：次要内容收起，控件浮上来
// 整场会一起挪 scene.x，所以先加上它再看挡不挡、有没有空、在不在画面里；还的 { x, y } 是另外再挪多少
function room(items, claim, scene, view, M) {
  const give = {}, blocks = claim.map(c => c.to), rest = i => shift(i.to, { x: scene.x, y: 0 }), hit = items.filter(i => i.to && !claim.includes(i) && (i.role === 'secondary' || i.role === 'control') && blocks.some(b => hits(b, rest(i)))).sort((a, b) => (b.role === 'control') - (a.role === 'control'))
  const keep = items.filter(i => i.to && i.role !== 'backdrop' && !claim.includes(i) && !hit.includes(i)).map(rest), placed = []
  for (const i of hit) {
    const r = rest(i), others = [...keep.filter(k => !hits(k, r)), ...placed], d = spot(r, blocks, others, view, M) ?? (i.role === 'control' ? spot(r, blocks, placed, view, M) : null) // 本来就叠在一起的（卡片在卡片里）不算压着
    give[i.id] = d ?? (i.role === 'control' ? { above: true } : { hide: true }); if (d) placed.push(shift(r, d))
  }
  return give
}
function spot(r, blocks, others, view, M) {
  const all = [...blocks, ...others], tries = all.flatMap(b => [{ x: b.x - M.gap - r.w - r.x, y: 0 }, { x: b.x + b.w + M.gap - r.x, y: 0 }, { x: 0, y: b.y - M.gap - r.h - r.y }, { x: 0, y: b.y + b.h + M.gap - r.y }])
  return tries.filter(d => { const n = shift(r, d); return inside(n, view) && !all.some(b => hits(b, n)) }).sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0] ?? null
}
// 这些格子的基准眼下在不在动（还没出发的不算）
export const moving = (cells, t) => cells.some(c => { const b = c.base, s = c.engine.time(c, t); return (b.prev ? (s < b.t0 ? b.prev : b.next) : b).rest > s })
// 照安排动：goal 是 id → [[格子, 终点, 选项], …]。每样从眼下接着走，到点出发；整批同一刻定下
export const perform = (engine, action, plan, goal) => engine.batch(() => { if (engine.runner) engine.runner.leads = new Set([plan.leader, plan.trigger].filter(Boolean)) // 带头的和被点的，东西再多也先交给浏览器
  for (const id in goal) for (const [cell, to, o] of goal[id]) action.to(cell, to, { ...o, delay: plan.delay[id] ?? plan.scene.delay }) })
