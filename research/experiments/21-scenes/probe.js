// 查条件用的探针，由驱动塞进页面，不算应用代码。只读，不改内核里的任何东西。
// 每一帧画完以后读一遍：页面上实际的样式，和内核里同一刻的数。
(() => {
  const num = s => (s.match(/-?\d*\.?\d+(?:e-?\d+)?/g) ?? []).map(Number)
  const READ = {
    translate: cs => { const v = cs.translate === 'none' ? [0, 0] : num(cs.translate); return [v[0], v[1] ?? 0] },
    scale: cs => { const v = cs.scale === 'none' ? [1] : num(cs.scale); return [v[0], v[1] ?? v[0]] },
    rotate: cs => [cs.rotate === 'none' ? 0 : num(cs.rotate)[0]],
    opacity: cs => [+cs.opacity],
    filter: cs => [cs.filter === 'none' ? 1 : num(cs.filter)[0]],
  }
  const WANT = {
    translate: v => [v.x ?? 0, v.y ?? 0],
    scale: v => [(v.scale ?? 1) * (v.scaleX ?? 1), (v.scale ?? 1) * (v.scaleY ?? 1)],
    rotate: v => [v.rotate], opacity: v => [v.opacity], filter: v => [v.brightness],
  }
  const css = (node, name) => READ[name](getComputedStyle(node))
  // 画出来的格子按“元素的一个 CSS 属性”收在一起
  function slots(E) {
    const out = []
    for (const e of E.elements.values()) {
      if (!e.node?.isConnected) continue
      const by = {}; for (const c of e.cells.values()) if (c.css) (by[c.css] ??= []).push(c)
      for (const name in by) out.push({ key: e.key, node: e.node, name, cells: by[name] })
    }
    return out
  }
  // tl：交给浏览器放的那些，页面眼下画的是哪一刻：文档时间轴的时刻；刚换上、还没到起点的，停在起点
  const when = cell => Math.max(document.timeline.currentTime, s.R.slot(cell).anim?.startTime ?? 0)
  const want = (E, s, t, tl = t) => WANT[s.name](Object.fromEntries(s.cells.map(c => [c.name, c.y(c.path === 'comp' ? tl : E.time(c, t))])))
  const worse = (off, name, a, b, who) => { const d = Math.max(...a.map((x, i) => Math.abs(x - b[i]))); if (!(d <= (off[name]?.d ?? -1))) off[name] = { d, who, page: a, kernel: b } }
  const after = () => new Promise(r => requestAnimationFrame(ts => { const c = new MessageChannel(); c.port1.onmessage = () => r(ts); c.port2.postMessage(0) }))
  const seen = new Set()
  const cellsOf = E => [...E.values.values(), ...[...E.elements.values()].flatMap(e => [...e.cells.values()])]
  const collect = () => { if (window.s) for (const c of cellsOf(s.E)) for (const r of c.rules) seen.add(r) }
  setInterval(collect, 25)
  // 是不是一次线性换算：在几种大小的范围里随机取两点，中点处的数是不是两头的平均
  function affine(fn, n) {
    const f = v => [].concat(fn(...v))
    for (const size of [1, 10, 1000]) for (let k = 0; k < 40; k++) {
      const a = Array.from({ length: n }, () => (Math.random() * 2 - 1) * size), b = a.map(() => (Math.random() * 2 - 1) * size)
      const A = f(a), B = f(b), M = f(a.map((x, i) => (x + b[i]) / 2))
      if (M.some((x, i) => !(Math.abs(x - (A[i] + B[i]) / 2) <= 1e-6 * Math.max(1, Math.abs(A[i]), Math.abs(B[i]))))) return false
    }
    return true
  }
  // 两帧之间最长隔了多久：机器有没有空给页面画
  let last = 0; const beat = t => { if (last && window.ready) probe.gap = Math.max(probe.gap, t - last); last = t; requestAnimationFrame(beat) }; requestAnimationFrame(beat)
  window.probe = {
    css, after, when, off: {}, gap: 0, ahead: 0,
    // 连着读 ms 毫秒，每帧一行。pick(s, t) 还这一帧要另外记的数
    async watch(ms, pick = () => ({})) {
      const rows = [], end = performance.now() + ms
      while (performance.now() < end) {
        const t = await after(); collect()
        for (const x of slots(s.E)) { const page = css(x.node, x.name); worse(this.off, x.name, page, want(s.E, x, t, when(x.cells[0])), x.key + ' @' + t.toFixed(1)) }
        const row = pick(s, t), tl = document.timeline.currentTime; this.ahead = Math.max(this.ahead, tl - t); rows.push({ t, tl, ...row })
      }
      return rows
    },
    // 做一件事，画面当场跳了多少：做之前按内核算出此刻该在哪，做完马上读页面
    jump(fn) {
      const t = performance.now(), before = slots(s.E).map(x => ({ ...x, w: want(s.E, x, t), next: want(s.E, x, t + 1), was: css(x.node, x.name) })), off = {}
      fn(s); const took = performance.now() - t // 做这件事本身花了一点时间，这段时间里该走的不算跳；页面上没变的也不算（它还停在上一帧）
      for (const x of before) if (x.node.isConnected) worse(off, x.name, css(x.node, x.name).map((v, i) => { if (v === x.was[i]) return x.w[i]; const d = v - x.w[i], own = Math.abs(x.next[i] - x.w[i]) * took; return x.w[i] + Math.sign(d) * Math.max(0, Math.abs(d) - own) }), x.w, x.key)
      collect(); return off
    },
    // 停稳以后循环睡不睡：先等它自己停，最多 wait 毫秒，再看 ms 毫秒里跑没跑
    async asleep(ms = 600, wait = 2500) {
      const from = performance.now(); while (s.R.raf && performance.now() - from < wait) await new Promise(r => setTimeout(r, 20))
      const took = performance.now() - from, n = s.R.frames; await new Promise(r => setTimeout(r, ms))
      return { asleep: !s.R.raf && s.R.frames === n, took }
    },
    count() {
      collect(); const fns = new Map(); for (const r of seen) { const k = r.op + ' ' + r.fn; if (!fns.has(k)) fns.set(k, { op: r.op, inputs: r.inputs.length, src: String(r.fn), affine: affine(r.fn, r.inputs.length), used: 0 }); fns.get(k).used++ }
      const known = ['x', 'y', 'scale', 'scaleX', 'scaleY', 'rotate', 'opacity', 'brightness']
      return { values: s.E.values.size, elements: s.E.elements.size, rules: seen.size, actions: s.E.gen, fns: [...fns.values()], writes: Object.keys(s.E.props).filter(k => !known.includes(k)) }
    },
  }
})()
