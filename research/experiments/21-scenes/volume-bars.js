// 一排柱子跟音量。值：24 个频段，各一个，每帧现读。
import { Engine } from '../../kernel/model.js'
import { Runner } from '../../kernel/run.js'

const N = 24
export const band = (i, t) => 0.5 + 0.5 * Math.sin(t / (90 + 17 * i) + i) // 假装是声卡：第 i 个频段此刻多响，0 到 1

export default function volumeBars(root) {
  // ---- 页面 ----
  root.innerHTML = `<style>
    body { margin: 0 } .bars { position: fixed; left: 80px; top: 200px; height: 400px; display: flex; gap: 8px }
    .bars i { width: 38px; height: 400px; background: #36c; transform-origin: 50% 100%; will-change: scale }
  </style><div class="bars">${'<i></i>'.repeat(N)}</div>`
  // ---- 动效 ----
  const E = new Engine(), R = new Runner(E), host = E.begin({ name: '全局' })
  const bars = [...root.querySelectorAll('i')].map((n, i) => E.element('bar' + i, { group: 'bars' }).attach(n))
  const volume = bars.map((_, i) => E.value('volume' + i))
  const now = new Float64Array(N); let at = -1
  const hear = t => { if (t !== at) { at = t; for (let i = 0; i < N; i++) now[i] = band(i, t) } } //! 其他
  E.batch(() => bars.forEach((b, i) => {
    host.to(b.cell('scaleY'), 0.04, { from: 0.04 })
    host.rule({ on: b.cell('scaleY'), op: 'add', inputs: [volume[i]], fn: v => 0.96 * v, purpose: 'decor' })
  }))
  let playing = null
  return {
    E, R, bars,
    play() { E.batch(() => { playing = E.begin({ name: '播放' }); volume.forEach((v, i) => playing.feed(v, { read: t => { hear(t); return now[i] } })) }) },
    pause() { playing?.end('暂停') },
  }
}
