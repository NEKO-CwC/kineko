// 滚动跟随。收回列表的窗口属于列表，主视觉属于它所在的页面，容器滚动多少就一起移动多少。
// 用 ScrollTimeline，不监听 scroll（超出两层时例外，见 window.js 的 ride）：滚动发生在合成线程，主线程收到事件时画面已经移动，主线程繁忙时实测差 94 像素；绑定滚动时间轴后差 0
const LONG = 1e5,
  slides = v => v === 'auto' || v === 'scroll';
// 从 el 向外收集可滚动的祖先，at 是当前滚动位置。遇到 position: fixed 停止：静止时窗口没有 transform，它相对视口定位（祖先另有 transform 的没有处理）。sticky 的位移无法由滚动量推出，标记 loose
export function rails(el, top) {
  const out = [];
  for (let e = el; e && e !== top; e = e.parentElement) {
    const cs = getComputedStyle(e);
    if (e !== el) {
      if (slides(cs.overflowY) && e.scrollHeight > e.clientHeight + 1) out.push({ e, y: true, at: e.scrollTop });
      if (slides(cs.overflowX) && e.scrollWidth > e.clientWidth + 1) out.push({ e, y: false, at: e.scrollLeft });
    }
    if (cs.position === 'fixed') break;
    if (cs.position === 'sticky') out.loose = true;
  }
  return out;
}
// 各层滚动量之和
export const rolled = list =>
  list.reduce(([x, y], r) => (r.y ? [x, y + r.e.scrollTop] : [x + r.e.scrollLeft, y]), [0, 0]);
// 把 node 绑定到滚动时间轴，位移 = way × (滚动量 − from)。way 为 −1 时随内容移动，为 1 时抵消滚动
export const hang = (node, { e, y }, from = 0, way = -1, prop = 'transform') => {
  const at = s => {
    const v = way * (s - from),
      a = y ? 0 : v,
      b = y ? v : 0;
    return prop === 'transform' ? { transform: `translate(${a}px,${b}px)` } : { translate: `${a}px ${b}px` };
  };
  return node.animate([at(0), at(LONG)], {
    timeline: new ScrollTimeline({ source: e, axis: y ? 'y' : 'x' }),
    rangeStart: '0px',
    rangeEnd: LONG + 'px',
    fill: 'both',
  });
};
