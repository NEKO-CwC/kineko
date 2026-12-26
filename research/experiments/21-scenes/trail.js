// 外部出题：送货车掉头后，身后的三个点在哪里。值：每辆车一个里程；尾点是里程的函数，去查走过的路。
import { Engine } from '../../kernel/model.js'
import { func } from '../../kernel/motion.js'
import { Runner } from '../../kernel/run.js'

export default function trail(root) {
  // ---- 页面 ----
  root.innerHTML = `<style>
    body { margin: 0 } .map { position: fixed; left: 160px; top: 100px; width: 960px; height: 600px; background: #eee }
    .dot { position: fixed; left: 0; top: 0; border-radius: 50%; will-change: translate }
  </style><div class="map"></div>`
  const dot = (size, color) => {
    const n = root.appendChild(document.createElement('div')); n.className = 'dot'
    n.style.cssText = `width:${size}px;height:${size}px;margin:${-size / 2}px;background:${color}`
    return n
  }
  // ---- 动效 ----
  const E = new Engine(), R = new Runner(E)
  function vehicle(id) {
    const miles = E.value('miles' + id), act = E.begin({ name: '车 ' + id }), dots = {}
    const way = [{ at: 0, x: 300, y: 220 }] //! 其他
    const point = d => { // 里程 d 在路上的哪里
      let i = way.length - 1; while (i > 0 && way[i].at > d) i-- //! 其他
      const a = way[i], b = way[i + 1] ?? a, k = b === a ? 0 : Math.max(0, (d - a.at) / (b.at - a.at)) //! 其他
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k } //! 其他
    }
    E.batch(() => {
      for (const [name, back, size, color] of [['P300', 300, 10, '#888'], ['P200', 200, 12, '#6af'], ['P100', 100, 14, '#036'], ['car', 0, 20, '#05f']]) {
        const el = dots[name] = E.element(id + name, { group: id }).attach(dot(size, color))
        for (const axis of ['x', 'y']) act.rule({ on: el.cell(axis), op: 'add', inputs: [miles], fn: d => point(d - back)[axis], change: 'now' })
        if (back) act.rule({ on: el.cell('opacity'), op: 'mul', inputs: [miles], fn: d => d >= back ? 1 : 0, change: 'now' })
      }
    })
    return {
      dots,
      go(x, y, ms = 1200) {
        const t0 = E.now(), d = miles.y(t0), here = point(d), len = Math.hypot(x - here.x, y - here.y)
        while (way.at(-1).at > d) way.pop() //! 打断
        way.push({ at: d, ...here }, { at: d + len, x, y }) //! 其他
        act.feed(miles, func(t => d + len * Math.min(1, Math.max(0, (t - t0) / ms)), { rest: t0 + ms }), { change: 'now' })
      },
    }
  }
  return { E, R, a: vehicle('甲'), b: vehicle('乙') }
}
