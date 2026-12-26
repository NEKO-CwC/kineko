// 节拍时钟。只存起点和速度，动画绑定在 document.timeline 上，没有定时器。改 BPM 时重算起点，节拍不跳；改成 0 时，每个动画播完当前这一遍后停下
const now = () => document.timeline.currentTime ?? performance.now();
export const beat = {
  bpm: 60,
  origin: 0,
  n: 0,
  on: new Set(),
  set(bpm, at = now()) {
    if (bpm === this.bpm) return;
    if (this.bpm) this.n = ((at - this.origin) * this.bpm) / 60000;
    this.bpm = bpm;
    if (bpm) this.origin = at - (this.n * 60000) / bpm;
    for (const a of this.on) this.align(a);
  },
  align(a) {
    const { duration } = a.effect.getTiming();
    if (!this.bpm) return a.effect.updateTiming({ iterations: Math.ceil((a.currentTime ?? 0) / duration) });
    a.effect.updateTiming({ iterations: Infinity });
    a.playbackRate = this.bpm / 60;
    a.startTime = this.origin;
  },
  follow(el, frames, beats = 1) {
    const a = el.animate(frames, { duration: 1000 * beats, iterations: Infinity });
    this.align(a);
    this.on.add(a);
    return () => {
      this.on.delete(a);
      a.cancel();
    };
  },
};
