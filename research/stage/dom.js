// 舞台和门共用的几件小事：量、搬、写样式。不认识内核
export const div = name => { const n = document.createElement('div'); n.setAttribute(name, ''); return n }
export const put = (node, props) => { for (const k in props) node.style.setProperty(k, props[k]) }, take = (css, keys) => Object.fromEntries(keys.map(k => [k, css.getPropertyValue(k)]))
// 搬节点：焦点、输入的字、播放进度都保住。先算一次新家的样式，不然刚插进来的新家会让里面的 CSS 动画从头来
export const shift = (to, node) => { if (node.parentNode === to) return; if (node.isConnected && to.isConnected && to.moveBefore) { getComputedStyle(to).color; to.moveBefore(node, null) } else to.append(node) }
export const origin = n => { const r = n.getBoundingClientRect(); return { x: r.x + n.clientLeft, y: r.y + n.clientTop } }
export const offset = (n, end) => { let x = 0, y = 0; for (; n && n !== end; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop } return [x, y] } // 排版给的位置：不受滚动和动画影响
export const rolled = (n, end) => { let x = 0, y = 0, h = 0; for (; ; n = n.parentElement) { x += n.scrollLeft; y += n.scrollTop; h += n.scrollHeight; if (n === end) return { x, y, h } } } // 外面一层层的盒子一共滚了多少、里面一共多高
export const rested = (el, t) => [...el.cells.values()].every(c => c.parts().every(p => p.live || p.period || p.rest <= t))
// 从外面继承来的样子，搬走时带上。行高要写它原来的写法：1.6 倍读出来是算好的像素，里面字号不同的就全错了
export const carry = (n, vars) => { const o = take(getComputedStyle(n), [...INHERIT, ...vars]), l = n.computedStyleMap?.().get('line-height'); if (l) o['line-height'] = String(l); return o }
const INHERIT = ['color', 'font-family', 'font-size', 'font-style', 'font-weight', 'font-stretch', 'font-variant', 'font-feature-settings', 'letter-spacing', 'word-spacing', 'line-height', 'text-align', 'text-indent', 'text-transform', 'white-space', 'direction', 'writing-mode', 'cursor', 'list-style-type', 'list-style-position']
