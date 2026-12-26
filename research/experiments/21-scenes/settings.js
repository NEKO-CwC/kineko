// 打开设置，全场让位：主视觉先动，内容隔一拍跟着挪，背景变暗。值：open 打开到几成。先后和让位由 coordinate 定。
import { Engine } from '../../kernel/model.js'
import { Runner } from '../../kernel/run.js'
import { coordinate, perform, moving } from '../../kernel/coordinate.js'

const box = (x, y, w, h) => ({ x, y, w, h }), VIEW = box(0, 0, 1280, 800), PANEL = box(880, 0, 400, 800)
// 每样东西：角色，平常在哪，设置开着时在哪（没写就是不用挪）
export const THINGS = [
  { id: 'disc', role: 'anchor', from: box(480, 200, 260, 260), to: box(320, 200, 260, 260) },
  ...[0, 1, 2, 3].map(i => ({ id: 'card' + i, role: 'primary', from: box(80 + i * 230, 560, 190, 160), to: box(40 + i * 205, 560, 190, 160) })),
  { id: 'now', role: 'secondary', from: box(1000, 40, 240, 56) },
  { id: 'tip', role: 'secondary', from: box(60, 40, 240, 40) },
  { id: 'gear', role: 'control', from: box(1200, 360, 48, 48) },
  { id: 'play', role: 'control', from: box(560, 490, 100, 40) },
]

export default function settings(root) {
  // ---- 页面 ----
  const place = (i, r = i.from) => `<div id="${i.id}" class="${i.role}" style="left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px"></div>`
  root.innerHTML = `<style>
    body { margin: 0; overflow: hidden } body div { position: fixed; will-change: translate } #back { inset: 0; background: #8ab; will-change: filter }
    .anchor { border-radius: 50%; background: #e25 } .primary { background: #fff } .secondary { background: #cde } .control { background: #246 } #panel { background: #eee }
  </style><div id="back"></div><div id="stage" style="inset:0">${THINGS.map(i => place(i)).join('')}</div>${place({ id: 'panel', role: 'primary' }, PANEL)}`
  const $ = id => root.querySelector('#' + id)
  // ---- 动效 ----
  const E = new Engine(), R = new Runner(E), host = E.begin({ name: '全局' }), open = E.value('open')
  const el = Object.fromEntries(THINGS.map(i => [i.id, E.element(i.id, { role: i.role }).attach($(i.id))]))
  const [back, stage, panel] = ['back', 'stage', 'panel'].map(k => E.element(k, { group: 'scene' }).attach($(k)))
  host.rule({ on: panel.cell('x'), op: 'add', inputs: [open], fn: o => 400 * (1 - o), change: 'now' })
  let a = null, plan = null
  const cells = i => ['x', 'y', 'opacity'].map(k => el[i.id].cell(k))
  const arrange = (from, to, over) => coordinate({ view: VIEW, trigger: 'gear', items: [
    ...THINGS.map(i => ({ ...i, from: from(i), to: to(i), moving: moving(cells(i), E.now()) })), { id: 'panel', role: 'primary', over: true, ...over }] })
  const goal = i => { // 挪到哪：排版要的，加上让位要的
    const g = plan.give[i.id] ?? {}, to = i.to ?? i.from, [x, y, opacity] = cells(i)
    $(i.id).style.zIndex = g.above ? 1 : '' //! 冲突
    return [[x, to.x - i.from.x + (g.x ?? 0)], [y, to.y - i.from.y + (g.y ?? 0)], [opacity, g.hide ? 0 : 1]] //! 冲突
  }
  const placed = i => { const g = plan.give[i.id] ?? {}, to = i.to ?? i.from; return { ...to, x: to.x + (g.x ?? 0), y: to.y + (g.y ?? 0) } } //! 冲突
  return {
    E, R, el, open, panel, back, stage, get plan() { return plan },
    show() {
      plan = arrange(i => i.from, i => i.to ?? i.from, { from: null, to: PANEL }); a = E.begin({ name: '设置开着' })
      E.batch(() => {
        a.to(open, 1); perform(E, a, plan, Object.fromEntries(THINGS.map(i => [i.id, goal(i)])))
        const { dim, x } = plan.scene
        a.rule({ on: back.cell('brightness'), op: 'mul', inputs: [open], fn: o => 1 - 0.6 * dim * o })
        a.rule({ on: stage.cell('x'), op: 'add', inputs: [open], fn: o => x * o })
      })
    },
    hide() {
      const { delay } = arrange(placed, i => i.from, { from: PANEL, to: null })
      a.end('关上', { delay: cell => delay[cell.element?.key] ?? 0 }) //! 先后
    },
  }
}
