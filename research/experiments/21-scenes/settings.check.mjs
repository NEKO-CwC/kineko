export const title = '打开设置，全场让位', title_en = 'Opening settings: the whole page makes room', by = 'authors', verdict = 'all'
export const awkward = '挪到哪、返回时谁先谁后要应用自己接到格子上；coordinate 只给数'
const see = s => Object.fromEntries([...Object.keys(s.el)].map(k => [k, probe.css(s.el[k].node, 'translate')]))
export default async ({ run, watch, jump, asleep, sleep, ok, within, still }) => {
  const w = watch(1200, see); await sleep(60); const t0 = await run(() => { s.show(); return s.open.base.t0 }), rows = await w
  const plan = await run(() => s.plan), delay = plan.delay; ok('带头的是主视觉', plan.leader === 'disc', delay)
  const last = rows.at(-1), start = {}; for (const k in delay) if (last[k] && Math.hypot(...last[k]) > 1) start[k] = rows.find(r => Math.hypot(...r[k]) > 0.02 * Math.hypot(...last[k]))?.t - t0
  within('每样真的动起来的时刻，和定下的差多少（毫秒）', Math.max(...Object.keys(start).map(k => Math.abs(start[k] - delay[k] - 15))), 34, 'ms')
  const cards = [0, 1, 2, 3].map(i => 'card' + i); ok('主视觉先动，内容隔 50 到 160 毫秒跟上', cards.every(k => delay[k] >= 50 && delay[k] <= 160 && start[k] > start.disc + 30), start)
  const end = await run(() => { const r = e => e.getBoundingClientRect(), p = r(s.panel.node), out = {}; for (const k in s.el) { const b = r(s.el[k].node); out[k] = { x: b.x, y: b.y, hit: b.right > p.x && b.x < p.right, o: +getComputedStyle(s.el[k].node).opacity } } const g = r(s.el.gear.node); return { out, panel: p.x, gear: document.elementFromPoint(g.x + 24, g.y + 24).id, back: probe.css(s.back.node, 'filter')[0] } })
  ok('面板到位，没有一样被它压着', Math.abs(end.panel - 880) < 0.5 && Object.values(end.out).every(b => !b.hit || b.o < 0.01), Object.entries(end.out).filter(([, b]) => b.hit).map(([k]) => k).join(' '))
  ok('被让开的按钮还点得到，背景暗到 0.4', end.gear === 'gear' && Math.abs(end.back - 0.4) < 0.01, { 点到: end.gear, 背景: end.back })
  await run(() => { s.hide() }); await watch(900)
  await run(() => { s.show() }); await sleep(95); still('开到一半就关，当场不跳', await jump(s => s.hide())); await watch(1000)
  const home = await run(see.toString().replace(/^/, '(') + ')(s)'); within('全部回到原处（像素）', Math.max(...Object.values(home).map(v => Math.hypot(...v))), 0.5, 'px')
  const rest = await asleep(500); ok('停稳以后循环睡了', rest.asleep, rest)
}
