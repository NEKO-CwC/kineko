export const title = '一排 24 根柱子跟音量', title_en = 'Twenty-four bars on live volume bands', by = 'authors', verdict = 'all'
export const awkward = '一个现场来源只给一个数，24 个频段要应用自己记这一帧读过没有'
const band = (i, t) => 0.5 + 0.5 * Math.sin(t / (90 + 17 * i) + i), read = s => ({ b: s.bars.map(b => probe.css(b.node, 'scale')[1]) })
export default async ({ run, watch, jump, asleep, sleep, ok, within, still }) => {
  still('开始播放那一下不跳', await jump(s => s.play())); await sleep(800)
  const rows = await watch(900, read)
  within('24 根逐帧等于各自频段这一刻的数', Math.max(...rows.flatMap(r => r.b.map((x, i) => Math.abs(x - 0.04 - 0.96 * band(i, r.t))))), 0.002)
  ok('读了够多帧', rows.length >= 30, rows.length + ' 帧')
  await run(() => { s.E.quiet(true) }); await sleep(800); const calm = (await watch(100, read)).at(-1).b; within('减少动态时全部停在矮的那头', Math.max(...calm.map(x => Math.abs(x - 0.04))), 0.002)
  await run(() => { s.E.quiet(false) }); await sleep(800); still('暂停那一下不跳', await jump(s => s.pause()))
  await watch(900); const rest = await asleep(500); ok('暂停以后循环睡了', rest.asleep, rest)
}
