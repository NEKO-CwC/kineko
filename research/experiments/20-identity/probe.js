// 在页面里看：组件实例、节点、打到一半的字，换没换、丢没丢
import { CARDS } from './parts.jsx'

const K = 14 / 1000, IDS = ['disc', ...CARDS]
const rand = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
let random = rand(1)
const last = new Map() // 每样东西上一次看见时的样子

export const probe = {
  bubbled: 0, pick: 'card3', expect: {}, waiting: [], steps: [], count: null, watch: null,
  inB: id => CARDS.indexOf(id) % 2 === 0, // B 只放一半的卡片
  seed(n) { random = rand(n); this.count = { looks: 0, seen: 0, instance_swaps: { disc: 0, card: 0 }, node_swaps: { disc: 0, card: 0 }, text_lost: { disc: 0, card: 0 }, count_lost: { disc: 0, card: 0 }, clock_reset: 0, spin_restarted: 0 }; this.steps = []; last.clear(); this.look('start') },
  shuffle: list => { const a = [...list]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a },
  // 每次按下顶上的按钮记一笔：上一次改动走到了几成
  mark(what) { const now = performance.now(), s = now - (this.at ?? -1e9); this.steps.push({ do: what, after_ms: +s.toFixed(1), progress: s > 5000 ? 1 : +(1 - (1 + K * s) * Math.exp(-K * s)).toFixed(3) }); this.at = now },
  load() { return new Promise(done => this.waiting.push(done)) }, // 内容什么时候到，由跑实验的人定
  find: id => document.querySelector(`[data-me="${id}"]`),
  state(id) {
    const node = this.find(id); if (!node) return null
    const input = node.querySelector('input'), button = node.querySelector('button'), spin = node.querySelector('.spin')?.getAnimations()[0]
    return { node, input, button, born: node.dataset.born, text: input.value, clicks: +button.textContent, clock: +(node.querySelector('output')?.textContent ?? 0), spin, spun: spin?.currentTime ?? 0, focus: document.activeElement === input, sel: [input.selectionStart, input.selectionEnd, input.selectionDirection].join() }
  },
  look(label) {
    const c = this.count, out = {}; c.looks++
    for (const id of IDS) {
      const s = this.state(id), was = last.get(id), kind = id === 'disc' ? 'disc' : 'card'; if (!s) { out[id] = null; continue }
      c.seen++; if (was) { if (was.born !== s.born) c.instance_swaps[kind]++; if (was.node !== s.node || was.input !== s.input || was.button !== s.button) c.node_swaps[kind]++; if (s.clock < was.clock) c.clock_reset++; if (s.spin && (was.spin !== s.spin || s.spun < was.spun)) { c.spin_restarted++; (c.spin_at ??= []).push(label) } }
      const want = this.expect[id]; if (want) { if (s.text !== want.text) c.text_lost[kind]++; if (s.clicks !== want.clicks) c.count_lost[kind]++ }
      last.set(id, s); out[id] = { born: s.born, text: s.text, clicks: s.clicks, focus: s.focus, sel: s.sel }
    }
    return { label, ...out }
  },
  // 变 200 次，一帧一次。还 React 这段时间提交了几次、组件体跑了几遍，画面上的数换了几个
  async values(n) {
    const sum = () => Object.values(window.renders).reduce((a, b) => a + b, 0), box = this.stage ? this.stage.all.get('disc').box : this.find('disc').parentNode
    const before = { commits, bodies: sum(), clock: window.renders.Clock, profiled: this.profiled }, seen = new Set()
    for (let i = 0; i < n; i++) { this.change(i); await new Promise(requestAnimationFrame); const s = getComputedStyle(box); seen.add(s.scale + '|' + s.filter) }
    const out = { changes: n, react_commits: commits - before.commits, bodies: sum() - before.bodies, clock_bodies: window.renders.Clock - before.clock, profiler_commits: this.profiled - before.profiled, distinct_styles: seen.size }; this.done?.(); return out
  },
}
