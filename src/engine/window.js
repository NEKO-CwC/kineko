// 窗口：页面的进入、离开和让位动画
import { after, cl, dot, mix, ours, pace, play, r3, seg, Spring, turn } from './motion.js';
import { CLEAR, copy, freeze, ground, lay, measure, PART, partsOf, range, TEXT, units, wordy } from './measure.js';
import { hang, rails, rolled } from './space.js';

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// 每页一个窗口。四层容器只裁直边、只做平移，圆角和边框画在底层的背板上。停稳后清除全部样式，还原成普通页面。
// 整页不用 border-radius 裁切：每层都要一张整屏大小的蒙版，窗口每变一次大小就重绘一次，4K 160Hz 屏幕上会掉帧。只有被内容盖住的角例外，见 cover
const even = Array.from({ length: 21 }, (_, i) => i / 20),
  WATCH = { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] };
// 背景、边框、阴影的全部属性。BARE 是改由背板绘制以后，原元素要清空的部分
const SIDES = ['top', 'right', 'bottom', 'left'],
  PAINT = [
    'background-color',
    'background-image',
    'background-size',
    'background-position',
    'background-repeat',
    'background-origin',
    'background-clip',
    'box-shadow',
    ...SIDES.flatMap(k => ['width', 'style', 'color'].map(p => `border-${k}-${p}`)),
    ...['top-left', 'top-right', 'bottom-right', 'bottom-left'].map(k => `border-${k}-radius`),
  ];
const BARE = {
    transition: 'none',
    'background-color': 'transparent',
    'background-image': 'none',
    'box-shadow': 'none',
    ...Object.fromEntries(SIDES.map(k => [`border-${k}-color`, 'transparent'])),
  },
  painted = cs =>
    cs.backgroundColor !== CLEAR ||
    cs.backgroundImage !== 'none' ||
    cs.boxShadow !== 'none' ||
    SIDES.some(k => parseFloat(cs.getPropertyValue(`border-${k}-width`)) > 0);
// 两根弹簧：p 是本页进入的进度，q 是被后来的页推开的进度，写在不同的容器上
export class Win {
  constructor(scene, stage) {
    Object.assign(this, {
      scene,
      stage,
      p: new Spring(1),
      q: new Spring(0),
      door: null,
      anims: [],
      extra: [],
      hung: [],
      on: new Set(),
      mind: new Map(),
      timer: 0,
      away: [],
      awayTimer: 0,
    });
  }
  attach(el) {
    if (this.scene !== this.stage.top) after(() => this.stage.retitle());
    // 按下时已经登记过，窗口里正放着动画用的节点
    if (this.el === el) return;
    this.el = el;
    this.boxes = [];
    for (let e = el.firstElementChild; this.boxes.length < 4; e = e.firstElementChild) this.boxes.push(e);
    this.frame = this.boxes[3].firstElementChild;
    this.page = this.frame.firstElementChild;
  }
  get moving() {
    return this.anims.length > 0 || !!this.queued || !!this.fading;
  }
  // 窗口已经展开，内容还没到：卡片里的元素留在原处等
  get waiting() {
    return this.kind === 'card' && this.bare && this.scene.want;
  }
  get shifting() {
    return this.away.length > 0 || !!this.awayQueued;
  }
  done() {
    this.p.x0 = this.p.to;
    this.p.v0 = 0;
    if (this.moving || this.extra.length) this.clear();
    if (this.el) this.el.style.willChange = '';
    this.aside(false);
    this.from = this.ins = null;
    this.mind.clear();
  }
  clear() {
    this.unhang();
    cancelAnimationFrame(this.stalk);
    if (this.door) delete this.door.dataset.still;
    clearTimeout(this.timer);
    this.queued?.();
    this.queued = null;
    this.eye?.disconnect();
    this.eye = this.mend = this.chase = null;
    this.fading?.cancel();
    this.fading = null;
    for (const a of this.anims) a.cancel();
    for (const e of this.extra) e.remove();
    this.anims = [];
    this.extra = [];
    this.on.clear();
    this.back();
    for (const b of [...this.boxes, this.frame]) b.style.borderRadius = b.style.overflow = b.style.inset = '';
  }
  // 收回时绑定到列表的滚动，窗口随列表移动。和窗口自己的动画写在不同容器上，互不影响。
  // 可用的 transform 只有两个，所以最多绑定两层滚动（页面纵向加一层横向）。超出的，或中间有 sticky 的，监听 scroll 补偿，见 stage.js 的 follow
  // 先测量再写样式，否则多触发一次样式重算
  survey() {
    const l = rails(this.door, this.stage.root);
    this.rails = l.slice(0, 2);
    this.loose = l.loose || l.length > 2;
    this.at0 = rolled(this.rails);
  }
  // 卡片自身带有应用的动画时，逐帧重新对准
  ride() {
    let e = this.door;
    while (
      e &&
      e !== this.stage.root &&
      !e.getAnimations().some(a => !ours.has(a) && a.playState === 'running' && a.timeline === document.timeline)
    )
      e = e.parentElement;
    if (e && e !== this.stage.root) {
      const f = () => {
        if (!this.moving || this.p.to) return;
        this.stage.aim(this.scene);
        this.stalk = requestAnimationFrame(f);
      };
      this.stalk = requestAnimationFrame(f);
    }
    this.hung.push(...this.rails.toReversed().map((r, i) => hang([this.el, this.boxes[0]][i], r, r.at)));
  }
  // 启动以后随滚动移动的距离
  drift() {
    if (!this.rails) return [0, 0];
    const [x, y] = rolled(this.rails);
    return [this.at0[0] - x, this.at0[1] - y];
  }
  // 解除绑定，并把已经滚动的距离计入当前位置，画面不变
  unhang() {
    const [x, y] = this.drift(),
      f = this.ins;
    for (const a of this.hung) a.cancel();
    this.hung = [];
    this.rails = null;
    if (!x && !y) return;
    if (f)
      this.ins = u => {
        const [t, r, b, l] = f(u);
        return [t + y, r - x, b - y, l + x];
      };
    for (const m of this.mind.values())
      if (m.now) {
        const g = m.now;
        m.now = t => {
          const v = g(t);
          v[0] += x;
          v[1] += y;
          return v;
        };
      }
  }
  // 动画期间改写应用元素的行内样式，结束时还原。元素带 transition 时先让还原后的值生效，再恢复 transition，否则还原本身会触发过渡
  // 先读完再写，避免反复重算样式
  take(
    list,
    css,
    slow = list.map(
      e =>
        'transition' in css &&
        getComputedStyle(e)
          .transitionDuration.split(', ')
          .some(v => parseFloat(v))
    )
  ) {
    list.forEach((e, i) => {
      const was = {},
        bare = !e.hasAttribute('style');
      for (const k in css) {
        was[k] = e.style.getPropertyValue(k);
        e.style.setProperty(k, css[k]);
      }
      (this.taken ??= []).push([e, was, slow[i], bare]);
    });
  }
  back() {
    const l = (this.taken ?? []).reverse();
    this.taken = null;
    for (const [e, was] of l) for (const k in was) if (k !== 'transition') e.style.setProperty(k, was[k]);
    for (const [e, , slow] of l) if (slow) getComputedStyle(e).backgroundColor;
    for (const [e, was] of l) if ('transition' in was) e.style.setProperty('transition', was.transition);
    for (const [e, , , bare] of l) if (bare && !e.getAttribute('style')) e.removeAttribute('style');
  }
  add(parent, css, node = document.createElement('div')) {
    node.style.cssText += css;
    parent.append(node);
    this.extra.push(node);
    return node;
  }

