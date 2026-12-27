// 舞台、门、流动共用的几件小事：量、搬、写样式。不认识内核
export const div = name => { const n = document.createElement('div'); n.setAttribute(name, ''); return n }
export const put = (node, props) => { for (const k in props) node.style.setProperty(k, props[k]) }, take = (css, keys) => Object.fromEntries(keys.map(k => [k, css.getPropertyValue(k)]))
// 搬节点：焦点、输入的字、播放进度都保住。先算一次新家的样式，不然刚插进来的新家会让里面的 CSS 动画从头来
export const shift = (to, node) => { if (node.parentNode === to) return; if (node.isConnected && to.isConnected && to.moveBefore) { getComputedStyle(to).color; to.moveBefore(node, null) } else to.append(node) }
export const origin = n => { const r = n.getBoundingClientRect(); return { x: r.x + n.clientLeft, y: r.y + n.clientTop } }
export const offset = (n, end) => { let x = 0, y = 0; for (; n && n !== end; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop } return [x, y] } // 排版给的位置：不受滚动和动画影响
export const rolled = (n, end) => { let x = 0, y = 0, h = 0; for (; ; n = n.parentElement) { if (n === end || !getComputedStyle(n).position.startsWith('fixed')) { x += n.scrollLeft; y += n.scrollTop; h += n.scrollHeight; if (n === end) return { x, y, h } } else return { x, y, h } } } // 外面一层层的盒子一共滚了多少、里面一共多高。钉在窗口上的（position: fixed），再外面的不管
export const rested = (el, t) => [...el.cells.values()].every(c => c.parts().every(p => p.live || p.period || p.rest <= t))
// 从外面继承来的样子，搬走时带上。行高要写它原来的写法：1.6 倍读出来是算好的像素，里面字号不同的就全错了
export const carry = (n, vars) => { const o = take(getComputedStyle(n), [...INHERIT, ...vars]), l = n.computedStyleMap?.().get('line-height'); if (l) o['line-height'] = String(l); return o }
const INHERIT = ['color', 'font-family', 'font-size', 'font-style', 'font-weight', 'font-stretch', 'font-variant', 'font-feature-settings', 'letter-spacing', 'word-spacing', 'line-height', 'text-align', 'text-indent', 'text-transform', 'white-space', 'direction', 'writing-mode', 'cursor', 'list-style-type', 'list-style-position']
// 直接写着字的：里面的东西跟着断行走，不当成一块块的
export const words = n => { for (let c = n.firstChild; c; c = c.nextSibling) if (c.nodeType === 3 && c.data.trim()) return true; return false }
export const ATOM = new Set(['IMG', 'svg', 'VIDEO', 'AUDIO', 'CANVAS', 'INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'IFRAME', 'PROGRESS', 'METER', 'OBJECT', 'EMBED', 'HR'])
// 使用者的节点不写行内样式：要停住的数，用一条放完了的动画压着，拿走就恢复原样
// 当场就放完（finish）：还没开始的那一条，浏览器当它和后面真要走的那条打架，不肯把真要走的交给合成线程，画面就晚一两帧，主线程一忙还会停住
export const skin = node => {
  const held = {}, hold = (k, v) => { const a = node.animate({ [k]: [v, v] }, { duration: 1, fill: 'both' }); a.finish(); held[k]?.cancel(); held[k] = a; return true }
  return { style: new Proxy({}, { set: (_, k, v) => hold(k, v) }), animate: (f, o) => node.animate(f, o), off() { for (const k in held) held[k].cancel() } }
}
// 这一刻的 translate 是多少，和 getBoundingClientRect 用的是同一刻的
export const nudged = n => { const v = getComputedStyle(n).translate, [x, y = 0] = v === 'none' ? [0] : v.split(' ').map(parseFloat); return [x, y] }
