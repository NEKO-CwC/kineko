// 点击归属。只在按下时判断：命中的元素是否已经可见，是否为误触的第二下
const LAG = 350,
  AGAIN = 500,
  NEAR = 24,
  NEED = { none: 0, shake: 0.001, clear: 0.8 },
  PRESS =
    'a,button,input,select,textarea,label,summary,[role=button],[role=switch],[role=tab],[role=menuitem],[role=checkbox],[data-k-door]';
const inside = (r, x, y) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom,
  linkOf = door => door.querySelector(':scope>.k-hit'),
  pathOf = href => new URL(href, location.href).pathname;
let last = null,
  pressed = { t: -1e9, x: 0, y: 0 },
  verdict = null;
// 记录这次点击的位置，以及同一页其余入口当时的位置，供误触和遮挡判断使用
export const note = (stage, door = null) => {
  last = {
    ...pressed,
    from: pathOf(stage.top.href),
    door: door?.el,
    doors: door ? stage.doorsOf(door.scene).map(d => [d.el, d.el.getBoundingClientRect()]) : [],
  };
};
const clearness = el => {
  let v = 1;
  for (let e = el; e && !e.classList.contains('k-win'); e = e.parentElement) v *= +getComputedStyle(e).opacity;
  return v;
};
function judge(stage, t, x, y, target) {
  const scenes = [...stage.scenes.values()],
    leaving = scenes.some(s => !s.want && s.win.el?.contains(target)),
    lock = stage.top.page.lock ?? 'shake',
    again = last && t - last.t < AGAIN && Math.hypot(x - last.x, y - last.y) < NEAR,
    el = leaving ? null : target.closest?.(PRESS),
    door = el?.closest('[data-k-door]');
  // 固定内容切换前后是同一个，随时可点
  if (target.closest?.('.k-fixed')) return {};
  // 主视觉也算：它执行的是新页面的 onPress
  if (again && lock !== 'none') return { drop: '同一个地方连点两下，底下换成了别的' };
  if (!target.closest?.('.k-win')) return {};
  // 入口刚被新页面盖住的 350 毫秒内，点击仍算点中它：人是看着盖住之前的画面按下的，所以不随倍速变化
  const left =
    last && t - last.t < LAG && last.doors.find(([d, r]) => d !== last.door && d.isConnected && inside(r, x, y))?.[0];
  if (left && left !== door && (lock !== 'none' || !el)) return { go: linkOf(left) };
  // 正在收回的窗口不拦截点击，先交给下层；下层没有可点的元素，再视为重新打开这张卡片
  if (!el) {
    for (const s of scenes
      .filter(s => s.win.kind === 'card' && s.win.moving && !s.want && s.win.door?.isConnected)
      .sort((a, b) => b.z - a.z)) {
      const a = s.win.boxes[0].getBoundingClientRect(),
        b = s.win.boxes[1].getBoundingClientRect();
      if (s.win.p.at(t) > 0.02 && inside({ left: a.left, top: a.top, right: b.right, bottom: b.bottom }, x, y))
        return { go: linkOf(s.win.door) };
    }
    return {};
  }
  if (again && el.href && pathOf(el.href) === last.from) return { drop: '连点的第二下不走回头路' };
  return clearness(el) >= NEED[lock] ? { el } : { drop: '还没露清楚' };
}
export function arm(stage) {
  const stop = e => {
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    guard = {
      pointerdown(e) {
        if (e.button || !e.isPrimary || !stage.root.contains(e.target)) return;
        stage.commit();
        pressed = { t: e.timeStamp, x: e.clientX, y: e.clientY };
        stage.verdict = verdict = judge(stage, e.timeStamp, e.clientX, e.clientY, e.target);
        verdict.top = stage.top;
        if (verdict.drop || verdict.go) return stop(e);
        // 触屏上按下多半是要滑动，不备
        const d = e.pointerType !== 'touch' && e.target.classList.contains('k-hit') && stage.doorOf(e.target);
        if (d && !(e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)) stage.press(d);
      },
      // 松开之后紧接着就是点击。没有点击就是按下又离开了，退回去
      pointerup: () => setTimeout(() => stage.unprime()),
      pointercancel: () => stage.unprime(),
      mousedown(e) {
        if (verdict?.drop || verdict?.go) stop(e);
      },
      // 以按下时命中的元素为准。按下到松开约 80 毫秒，期间窗口可能移到指针下面。按住时已经换了页的，这次点击作废
      click(e) {
        if (!e.isTrusted || !e.detail || !verdict) return;
        const v = verdict,
          held = Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) < NEAR;
        verdict = null;
        const go = v.go ?? (held && v.el?.isConnected && !v.el.contains(e.target) ? v.el : null);
        if (!v.drop && !go) return;
        stop(e);
        if (v.top === stage.top) go?.click();
      },
      keydown(e) {
        if (
          e.repeat &&
          (e.key === 'Enter' || e.key === ' ') &&
          stage.root.contains(e.target) &&
          !e.target.matches('input,textarea,select,[contenteditable]')
        )
          e.preventDefault();
      },
    };
  const move = e => e.pointerType !== 'touch' && stage.hover(e.clientX, e.clientY);
  for (const k in guard) addEventListener(k, guard[k], true);
  addEventListener('pointermove', move, { capture: true, passive: true });
  return () => {
    for (const k in guard) removeEventListener(k, guard[k], true);
    removeEventListener('pointermove', move, true);
  };
}
