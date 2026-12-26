// 协议的最小实现：被点的组件活着进入下一页，返回时再活着回来。舞台自己就是路由。
// 用来验证可行，不是库的代码。跑法见同目录的 README。
import { Activity, Component, createContext, memo, Suspense, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal, flushSync } from 'react-dom';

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
// 一页是一个对象：地址、脸、整页长什么样。门和舞台认的都是它，不认网址字符串。
export const page = (path, parts) => ({ path, pattern: new URLPattern({ pathname: path }), url: p => path.replace(/:(\w+)/g, (_, k) => p[k]), ...parts });
const find = (pages, href) => { for (const p of pages) { const m = p.pattern.exec(href); if (m) return { page: p, params: m.pathname.groups }; } };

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
// 门不用自己处理点击：浏览器会告诉舞台是哪个链接触发的。
export function Door({ to, params }) {
  const [slot, face] = useSlot(to, params);
  return <div className="door"><a className="hit" href={to.url(params)} ref={a => { if (a) a.face = face; }} /><div className="slot" ref={slot} /></div>;
}
export const PageFace = ({ page, params }) => <div className="top" ref={useSlot(page, params)[0]} />;

// ---------- 舞台 ----------
// 全应用一个。站内的每一次跳转都先到这里：链接、代码跳转、后退、前进。
// 最近几页留着不拆，当前页露出来，别的用 Activity 收着。一个路径只有一页，只换 ?tab= 是同一页在更新。
const PageContext = createContext(null);
// always 是一直在台上的东西：锚点和顶栏。元素只建一次，换页时 React 看到同一个元素就跳过。
export function Stage({ pages, keep = 3, always }) {
  const [href, setHref] = useState(location.href), [kept, setKept] = useState([]);
  const faces = useSyncExternalStore(f => (listeners.add(f), () => listeners.delete(f)), () => snapshot);
  useLayoutEffect(() => {
    const hear = e => {
      if (!e.canIntercept || e.hashChange || e.downloadRequest !== null || e.formData || e.navigationType === 'reload' || !find(pages, e.destination.url)) return;
      clicked = e.sourceElement?.face?.current ?? null;
      e.intercept({ focusReset: 'manual', handler: async () => flushSync(() => setHref(e.destination.url)) });
    };
    navigation.addEventListener('navigate', hear);
    return () => navigation.removeEventListener('navigate', hear);
  }, [pages]);

  const key = new URL(href).pathname, old = kept.find(p => p.key === key);
  let now = kept;
  if (old?.href !== href) {
    const { page, params } = find(pages, href);
    const one = { key, href, used: performance.now(), view: <PageContext value={key}><page.View {...params} /></PageContext> };
    now = old ? kept.map(p => (p === old ? one : p)) : [...kept, one];
    if (now.length > keep) { const oldest = now.reduce((a, b) => (b !== one && b.used < a.used ? b : a)); now = now.filter(p => p !== oldest); }
    setKept(now);
  } else old.used = performance.now();
  useEffect(() => sweep(new Set(now.map(p => p.key)), key));
  return <><style>{css}</style><div id="air" />{now.map(p => <Activity key={p.key} mode={p.key === key ? 'visible' : 'hidden'}>{p.view}</Activity>)}{faces.map(f => f.node)}{always}</>;
}
const css = `#air{position:fixed;inset:0;overflow:hidden;visibility:hidden;pointer-events:none}.hit{position:absolute;inset:0}.slot,.top{pointer-events:none}.slot :is(a,button,input,select,textarea),.top :is(a,button,input,select,textarea){pointer-events:auto}`;

// ---------- 锚点 ----------
// 全应用一个，不属于任何一页。页面只留一个空位，它自己走过去；页面拆了、换了，它都不重新渲染。
const spots = new Set(); let anchorEl = null, anchorAt = null;
const settle = () => {
  const spot = [...spots].findLast(s => s.checkVisibility({ visibilityProperty: true })); if (!anchorEl || !spot) return;
  const r = spot.getBoundingClientRect(), to = `${r.left + r.width / 2}px ${r.top + r.height / 2}px`; if (to === anchorAt) return;
  anchorEl.animate([{ translate: getComputedStyle(anchorEl).translate }, { translate: to }], { duration: 400, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' }); anchorAt = to;
};
export const Spot = props => { const ref = useRef(null); useLayoutEffect(() => { const el = ref.current; spots.add(el); queueMicrotask(settle); return () => { spots.delete(el); }; }, []); return <i ref={ref} {...props} />; };
export const Anchor = ({ children }) => <div className="anchor" ref={el => { if (el && anchorEl && anchorEl !== el) throw new Error('锚点全应用只能有一个'); anchorEl = el; }}>{children}</div>;

// 给测试应用用的接法
export const A = ({ to, ...rest }) => <a href={to} {...rest} />;
export const root = ({ List, Song, song }) => { const pages = [page(song.path, { View: ({ id }) => <Song id={+id} /> }), page('/', { View: List })]; return () => <Stage pages={pages} />; };
export const rootWith = (always, { List, Song, song }) => { const pages = [page(song.path, { View: ({ id }) => <Song id={+id} /> }), page('/', { View: List })]; return () => <Stage pages={pages} always={always} />; };
