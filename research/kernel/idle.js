// 闲时的活：一片一片做，每片有上限；来了输入、有东西在动，马上让开。谁都能交活，也能撤回。每种活一个单位要多久，边做边学
export class Idle {
  epoch = 0; cost = new Map(); log = []; jobs = []; busy = false
  constructor({ slice = 4 } = {}) { this.slice = slice; for (const t of ['pointerdown', 'wheel', 'keydown', 'touchstart']) globalThis.addEventListener?.(t, () => this.pause(), { capture: true, passive: true }) }
  fit(kind) { const c = this.cost.get(kind); return c ? Math.max(1, Math.floor(this.slice * .8 / c)) : 1 }
  learn(kind, n, ms) { const one = ms / n, old = this.cost.get(kind); this.cost.set(kind, old ? (one > old ? one : old * .7 + one * .3) : one); this.log.push([kind, n, +ms.toFixed(2)]) } // 变贵立刻信，变便宜慢慢信
  // work：生成器，每次交出 { kind, max, run(n) }，run 做 n 个单位，还做了几个。还一张票：cancel() 撤回，done 等它做完（撤回的还 false）
  add(work) { const job = { work, cancelled: false }; job.done = new Promise(r => { job.finish = r }); job.cancel = () => { job.cancelled = true; this.jobs = this.jobs.filter(j => j !== job); job.finish(false) }; this.jobs.push(job); this.#go(); return job }
  pause(ms = 120) { this.epoch++; clearTimeout(this.again); this.again = setTimeout(() => this.#go(), ms) }
  async #go() {
    if (this.busy) return; this.busy = true; const mine = this.epoch
    while (this.jobs.length && mine === this.epoch) {
      await scheduler.postTask(() => {}, { priority: 'background' }); if (mine !== this.epoch || navigator.scheduling?.isInputPending?.()) break
      const job = this.jobs[0]; if (!job) break; const { value, done } = job.work.next(); if (done) { this.jobs.shift(); job.finish(true); continue }
      const n = Math.min(value.max ?? Infinity, this.fit(value.kind)), t = performance.now(), did = value.run(n) ?? n; this.learn(value.kind, Math.max(1, did), performance.now() - t)
    }
    this.busy = false; if (this.jobs.length && mine !== this.epoch) { clearTimeout(this.again); this.again = setTimeout(() => this.#go(), 120) }
  }
}