  // 启动动画。静止时从第一帧绘制算起；运动中改向要等到下一次绘制之前，在那之前屏幕仍沿旧路径移动，提前计算会造成回跳
  run(jobs, to, fine, framed, own = []) {
    this.end = Infinity;
    clearTimeout(this.timer);
    turn(
      [this.p],
      [to],
      () => {
        const lay = (l, p, fine) => {
            l.D = p.land(fine);
            l.easing = p.curve(l.D);
            return l.map(([el, f]) => [el, typeof f === 'function' ? f() : f, l.D, l.easing]);
          },
          q = (own.q = new Spring(0));
        q.rate = this.p.rate;
        q.go(1, 0);
        const all = [...lay(jobs, this.p, fine), ...(framed ? lay(own, q, 4e-4) : [])];
        return [all, Math.max(...all.map(j => j[2]))];
      },
      (anims, queued) => {
        this.anims = anims;
        this.queued = queued;
      },
      (at, D) => {
        own.t0 = at;
        this.end = at + D;
        if (!this.fading) this.timer = setTimeout(() => this.stage.settled(this), at + D + 24 - performance.now());
      },
      framed,
      this.held
    );
  }
  // 按下时备好的动画从第一帧开始走
  release() {
    const list = this.held;
    this.held = null;
    this.door.dataset.still = '';
    this.el.style.opacity = '';
    for (const go of list) go();
  }
  // 中途追加的动画，沿用正在播放的起点和曲线。已经排队等待改向的不处理，改向时会一起重建
  more(l, n) {
    const a = this.anims[0];
    if (!a || l.length === n) return;
    const made = play(
      l.slice(n).map(([el, f]) => [el, typeof f === 'function' ? f() : f, l.D, l.easing]),
      a.startTime,
      a.startTime === null,
      () => {}
    );
    if (a.startTime === null)
      a.ready.then(
        () => {
          for (const m of made) m.startTime = a.startTime;
        },
        () => {}
      );
    this.anims.push(...made);
  }
  // 动画按节点规划。React 中途替换或新增的节点没有动画，会停在布局位置，随窗口左上角一起漂移。
  // 所以动画期间监听 DOM 变化，为新节点补上动画，并跟踪目标卡片；停稳即断开
  watch(host) {
    this.eye?.disconnect();
    const ours = r =>
        this.page.contains(r.target) && !this.rides(r.target) && (r.type === 'childList' || r.target !== this.page),
      eye = (this.eye = new MutationObserver(l => {
        if (this.held) return this.stage.unprime();
        if (!this.bare && l.some(ours)) {
          this.stage.fill(this.scene);
          this.mend();
          eye.takeRecords();
        }
        if (host) this.stage.aim(this.scene);
      }));
    eye.observe(this.page, WATCH);
    if (host) eye.observe(host, WATCH);
  }
  // 自身或祖先已有动画
  rides(e) {
    for (; e && e !== this.page; e = e.parentElement) if (this.on.has(e)) return true;
    return false;
  }
  // 铺满整页的背景改由背板绘制，原元素设为透明，否则会盖住圆角。由外向内逐层查找，返回最终看到的颜色
  lift(x, y) {
    // 用 clientWidth 比较，排除滚动条的宽度
    const list = [],
      W = this.page.clientWidth,
      H = this.page.clientHeight;
    for (let e = this.page; e; ) {
      const cs = getComputedStyle(e);
      if (cs.backgroundColor !== CLEAR && cs.backgroundImage === 'none') list.push(e);
      e = [...e.children].find(k => {
        const r = k.getBoundingClientRect();
        return r.left <= x + 1 && r.top <= y + 1 && r.right >= x + W - 1 && r.bottom >= y + H - 1;
      });
    }
    if (!list.length) return null;
    const color = ground(list.at(-1));
    this.take(list, { transition: 'none', 'background-color': 'transparent' });
    return color;
  }
  // 懒加载的内容到达后，从当前进度重新规划，让同名元素照常过渡。规划之前 bare 保持为真，否则 mend 会先把它们当成新增的节点，放到半路上
  // 空位随内容一起出现，趁动画撤销时测量
  filled() {
    this.whole = true;
    if (!this.bare || this.due) return;
    this.due = true;
    requestAnimationFrame(() => {
      this.due = this.bare = false;
      const u = this.p.at(document.timeline.currentTime),
        going = this.moving && !this.fading && this.p.to && this.from;
      if (going) this.clear();
      this.stage.place(this.scene);
      if (going) this.start(1, this.from, u);
      this.stage.seat();
    });
  }

