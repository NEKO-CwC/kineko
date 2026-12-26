export const title = '圆盘跟拍子，光标跟着明暗', title_en = 'A disc on the beat, a cursor that brightens with it', by = 'authors', verdict = 'all'
export const awkward = '相位是绕圈的数，要写 change: now 接进来，不然头半秒带着残差'
const hit = p => p < 0.15 ? p / 0.15 : ((1 - p) / 0.85) ** 2, at = t => hit(t / 500 - Math.floor(t / 500)), worst = (rows, f) => Math.max(...rows.map(r => Math.abs(f(r))))
export default async ({ page, run, watch, jump, asleep, sleep, ok, within, still }) => {
  await run(() => { s.come() }); await sleep(700)
  const rows = await watch(1100, s => ({ disc: probe.css(s.disc.node, 'scale')[0], cur: probe.css(s.cursor.node, 'filter')[0], td: probe.when(s.disc.cell('scale')), tc: probe.when(s.cursor.cell('brightness')) }))
  within('圆盘缩放 = 1 + 6% × 这一拍的起落，逐帧', worst(rows, r => r.disc - 1 - 0.06 * at(r.td)), 0.002)
  within('光标亮度读同一个值，逐帧', worst(rows, r => r.cur - 0.5 - 0.5 * at(r.tc)), 0.012)
  await page.mouse.move(900, 500); await run(async () => { await probe.after(); await probe.after() })
  const pos = await run(() => probe.css(s.cursor.node, 'translate')); ok('鼠标动了，两帧以内光标到位', pos[0] === 900 && pos[1] === 500, pos)
  const rest = await asleep(500), kinds = await run(() => s.R.report().filter(g => g.path === 'comp' && g.kinds.includes('loop')).length)
  ok('鼠标不动时循环睡着，拍子照走', rest.asleep && kinds >= 2, { asleep: rest.asleep, 交给浏览器的: kinds })
  await run(() => { s.cover() }); await sleep(110); still('盖到一半收回，画面不跳', await jump(s => s.uncover()))
  await sleep(120); await run(() => { s.cover() }); await watch(900)
  const covered = await run(() => ({ x: probe.css(s.disc.node, 'translate')[0], back: probe.css(s.back.node, 'filter')[0] }))
  ok('盖住以后圆盘挪到 -440，背景暗到 0.4', Math.abs(covered.x + 440) < 0.5 && Math.abs(covered.back - 0.4) < 0.01, covered)
  await run(() => { s.uncover() }); await sleep(700); await run(() => { s.leave() }); await sleep(100); still('走到一半又来，画面不跳（不透明度从头来，除外）', await jump(s => s.swap(S.onBeat)))
  await sleep(700); const gone = await run(() => probe.css(s.disc.node, 'opacity')[0]); ok('走了以后看不见', gone < 0.005, gone)
  const off = await jump(s => { s.E.begin({ name: '故意跳' }).to(s.disc.cell('y'), 0, { from: 50 }) }); ok('对照：故意让它跳 50 像素，探针量得出来', off.translate?.d > 45, off.translate?.d)
}
