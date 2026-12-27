// 开发时在控制台说：违反了手册里的规矩、又查得出来的，写明是哪个元素、怎么改。只在停下来的空闲里查，同一件事只说一次。
// 正式构建里，叫它的地方都包在 process.env.NODE_ENV !== 'production' 里，整个文件不进包。
import { copy, LOOK, shell } from './door.js'

const said = new Set(), SHAPE = /^(all|width|height|(min|max)-(width|height|inline|block).*|margin.*|padding.*|top|right|bottom|left|inset.*|gap|row-gap|column-gap|grid.*|flex.*|font-size|line-height)$/
const name = n => { const c = n.getAttribute?.('class'); return `<${n.localName}${c ? ` class="${c.length > 60 ? c.slice(0, 60) + '…' : c}"` : ''}>` }, kebab = k => k.replace(/[A-Z]/g, c => '-' + c.toLowerCase())
export function tell(key, text, node) { if (said.has(key)) return; said.add(key); console.warn('kineko：' + text, ...(node ? [node] : [])) }

// 眼前这一页查一遍。还 true：有正指着的，这次没查全，下回再查
export function inspect(stage) {
  const { at: P, air } = stage, body = P.body; if (!body) return false; let left = false
  const doors = [...body.querySelectorAll('[data-k-door]')], shells = [...body.querySelectorAll('[data-k-shell]')]
  for (const [list, key, tag] of [[doors, 'kDoor', 'Door'], [shells, 'kShell', 'Thing']]) { const seen = new Set(); for (const n of list) { const id = n.dataset[key]; if (seen.has(id)) tell(`两个 ${tag} ${id}`, `${P.key} 里有两个 ${tag} 的 id 都是 "${id}"。一页里不能重复，不然分不清点的、返回的是哪一个。`, n); seen.add(id) } }
  // 会动的东西，自己写了改大小、位置的过渡
  const roots = [...doors.map(n => [n, `Door "${n.dataset.kDoor}"`]), ...[...body.querySelectorAll('[data-k-spot]')].map(n => [n, `Spot "${n.dataset.kSpot}"`]), ...[...body.querySelectorAll('[data-k-panel]>[data-k-leaf]>[data-k-wrap]')].map(n => [n, 'Panel']), ...[...shells, ...[...stage.things.values()].map(T => T.tray)].map(n => [n.querySelector(':scope>[data-k-box]')?.firstElementChild, `Thing "${n.dataset.kShell ?? ''}"`])]
  for (const [n, who] of roots.slice(0, 200)) {
    if (!n || n.hasAttribute('data-k-wrap') && who !== 'Panel') continue; const css = getComputedStyle(n), long = css.transitionDuration.split(', ').map(parseFloat), bad = css.transitionProperty.split(', ').filter((p, i) => long[i % long.length] > 0 && SHAPE.test(p))
    if (bad.length) tell('过渡 ' + n.className, `${who} 的 ${name(n)} 写了 transition: ${bad.join('、')}。它的大小和位置由引擎来动，自己再写过渡，会慢一拍、对不准。只留颜色和阴影，例如 Tailwind 的 transition-colors、transition-shadow。`, n)
  }
  // 离开原处以后样子变不变：抄一份放到外面，逐样比。正指着的不比：移上去的样子本来就不一样
  for (const door of doors) {
    const box = door.querySelector(':scope>[data-k-box]'), key = '样子 ' + door.className + box?.firstElementChild?.className; if (!box?.firstElementChild || said.has('查过 ' + key)) continue; if (door.matches(':hover') || !door.offsetWidth) { left = true; continue } said.add('查过 ' + key)
    const host = shell(door, door.offsetWidth, door.offsetHeight, P.vars ??= stage.vars(P)); host.style.visibility = 'hidden'; host.append(copy(box, 'data-k-twin')); air.append(host); const a = [...box.querySelectorAll('*')], z = [...host.firstElementChild.querySelectorAll('*')]
    out: for (let i = 0; i < a.length; i++) { const p = getComputedStyle(a[i]), q = getComputedStyle(z[i]); for (const k of LOOK) if (p[k] !== q[k]) { tell(key, `Door "${door.dataset.kDoor}" 点开以后，里面的 ${name(a[i])} 样子会变：${kebab(k)} 从 ${p[k]} 变成 ${q[k]}。这条样式是靠外层的选择器找到它的，离开原处就失效了，写到它自己身上。`, a[i]); break out } }
    host.remove()
  }
  return left
}