  // late：内容到达时窗口已经展开的进度。到达之前，卡片里的元素停在屏幕上原来的位置；到达后用单独的弹簧从那里开始
  start(to, S, late = 0) {
    this.kind = 'card';
    if (!to) this.stage.sink(this);
    this.from = S;
    this.bare = !this.whole;
    const between = this.scene.page.between ?? {},
      spare = this.bare && S.copy.cloneNode(true);
    // 被窗口盖住的入口暂停 transition，否则 hover 褪色会在下面持续重绘
    if (!this.held) this.door.dataset.still = '';
    // 页面没有铺满时，露出的部分用应用的底色
    if (getComputedStyle(this.page).backgroundColor === CLEAR) this.page.style.background = ground(this.el);
    const y0 = this.page.scrollTop,
      x0 = this.page.scrollLeft,
      w0 = this.page.clientWidth,
      h0 = this.page.clientHeight,
      rolls = this.page.scrollHeight > this.page.clientHeight + 1;
    if (!to) this.survey();
    const st = this.el.getBoundingClientRect(),
      W = st.width,
      H = st.height,
      paper = this.lift(st.left, st.top),
      F = measure(this.page, st.left, st.top, 1, partsOf(this.page, this.scene.landing?.slot));
    // 对齐物理像素，否则 1.5 倍屏上整个窗口偏移半像素，文字模糊
    const l = dot(S.r.left - st.left),
      t = dot(S.r.top - st.top),
      r = W - dot(S.r.right - st.left),
      b = H - dot(S.r.bottom - st.top),
      up = v => Math.ceil(v * devicePixelRatio) / devicePixelRatio,
      out = up(Math.max(...S.radius) * 0.3);
    // 终点向外多出 out，让圆角落在屏幕之外，容器也相应加大
    // 四边到屏幕边缘的距离。中途换目标时，从当前位置出发
    const D = [t, r, b, l],
      t0 = performance.now(),
      u0 = this.p.at(t0),
      was = this.ins?.(u0),
      A = was && to && u0 < 0.98 ? was.map(v => v / (1 - u0)) : [...D],
      Z = was && !to && u0 > 0.02 ? D.map((v, i) => v + (was[i] - v) / u0) : [0, 0, 0, 0];
    // 晚到的内容还在走时改向：何时换样子、何时淡入，从它自己的进度换算成窗口的进度，画面才接得上
    const lag = this.lag?.(t0) ?? 0,
      moved = v => r3(Math.min(0.98, v + lag));
    this.lag = null;
    if (lag)
      for (const [k, m] of this.mind)
        if (typeof m === 'number') this.mind.set(k, moved(m));
        else m.from = moved(m.from);
    const ins = (this.ins = u => A.map((v, i) => mix(v, Z[i], u))),
      wide = u => {
        const [, r, , l] = ins(u);
        return W - l - r;
      },
      tall = u => {
        const [t, , b] = ins(u);
        return H - t - b;
      },
      vwide = late ? () => W : wide,
      vtall = late ? () => H : tall;
    const edge = u => ins(u).map(v => v - out * u + out);
    this.boxes[0].style.inset = -out + 'px';
    this.frame.style.inset = `0 ${2 * out}px ${2 * out}px 0`;
    const at2 = [0, 1],
      jobs = [],
      job = (el, f, at = at2) => jobs.push([el, at.map(u => ({ offset: u, ...f(u) }))]),
      px = (x, y) => ({ translate: `${r3(x)}px ${r3(y)}px` });
    // 窗口内的元素。晚到的内容有自己的进度，路径里要减去窗口当时的位移，所以关键帧取得密，并推迟到启动那一刻再算
    const own = [],
      act = (el, f, at = at2) => {
        this.on.add(el);
        const frames = at => at.map(u => ({ offset: u, ...f(u) }));
        if (late) own.push([el, () => frames([...new Set([...even, ...at])].sort((a, b) => a - b))]);
        else jobs.push([el, frames(at)]);
      };
    // 不用 hidden：它仍会被脚本和焦点滚动
    [
      ['TopLeft', ([t, , , l]) => px(l, t)],
      ['BottomRight', ([t, r, b, l]) => px(-r - l, -b - t)],
      ['TopRight', ([t, , b]) => px(0, t + b)],
      ['BottomLeft', ([t, r, b, l]) => px(l + r, -b - t)],
    ].forEach(([c, f], i) => {
      const box = this.boxes[i];
      box.style.overflow = 'clip';
      job(box, u => f(edge(u)));
    });
    const glide = u => {
      const [, , B, L] = edge(u),
        [T, , , l] = ins(u);
      return px(l - L + out, T + B + out);
    };
    job(this.frame, glide);

    // 背板用九宫格：中间和四边缩放，四角只平移，圆角画在角上，不需要裁切。w4 贴着窗口的左边和下边移动，所以左下角不用动
    const w4 = this.boxes[3],
      BW = W + 2 * out,
      BH = H + 2 * out,
      m = up(Math.max(2, ...S.radius) + 1),
      k7 = v => Math.max(0, Math.round(v * 1e7) / 1e7),
      over = u => {
        const [, r, , l] = edge(u);
        return -r - l;
      },
      down = u => {
        const [t, , b] = edge(u);
        return t + b;
      };
    const nine = (lap, names, host, css, fade, before = null) => {
        const made = [];
        for (const n of names) {
          const i = m - lap,
            w = BW - 2 * i,
            h = BH - 2 * i,
            sx = u => k7((BW + over(u) - 2 * i) / w),
            sy = u => k7((BH - down(u) - 2 * i) / h),
            [box, f] = {
              tl: [`left:0;top:0;width:${m}px;height:${m}px`, u => px(0, down(u))],
              tr: [`right:0;top:0;width:${m}px;height:${m}px`, u => px(over(u), down(u))],
              br: [`right:0;bottom:0;width:${m}px;height:${m}px`, u => px(over(u), 0)],
              bl: [`left:0;bottom:0;width:${m}px;height:${m}px`, null],
              top: [
                `left:${i}px;top:0;width:${w}px;height:${m}px;transform-origin:0 0`,
                u => ({ ...px(0, down(u)), scale: `${sx(u)} 1` }),
              ],
              bottom: [
                `left:${i}px;bottom:0;width:${w}px;height:${m}px;transform-origin:0 0`,
                u => ({ scale: `${sx(u)} 1` }),
              ],
              left: [
                `left:0;bottom:${i}px;width:${m}px;height:${h}px;transform-origin:0 100%`,
                u => ({ scale: `1 ${sy(u)}` }),
              ],
              right: [
                `right:0;bottom:${i}px;width:${m}px;height:${h}px;transform-origin:0 100%`,
                u => ({ ...px(over(u), 0), scale: `1 ${sy(u)}` }),
              ],
              mid: [
                `left:0;bottom:${i}px;width:${BW}px;height:${h}px;transform-origin:0 100%`,
                u => ({ scale: `${k7((BW + over(u)) / BW)} ${sy(u)}` }),
              ],
            }[n];
          const e = document.createElement('div'),
            c = css(n);
          if (c === null) continue;
          e.style.cssText = `position:absolute;inset:auto;box-sizing:border-box;pointer-events:none;${box};${c}`;
          e.dataset.piece = n;
          host.insertBefore(e, before);
          this.extra.push(e);
          made.push(e);
          if (f || fade) job(e, u => ({ ...f?.(u), ...(fade && { opacity: fade(u) }) }));
          // 同色的块重叠 1 像素，避免接缝
        }
        return made;
      },
      CORNER = { tl: ['top-left', 0], tr: ['top-right', 1], br: ['bottom-right', 2], bl: ['bottom-left', 3] },
      round = n => (CORNER[n] ? `border-${CORNER[n][0]}-radius:${S.radius[CORNER[n][1]]}px;` : ''),
      plate = (host, color, before) =>
        nine(
          1,
          ['mid', 'top', 'bottom', 'tl', 'tr', 'br', 'bl'],
          host,
          n => `background:${color};${round(n)}`,
          null,
          before
        );
    const sheet = plate(w4, paper, this.frame);

    // 旧样子：卡片底色铺满窗口，上面放卡片的副本
    // 卡片位置的小数部分，漏掉会让第一帧偏移
    const fx = S.r.left - st.left - l,
      fy = S.r.top - st.top - t;
    const base = this.add(w4, 'position:absolute;inset:0;pointer-events:none'),
      hold = this.add(w4, `position:absolute;inset:0 ${2 * out}px ${2 * out}px 0;pointer-events:none`),
      old = this.add(hold, `position:absolute;inset:${-out}px;pointer-events:none`),
      c = this.add(old, '', S.copy);
    plate(base, S.ground);
    job(hold, glide);
    old.dataset.still = '';
    if (spare) S.copy = spare;
    c.style.cssText += `;position:absolute;margin:0;box-sizing:border-box;left:${out + fx}px;top:${out + fy}px;width:${
      S.w
    }px;height:${
      S.h
    }px;overflow:visible;background-color:transparent;border-color:transparent;box-shadow:none;border-radius:0;translate:none;rotate:none;transform:none;scale:${
      S.z
    };transform-origin:0 0`;
    // 旧底色盖在新元素上面，必须在旧元素开始淡出之前消失，否则两层半透明叠加会发白
    this.fixed = freeze(c, S.styles);
    job(base, u => ({ opacity: u ? 0 : 1 }), [0, 0.2, 1]);
    // 副本里没有标签包裹的文字，各套一个 span，才能单独设置动画
    {
      const walk = document.createTreeWalker(c, NodeFilter.SHOW_TEXT),
        loose = [];
      while (walk.nextNode()) {
        const n = walk.currentNode,
          p = n.parentElement;
        if (
          n.data.trim() &&
          !p.closest(PART) &&
          (p === c || p.childElementCount || getComputedStyle(p).display === 'contents')
        )
          loose.push(n);
      }
      for (const n of loose) {
        const e = document.createElement('span');
        n.replaceWith(e);
        e.append(n);
      }
      for (const n of loose)
        if (n.parentElement.getClientRects().length === 1 && getComputedStyle(n.parentElement).display === 'inline')
          n.parentElement.style.display = 'inline-block';
    }
    // 内容压在窗口角上时会盖住背板的圆角，只对这个角使用裁切。副本中压角的元素按边框内沿加上圆角
    const cover = (root, x, y, i, out = []) => {
      for (const e of root.children) {
        const cs = getComputedStyle(e),
          r = e.getBoundingClientRect();
        if (cs.display !== 'contents') {
          if (r.left > x || r.right < x || r.top > y || r.bottom < y) continue;
          if (
            (painted(cs) || e.matches('img,video,canvas,svg,iframe')) &&
            parseFloat(cs.getPropertyValue(`border-${CORNER[ALL[i]][0]}-radius`)) < S.radius[i] - 1
          )
            out.push(e);
        }
        cover(e, x, y, i, out);
      }
      return out;
    };
    const ALL = ['tl', 'tr', 'br', 'bl'],
      v = c.getBoundingClientRect(),
      a = this.frame.getBoundingClientRect();
    ALL.forEach((n, i) => {
      if (S.radius[i] < 1) return;
      const right = i === 1 || i === 2,
        low = i > 1,
        bx = S.border[right ? 1 : 3][0],
        by = S.border[low ? 2 : 0][0],
        side = `border-${CORNER[n][0]}-radius`,
        own = cover(c, right ? v.right - bx - 1 : v.left + bx + 1, low ? v.bottom - by - 1 : v.top + by + 1, i);
      if (
        own.length ||
        cover(
          this.page,
          a.left + (right ? this.page.clientWidth - 1 : 1),
          a.top + (low ? this.page.clientHeight - 1 : 1),
          i
        ).length
      )
        this.boxes[[0, 2, 1, 3][i]].style.setProperty(side, S.radius[i] + 'px');
      for (const e of own) {
        e.style.setProperty(side, `${Math.max(0, S.radius[i] - bx) / S.z}px ${Math.max(0, S.radius[i] - by) / S.z}px`);
        const m = S.parts.get(e.closest(PART)?.dataset.part);
        if (m) m.radius[i] = Math.max(m.radius[i], Math.max(0, S.radius[i] - Math.max(bx, by)) / S.z);
      }
    });
    // 边框分八段沿窗口边缘移动。半透明边框重叠会加深，所以各段相接而不重叠
    if (S.border.some(b => b[0])) {
      const [T, Ri, B, L] = S.border,
        side = (n, b) => (b[0] ? `border-${n}:${b[0]}px ${b[1]} ${b[2]};` : ''),
        of = {
          top: [['top', T]],
          bottom: [['bottom', B]],
          left: [['left', L]],
          right: [['right', Ri]],
          tl: [
            ['top', T],
            ['left', L],
          ],
          tr: [
            ['top', T],
            ['right', Ri],
          ],
          br: [
            ['bottom', B],
            ['right', Ri],
          ],
          bl: [
            ['bottom', B],
            ['left', L],
          ],
        };
      nine(
        0,
        Object.keys(of),
        w4,
        n => (of[n].some(([, b]) => b[0]) ? of[n].map(([k, b]) => side(k, b)).join('') + round(n) : null),
        u => 1 - u
      );
    }

    // 同名元素视为同一个元素：在屏幕上沿直线移动，宽、高、圆角同步变化，不受窗口位移影响。
    // 中途改向时从当前的位置和大小出发。状态按名字保存，React 替换节点后仍然有效
    // 未被打断时窗口的宽高，用来判断内容能否放下；中途改向不影响已经做出的判断
    const plain = late ? [() => W, () => H] : [u => W - (l + r) * (1 - u), u => H - (t + b) * (1 - u)];
    const A1 = [...A],
      Z1 = [...Z],
      org0 = u => [l * (1 - u), t * (1 - u)],
      corner = u => [mix(A1[3], Z1[3], u), mix(A1[0], Z1[0], u)];
    // 晚到的内容走到 v 时，窗口走到哪里
    const sync = new Map(),
      uOf = v => {
        const from = Number.isFinite(this.p.t0) ? this.p.t0 : 0;
        if (sync.from !== from) {
          sync.clear();
          sync.from = from;
        }
        if (!sync.has(v)) {
          let lo = 0,
            hi = own.D;
          for (let i = 0; i < 30; i++) {
            const m = (lo + hi) / 2;
            own.q.at(m) < v ? (lo = m) : (hi = m);
          }
          sync.set(v, this.p.at(from + lo));
        }
        return sync.get(v);
      };
    // org：窗口左上角的位置，子元素随它移动，计算路径时要减去。stay：抵消窗口的位移，元素在屏幕上不动
    const org = late ? v => corner(uOf(v)) : corner,
      stay = v => {
        const [x, y] = org(v);
        return [l - x, t - y];
      };
    if (this.bare) job(c, u => px(...stay(u)));
    if (late) this.lag = t => this.p.at(t) - own.q.at(t - (own.t0 ?? t));
    // 返回一组关键帧，使 m 的参考点 ref 落在 local(u)，并缩放到 size(u)。应用自己写的 translate 和 scale 保留叠加
    const put = (m, ref, size, local) => {
      const [bx = '0px', by = '0px'] = m.translate === 'none' ? [] : m.translate.split(' '),
        bs = m.scale === 'none' ? [1] : m.scale.split(' ').map(Number),
        off = u => {
          const [x, y] = local(u),
            g = size(u);
          return [x - m.px - g * (ref[0] - m.px), y - m.py - g * (ref[1] - m.py)];
        };
      return {
        off,
        css: u => {
          const [x, y] = off(u),
            g = size(u);
          return {
            translate: `calc(${bx} + ${r3(x)}px) calc(${by} + ${r3(y)}px)`,
            scale: bs.map(v => Math.round(v * g * 1e5) / 1e5).join(' '),
          };
        },
      };
    };
    const inCopy = new Map([...c.querySelectorAll(PART)].map(e => [e.dataset.part, e])),
      cx = S.r.left - st.left,
      cy = S.r.top - st.top,
      both = [];
    const pair = (name, f, v = late ? 0 : u0, when = t0) => {
      const s = S.parts.get(name),
        se = inCopy.get(name);
      if (!s || !se || !s.w || !f.w) return null;
      const kept = this.mind.get(name),
        z = S.z,
        text = s.byFont && f.byFont,
        side = f.side,
        line = between[name];
      // 两端的几何。文字：锚点和字号；其他：位置、宽高、四个圆角、里面内容的中心和大小
      const core = s.core && f.core ? [[cx + s.core[0] * z, cy + s.core[1] * z, s.core[2] * z], f.core] : [[], []];
      let C = text
          ? [cx + (s.x + side * s.w) * z, cy + s.y * z, s.size * z]
          : [cx + s.x * z, cy + s.y * z, s.w * z, s.h * z, ...s.radius.map(v => v * z), ...core[0]],
        F = text ? [f.x + side * f.w, f.y, f.size] : [f.x, f.y, f.w, f.h, ...f.radius, ...core[1]];
      // 两端长宽比不同时怎么画。clip-path 动画比平移晚一帧，边缘会抖，能不用就不用：
      //   photo：两端都是图片，各放一张完整的图，用四层只平移的容器裁切；slab：两端都是纯色，用几块只平移和缩放的板拼成；
      //   fill：纯色但四个圆角不同，同样用四层容器；cut：其余的才用 clip-path
      const same = R => Math.max(...R.slice(4, 8)) - Math.min(...R.slice(4, 8)) < 0.5,
        grow = text ? 1 : Math.max(C[2] / f.w, C[3] / f.h),
        uneven = !text && Math.max(f.w * grow - C[2], f.h * grow - C[3]) > 0.75;
      const how =
        !uneven || s.byFont || f.byFont || s.clipped || f.clipped
          ? null
          : s.photo && f.photo
          ? 'photo'
          : !s.flat || !f.flat
          ? 'cut'
          : same(C) && same(F)
          ? 'slab'
          : s.flat.line || f.flat.line
          ? 'cut'
          : 'fill';
      // 静止时浏览器把矩形的边对齐到像素
      if (how && how !== 'cut')
        [C, F] = [C, F].map(([x, y, w, h, ...r]) => [dot(x), dot(y), dot(x + w) - dot(x), dot(y + h) - dot(y), ...r]);
      const area = R =>
          text ? [R[0] - (side * f.w * R[2]) / f.size, R[1], (f.w * R[2]) / f.size, (f.h * R[2]) / f.size] : R,
        c0 = area(C),
        f0 = area(F);
      // page 的 between 让个别元素提前到位，但不能超出正在展开的窗口：每条边留 12 像素，避免贴住边框和圆角，原本更窄的按原值；静止时就在窗口外的边不限制
      const caps = late
        ? []
        : [
            [c0[0], f0[0], l, 0, -1],
            [c0[1], f0[1], t, 0, -1],
            [c0[0] + c0[2], f0[0] + f0[2], W - r, W, 1],
            [c0[1] + c0[3], f0[1] + f0[3], H - b, H, 1],
          ]
            .map(([from, to, w0, w1, way]) => [from, to, w0, w1, way, Math.min(12, way * (w0 - from), way * (w1 - to))])
            .filter(([from, to, , , way, gap]) => way * (to - from) > 0.5 && gap > -1)
            .map(([from, to, w0, w1, way, gap]) => [from, to, w0 - way * gap, w1 - way * gap]);
      const q = line
        ? u =>
            Math.max(
              0,
              Math.min(seg(u, ...line), ...caps.map(([from, to, w0, w1]) => (mix(w0, w1, u) - from) / (to - from)))
            )
        : u => u;
      // turn：改向后不会再到达的区间，截断以免外推出过大的缩放
      const q0 = q(v),
        here = kept?.now?.(when),
        mid = here?.length === C.length && (to ? q0 < 0.98 : q0 > 0.02),
        turn = to ? v - 0.25 : v + 0.25;
      const a = mid && to ? F.map((e, i) => e + (here[i] - e) / (1 - q0)) : C,
        d = mid && !to ? C.map((e, i) => e + (here[i] - e) / q0) : F;
      const path = u => {
        const k = q(mid ? (to ? Math.max(u, turn) : Math.min(u, turn)) : u);
        return a.map((e, i) => mix(e, d[i], k));
      };
      // 生成一端的关键帧。slab 只移动里面的内容，底色和边框由板来画；其余的放大到盖满目标框
      const face = (me, z, dx, dy) => {
        const fit = me.byFont && !text ? Math.min : Math.max,
          by = (how === 'slab' || how === 'fill') && me.core,
          ref = text ? [me.x + side * me.w, me.y] : by ? [me.core[0], me.core[1]] : [me.x, me.y];
        const size = u => {
          const R = path(u);
          return (text ? R[2] / me.size : by ? R[10] / me.core[2] : fit(R[2] / me.w, R[3] / me.h)) / z;
        };
        const move = put(me, ref, size, u => {
          const R = path(u),
            [ox, oy] = org(u),
            g = size(u),
            [x, y] = by ? [R[8], R[9]] : R;
          return [
            (x - ox - dx) / z + (text || by ? 0 : (R[2] / z - me.w * g) / 2),
            (y - oy - dy) / z + (text || by ? 0 : (R[3] / z - me.h * g) / 2),
          ];
        });
        const trim = u => {
          const R = path(u),
            g = size(u) * z,
            x = Math.max(0, (me.w - R[2] / g) / 2),
            y = Math.max(0, (me.h - R[3] / g) / 2);
          return `inset(${r3(y)}px ${r3(x)}px round ${R.slice(4, 8)
            .map(v => r3(Math.max(0, v) / g) + 'px')
            .join(' ')})`;
        };
        return { size, off: move.off, css: how === 'cut' ? u => ({ ...move.css(u), clipPath: trim(u) }) : move.css };
      };
      // 整个矩形在某一层里的位置、宽高、圆角
      const frame = (z, dx, dy) => u => {
        const R = path(u),
          [ox, oy] = org(u);
        return [
          (R[0] - ox - dx) / z,
          (R[1] - oy - dy) / z,
          Math.max(0, R[2]) / z,
          Math.max(0, R[3]) / z,
          Math.max(0, R[4]) / z,
        ];
      };
      // 完整的图相对矩形的位置和宽高
      const picture = (me, z) => u => {
        const R = path(u),
          k = cl(q(u)),
          one = s.photo.src === f.photo.src && s.photo.fit === f.photo.fit;
        return lay(
          one ? { ...me.photo, at: s.photo.at.map((v, i) => mix(v, f.photo.at[i], k)) } : me.photo,
          R[2],
          R[3]
        ).map(v => v / z);
      };
      // 在窗口坐标里占据的矩形：rect0 是未被打断的路径，rect 是实际路径
      const rect0 = u => {
          const k = q(u),
            R = area(C.map((e, i) => mix(e, F[i], k))),
            [ox, oy] = org0(u);
          return [R[0] - ox, R[1] - oy, R[2], R[3]];
        },
        rect = u => {
          const R = area(path(u)),
            [ox, oy] = org(u);
          return [R[0] - ox, R[1] - oy, R[2], R[3]];
        };
      return {
        name,
        kept,
        f,
        s,
        se,
        line,
        path,
        how,
        frame,
        picture,
        rect0,
        rect,
        nu: face(f, 1, 0, 0),
        was: face(s, z, fx, fy),
        bend: mid && turn > 0 && turn < 1 ? [r3(turn)] : [],
        // 当前在屏幕上的几何，供改向、换节点、换窗口时衔接
        now: t => {
          const u = this.p.at(t),
            v = late && own.q ? own.q.at(t - (own.t0 ?? t)) : u,
            R = path(v),
            o = org(v),
            i = ins(u);
          R[0] += i[3] - o[0];
          R[1] += i[0] - o[1];
          return R;
        },
      };
    };
    for (const [name, f] of F) {
      const m = pair(name, f);
      if (!m) continue;
      const { s, se } = m;
      both.push(m);
      // 静止时图片边缘对齐像素，动画中不对齐，会露出细缝。副本按静止时的大小绘制，差值用 margin 补回
      if (s.snap && s.snap.some(v => Math.abs(v) > 0.01)) {
        const cs = getComputedStyle(se),
          [dw, dh] = s.snap,
          box = cs.boxSizing === 'border-box';
        if (box)
          Object.assign(se.style, {
            width: parseFloat(cs.width) + dw + 'px',
            height: parseFloat(cs.height) + dh + 'px',
            marginRight: parseFloat(cs.marginRight) - dw + 'px',
            marginBottom: parseFloat(cs.marginBottom) - dh + 'px',
            maxWidth: 'none',
            maxHeight: 'none',
          });
      }
    }
    // 替身：代替原来的元素画出会变大小的矩形，新旧两层各一份，几何完全相同，换层时看不出来
    const trays = new Map(),
      stands = new Map(),
      k6 = v => Math.round(v * 1e6) / 1e6,
      div = (host, css) =>
        this.add(host, `position:absolute;left:0;top:0;pointer-events:none;transform-origin:0 0;${css}`);
    // 启动时推迟到全部测量完成再创建，边测量边创建会反复触发样式重算和布局
    let queue = [];
    const soon = f => (queue ? queue.push(f) : f());
    // 卡片副本的边框宽度取自计算样式：clientLeft 取整，1.5 倍屏上会差半个物理像素
    // 整页那层限制在视口内，免得撑出滚动条
    const tray = host => {
      if (!trays.has(host))
        trays.set(
          host,
          host === c
            ? this.add(
                c,
                `position:absolute;z-index:-1;left:${-S.border[3][0] / S.z}px;top:${
                  -S.border[0][0] / S.z
                }px;width:0;height:0;pointer-events:none`
              )
            : this.add(
                host,
                `position:absolute;z-index:-1;left:${x0}px;top:${y0}px;width:${w0}px;height:${h0}px;overflow:clip;pointer-events:none`
              )
        );
      return trays.get(host);
    };
    const move = (x, y) => `${r3(x)}px ${r3(y)}px`;
    // 纯色矩形：横竖两条加四个圆角，互相重叠 1 像素
    const slab = (host, color, rect, at) => {
      const rr = Math.max(...at.map(u => rect(u)[4])),
        piece = (css, w0, f) =>
          act(
            div(host, `width:${w0}px;height:${w0}px;background:${color};${css}`),
            u => {
              const [x, y, w, h] = f(...rect(u));
              return { translate: move(x, y), scale: `${k6(Math.max(0, w) / w0)} ${k6(Math.max(0, h) / w0)}` };
            },
            at
          );
      if (rr < 0.5) return piece('', 64, (x, y, w, h) => [x, y, w, h]);
      piece('', 64, (x, y, w, h, r) => [x + r - 0.5, y, w - 2 * r + 1, h]);
      piece('', 64, (x, y, w, h, r) => [x, y + r - 0.5, w, h - 2 * r + 1]);
      ['top-left', 'top-right', 'bottom-right', 'bottom-left'].forEach((k, i) =>
        piece(`border-${k}-radius:${rr}px`, rr, (x, y, w, h, r) => [
          x + (i === 1 || i === 2 ? w - r : 0),
          y + (i > 1 ? h - r : 0),
          r,
          r,
        ])
      );
    };
    // 图片，或圆角各不相同的纯色：四层容器各裁一条边、各带一个圆角，只做平移，最里面是完整的图或底色。没有圆角时两层就够
    // 浏览器把裁切框向外取整，坐标有千分之一的误差就会多露一个像素，所以每边收进 EPS
    const EPS = 0.02,
      pane = (host, { photo, color }, radius, rect, pic, at) => {
        const four = radius.some(r => r >= 0.5),
          M = up(Math.max(...at.map(u => rect(u)[2])) + 2),
          N = up(Math.max(...at.map(u => rect(u)[3])) + 2),
          side = ['top-left', 'top-right', 'bottom-right', 'bottom-left'];
        let e = host;
        const nest = (k, f) => {
          e = div(e, `width:${M}px;height:${N}px;overflow:clip;border-${k}-radius:${radius[side.indexOf(k)]}px`);
          act(
            e,
            u => {
              const [x, y, w, h] = rect(u);
              return { translate: move(...f(x + EPS, y + EPS, w - 2 * EPS, h - 2 * EPS)) };
            },
            at
          );
        };
        nest('top-left', (x, y) => [x, y]);
        nest('bottom-right', (x, y, w, h) => [w - M, h - N]);
        if (four) {
          nest('top-right', (x, y, w, h) => [0, N - h]);
          nest('bottom-left', (x, y, w, h) => [M - w, h - N]);
        }
        if (!photo) {
          e.style.background = color;
          return;
        }
        const [, , w1, h1] = pic(at.at(-1)),
          base = Math.max(w1, 1),
          tall = Math.max(h1, 1),
          img = document.createElement('img');
        img.decoding = 'sync';
        img.src = photo.src;
        img.alt = '';
        this.add(
          e,
          `position:absolute;left:0;top:0;width:${base}px;height:${tall}px;max-width:none;max-height:none;margin:0;padding:0;border:0;object-fit:fill;pointer-events:none;transform-origin:0 0`,
          img
        );
        act(
          img,
          u => {
            const [, , w, h] = rect(u),
              [px, py, pw, ph] = pic(u);
            return {
              translate: move(px - (four ? 0 : w - M), py - (h - N)),
              scale: `${k6(pw / base)} ${k6(ph / tall)}`,
            };
          },
          at
        );
      };
    const stand = (m, side, me, z, dx, dy, fade, at) => {
      const key = m.name + side,
        g = div(tray(side ? c : this.page), ''),
        rect = m.frame(z, dx, dy);
      stands.get(key)?.remove();
      stands.set(key, g);
      g.dataset.stand = m.name;
      act(g, u => ({ opacity: fade(u) }), at);
      if (m.how !== 'slab')
        return pane(
          g,
          m.how === 'photo' ? { photo: me.photo } : { color: me.flat.color },
          me.radius,
          rect,
          m.how === 'photo' && m.picture(me, z),
          at
        );
      const wide = u => mix(m.s.flat.line * S.z, m.f.flat.line, cl(u)) / z;
      if (m.s.flat.line || m.f.flat.line) slab(g, me.flat.edge, rect, at);
      slab(
        g,
        me.flat.color,
        u => {
          const [x, y, w, h, r] = rect(u),
            b = wide(u);
          return [x + b, y + b, w - 2 * b, h - 2 * b, Math.max(0, r - b)];
        },
        at
      );
    };
    // 所有同名元素在同一时刻由旧换新，时机是窗口能放下新样子。换得太早，换行不同的文字会被窗口裁断；各自切换，旧层会盖住别的元素的新样子
    const fits = m => u => {
        const [x, , w] = m.rect0(u);
        return x > -1.5 && x + w < plain[0](u) + 1.5;
      },
      swap = Math.max(
        0.2,
        ...both.map(
          m =>
            m.kept?.from ??
            Math.min(0.6, ...[Math.max(0.2, ...even.filter(u => u < 1 && !fits(m)(u)).map(u => u + 0.05))])
        )
      );
    const lane = (m, faces = [m.nu, m.was]) => {
      const { f, s, se, from, how } = m,
        at = [
          ...new Set([
            ...(m.line || how === 'cut' || how === 'photo' ? even : at2),
            ...m.bend,
            r3(from - 0.15),
            r3(from),
            Math.min(1, r3(from + 0.2)),
          ]),
        ].sort((a, b) => a - b),
        come = u => f.opacity * cl((u - from + 0.15) / 0.15),
        go = u => s.opacity * cl((from + 0.2 - u) / 0.2),
        stood = how && how !== 'cut';
      if (faces.includes(m.nu)) {
        if (stood)
          soon(() => {
            stand(m, 0, f, 1, 0, 0, come, at);
            this.take([f.el], how === 'photo' ? { transition: 'none', opacity: '0' } : BARE, [f.slow]);
          });
        if (how === 'photo') this.on.add(f.el);
        else act(f.el, u => ({ ...m.nu.css(u), opacity: come(u) }), at);
      }
      if (faces.includes(m.was)) {
        if (stood)
          soon(() => {
            stand(m, 1, s, S.z, fx, fy, go, at);
            Object.assign(
              se.style,
              how === 'photo' ? { opacity: '0' } : { background: 'transparent', borderColor: 'transparent' }
            );
          });
        if (how === 'photo') this.on.add(se);
        else act(se, u => ({ ...m.was.css(u), opacity: go(u) }), at);
      }
    };
    // 面积小的放在上层，图片放大时不会盖住文字
    const big = m => m.f.w * m.f.h;
    if (both.some((m, i) => both.some((n, j) => j > i && big(n) > 1.5 * big(m)))) {
      const l = both
          .toSorted((a, b) => big(b) - big(a))
          .flatMap((m, i) => [
            [m.f.el, i],
            [m.se, i],
          ]),
        still = l.map(([e]) => getComputedStyle(e).position === 'static');
      l.forEach(([e, i], k) => this.take([e], { 'z-index': String(i + 1), ...(still[k] && { position: 'relative' }) }));
    }
    for (const m of both.toSorted((a, b) => big(b) - big(a))) {
      m.from = swap;
      this.mind.set(m.name, m);
      lane(m);
    }
    // 只在一端存在的元素：新的等窗口能放下时淡入，旧的在新的开始出现之后才完全消失，中间不留空白。包含同名元素的容器不能设动画，否则会带动里面的元素。
    // 视口外的元素不建动画
    let o = this.frame.getBoundingClientRect();
    const box = r => [r.left - o.left, r.top - o.top, r.width, r.height],
      off = r => {
        const [x, y, w, h] = box(r);
        return y + h <= 0 || y >= H || x + w <= 0 || x >= W;
      };
    const dig = (el, keep, via, out = []) => {
        for (const e of el.children) {
          if (keep.includes(e) || this.extra.includes(e)) continue;
          if (keep.some(p => e.contains(p))) {
            via.push(e);
            dig(e, keep, via, out);
          } else {
            const r = e.getBoundingClientRect(),
              flat = !r.width && !r.height;
            if (flat && getComputedStyle(e).display === 'contents') dig(e, keep, via, out);
            else if (!off(r)) out.push(e);
          }
        }
        return out;
      },
      shade = l => l.map(e => [e, +getComputedStyle(e).opacity]);
    const pairs = both.map(m => m.se),
      named = this.bare || late ? [...inCopy.values()] : pairs,
      via = [[], []],
      gone = shade(dig(c, named, via[0])),
      come = shade(
        dig(
          this.page,
          both.map(m => m.f.el),
          via[1]
        )
      );
    // 包含同名元素的容器若有背景或边框，由一个只有背景和边框的替身代它移动，容器本身设为透明，停稳后还原。
    // 容器里没有标签的文字和伪元素也由替身显示：克隆容器，只显示文字和伪元素；原容器相反，只显示子元素
    const drawn = e => ['::before', '::after'].some(k => !/^(none|normal)$/.test(getComputedStyle(e, k).content)),
      airy = e => getComputedStyle(e).display === 'contents',
      said = e => wordy(e) || [...e.children].some(k => airy(k) && said(k)),
      speaks = e => !airy(e) && (drawn(e) || (!c.contains(e) && said(e)));
    const sheets = (list, host) => {
      list = list.filter(e => painted(getComputedStyle(e)) || speaks(e));
      const talk = list.filter(speaks),
        kids = [],
        edge = host === c ? [S.border[3][0] / S.z, S.border[0][0] / S.z] : [0, 0],
        mute = (g, e) => {
          const l = [...e.children].filter(k => !k.classList.contains('k-hit'));
          [...g.children].forEach((x, i) => {
            if (airy(l[i])) return mute(x, l[i]);
            x.style.visibility = 'hidden';
            if (getComputedStyle(l[i]).visibility === 'visible') kids.push(l[i]);
          });
        };
      const made = list.map(e => {
        const cs = getComputedStyle(e),
          r = e.getBoundingClientRect(),
          v = host.getBoundingClientRect(),
          z = host === c ? S.z : 1,
          g = talk.includes(e) ? copy(e) : undefined;
        let opacity = 1;
        for (let x = e; x !== host; x = x.parentElement) opacity *= +getComputedStyle(x).opacity;
        if (g) {
          mute(g, e);
          for (const x of [g, ...g.querySelectorAll('*')])
            for (const k of ['data-part', 'data-k-door', 'data-k-spot']) x.removeAttribute(k);
        }
        this.add(
          host,
          `position:absolute;z-index:-1;margin:0;box-sizing:border-box;pointer-events:none;left:${
            (r.left - v.left) / z - edge[0] + host.scrollLeft
          }px;top:${(r.top - v.top) / z - edge[1] + host.scrollTop}px;width:${r.width / z}px;height:${
            r.height / z
          }px;${[
            ...PAINT,
            ...(g ? ['color', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', ...TEXT] : []),
          ]
            .map(k => `${k}:${cs.getPropertyValue(k)}`)
            .join(';')}`,
          g
        );
        return [this.extra.at(-1), opacity, e];
      });
      this.take(list, BARE);
      this.take(kids, { visibility: 'visible' });
      this.take(talk, { visibility: 'hidden' });
      return made;
    };
    // overflow 会裁掉从容器外移入的元素。静止时没有裁掉内容的容器，动画期间改为 visible；布局因此变化的恢复原样
    const loosen = list => {
      const l = list.filter(
        e =>
          getComputedStyle(e).overflow !== 'visible' &&
          e.scrollWidth <= e.clientWidth + 1 &&
          e.scrollHeight <= e.clientHeight + 1
      );
      if (!l.length) return;
      const at = () =>
          l.map(e =>
            [e, e.firstElementChild, e.lastElementChild].flatMap(x => {
              const r = x.getBoundingClientRect();
              return [r.left, r.top, r.width, r.height];
            })
          ),
        was = at();
      const how = l
        .map(e => getComputedStyle(e))
        .map(cs => ({
          overflow: 'visible',
          ...(cs.display === 'block' && { display: 'flow-root' }),
          ...(cs.minWidth === 'auto' && { 'min-width': '0' }),
          ...(cs.minHeight === 'auto' && { 'min-height': '0' }),
        }));
      l.forEach((e, i) => this.take([e], how[i]));
      const now = at();
      l.forEach((e, i) => {
        if (now[i].some((v, j) => Math.abs(v - was[i][j]) > 0.5)) {
          const k = this.taken.findIndex(t => t[0] === e && 'overflow' in t[1]),
            [[, old]] = this.taken.splice(k, 1);
          for (const p in old) e.style.setProperty(p, old[p]);
        }
      });
    };
    loosen(via[0]);
    loosen(via[1]);
    gone.unshift(...sheets(via[0], c));
    const backs = sheets(via[1], this.page);
    come.unshift(...backs);
    // 只在一端存在的元素跟随最近的同名元素：在它右侧则跟随右边缘，在下方则跟随下边缘，避免被放大的图片盖住
    const gap = (a, b) =>
      Math.hypot(
        Math.max(a[0] - b[0] - b[2], b[0] - a[0] - a[2], 0),
        Math.max(a[1] - b[1] - b[3], b[1] - a[1] - a[3], 0)
      );
    // 水平方向优先跟随左对齐且位移最小的元素，否则会被横向移动的元素带偏
    const follow = (e, t) => {
      const cs = getComputedStyle(e);
      if (!both.length || cs.display === 'inline') return null;
      const r = box(e.getBoundingClientRect()),
        home = m => m.rect0(t),
        run = m => Math.abs(m.rect0(1)[0] + org0(1)[0] - m.rect0(0)[0] - org0(0)[0]),
        m = both.reduce((x, y) => (gap(home(y), r) < gap(home(x), r) ? y : x)),
        a = home(m),
        right = r[0] >= a[0] + a[2] - 1,
        low = r[1] >= a[1] + a[3] - 1;
      const flush = right ? [] : both.filter(m => Math.abs(home(m)[0] - r[0]) < 2),
        n = flush.length ? flush.reduce((x, y) => (run(y) < run(x) ? y : x)) : m,
        edge = k => {
          const b = m[k],
            c = n[k];
          return u => {
            const p = b(u),
              q = c(u);
            return [q[0] + right * q[2], p[1] + low * p[3]];
          };
        },
        e0 = edge('rect0'),
        e1 = edge('rect'),
        from = e0(t),
        [bx = '0px', by = '0px'] = cs.translate === 'none' ? [] : cs.translate.split(' ');
      return {
        at: m.line || n.line ? even : m.bend,
        base: [bx, by],
        by: u => {
          const b = e0(u);
          return [b[0] - from[0], b[1] - from[1]];
        },
        off: u => {
          const b = e1(u);
          return [b[0] - from[0], b[1] - from[1]];
        },
      };
    };
    const at0 = (p, u) => {
      if (!p) return null;
      const [x, y] = p.off(u);
      return { translate: `calc(${p.base[0]} + ${r3(x)}px) calc(${p.base[1]} + ${r3(y)}px)` };
    };
    // 窗口能放下该元素的文字时开始淡入，最迟在进度 0.72
    const ready = (e, f) => {
      range.selectNodeContents(e);
      const r = box(range.getBoundingClientRect()),
        fits = u => {
          const [x, y] = f?.by(u) ?? [0, 0];
          return (
            r[0] + x > -1 &&
            r[1] + y > -1 &&
            r[0] + x + r[2] < plain[0](u) + 1 &&
            Math.min(r[1] + y + 24, H) < plain[1](u) + 1
          );
        };
      let u = 1;
      for (const v of [...even].reverse()) {
        if (!fits(v)) break;
        u = v;
      }
      return Math.min(0.72, Math.max(both.length ? 0.3 : 0.2, u));
    };
    // 旧元素淡出的起止进度
    const put0 = e => {
        const v = getComputedStyle(e).translate,
          [bx = '0px', by = '0px'] = v === 'none' ? [] : v.split(' ');
        return { base: [bx, by], off: stay };
      },
      outs = gone.map(([e]) => follow(e, 0) ?? (late ? put0(e) : null)),
      paths = come.map(([e]) => follow(e, 1)),
      starts = come.map(([e, , of], i) => this.mind.get(of ?? e) ?? (of ? 0.2 : r3(ready(e, paths[i])))),
      mixed = (f, ...at) => [...new Set([...(f?.at ?? []), ...at])].sort((a, b) => a - b),
      first = starts.length > backs.length ? Math.min(...starts.slice(backs.length)) : 0.4,
      fade = both.length ? [Math.max(0.1, first - 0.3), Math.max(0.45, first + 0.05)] : [0.05, 0.3];
    // 旧样子里有、新页面里没有的
    if (late)
      for (const e of named)
        if (!pairs.includes(e)) {
          const p = put0(e),
            o = +getComputedStyle(e).opacity;
          act(e, u => ({ ...at0(p, u), opacity: o * cl(1 - u / 0.3) }), [0, 0.3, 1]);
        }
    // 内容到达之前已经淡出的比例
    const dim = late ? cl((0.3 - late) / 0.25) : 1;
    gone.forEach(([e, o], i) =>
      act(
        e,
        u => ({ ...at0(outs[i], u), opacity: o * dim * cl((fade[1] - u) / (fade[1] - fade[0])) }),
        mixed(outs[i], 0, ...fade, 1)
      )
    );
    const rows = [],
      step = ({ e, path, from, opacity }) => {
        const end = r3(Math.min(1, from + 0.27));
        act(
          e,
          u => ({ ...at0(path, u), opacity: opacity * cl((u - from) / (end - from)) }),
          mixed(path, 0, from, end, 1)
        );
      },
      enter = (e, opacity, path, from, of = e) => {
        const x = { e, of, r: box(e.getBoundingClientRect()), from, path, opacity };
        rows.push(x);
        this.mind.set(of, from);
        step(x);
      };
    // 元素的替身在容器的替身之后插入，叠在它上面
    come.forEach(([e, opacity, of], i) => enter(e, opacity, paths[i], starts[i], of));
    for (const f of queue) f();
    queue = null;

    // 动画期间布局发生位移：先抵消位移，让画面保持不动，再在剩余时间里过渡到新位置
    const shoved = (now, t) => {
      const sx = this.page.scrollLeft - x0,
        sy = this.page.scrollTop - y0,
        away = (r, x, y) => {
          const d = [r[0] + sx - x, r[1] + sy - y];
          return Math.abs(d[0]) + Math.abs(d[1]) > 1 ? d : null;
        };
      both.forEach((m, i) => {
        const { f } = m;
        if (!f.el.isConnected) return;
        const r = box(f.el.getBoundingClientRect()),
          g = m.how === 'photo' ? 1 : m.nu.size(now),
          [ox, oy] = m.how === 'photo' ? [0, 0] : m.nu.off(now),
          d = away(r, f.px + ox + g * (f.bl - f.px), f.py + oy + g * (f.bt - f.py));
        if (!d) return;
        const [dx, dy] = d,
          n = pair(
            m.name,
            {
              ...f,
              x: f.x + dx,
              y: f.y + dy,
              core: f.core && [f.core[0] + dx, f.core[1] + dy, f.core[2]],
              px: f.px + dx,
              py: f.py + dy,
              bl: f.bl + dx,
              bt: f.bt + dy,
            },
            now,
            t
          );
        n.from = m.from;
        both[i] = n;
        this.mind.set(n.name, n);
        lane(n);
      });
      for (const x of rows) {
        if (!x.of.isConnected) continue;
        const r = box(x.of.getBoundingClientRect()),
          [ox, oy] = x.of === x.e && x.path ? x.path.off(now) : [0, 0],
          d = away(r, x.r[0] + ox, x.r[1] + oy);
        if (!d) continue;
        const [dx, dy] = d,
          p = x.path;
        x.r = [x.r[0] + dx, x.r[1] + dy, r[2], r[3]];
        if (x.of !== x.e) {
          x.e.style.left = parseFloat(x.e.style.left) + dx + 'px';
          x.e.style.top = parseFloat(x.e.style.top) + dy + 'px';
        }
        x.path = {
          at: [...(p?.at ?? []), now],
          base: p?.base ?? ['0px', '0px'],
          off: u => {
            const [a, b] = p?.off(u) ?? [0, 0],
              k = cl((1 - u) / (1 - now));
            return [a - dx * k, b - dy * k];
          },
        };
        step(x);
      }
    };
    // DOM 变化后的修补。被替换的节点沿用原来的路径和透明度；新增的节点跟随最近的同名元素，从当前时刻淡入
    this.mend = () => {
      const l = late ? own : jobs,
        n = l.length,
        t = document.timeline.currentTime,
        now = r3(cl(Math.min(0.98, late && own.q ? own.q.at(t - (own.t0 ?? t)) : this.p.at(t))));
      o = this.frame.getBoundingClientRect();
      // 先处理仍在的节点。新节点还没有动画，放在前面会被误判为位移
      const fresh = this.lift(o.left, o.top);
      if (fresh) for (const e of sheet) e.style.background = fresh;
      if (!late) shoved(now, t);
      for (const [name, f] of measure(
        this.page,
        o.left,
        o.top,
        1,
        partsOf(this.page, this.scene.landing?.slot).filter(e => !this.rides(e))
      )) {
        const i = both.findIndex(m => m.name === name),
          old = both[i];
        if (old?.f.el.isConnected) continue;
        const m = pair(name, f, now, t);
        if (!m) continue;
        m.from = old?.from ?? Math.min(1, now + 0.15);
        old ? (both[i] = m) : both.push(m);
        this.mind.set(name, m);
        lane(m, old ? [m.nu, m.was] : [m.nu]);
      }
      const via = [],
        come = shade(
          dig(
            this.page,
            both.map(m => m.f.el),
            via
          )
        );
      loosen(via);
      for (const [e, opacity, of] of [...sheets(via, this.page), ...come]) {
        if (this.on.has(e)) continue;
        const r = box(e.getBoundingClientRect()),
          i = rows.findIndex(
            x =>
              !x.of.isConnected && !of === (x.of === x.e) && Math.abs(x.r[0] - r[0]) < 2 && Math.abs(x.r[1] - r[1]) < 2
          ),
          old = i < 0 ? null : rows.splice(i, 1)[0],
          path = follow(e, 1);
        if (old && of) old.e.remove();
        enter(e, opacity, path, old?.from ?? (of ? now : Math.max(now, r3(ready(e, path)))), of);
      }
      // 容器已移除，对应的背板一并移除
      for (const x of rows) if (x.of !== x.e && !x.of.isConnected) x.e.remove();
      this.more(l, n);
    };
    // 目标卡片移动后，整个窗口在剩余时间里补上差值。内部元素随窗口移动，不用重算
    this.chase = r => {
      const v = this.stage.root.getBoundingClientRect(),
        [gx, gy] = this.drift(),
        dx = dot(r.left - gx - v.left) - A[3],
        dy = dot(r.top - gy - v.top) - A[0],
        u = this.p.at(document.timeline.currentTime),
        g = u > 0.02 ? 1 - 1 / u : 1;
      if (Math.abs(dx) + Math.abs(dy) < 0.01) return;
      // 只需改最外层容器的动画
      [dy, -dx, -dy, dx].forEach((d, i) => {
        A[i] += d;
        Z[i] += d * g;
      });
      const f = jobs[0][1];
      for (const k of f) {
        const [t, , , l] = edge(k.offset);
        Object.assign(k, px(l, t));
      }
      this.anims[0]?.effect.setKeyframes(f);
    };

    this.S = { ins, out };
    this.run(jobs, to, 0.3 / Math.max(l, t, r, b, 1), late > 0, own);
    // 绑定滚动。收回时窗口随列表；打开时副本随新页面，未停稳就滚动也能对齐。收回的页自身的惯性滚动用反向位移抵消
    if (!to) this.ride();
    if (rolls) this.hung.push(hang(to ? hold : this.frame, { e: this.page, y: true }, y0, to ? -1 : 1));
    this.watch(to ? null : this.door.closest('.k-page'));
    after(() => {
      if (this.moving) this.aside(!this.p.to);
    });
  }
  // 收回时不拦截鼠标。pointer-events 会传给所有子元素，元素多时开销大，放在第一帧之后设置，隐藏之后还原
  aside(on) {
    const v = on ? 'none' : '';
    if (this.page.style.pointerEvents !== v) this.page.style.pointerEvents = v;
  }

