// 旧结构，留作反例：同一套走法它坏 8 种，用来证明检查是灵的。新结构见 协议.jsx。
// 它和新结构的差别：门跟着脸一起被点（不是真链接）；换页就拆掉旧页面；脸没有各自兜住报错和等待。
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes, useLocation, useNavigate, useParams } from 'react-router';

// ---------- 协议 ----------
// 每张脸只由舞台渲染一次，渲染进它自己的宿主节点。门和页面都只留一个空位。
const live = new Map();       // 所有活着的脸
const parked = new Set();     // 空位刚消失、等新空位接走的脸
const listeners = new Set();
let snapshot = [];
let clicked = null;           // 同一页有两张一样的脸时，优先接走被点的那张

const changed = () => { snapshot = [...live.values()]; listeners.forEach(f => f()); };
const air = () => document.getElementById('air');   // 常驻层，过渡时脸停在这里
const matches = (f, page, params) => f.page === page && JSON.stringify(f.params) === JSON.stringify(params);

function move(slot, el) {
  if (el.parentNode === slot) return;
  if (window.nativeMove && slot.moveBefore && el.isConnected && slot.isConnected) {
    getComputedStyle(slot).color;   // 新空位要先算过一次样式，否则里面的 CSS 动画会从头来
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

function create(page, params) {
  const el = document.createElement('div');
  const face = { key: `${page.path}${JSON.stringify(params)}${Math.random()}`, page, params, el };
  live.set(face.key, face);
  changed();
  return face;
}

function claim(page, params) {
  const found = [...parked].filter(f => matches(f, page, params));
  const face = found.includes(clicked) ? clicked : found[0];
  if (face) parked.delete(face);
  return face;
}

// 空位消失时把脸停进常驻层；同一次提交里出现的新空位把它接走。来和回走的是同一段代码。
function useSlot(page, params) {
  const slot = useRef(null);
  useLayoutEffect(() => {
    const face = claim(page, params) ?? create(page, params);
    move(slot.current, face.el);
    slot.current.face = face;
    return () => {
      parked.add(face);
      move(air(), face.el);
      setTimeout(() => { if (parked.delete(face)) { face.el.remove(); live.delete(face.key); changed(); } });
    };
  }, []);
  return slot;
}

function Door({ to, params }) {
  const slot = useSlot(to, params);
  const navigate = useNavigate();
  useEffect(() => {
    // 必须用原生监听。脸是舞台渲染的，React 的事件沿组件树冒泡，从脸上冒不到门这里。
    const el = slot.current;
    const open = () => {
      clicked = el.face;
      const before = el.offsetHeight;
      el.style.height = `${before}px`;        // 脸被拿走后，空位不能塌，否则列表会跳
      move(air(), el.face.el);
      
      navigate(to.url(params));
    };
    el.addEventListener('click', open);
    return () => el.removeEventListener('click', open);
  }, []);
  return <div className="door" ref={slot} />;
}
const PageFace = ({ page, params }) => <div className="top" ref={useSlot(page, params)} />;

function Stage({ children }) {
  const faces = useSyncExternalStore(f => (listeners.add(f), () => listeners.delete(f)), () => snapshot);
  return <><div id="air" />{children}{faces.map(f => createPortal(<f.page.Face {...f.params} />, f.el, f.key))}</>;
}


export { Stage, Door, PageFace };
export const Pages = ({ location, children }) => <div key={location.pathname}>{children(location)}</div>;
export const thinLayer = () => {};

import { A, withRouter } from './接别家路由.jsx';
export { A };
export const root = withRouter({ Stage, Pages, thinLayer });
