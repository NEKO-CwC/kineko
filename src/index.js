// React 适配层：登记组件，按引擎给出的列表渲染页面。位置、动画和阶段由引擎处理。
// 不用 JSX，包不需要构建：发布的就是这份源码
import {
  Activity,
  Component,
  createContext,
  createElement as h,
  Fragment,
  memo,
  startTransition,
  Suspense,
  useContext,
  useEffect,
  useId,
  useInsertionEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { flushSync } from 'react-dom';
import './css.js';
import { base, Cell, page, speed } from './engine/stage.js';
import { beat } from './engine/beat.js';
import { pace } from './engine/motion.js';
import { stage } from './instance.js';

export { page };

const SceneContext = createContext(null);
const BoxContext = createContext(null);
const OPEN = { open: new Cell(true) };
const useCell = cell => useSyncExternalStore(cell.sub, cell.get);

// ---------- 页面 ----------

// 错误边界。页面出错只影响该页，fixed 或 anchor 出错只影响自己
class Guard extends Component {
  state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  render() {
    return this.state.broken ? (this.props.fallback ?? null) : this.props.children;
  }
}

// 挂载时通知引擎：内容已经加载完
const Ready = ({ s }) => {
  useLayoutEffect(() => stage.filled(s), [s]);
  return null;
};

// 一页对应一个窗口：四层裁切容器加一层内容框，由引擎控制，最里面才是应用的内容
const Scene = memo(function Scene({ s, href, mode }) {
  const el = useRef(null);
  const view = useMemo(() => {
    const params = stage.find(href)?.params ?? {};
    return h(s.page.view, s.page.pick(params));
  }, [href]);
  const ready = h(Ready, { s });
  const fallback = h(Fragment, null, h('p', null, 'This page failed to render.'), ready);
  return h(
    Activity,
    { mode },
    h(
      Window,
      { s, el },
      h(SceneContext, { value: s }, h(Guard, { fallback }, h(Suspense, { fallback: null }, view, ready)))
    )
  );
});

const Window = memo(function Window({ s, el, children }) {
  useLayoutEffect(() => {
    s.win.attach(el.current);
    el.current.dataset.phase = s.phase.v;
    return () => s.win.clear();
  }, []);
  let inner = h('div', { className: 'k-page', tabIndex: -1 }, children);
  for (let i = 0; i < 5; i++) inner = h('div', null, inner);
  return h('div', { className: 'k-win', 'data-k': s.id, ref: el }, inner);
});

stage.lost = page('*', { view: () => h('p', null, '404') });

// ---------- Stage ----------

// anchor 和 fixed 每次渲染都是新元素。逐个比较属性，未变则沿用旧元素，让 React 跳过更新
function useSame(el) {
  const old = useRef(el);
  const a = old.current;
  const keys = Object.keys;
  const same =
    a === el ||
    (a &&
      el &&
      a.type === el.type &&
      a.key === el.key &&
      keys(a.props).length === keys(el.props).length &&
      keys(a.props).every(k => Object.is(a.props[k], el.props[k])));
  if (!same) old.current = el;
  return old.current;
}

// 预先渲染的页处于隐藏状态，React 执行 autoFocus 时无法获得焦点，打开时由引擎补上。
// DOM 上没有这个属性，只能从 React 的内部 props 读取；读不到就不聚焦
const FOCUSABLE = 'input,textarea,select,button,a,[tabindex],[contenteditable]';
const wants = page =>
  [...page.querySelectorAll(FOCUSABLE)].find(
    e => e[Object.keys(e).find(k => k.startsWith('__reactProps$'))]?.autoFocus
  );

const INTERACTIVE = 'button,a,input,select,textarea,[role=button],[role=slider]';

export function Stage({ pages, anchor, fixed, beat: bpm = 60, motion, base: root = '', ...rest }) {
  const [shown, show] = useState(() => {
    const parts = root.split('/').filter(Boolean);
    base.v = parts.map(v => '/' + v).join('');
    return stage.boot(pages);
  });
  const el = useRef(null);
  const disc = useRef(null);
  const mid = useRef(null);
  const inner = useRef(null);
  useInsertionEffect(() => {
    stage.pages = pages;
    if (motion?.speed) speed(motion.speed);
    if (motion?.distance != null) pace.far = motion.distance;
  });
  useLayoutEffect(() => beat.set(bpm), [bpm]);
  useLayoutEffect(
    () => stage.hold(anchor ? { el: disc.current, mid: mid.current, inner: inner.current, set: false } : null),
    [!anchor]
  );
  useLayoutEffect(
    () =>
      stage.start(el.current, {
        wants,
        flush: flushSync,
        render: (list, now) => (now ? flushSync(() => show(list)) : startTransition(() => show(list))),
      }),
    []
  );
  anchor = useSame(anchor);
  fixed = useSame(fixed);
  const press = e => {
    if (!e.target.closest(INTERACTIVE)) stage.top.spot?.press?.(e);
  };
  return h(
    'div',
    { 'data-k-stage': '', ref: el, ...rest },
    shown.map(x => h(Scene, { key: x.id, s: x.s, href: x.href, mode: x.mode })),
    fixed && h('div', { className: 'k-fixed' }, h(Guard, null, fixed)),
    anchor &&
      h(
        'div',
        { className: 'k-anchor', ref: disc, onClick: press },
        h('div', { ref: mid }, h('div', { ref: inner }, h(Guard, null, anchor)))
      )
  );
}

// ---------- 入口、落点、空位 ----------

// 目标页和参数不变时，列表重新渲染不会带动卡片
const Card = memo(
  ({ to, params }) => to.card && h(to.card, to.pick(params)),
  (a, b) => a.to === b.to && a.to.url(a.params) === b.to.url(b.params)
);

// 入口。内容始终由它渲染，打开时引擎把容器移到整页，收回时移回。
// 放在 fixed 或 anchor 里的不属于任何一页，不能展开，按整页切换
export function Door({
  to,
  params = {},
  lead: want = 'card',
  motion,
  prepare = true,
  children,
  ref,
  'aria-label': label,
  ...rest
}) {
  const s = useContext(SceneContext);
  const lead = s || want !== 'card' ? want : 'none';
  const id = useId();
  const el = useRef(null);
  const shell = useRef(null);
  const box = useRef(null);
  const door = useMemo(() => ({ open: new Cell(false) }), []);
  const url = to.url(params);
  useLayoutEffect(
    () =>
      stage.addDoor(door, {
        el: el.current,
        shell: shell.current,
        box: box.current,
        scene: s,
        url: new URL(url, location.href).href,
        lead,
        prepare,
        motion,
      }),
    [url, lead, prepare, motion?.speed, s]
  );
  const both = n => {
    if (n) el.current = n;
    if (typeof ref === 'function') ref(n);
    else if (ref) ref.current = n;
  };
  const name = label ? { 'aria-label': label } : { 'aria-labelledby': id };
  return h(
    'div',
    { 'data-k-door': '', ref: both, ...rest },
    h('a', { className: 'k-hit', href: url, ...name }),
    h(
      'div',
      { className: 'k-shell', ref: shell },
      h(
        'div',
        { className: 'k-box', id, 'data-card': 'closed', ref: box },
        h(BoxContext, { value: door }, children ?? h(Card, { to, params }))
      )
    )
  );
}

// 落点。没有卡片进来时渲染自己的一份
export function Landing({ children, ...rest }) {
  const s = useContext(SceneContext);
  const slot = useRef(null);
  const landing = useMemo(() => ({ guest: new Cell(s.expect) }), [s]);
  const guest = useCell(landing.guest);
  useLayoutEffect(() => {
    stage.land(s, Object.assign(landing, { slot: slot.current }));
  }, [landing]);
  const own = () =>
    h(
      'div',
      { className: 'k-box', 'data-card': 'open' },
      h(BoxContext, { value: OPEN }, children ?? h(Card, { to: s.page, params: stage.find(s.href).params }))
    );
  return h('div', rest, h('div', { className: 'k-shell', 'data-k-slot': '', ref: slot }, guest ? null : own()));
}

// 主视觉的空位。位置和大小用 className，点击行为用 onPress
export function Spot({ onPress, ...rest }) {
  const s = useContext(SceneContext);
  const el = useRef(null);
  const me = useMemo(() => ({ press: null }), []);
  useLayoutEffect(() => {
    me.press = onPress;
  });
  useLayoutEffect(() => {
    s.spot = Object.assign(me, { el: el.current });
    stage.spotted(s);
    return () => {
      queueMicrotask(() => {
        if (s.spot !== me || me.el.isConnected) return;
        s.spot = null;
        s.at = null;
        stage.seat();
      });
    };
  }, [s, !onPress]);
  // 有 onPress 时空位本身是按钮，供键盘和读屏使用，名称取自 aria-label；鼠标点的是主视觉，不经过它
  if (onPress) return h('button', { type: 'button', 'data-k-spot': '', ref: el, ...rest, onClick: onPress });
  return h('i', { 'data-k-spot': '', 'aria-hidden': 'true', ref: el, ...rest });
}

// ---------- Hook 和函数 ----------

export const useOpen = () => useCell((useContext(BoxContext) ?? OPEN).open);
// 在 fixed 或 anchor 里调用时，返回当前页的阶段
export const usePhase = () => useCell(useContext(SceneContext)?.phase ?? stage.mood);
export const useCurrentPage = () => useCell(stage.here);
// 跟随节拍，不触发渲染
export const useBeat = (ref, frames, beats) => {
  useEffect(() => beat.follow(ref.current, frames, beats), []);
};
export const go = (to, params, { lead = 'none', replace = false } = {}) => {
  const r = navigation.navigate(to.url(params), { info: { lead }, history: replace ? 'replace' : 'auto' });
  r.committed.catch(() => {});
  r.finished.catch(() => {});
};
export const back = () => stage.back();
