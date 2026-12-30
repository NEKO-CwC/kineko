// 舞台、门、流动共用的几件小事：量、搬、写样式。不认识内核
export const div = name => { const n = document.createElement('div'); n.setAttribute(name, ''); return n }
export const put = (node, props) => { for (const k in props) node.style.setProperty(k, props[k]) }, take = (css, keys) => Object.fromEntries(keys.map(k => [k, css.getPropertyValue(k)]))
// 搬节点：焦点、输入的字、播放进度都保住。先算一次新家的样式，不然刚插进来的新家会让里面的 CSS 动画从头来
export const shift = (to, node) => { if (node.parentNode === to) return; if (node.isConnected && to.isConnected && to.moveBefore) { getComputedStyle(to).color; to.moveBefore(node, null) } else to.append(node) }
export const origin = n => { const r = n.getBoundingClientRect(); return { x: r.x + n.clientLeft, y: r.y + n.clientTop } }
export const offset = (n, end) => { let x = 0, y = 0; for (; n && n !== end; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop } return [x, y] } // 排版给的位置：不受滚动和动画影响
export const rolled = (n, end) => { let x = 0, y = 0, h = 0; for (; ; n = n.parentElement) { if (n === end || !getComputedStyle(n).position.startsWith('fixed')) { x += n.scrollLeft; y += n.scrollTop; h += n.scrollHeight; if (n === end) return { x, y, h } } else return { x, y, h } } } // 外面一层层的盒子一共滚了多少、里面一共多高。钉在窗口上的（position: fixed），再外面的不管
// 跟着滚：我们自己的一层 node，挂在 place 外面那几层能滚的盒子上，它们滚多少，它就挪多少。滚动在合成线程上发生，听到 scroll 再改，画面已经先滚走了；用 ScrollTimeline 绑着，和滚动是同一帧，主线程多忙都一样
// 最多挂两根轴（translate、transform 各一根，内核不碰这一层），一竖一横。挂不上的：第三根；粘在边上的（position: sticky）再往外的，它不一定跟着滚。都由 sync 补
const SIDE = { x: ['scrollLeft', 'scrollWidth', 'clientWidth', 'overflowX'], y: ['scrollTop', 'scrollHeight', 'clientHeight', 'overflowY'] }, REACH = 1e4, read = r => r.n.isConnected ? r.n[SIDE[r.k][0]] : r.last // 拆掉了的，停在最后那个数上
export class Ride {
  constructor(node, place, end) { Object.assign(this, { node, place, end, on: [], live: false }); this.#note() }
  tie() { if (!this.gone) { this.live = true; this.#tie() } return this } // 挂上以前滚的，也由 sync 补
  #note() { this.roll = rolled(this.place, this.end); this.off = offset(this.place, this.end) }
  #tie() {
    // 等页面露出来的两帧里，落点可能已经被移走。
    if (!this.end.contains(this.place)) return
    for (let n = this.place; n && n !== this.end && !/fixed|sticky/.test(getComputedStyle(n).position);) { n = n.parentElement; const css = getComputedStyle(n); for (const k in SIDE) { const [at, all, room, how] = SIDE[k], { on } = this; if (on.length > 1 || n[all] <= n[room] + 1 || /visible|clip/.test(css[how]) || on.some(r => r.n === n && r.k === k)) continue; const r = { n, k, at: n[at], last: n[at], back: n[at] < 0 || (k === 'x' && css.direction === 'rtl') ? -1 : 1, prop: on.some(r => r.prop === 'translate') ? 'transform' : 'translate' }; on.push(r); this.#play(r) } }
  }
  #play(r) { // back：从右往左写的，滚动是负数，时间轴数的是它的大小
    const { n, k, at, back, prop } = r, s = at * back, a = Math.max(0, s - REACH), b = s + REACH, go = q => { const d = (s - q) * back + 'px', l = k === 'x' ? [d, '0px'] : ['0px', d]; return prop === 'transform' ? `translate(${l})` : l.join(' ') }
    r.shift = go
    r.anim = this.node.animate({ [prop]: [go(a), go(b)] }, { timeline: new ScrollTimeline({ source: n, axis: k }), rangeStart: a + 'px', rangeEnd: b + 'px', fill: 'both' })
  }
  // 第一次采样前浏览器还没有给出动画时间。这一帧先把滚动量写到底层样式上。
  // 动画接管后会覆盖同一属性。保留浏览器自动对齐的起点，内容长高时仍按像素跟随。
  #first(r,v) {
    if (r.anim.currentTime !== null || r.at === v && !r.restore) return
    const { style } = this.node, { prop } = r
    if (!r.restore) {
      const value = style[prop]
      r.restore = () => {
        if (!r.restore) return
        style[prop] = value
        r.restore = null
      }
      r.anim.ready.then(r.restore,r.restore)
    }
    style[prop] = r.shift(v * r.back)
  }
  // 眼下一共挪了多少。照滚动量算，不去量那一层：动画一帧才更新一次，量出来的可能旧一帧
  get by() { const o = { x: 0, y: 0 }; for (const r of this.on) o[r.k] += r.at - read(r); return o }
  // 滚过以后叫一声。还 [x, y]：由叫它的那边再挪多少。两样加在一起：没挂上的那几层滚了多少；上面长高了，浏览器把滚动补上同样多，眼前没动，那不算滚，挂着的却跟着走了，要挪回来
  // 补没补，看位子在排版里挪了没有。位子在屏幕上边外面的，长高的那块可能插在它下面，它自己没挪：里面高度变了，这一下就算补的。认错了不碍事，要去的地方反正看不见
  sync() {
    const { roll: was, off: old, on } = this; if (!this.end.contains(this.place)) return [0, 0]; this.#note(); let more = false
    const out = ['x', 'y'].map((k, i) => { let own = 0; for (const r of on) if (r.k === k) { const v = read(r); own += v - r.last; if (v !== r.last) this.#first(r,v); r.last = v } const d = this.roll[k] - was[k], g = this.off[i] - old[i], h = k === 'y' ? this.roll.h - was.h : 0; if (d !== own) more = true; return (d * g > 0 ? Math.sign(g) * Math.min(Math.abs(d), Math.abs(g)) : !g && d * h > 0 && this.#over() ? d : 0) - (d - own) })
    if (more && this.live) this.#tie(); return out // 路上才变得能滚的，从现在起挂上
  }
  #over() { return this.place.getBoundingClientRect().bottom <= this.end.getBoundingClientRect().top }
  cut() { this.gone = true; for (const r of this.on) { r.restore?.(); r.anim.cancel() } this.on = [] }
}
// 它是不是滚到外面去了，一点也没露着。从里往外，每一层能滚的都看；fix：顺手滚回来，放在正中
export const astray = (n, end, fix) => {
  let out = false; for (let p = n.parentElement; p; p = p.parentElement) {
    const { overflowX: ox, overflowY: oy } = getComputedStyle(p), a = n.getBoundingClientRect(), b = p.getBoundingClientRect(), rolls = v => /auto|scroll/.test(v), top = rolls(oy) && (a.bottom < b.top + 8 || a.top > b.bottom - 8) ? (a.top + a.bottom - b.top - b.bottom) / 2 : 0, left = rolls(ox) && (a.right < b.left + 8 || a.left > b.right - 8) ? (a.left + a.right - b.left - b.right) / 2 : 0
    if (top || left) { out = true; if (fix) p.scrollBy({ top, left, behavior: 'instant' }) } if (p === end) break
  } return out
}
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
