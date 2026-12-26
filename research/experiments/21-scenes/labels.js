// 外部出题：五张挤在一起的行情价签，该谁让位。值：五个圆点的高度，B 的高。价签的位置是这六个数一起解出来的。
import { Engine } from '../../kernel/model.js'
import { func } from '../../kernel/motion.js'
import { Runner } from '../../kernel/run.js'

const TOP = 104, BOTTOM = 696, GAP = 8, COLORS = ['#c33', '#36c', '#393', '#a3a', '#c80']
export default function labels(root) {
  // ---- 页面 ----
  root.innerHTML = `<style>
    body { margin: 0 } body * { position: fixed; box-sizing: border-box } .plot { left: 100px; top: ${TOP}px; width: 1080px; height: 592px; background: #f4f4f4 }
    .dot { left: 996px; top: -4px; width: 8px; height: 8px; border-radius: 50% } .tag { left: 1040px; top: 0; width: 120px; height: 32px; color: #fff }
    #more { left: 200px; top: 40px; width: 80px; height: 32px }
  </style><div class="plot"></div><button id="more">明细</button>
  ${COLORS.map((c, i) => `<div class="dot" style="background:${c}"></div><div class="tag" style="background:${c}">${'ABCDE'[i]}</div>`).join('')}`
  const dots = [...root.querySelectorAll('.dot')], tags = [...root.querySelectorAll('.tag')]
  // ---- 动效 ----
  const E = new Engine(), R = new Runner(E), feed = E.begin({ name: '行情' })
  E.prop('height', { eps: 0.05, write: (node, x) => { node.style.height = x + 'px' } })
  const y = COLORS.map((_, i) => E.value('y' + i, { initial: 200 + 100 * i, eps: 0.02 })), tall = E.value('tall', { initial: 32, eps: 0.02 })
  // 五张一起排：离各自圆点的距离平方和最小，不重叠，不出边。相邻的挤到一起就并成一堆，整堆取平均
  function arrange(want, h) {
    const o = [0]; for (let i = 1; i < 5; i++) o[i] = o[i - 1] + (h[i - 1] + h[i]) / 2 + GAP //! 冲突
    const heaps = [], mean = p => p.sum / p.n //! 冲突
    want.forEach((w, i) => { //! 冲突
      heaps.push({ sum: w - o[i], n: 1 }) //! 冲突
      while (heaps.length > 1 && mean(heaps.at(-2)) > mean(heaps.at(-1))) { const b = heaps.pop(); heaps.at(-1).sum += b.sum; heaps.at(-1).n += b.n } //! 冲突
    }) //! 冲突
    const lo = TOP + h[0] / 2, hi = BOTTOM - h[4] / 2 - o[4] //! 冲突
    return heaps.flatMap(p => Array(p.n).fill(mean(p))).map((z, i) => Math.min(Math.max(z, lo), hi) + o[i]) //! 冲突
  }
  const high = b => [32, b, 32, 32, 32]
  E.batch(() => COLORS.forEach((_, i) => {
    const dot = E.element('dot' + i, { group: 'chart' }).attach(dots[i]), tag = E.element('tag' + i, { group: 'chart' }).attach(tags[i])
    feed.rule({ on: dot.cell('y'), op: 'add', inputs: [y[i]], fn: v => v, change: 'now' })
    feed.rule({ on: tag.cell('y'), op: 'add', inputs: [...y, tall], fn: (...v) => arrange(v.slice(0, 5), high(v[5]))[i] - high(v[5])[i] / 2, change: 'now' })
    if (i === 1) feed.rule({ on: tag.cell('height'), op: 'add', inputs: [tall], fn: h => h, change: 'now' })
  }))
  const glide = (cell, to, ms) => { // 匀速走到，从眼下出发
    const t0 = E.now(), from = cell.y(t0) //! 打断
    feed.feed(cell, func(t => from + (to - from) * Math.min(1, Math.max(0, (t - t0) / ms)), { rest: t0 + ms }))
  }
  root.querySelector('#more').addEventListener('click', () => glide(tall, 64, 600))
  return { E, R, dots, tags, quote(to) { E.batch(() => to.forEach((v, i) => glide(y[i], v, 2000))) } }
}
