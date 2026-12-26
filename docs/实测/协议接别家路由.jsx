// 协议的最小实现：被点的组件活着进入下一页，返回时再活着回来。
// 用来验证可行，不是库的代码。跑法见同目录的 README。
import { Activity, Component, createContext, memo, Suspense, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';

// ---------- 活着的脸 ----------
// 每张脸只由舞台渲染一次，渲染进它自己的宿主节点。门和页面都只留一个空位，谁露着，脸就在谁那里。
const live = new Set(), listeners = new Set();
let snapshot = [], clicked = null, waiting = 0;
const changed = () => { snapshot = [...live]; listeners.forEach(f => f()); };
const air = () => document.getElementById('air');
const same = (f, page, params) => f.page === page && JSON.stringify(f.params) === JSON.stringify(params);

function move(slot, el) {
  if (el.parentNode === slot) return;
  if (slot.moveBefore && !window.noMoveBefore && el.isConnected && slot.isConnected) {
    getComputedStyle(slot).color;          // 新空位要先算过一次样式，否则里面的 CSS 动画会从头来
    slot.moveBefore(el, null);
    return;
  }
  // 没有 moveBefore 的浏览器：搬之前记下来，搬完还回去
  const times = el.getAnimations({ subtree: true }).map(a => a.currentTime);
  const scrolls = [...el.querySelectorAll('*')].filter(n => n.scrollTop || n.scrollLeft).map(n => [n, n.scrollTop, n.scrollLeft]);
  const focused = el.contains(document.activeElement) ? document.activeElement : null;
  slot.append(el);
  el.getAnimations({ subtree: true }).forEach((a, i) => { if (times[i] != null) a.currentTime = times[i]; });
  scrolls.forEach(([n, top, left]) => { n.scrollTop = top; n.scrollLeft = left; });
  focused?.focus({ preventScroll: true });
}

// 一张脸出错或者在等数据，只影响它自己。它们都长在舞台上，不拦住就会带倒整个应用。
class Guard extends Component {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  render() { return this.state.broken ? <p>这张没能显示</p> : this.props.children; }
}

function create(page, params, owner) {
  const el = document.createElement('div'), Face = memo(page.Face);
  const face = { page, params, el, owner };
  // 元素只建一次。别的脸增减时，React 看到同一个元素就在门口跳过
  face.node = createPortal(<Guard><Suspense fallback={null}><Face {...params} /></Suspense></Guard>, el, `${page.path}${Math.random()}`);
  live.add(face); changed();
  return face;
}

// ---------- 页面 ----------
// 最近几页都留着，当前页露出来，别的用 Activity 收着。返回时门还是原来那扇，不用猜该回到哪。
// 一个路径只有一页：只换 ?tab= 是同一页在更新；点链接回到背后那页，回到的就是它，不另开一份。
// children 是"给一个地址，还一页"的函数，要写在组件外面：它不变，背后那几页就用同一个元素，React 在门口跳过。
const PageContext = createContext(null);
export function Pages({ location, children, keep = 3 }) {
  const [pages, setPages] = useState([]), key = location.pathname;
  const old = pages.find(p => p.key === key);
  let now = pages;
  if (old?.location.key !== location.key) {      // 比编号，不比对象：返回时路由会给一个新对象，但编号还是原来的
    const page = { key, location, from: children, used: Date.now(), view: <PageContext value={key}>{children(location)}</PageContext> };
    now = old ? pages.map(p => (p === old ? page : p)) : [...pages, page];
    if (now.length > keep) { const oldest = now.reduce((a, b) => (b !== page && b.used < a.used ? b : a)); now = now.filter(p => p !== oldest); }
    setPages(now);
  }
  if (now.some(p => p.from !== children)) throw new Error('Pages 的 children 每次都是新函数，背后的页面会跟着重算。把它挪到组件外面');
  useEffect(() => sweep(new Set(now.map(p => p.key)), key));
  return now.map(p => <Activity key={p.key} mode={p.key === key ? 'visible' : 'hidden'}>{p.view}</Activity>);
}
// 收拾没有主人的脸：主人那一页还留着，就留着；主人没了但脸正被别的页用着，就过户；都没有才销毁
function sweep(kept, shown) {
  clearTimeout(waiting);
  waiting = setTimeout(() => {
    let gone = 0;
    for (const f of live) {
      const used = f.el.parentNode !== air();
      if (kept.has(f.owner) && (used || f.owner !== shown)) continue;
      if (used) { f.owner = shown; continue; }
      f.el.remove(); live.delete(f); gone++;
    }
    if (gone) changed();
  });
}

function useSlot(page, params) {
  const slot = useRef(null), mine = useRef(null), owner = useContext(PageContext);
  useLayoutEffect(() => {
    if (!live.has(mine.current)) {
      // 第一次出现：先认领被点的那张，再找一张没露着的同一首歌，都没有才新建
      const free = f => same(f, page, params) && f.el.parentNode === air();
      mine.current = clicked && free(clicked) ? clicked : [...live].find(f => free(f) && ![...live].some(x => x !== f && x === clicked)) ?? create(page, params, owner);
    }
    const face = mine.current;
    move(slot.current, face.el);
    return () => { if (face.el.parentNode === slot.current) move(air(), face.el); };
  }, []);
  return [slot, mine];
}

// 门是一个真链接，垫在脸下面，自己从不搬动。脸不接点击，里面的按钮和输入框例外。
export function Door({ to, params }) {
  const [slot, face] = useSlot(to, params), go = useContext(Go);
  const open = e => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;   // 新标签之类的交给浏览器
    e.preventDefault(); clicked = face.current; go(to.url(params));
  };
  return <div className="door"><a className="hit" href={to.url(params)} onClick={open} /><div className="slot" ref={slot} /></div>;
}
export const PageFace = ({ page, params }) => <div className="top" ref={useSlot(page, params)[0]} />;

// ---------- 舞台和薄层 ----------
const Go = createContext(null);
let navigate = null;
const go = url => navigate(url);
export function Stage({ children }) {
  const faces = useSyncExternalStore(f => (listeners.add(f), () => listeners.delete(f)), () => snapshot);
  return <Go value={go}><style>{css}</style><div id="air" />{children}{faces.map(f => f.node)}</Go>;
}
const css = `#air{position:fixed;inset:0;overflow:hidden;visibility:hidden;pointer-events:none}.hit{position:absolute;inset:0}.slot,.top{pointer-events:none}.slot :is(a,button,input,select,textarea),.top :is(a,button,input,select,textarea){pointer-events:auto}`;

// 坐在浏览器和路由之间：会让整页重新加载的站内跳转，改交给路由
export function thinLayer(router) {
  navigate = router;
  const hear = e => {
    if (!e.canIntercept || e.destination.sameDocument || e.downloadRequest !== null || e.formData || e.navigationType === 'reload') return;
    e.preventDefault(); const u = new URL(e.destination.url); router(u.pathname + u.search + u.hash, { replace: e.navigationType === 'replace' });
  };
  navigation.addEventListener('navigate', hear);
  return () => navigation.removeEventListener('navigate', hear);
}

import { A, withRouter } from './接别家路由.jsx';
export { A };
export const root = withRouter({ Stage, Pages, thinLayer });
