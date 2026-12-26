// 弹簧和动画的排程。整段曲线在启动时算好，交给浏览器播放
export const cl = v => Math.max(0, Math.min(1, v)),
  mix = (a, b, p) => a + (b - a) * p,
  r3 = v => Math.round(v * 1e3) / 1e3;
export const seg = (u, a, b) => {
  const q = cl((u - a) / (b - a));
  return q * q * (3 - 2 * q);
};
// 取整到物理像素。文字停在小数像素上会模糊
export const dot = v => Math.round(v * devicePixelRatio) / devicePixelRatio;

export const TAIL = 200;
// 临界阻尼弹簧，一根管一个数值。任意时刻的位置和速度都有解析解，改目标时从当前值继续
// slow 用于放慢观察；speed 是全局倍速，可被 page 和 Door 各自的 motion 覆盖
export const pace = { slow: 1, speed: 1, K: 14, far: 28 };
export class Spring {
  constructor(x = 0, K = 14) {
    Object.assign(this, { x0: x, to: x, v0: 0, t0: 0, K, own: K });
  }
  get(t) {
    const s = Math.max(0, t - this.t0) / 1000,
      a = this.x0 - this.to,
      b = this.v0 + this.K * a;
    return [a + b * s, b, Math.exp(-this.K * s)];
  }
  at(t) {
    const [a, , e] = this.get(t);
    return this.to + a * e;
  }
  speed(t) {
    const [a, b, e] = this.get(t);
    return (b - this.K * a) * e;
  }
  go(to, t) {
    const x0 = this.at(t),
      v0 = this.speed(t);
    Object.assign(this, { x0, v0, to, t0: t, K: (pace.K * (this.rate ?? pace.speed)) / pace.slow });
  }
  // 再过多少毫秒，与终点的差小于 fine
  land(fine) {
    const a = Math.abs(this.x0 - this.to),
      b = Math.abs(this.v0 + this.K * (this.x0 - this.to)),
      K = this.K;
    let lo = b ? Math.max(0, 1 / K - a / b) : 0,
      hi = 21 / K;
    while (hi - lo > 0.006) {
      const m = (lo + hi) / 2;
      (a + b * m) * Math.exp(-K * m) <= fine ? (hi = m) : (lo = m);
    }
    return Math.max(40, hi * 1000);
  }
  // 转成 linear() 缓动，曲率大的地方采样更密。结尾加一段 TAIL 毫秒的静止，到位后不等播完就撤掉动画：Chrome 159 在动画结束前约 40 毫秒起每帧在主线程重算样式，这样不会进入那一段
  curve(D, span = 1) {
    const K = this.K,
      p = [],
      put = s => p.push(`${+(this.at(this.t0 + s) / span).toFixed(5)} ${+((s / (D + TAIL)) * 100).toFixed(3)}%`);
    for (let s = 0; s < D; ) {
      put(s);
      const [a, b, e] = this.get(this.t0 + s),
        bend = ((K * e) / Math.abs(span)) * Math.max(Math.abs(K * a - 2 * b), 0.4 * (K * Math.abs(a) + Math.abs(b)));
      s += Math.max(1.5, Math.min(50 * pace.slow, 1000 * Math.sqrt(0.0012 / (bend + 1e-6))));
    }
    const end = +(this.to / span).toFixed(5);
    return `linear(${p},${end} ${+((D / (D + TAIL)) * 100).toFixed(3)}%,${end} 100%)`;
  }
}
// 引擎创建的动画，用来和应用自己的动画区分
export const ours = new WeakSet();
// 先创建全部动画再一起启动，否则每创建一条就触发一次样式重算。
// 从静止启动时不指定 startTime，由浏览器从第一帧绘制算起；中途改向时必须指定，才能接上当前画面。
// started 收到实际的起始时间。held 是数组时，动画停在第一帧，启动它们的函数放进去，由调用的人决定何时执行
export function play(jobs, t, wait, started, held) {
  // 曲线有几十个点，解析一次约 15 微秒。同一条曲线只解析一次，其余复制
  const timing = new Map();
  const made = jobs.map(([el, frames, D, easing]) => {
    if (!timing.has(easing))
      timing.set(easing, new KeyframeEffect(null, null, { duration: D + TAIL, easing, fill: 'both' }));
    const effect = new KeyframeEffect(timing.get(easing));
    effect.target = el;
    effect.setKeyframes(frames);
    return new Animation(effect, document.timeline);
  });
  for (const a of made) ours.add(a);
  if (!wait) {
    for (const a of made) a.startTime = t;
    started(t);
    return made;
  }
  const go = () => {
    for (const a of made) a.play();
    made[0].ready.then(
      a => a.startTime !== null && started(a.startTime),
      () => {}
    );
  };
  if (held) {
    for (const a of made) a.pause();
    held.push(go);
  } else go();
  return made;
}

// 在本帧布局之后、绘制之前执行 f。requestAnimationFrame 太早：排在它后面的回调若占用主线程，算好的起点就过时了。返回取消函数
export const brink = f => {
  const ro = new ResizeObserver(() => {
    ro.disconnect();
    f();
  });
  ro.observe(document.documentElement);
  return () => ro.disconnect();
};
// 让一组弹簧同时改目标。make 按改后的弹簧生成动画和时长；keep 接收动画，或接收尚未执行时的取消函数；started 接收实际的起始时间
// framed：调用时已处于绘制之前，不必再等。held 见 play
export function turn(springs, goals, make, keep, started, framed, held) {
  const t = performance.now(),
    was = springs.map(s => Object.assign(new Spring(), s)),
    wait = springs.every(s => Math.abs(s.speed(t)) < 1e-3);
  const begin = t => {
    const [jobs, D] = make();
    if (wait) for (const s of springs) s.t0 = Infinity;
    const on = at => {
      for (const s of springs) s.t0 = at;
      started(at, D);
    };
    keep(play(jobs, t, wait, on, held), null);
  };
  const go = () => {
    const now = performance.now();
    springs.forEach((s, i) => {
      Object.assign(s, was[i]);
      s.go(goals[i], now);
    });
    begin(now);
  };
  if (framed && !wait) return go();
  springs.forEach((s, i) => s.go(goals[i], t));
  wait ? begin(t) : keep([], brink(go));
}
// 推迟到第一帧绘制之后，用于不影响首帧的工作
export const after = f => requestAnimationFrame(() => setTimeout(f));