  // 没有卡片时的两种进入方式，反向播放即为离开
  //   anchor：内容从主视觉的方向依次展开，近的先出现
  //   none：整页平移加淡入，dir 决定从右、从左或原地
  arrive(kind, to, { dir = 0, origin } = {}) {
    Object.assign(this, { kind, dir, origin, from: null, ins: null });
    const box = this.boxes[0],
      view = this.el.getBoundingClientRect(),
      far = calm() ? 0 : pace.far,
      jobs = [],
      put = (el, at, f) =>
        jobs.push([el, [...new Set([0, ...at, 1])].sort((a, b) => a - b).map(u => ({ offset: u, ...f(u) }))]);
    if (kind === 'none')
      put(box, [0.2, 0.7], u => ({ opacity: cl((u - 0.2) / 0.5), translate: `${r3(dir * far * 2 * (1 - u))}px 0px` }));
    else {
      put(box, [0.08, 0.3], u => ({ opacity: cl((u - 0.08) / 0.22) }));
      const [ox, oy] = [view.left + origin[0], view.top + origin[1]],
        l = units(this.page, view),
        dist = b => Math.hypot(b.x - ox, b.y - oy),
        most = Math.max(1, ...l.map(dist));
      const rows = [],
        enter = (b, from = 0) => {
          const d = dist(b),
            a = r3(Math.max(from, 0.1 + (0.4 * d) / most)),
            z = r3(Math.min(1, a + 0.42)),
            k = Math.min(far, d * 0.2) / (d || 1),
            [bx = '0px', by = '0px'] = b.translate === 'none' ? [] : b.translate.split(' ');
          put(b.el, [a, z], u => {
            const g = 1 - seg(u, a, z);
            return {
              opacity: b.opacity * (1 - g),
              translate: `calc(${bx} + ${r3((ox - b.x) * k * g)}px) calc(${by} + ${r3((oy - b.y) * k * g)}px)`,
            };
          });
          this.on.add(b.el);
          rows.push({ ...b, from });
        };
      for (const b of l) enter(b);
      this.mend = () => {
        const n = jobs.length,
          now = r3(cl(Math.min(0.98, this.p.at(document.timeline.currentTime))));
        for (const b of units(this.page, view))
          if (!this.rides(b.el)) {
            const i = rows.findIndex(
              x => !x.el.isConnected && Math.abs(x.left - b.left) < 2 && Math.abs(x.top - b.top) < 2
            );
            enter(b, i < 0 ? now : rows.splice(i, 1)[0].from);
          }
        this.more(jobs, n);
      };
      this.watch();
    }
    this.run(jobs, to, 0.004);
  }
  // 被后来的页推开，或恢复。anchor：向主视觉缩小；none：向反方向平移。两种都很快淡出
  push(to, kind = this.pushed?.kind ?? 'none', { dir = this.pushed?.dir ?? 0, origin = this.pushed?.origin } = {}) {
    this.pushed = { kind, dir, origin };
    if (this.q.to === to && !this.shifting) return;
    const far = calm() ? 0 : pace.far,
      el = this.el,
      f = u => ({
        opacity: cl(1 - u / 0.4),
        scale: kind === 'anchor' && far ? 1 - 0.05 * u : 1,
        translate: kind === 'none' ? `${r3(-dir * far * u)}px 0px` : '0px 0px',
      });
    if (origin) el.style.transformOrigin = `${r3(origin[0])}px ${r3(origin[1])}px`;
    clearTimeout(this.awayTimer);
    this.awayQueued?.();
    this.awayQueued = null;
    for (const a of this.away) a.cancel();
    this.away = [];
    turn(
      [this.q],
      [to],
      () => {
        const D = this.q.land(0.004);
        return [[[el, [0, 0.4, 1].map(u => ({ offset: u, ...f(u) })), D, this.q.curve(D)]], D];
      },
      (anims, queued) => {
        this.away = anims;
        this.awayQueued = queued;
      },
      (at, D) => {
        this.awayTimer = setTimeout(() => this.stage.settled(this, true), at + D + 24 - performance.now());
      }
    );
  }
  // 推开动画停稳。仍处于推开状态的，隐藏之前保持当前样子
  parked() {
    clearTimeout(this.awayTimer);
    this.awayQueued?.();
    this.awayQueued = null;
    const gone = this.q.to === 1;
    this.q.x0 = this.q.to;
    this.q.v0 = 0;
    for (const a of this.away) a.cancel();
    this.away = [];
    if (this.el) {
      this.el.style.opacity = gone ? 0 : '';
      if (!gone) this.el.style.transformOrigin = '';
    }
  }
  // 重新进入之前，撤掉推开的样子。推开的动画还没播完的，进度留着
  recall() {
    if (this.shifting) for (const a of this.away) a.cancel();
    else if (this.q.to) {
      this.q = new Spring(0);
      this.parked();
    }
  }
  // 没有可以收回的卡片时，在当前位置淡出
  drown() {
    if (this.fading) return;
    if (this.door) delete this.door.dataset.still;
    const k = pace.slow / (this.p.rate ?? pace.speed);
    this.fading = this.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140 * k, fill: 'both' });
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.stage.settled(this), 150 * k);
  }
}
