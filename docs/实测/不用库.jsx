// 对照组：接口和舞台.jsx 一模一样，里面什么都不做，就是平常的 React 换页：旧页拆掉，新页搭起来，没有动画。
// 应用一行不改，只在打包时把 'kineko' 指到这里，量出来的差就是用我们的库多花的。?vt 是再加上浏览器自带的转场（View Transitions）。
// ?memo 是给卡片的内容包一层 React 自带的 memo：列表更新时，没变的就不再跑。平常人多半会这么写。
// ?keep 是最近三页都用 React 自带的 Activity 留着，和我们留的一样多。换页就是一页藏起来、一页露出来，直接切，没有动画。和它比，差的只剩动画。
import { Activity, Children, cloneElement, createContext, memo, useContext, useLayoutEffect, useReducer } from 'react';
import { flushSync } from 'react-dom';

const Here = createContext(null), Open = createContext(false), has = k => new URLSearchParams(location.search).has(k), vt = has('vt'), staying = has('keep'), memoed = has('memo'), base = { v: '' };
export const page = (path, parts) => { let pattern; return { path, get pattern() { return pattern ??= new URLPattern({ pathname: base.v + path }); }, url: p => base.v + path.replace(/:(\w+)/g, (_, k) => p[k]), ...parts, ...(memoed && parts.Face ? { Face: memo(parts.Face) } : {}) }; };
const find = (pages, href) => { for (const p of pages) { const m = p.pattern.exec(href); if (m) return { page: p, params: m.pathname.groups }; } };
const keyOf = href => new URL(href, location.href).pathname;
export const useOpen = () => useContext(Open);
export const Part = ({ className, ...rest }) => { const open = useContext(Open); return PlainPart({ ...rest, className: typeof className === 'function' ? className(open) : className }); };
const PlainPart = ({ name, asChild, as: Tag = 'div', children, ...rest }) => (asChild ? cloneElement(Children.only(children), { 'data-part': name, ...rest }) : <Tag data-part={name} {...rest}>{children}</Tag>);
export function Door({ to, params = {}, ...rest }) { const Face = to.Face; return <div data-k-door="" {...rest}><a className="k-hit" href={to.url(params)} /><div className="k-slot"><div className="k-face" data-state="closed"><Face {...params} /></div></div></div>; }
export function PageFace(props) { const { page: p, params } = useContext(Here), Face = p.Face; return <div {...props}><div className="k-face" data-state="open"><Open value={true}><Face {...params} /></Open></div></div>; }

// 浏览器自带的转场：给点的那张和打开的那页里同名的东西起一样的名字，截两张图自己补中间
const name = (root, on) => { if (!root) return; root.style.viewTransitionName = on ? 'win' : ''; for (const e of root.querySelectorAll('[data-part]')) if (e.closest('[data-k-door]') === (root.matches('[data-k-door]') ? root : null)) e.style.viewTransitionName = on ? 'p-' + e.dataset.part : ''; };
const doorOf = key => [...document.querySelectorAll('[data-k-door]')].find(d => keyOf(d.querySelector('.k-hit').href) === key);
const now = { shown: null };
function swap(set, url, source) {
  const next = keyOf(url), prev = keyOf(now.shown); now.shown = url; if (!vt) return flushSync(() => set(url));
  const from = source?.closest?.('[data-k-door]') ?? document.querySelector('.k-page'); name(from, true);
  const t = document.startViewTransition(() => { name(from, false); flushSync(() => set(url)); name(doorOf(prev) ?? document.querySelector('.k-page'), true); });
  t.finished.finally(() => { for (const e of document.querySelectorAll('[style*=view-transition-name]')) e.style.viewTransitionName = ''; window.moving = false; }); window.moving = true;
}
// 现在在哪一页，最近用过哪三页。留着的按搭出来的先后排，换页时谁也不挪位置
const turn = ({ used, kept }, href) => { const key = keyOf(href), last = [...used.filter(k => k !== key), key].slice(-3); return { href, used: last, kept: [...new Set([...kept, key])].filter(k => last.includes(k)) }; };
// 留着的一页。包一层 memo，换页时留着的都不用重新渲染
const Kept = memo(function Kept({ pages, path }) { const { page: p, params } = find(pages, new URL(path, location.href).href), View = p.View; return <Here value={{ page: p, params }}><div className="k-page"><View {...params} /></div></Here>; });
export function Stage({ pages, base: b = '', always, keep, ...rest }) {
  const [{ href, kept }, set] = useReducer(turn, null, () => { base.v = b; return turn({ used: [], kept: [] }, now.shown = location.href); });
  useLayoutEffect(() => { const hear = e => { if (!e.canIntercept || e.hashChange || e.downloadRequest !== null || e.formData || e.navigationType === 'reload' || !find(pages, e.destination.url)) return; const source = e.sourceElement; e.intercept({ handler: async () => swap(set, e.destination.url, source) }); }; navigation.addEventListener('navigate', hear); return () => navigation.removeEventListener('navigate', hear); }, [pages]);
  const { page: p, params } = find(pages, href), View = p.View, key = keyOf(href);
  return <div data-k-stage="" {...rest}>{staying ? kept.map(k => <Activity key={k} mode={k === key ? 'visible' : 'hidden'}><Kept pages={pages} path={k} /></Activity>) : <Here value={{ page: p, params }}><div className="k-page" key={key}><View {...params} /></div></Here>}{always}</div>;
}
export const Spot = props => <i aria-hidden="true" {...props} />;
export const Anchor = ({ children, ...rest }) => <div className="k-anchor"><div {...rest}>{children}</div></div>;

const css = `@layer kineko{[data-k-stage]{position:relative;overflow:hidden;height:100dvh}.k-page{position:absolute;inset:0;overflow:auto}[data-k-door]{position:relative;isolation:isolate}.k-hit{position:absolute;inset:0;z-index:-1;border-radius:inherit}.k-slot,.k-face{display:contents}[data-k-door]>.k-slot{pointer-events:none}[data-k-door]>.k-slot :is(a,button,input){pointer-events:auto}.k-anchor{position:absolute;right:40px;bottom:40px;z-index:1000}::view-transition-group(*){animation-duration:.5s}}`;
{ const s = document.createElement('style'); s.textContent = css; document.head.prepend(s); }
