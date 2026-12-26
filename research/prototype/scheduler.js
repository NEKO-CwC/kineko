// 闲时的活：一片一片做，每片有上限；来了输入、滚动、切换，马上停。每种活一个单位要多久，边做边学
export class Budget {
  cost = new Map(); log = []
  constructor({ slice = 4 } = {}) { this.slice = slice }
  fit(kind, left) { const c = this.cost.get(kind); return c ? Math.max(1, Math.floor(this.slice * .8 / c)) : 1 }
  learn(kind, n, ms) { const one = ms / n, old = this.cost.get(kind); this.cost.set(kind, old ? (one > old ? one : old * .7 + one * .3) : one); this.log.push([kind, n, +ms.toFixed(2)]) } // 变贵立刻信，变便宜慢慢信
}
export class Idle {
  epoch = 0
  constructor(budget) { this.budget = budget; for (const t of ['pointerdown', 'wheel', 'keydown', 'touchstart']) addEventListener(t, () => this.stop(), { capture: true, passive: true }) }
  stop() { this.epoch++ }
  // work：生成器，每次交出 { kind, max, run(n) }，run 做 n 个单位
  async drain(work) {
    const mine = ++this.epoch
    for (const { kind, max = Infinity, run } of work) {
      await scheduler.postTask(() => {}, { priority: 'background' }); if (mine !== this.epoch || navigator.scheduling?.isInputPending?.()) return false
      const n = Math.min(max, this.budget.fit(kind)), t = performance.now(); performance.mark('slice'); const did = run(n) ?? n; this.budget.learn(kind, Math.max(1, did), performance.now() - t); performance.measure('闲片', 'slice')
    }
    return mine === this.epoch
  }
}
