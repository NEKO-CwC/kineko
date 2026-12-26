// 试做时手写的一份：改终点时旧的走法不动，差的那一截另起一条，起点交给浏览器。试通以后做进了内核第 4 版（run.js 的 #bend），这份留着对照。
//   同一条弹簧（临界阻尼，同一个 K），“从眼下的位置和速度转向新终点”恰好等于“旧的走法 + 差值 × 从静止出发的那条曲线”。
//   所以改向不用读位置和速度；新的一截晚多久上屏，画面都只是晚一点转弯，不会跳。
// 位置有三个槽：外层的 translate、transform，里层的 translate。第一个放已经上屏的走法，另两个放刚加的
import { K, spring } from '../../kernel/motion.js'
import { CURVE, SPAN } from '../../kernel/compile.js'

const px = (x, y) => `${+x.toFixed(3)}px ${+y.toFixed(3)}px`, now = () => document.timeline.currentTime
export class Two {
  // outer、inner 是引擎自己套的两层盒子
  constructor(outer, inner) { this.slots = [[outer, 'translate', px], [outer, 'transform', (x, y) => `translate(${+x.toFixed(3)}px, ${+y.toFixed(3)}px)`], [inner, 'translate', px]]; this.to = [0, 0]; this.main = null; this.old = { x: spring({ from: 0, to: 0, t0: 0 }), y: spring({ from: 0, to: 0, t0: 0 }) }; this.adds = []; this.steps = [] }
  // 浏览器已经说了从几时开始的，并进旧的走法：同一个时间函数，早晚换上去画面都一样
  fold(t) {
    const done = this.adds.filter(a => a.anim.startTime !== null); if (!done.length) return false
    for (const a of done.sort((p, q) => p.anim.startTime - q.anim.startTime)) { const s = a.t0 = a.anim.startTime; for (const [k, d] of [['x', a.d[0]], ['y', a.d[1]]]) { const o = this.old[k]; this.old[k] = spring({ from: o.at(s), v: o.vel(s), to: o.to + d, t0: s, eps: .02 }) } }
    this.adds = this.adds.filter(a => !done.includes(a)); this.gone = done; return true
  }
  play(t) { // 旧的走法从 t 起重放一遍，写明起点
    const [n, css, f] = this.slots[0], N = 90, L = 900, was = this.main; this.main = n.animate(Array.from({ length: N + 1 }, (_, i) => ({ [css]: f(this.old.x.at(t + i * L / N), this.old.y.at(t + i * L / N)) })), { duration: L, fill: 'both' }); this.main.startTime = t; was?.cancel()
  }
  go(x, y) {
    const t = now(), d = [x - this.to[0], y - this.to[1]]; this.to = [x, y]; if (this.fold(t)) { this.play(t); for (const a of this.gone) a.anim.cancel() }
    const slot = this.slots.findIndex((_, i) => i && !this.adds.some(a => a.slot === i)); if (slot < 0) { const a = this.adds.at(-1), sum = [a.d[0] + d[0], a.d[1] + d[1]]; this.full = (this.full ?? 0) + 1; a.anim.cancel(); this.adds.pop(); this.steps = this.steps.filter(s => s !== a); return this.add(a.slot, sum) } // 槽都占着、又都还没开始：并进最后一条
    this.add(slot, d)
  }
  add(slot, d) { const [n, css, f] = this.slots[slot], a = { slot, d, t0: null, anim: n.animate([{ [css]: f(0, 0) }, { [css]: f(...d) }], { duration: SPAN, easing: CURVE, fill: 'both' }) }; this.adds.push(a); this.steps.push(a) }
  book() { return this.steps.map(a => ({ d: a.d, t0: a.t0 ?? a.anim.startTime })) } // 账：每一截走多远、几时开始
  stop() { this.main?.cancel(); for (const a of this.adds) a.anim.cancel(); this.adds = []; this.steps = []; this.main = null; this.to = [0, 0]; this.old = { x: spring({ from: 0, to: 0, t0: 0 }), y: spring({ from: 0, to: 0, t0: 0 }) } }
}
