// 把场景 1 里主视觉的整套规矩换掉：跟拍子，换成跟明度，再换成跟音量；来了、被盖住、要走也各换一套。
// 场景 1 的文件和内核都不动，这里只有两套新规矩。
import beatDisc from './beat-disc.js'

// ---- 动效 ----
export const loud = t => 0.5 + 0.5 * Math.sin(t / 130) // 假装是声卡：此刻多响
export const onLuma = {
  follow(a, { disc, pulse, luma }) {
    a.rule({ on: pulse, op: 'add', inputs: [luma], fn: l => 1 - l }) // 越暗，劲头越足
    a.rule({ on: disc.cell('brightness'), op: 'mul', inputs: [pulse], fn: p => 1 + 0.8 * p })
  },
  come(a, { disc }, fresh) {
    a.to(disc.cell('y'), 0, fresh ? { from: -600 } : {}) //! 打断
    a.to(disc.cell('opacity'), 1)
  },
  covered(a, { disc }) { a.to(disc.cell('opacity'), 0.3) },
  leave(a, { disc }) { a.to(disc.cell('y'), -600) },
}
export const onVolume = {
  follow(a, { E, disc, pulse }) {
    const volume = E.value('volume')
    a.feed(volume, { read: loud })
    a.rule({ on: pulse, op: 'add', inputs: [volume], fn: v => v })
    a.rule({ on: disc.cell('scaleY'), op: 'mul', inputs: [pulse], fn: p => 0.8 + 0.4 * p, purpose: 'decor' })
    a.rule({ on: disc.cell('scaleX'), op: 'mul', inputs: [pulse], fn: p => 1.2 - 0.4 * p, purpose: 'decor' })
  },
  come(a, { disc }, fresh) {
    a.to(disc.cell('rotate'), 0, fresh ? { from: -180 } : {}) //! 打断
    a.to(disc.cell('opacity'), 1)
  },
  covered(a, { disc }) { a.to(disc.cell('x'), -300); a.to(disc.cell('rotate'), 90) },
  leave(a, { disc }) { a.to(disc.cell('scale'), 0) },
}
export { onBeat } from './beat-disc.js'
export default root => beatDisc(root)
