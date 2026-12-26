// 数 React 渲染：谁跑了几次，其中几次是白跑（属性、状态、上下文都没变）。
// 装的是 React DevTools 用的那个钩子，要在 React 之前运行。只在开发和测量时用，不进库。
(() => {
  const r = window.renders = { commits: 0, total: 0, wasted: 0, by: {}, reset() { r.commits = r.total = r.wasted = 0; r.by = {}; } };
  const runs = new Set([0, 1, 11, 14, 15]);                       // 函数组件、类组件、forwardRef、memo
  const label = f => { const t = f.type?.type ?? f.type?.render ?? f.type; return t?.displayName ?? t?.name ?? '没名字的'; };
  const shallow = (a, b) => a === b || (a && b && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => Object.is(a[k], b[k])));
  const state = (a, b) => { for (; a && b && typeof a === 'object' && 'queue' in a; a = a.next, b = b.next) if (a.queue && !Object.is(a.memoizedState, b.memoizedState)) return false; return true; };
  const context = (a, b) => { for (a = a?.firstContext, b = b?.firstContext; a && b; a = a.next, b = b.next) if (!Object.is(a.memoizedValue, b.memoizedValue)) return false; return true; };
  const count = (f, old) => {
    const n = label(f), e = r.by[n] ??= { 次数: 0, 白跑: 0 }; e.次数++; r.total++;
    if (old && shallow(f.memoizedProps, old.memoizedProps) && (f.tag === 1 ? f.memoizedState === old.memoizedState : state(f.memoizedState, old.memoizedState)) && context(f.dependencies, old.dependencies)) { e.白跑++; r.wasted++; }
  };
  const mount = f => { if (runs.has(f.tag)) count(f); for (let c = f.child; c; c = c.sibling) mount(c); };
  // 没轮到的子树，React 会原样留着上一次的节点，所以只在子节点换过时才往下走
  const update = (f, old) => {
    if (runs.has(f.tag) && f.flags & 1) count(f, old);
    if (f.child !== old.child) for (let c = f.child; c; c = c.sibling) c.alternate ? update(c, c.alternate) : mount(c);
  };
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = { supportsFiber: true, renderers: new Map(), inject: () => 1, onScheduleFiberRoot() {}, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {}, onCommitFiberRoot(_, root) { r.commits++; const f = root.current; f.alternate ? update(f, f.alternate) : mount(f); } };
})();
