// 全场挪动以后，让好位的、本来没挡住的，会不会又被推到盖上来的下面
const { coordinate, hits } = await import('../kernel/coordinate.js')
const view = { x: 0, y: 0, w: 1280, h: 800 }
const panel = { id: 'panel', role: 'primary', over: true, from: null, to: { x: 500, y: 0, w: 500, h: 800 } }
const near = { id: 'near', role: 'secondary', from: { x: 1005, y: 300, w: 200, h: 80 }, to: { x: 1005, y: 300, w: 200, h: 80 } }
const under = { id: 'under', role: 'secondary', from: { x: 940, y: 100, w: 200, h: 80 }, to: { x: 940, y: 100, w: 200, h: 80 } }
const p = coordinate({ items: [panel, near, under], trigger: 'panel', view })
console.log(JSON.stringify(p))
for (const i of [near, under]) { const g = p.give[i.id] ?? {}; const r = { ...i.to, x: i.to.x + (g.x ?? 0) + p.scene.x, y: i.to.y + (g.y ?? 0) }; console.log(i.id, 'give', JSON.stringify(g), 'x=', r.x, 'under panel', hits(panel.to, r), 'inside view', r.x >= 0 && r.x + r.w <= 1280) }
let n = 0, bad = 0, badGive = 0, badFree = 0, out = 0, split = 0, groups = 0
const R = (a, b) => a + Math.random() * (b - a)
for (let k = 0; k < 20000; k++) {
  const w = R(200, 700), c = { id: 'p', role: 'primary', over: true, from: null, to: { x: R(0, 1280 - w), y: R(0, 300), w, h: R(200, 500) } }
  const its = Array.from({ length: 10 }, (_, j) => { const w = R(60, 240), h = R(30, 140), r = { x: R(0, 1280 - w), y: R(0, 800 - h), w, h }; return { id: 's' + j, role: 'secondary', group: j < 3 ? 'g' : undefined, from: r, to: r } })
  const q = coordinate({ items: [c, ...its], view })
  for (const i of its) { const g = q.give[i.id]; if (g?.hide) continue; n++; const r = { ...i.to, x: i.to.x + (g?.x ?? 0) + q.scene.x, y: i.to.y + (g?.y ?? 0) }; if (hits(c.to, r)) { bad++; g ? badGive++ : badFree++ } if (g && (r.x < 0 || r.x + r.w > 1280)) out++ }
  const gs = its.slice(0, 3).map(i => q.give[i.id]); if (gs.some(Boolean)) { groups++; if (new Set(gs.map(g => JSON.stringify(g ?? null))).size > 1) split++ }
}
console.log({ visible: n, under_panel_after_shift: bad, of_which_moved_away: badGive, of_which_never_moved: badFree, pushed_out_of_view: out, groups_hit: groups, groups_torn: split })
