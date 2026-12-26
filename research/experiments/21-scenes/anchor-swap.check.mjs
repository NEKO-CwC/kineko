export const title = '主视觉的整套规矩当场换掉：拍子 → 明度 → 音量', title_en = 'The leader\'s whole set of manners replaced while running', by = 'authors', verdict = 'all'
export const awkward = '换规矩时要分清“刚来”和“本来就在”，不然入场会重放一遍'
export default async ({ run, watch, jump, sleep, ok, within, still }) => {
  const see = () => run(() => ({ x: probe.css(s.disc.node, 'translate')[0], y: probe.css(s.disc.node, 'translate')[1], o: probe.css(s.disc.node, 'opacity')[0], r: probe.css(s.disc.node, 'rotate')[0], sc: probe.css(s.disc.node, 'scale'), f: probe.css(s.disc.node, 'filter')[0] }))
  await run(() => { s.come() }); await sleep(800)
  still('拍子换成明度，当场不跳', await jump(s => s.swap(S.onLuma))); await watch(700)
  await run(() => { s.cover() }); await watch(900); const a = await see()
  ok('明度这套：暗到 0.4 时亮度 1.48，留在原地，淡到 0.3', Math.abs(a.f - 1.48) < 0.01 && Math.abs(a.x) < 0.5 && Math.abs(a.o - 0.3) < 0.01, a)
  still('盖着的时候再换成音量，当场不跳', await jump(s => s.swap(S.onVolume)))
  await sleep(900); const rows = await watch(700, s => ({ sc: probe.css(s.disc.node, 'scale') })), loud = t => 0.5 + 0.5 * Math.sin(t / 130)
  within('音量这套：高矮跟着音量，逐帧', Math.max(...rows.map(r => Math.abs(r.sc[1] - 0.8 - 0.4 * loud(r.t)))), 0.002)
  within('音量这套：胖瘦反着来，逐帧', Math.max(...rows.map(r => Math.abs(r.sc[0] - 1.2 + 0.4 * loud(r.t)))), 0.002)
  const b = await see(); ok('盖住的态度也换了：挪到 -300，转 90 度，不淡', Math.abs(b.x + 300) < 0.5 && Math.abs(b.r - 90) < 0.2 && b.o > 0.99, b)
  await run(() => { s.uncover() }); await sleep(700); await run(() => { s.leave() }); await watch(900); const c = await see(); ok('要走的态度也换了：缩没了', c.sc[0] < 0.005, c)
  await run(() => { s.come() }); await sleep(900); still('换回拍子，当场不跳', await jump(s => s.swap(S.onBeat))); await watch(700)
}
