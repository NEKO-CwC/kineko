// 圆盘跟拍子，光标跟着明暗。
// 值：beat 这一拍走到几成；pulse 眼下的劲头；cover 盖上来几成；luma 全场多亮。谁给 pulse 供数，由主视觉那套规矩定。
import { Engine } from '../../kernel/model.js'
import { cycle } from '../../kernel/motion.js'
import { Runner } from '../../kernel/run.js'

// ---- 动效：主视觉的整套规矩。跟着什么走，来了、被盖住、要走各怎么做。换一套就传别的，下面一行不用改 ----
const hit = p => p < 0.15 ? p / 0.15 : ((1 - p) / 0.85) ** 2 // 一拍里的起落：先冲上去，再慢慢退
export const onBeat = {
  follow(a, { disc, beat, pulse }) {
    a.rule({ on: pulse, op: 'add', inputs: [beat], fn: hit })
    a.rule({ on: disc.cell('scale'), op: 'mul', inputs: [pulse], fn: p => 1 + 0.06 * p, purpose: 'decor' })
  },
  come(a, { disc }, fresh) {
    a.to(disc.cell('scale'), 1, fresh ? { from: 0.6 } : {}) //! 打断
    a.to(disc.cell('opacity'), 1, fresh ? { from: 0 } : {}) //! 打断
  },
  covered(a, { disc }) { a.to(disc.cell('scale'), 0.5); a.to(disc.cell('x'), -440) },
  leave(a, { disc }) { a.to(disc.cell('scale'), 1.3); a.to(disc.cell('opacity'), 0) },
}

export default function beatDisc(root, manners = onBeat) {
  // ---- 页面 ----
  root.innerHTML = `<style>
    body { margin: 0; overflow: hidden } body > * { position: fixed }
    .back { inset: 0; background: #7aa2d8; will-change: filter }
    .disc { left: 520px; top: 280px; width: 240px; height: 240px; border-radius: 50%; background: #e25; opacity: 0; will-change: translate, scale }
    .sheet { left: 640px; top: 0; width: 640px; height: 800px; background: #fff; will-change: translate }
    .cursor { left: -12px; top: -12px; width: 24px; height: 24px; border-radius: 50%; background: #ff0; pointer-events: none; will-change: translate }
  </style><div class="back"></div><div class="disc"></div><div class="sheet"></div><div class="cursor"></div>`
  const $ = s => root.querySelector(s), mouse = { x: 640, y: 700 }
  addEventListener('pointermove', e => { mouse.x = e.clientX; mouse.y = e.clientY })
  // ---- 动效 ----
  const E = new Engine(), R = new Runner(E), host = E.begin({ name: '全局' })
  const beat = E.value('beat'), pulse = E.value('pulse'), cover = E.value('cover'), luma = E.value('luma', { initial: 1 })
  const disc = E.element('disc', { role: 'anchor' }).attach($('.disc')), cursor = E.element('cursor').attach($('.cursor'))
  const back = E.element('back', { role: 'backdrop' }).attach($('.back')), sheet = E.element('sheet', { role: 'primary' }).attach($('.sheet'))
  const wake = cb => { addEventListener('pointermove', cb); return () => removeEventListener('pointermove', cb) }
  E.batch(() => {
    host.feed(beat, cycle(500), { change: 'now' })
    host.rule({ on: luma, op: 'mul', inputs: [cover], fn: c => 1 - 0.6 * c })
    host.rule({ on: back.cell('brightness'), op: 'mul', inputs: [luma], fn: l => l })
    host.rule({ on: sheet.cell('x'), op: 'add', inputs: [cover], fn: c => 640 * (1 - c), change: 'now' })
    host.rule({ on: cursor.cell('brightness'), op: 'mul', inputs: [pulse], fn: p => 0.5 + 0.5 * p, purpose: 'decor' })
    host.feed(cursor.cell('x'), { read: () => mouse.x, wake }, { change: 'now' })
    host.feed(cursor.cell('y'), { read: () => mouse.y, wake }, { change: 'now' })
  })
  // 主视觉的几种态度，各是一个有头有尾的动作，照眼下这套规矩来
  const on = {}, all = { E, disc, beat, pulse, luma }; let sheetOpen = null
  const quit = name => { on[name]?.end(); delete on[name] } //! 其他
  const enter = (name, fresh = true) => { const old = on[name]; on[name] = E.begin({ name }); manners[name](on[name], all, fresh); old?.end() } //! 其他
  enter('follow')
  return {
    E, R, disc, cursor, back, luma, pulse,
    come() { E.batch(() => { quit('leave'); enter('come') }) },
    leave() { E.batch(() => enter('leave')) },
    cover() { E.batch(() => { sheetOpen = E.begin({ name: '盖上来' }); sheetOpen.to(cover, 1); enter('covered') }) },
    uncover() { E.batch(() => { sheetOpen?.end(); quit('covered') }) },
    swap(next) { E.batch(() => { manners = next; for (const name of Object.keys(on)) enter(name, false) }) }, // 整套规矩当场换掉
  }
}
