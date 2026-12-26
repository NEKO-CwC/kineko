// 架构写成的小模型：没有画面、没有 React，只有"谁是谁、归谁、该在哪"。随机乱点，每走一步都查该成立的事。
// 应用：四个网址，每一页有几张卡片、各去哪。首页有两张去 c 的；b 页里也有去 c 的；c 页里有去 b 的
export const 卡片 = { '/': ['/a', '/b', '/c', '/c'], '/a': ['/b', '/c'], '/b': ['/c', '/a'], '/c': ['/b', '/a'] };
// 圆盘在每一页站哪。b 页没给空位
export const 空位 = { '/': '正中', '/a': '左边', '/c': '右下角' };
export const 路 = href => href.split('?')[0];
export const rng = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// ---------- 浏览器的历史，照 Navigation API 的规矩：key 是位置，id 是内容，每条能挂一份 state ----------
export class 浏览器 { 录 = [];      // 每做一件事记一笔，拿去真的 Chrome 里照做一遍
  constructor() { this.n = 0; this.条 = [{ key: 'k0', id: 'e0', href: '/', state: {} }]; this.i = 0; }
  get 现() { return this.条[this.i]; }
  push(href, state = {}) { this.录.push(['push', href, state.场]); this.条 = [...this.条.slice(0, this.i + 1), { key: `k${++this.n}`, id: `e${this.n}`, href, state }]; this.i++; }
  replace(href, state = {}) { this.录.push(['replace', href, state.场]); this.条 = this.条.map((e, j) => (j === this.i ? { key: e.key, id: `e${++this.n}`, href, state } : e)); }
  go(d) { const j = this.i + d; if (j < 0 || j >= this.条.length) return false; if (d) this.录.push(['go', d]); this.i = j; return true; } }

// ---------- 新规矩：身份生下来就定，写在那一步上；该在哪只看"历史 + 当前第几步" ----------
export class 按步 { 留 = 3;
  constructor(b) { this.b = b; this.n = 0; this.场 = new Map(); if (!b.现.state.场) b.现.state = { 场: this.生() }; this.重算(); for (const s of this.场.values()) s.p = 1; }
  来路 = new Map();      // 哪一场是从哪一场来的。页面拆了、那一步剪了，也还查得到
  生() { return `s${++this.n}`; }
  // 谁先开、谁后开。不能拿号来比：备着的那一份，号早就发好了
  次 = 0; 序 = new Map(); 开(号) { this.序.set(号, ++this.次); return 号; }
  // 历史里第 j 条是哪一场：生下来就写在那一条上。例外只有一种：一场的中间那一步被顶掉，后面剩下的那段当场发一个新号，记在旁边（浏览器不让改别的条目）。它没有来的卡片，那张脸还在前半段手里
  改号 = new Map(); 号(j) { const e = this.b.条[j]; return this.改号.get(e.key) ?? e.state.场; }
  断(旧号) { const b = this.b; if (!b.条.slice(0, b.i).some((e, j) => this.号(j) === 旧号)) return; let 新; b.条.forEach((e, j) => { if (j > b.i && this.号(j) === 旧号) { 新 ??= this.开(this.生()); this.改号.set(e.key, 新); this.来路.set(新, this.号(b.i)); } }); }
  当前() { return this.场.get(this.号(this.b.i)); }
  开着(s) { const k = this.位(s.号); return k >= 0 && k <= this.b.i; }
  位(号) { return this.b.条.findIndex((e, j) => this.号(j) === 号); }
  尾(号) { return this.b.条.findLastIndex((e, j) => this.号(j) === 号); }
  // 页面拆了重建，门就是新的实例。活着认实例，重建了按"哪一场、去哪、同名里第几个"对
  门们(s) { return s.门们; }
  建(号, p) { const e = this.b.条[this.位(号)], href = this.号(this.b.i) === 号 ? this.b.现.href : e.href, 数 = {}; const s = { 号, href, p, 要: p, 字: '', 滚: e.state.滚 ?? 0, 从: this.改号.has(e.key) ? null : e.state.从, 来: e.state.来 ?? null, 父: null, 死: false, 好: !this.晚, 门们: 卡片[路(href)].map(to => ({ 门: `${号}|${to}|${数[to] = (数[to] ?? 0) + 1}`, to, 在: true })) }; this.场.set(号, s); return s; }
  // 唯一的入口：历史或当前步变了
  重算() { const b = this.b, 号 = this.号(b.i); b.条.forEach((e, j) => { const h = this.号(j); if (!this.来路.has(h)) this.来路.set(h, e.state.来 ?? null); }); if (!this.场.has(号)) { const 底 = [...this.场.values()].some(s => this.位(s.号) > b.i || this.位(s.号) < 0); this.建(号, 底 ? 1 : 0); }      // 退回一场已经拆掉的：垫在底下，本来就开着；往前走进去：从门里长出来
    for (const s of this.场.values()) { s.要 = this.开着(s) ? 1 : 0; const k = this.位(s.号); if (k < 0) s.死 = true; s.父 = s.要 ? (k ? this.号(k - 1) : null) : this.来路.get(s.号) ?? null; }      // 开着的，压在前一步上面；正在收的，压在它来的那一页上面，它正往那里收
    const c = this.当前(); c.href = b.现.href; this.摆盘(); }
  // 圆盘站在当前这一场给的空位上，没给就缩没；这一场还没准备好，先不动
  盘 = '正中'; 晚 = false; 摆盘() { const c = this.当前(); if (!c.好) return; this.盘 = 空位[路(c.href)] ?? '缩没'; }
  到了(s) { s.好 = true; this.摆盘(); }
  // 整页可以提前搭好，备在卡片里。它还没走过，是干净的；去处变了就作废
  备(d) { d.备 = { 场: this.生(), to: d.to, 字: '', 滚: 0 }; }
  // 在第 s 场里点一扇门：新的一步接在 s 后面。正在往回收的场不接点击
  点(s, d) { if (!this.开着(s) || !d.在 || 路(d.to) === 路(s.href)) return false; const b = this.b;
    // 点门一律是新的一步，没有例外。窗口从那张脸眼下所在的地方长出来：平常它在卡片里；它的窗还在台上，就从那扇窗走到的地方接着长，旧的只剩个空壳，让位
    const 旧 = [...this.场.values()].find(o => o.从 === d.门 && o.p > 0), 起 = 旧?.p ?? 0; if (旧) this.场.delete(旧.号);
    const 备 = d.备?.to === d.to ? d.备 : null; d.备 = null;
    const state = { 场: this.开(备?.场 ?? this.生()), 从: d.门, 来: s.号 }, 末 = Math.min(b.i, this.尾(s.号));
    if (末 < b.i) b.go(末 - b.i); b.push(d.to, state);      // 先回到 s，再往前走一步。真浏览器里 replace 剪不掉后面的，只有这样才剪得掉
    const 新 = this.建(this.号(b.i), 起); if (备) Object.assign(新, { 字: 备.字, 滚: 备.滚, 搭的是: 路(备.to), 好: true }); this.重算(); return true; }
  // 没有门的跳转。同一页就还是这一场，不然是新的一场
  跳(href, 顶) { const b = this.b, 同 = 路(href) === 路(b.现.href), state = 同 ? { ...b.现.state, 场: this.号(b.i) } : { 场: this.开(this.生()), 来: 顶 ? (b.i ? this.号(b.i - 1) : null) : this.号(b.i) }; const 旧号 = this.号(b.i); b[顶 ? 'replace' : 'push'](href, state); if (顶 && !同) { this.改号.delete(b.现.key); this.断(旧号); } if (!同) this.建(state.场, 0); this.重算(); }
  退(d) { if (!this.b.go(d)) return false; this.重算(); return true; }
  刷新() { this.场 = new Map(); this.重算(); this.当前().p = 1; }
  走(dt) { for (const s of [...this.场.values()]) { s.p += Math.sign(s.要 - s.p) * Math.min(dt, Math.abs(s.要 - s.p)); if (!s.p && this.位(s.号) < 0) this.场.delete(s.号); }
    const 稳 = [...this.场.values()].every(s => s.p === s.要); if (稳) { const 远 = s => Math.min(...this.b.条.map((e, j) => (this.号(j) === s.号 ? Math.abs(j - this.b.i) : 1e6))), l = [...this.场.values()].sort((a, b) => 远(a) - 远(b));      // 离当前这一步最近的留着，当前这一场自己是 0，永远不拆
      for (const s of l.slice(this.留)) { const e = this.b.条[this.位(s.号)]; if (e) e.state.滚 = s.滚; this.场.delete(s.号); } } }
  // 同压在一页上面的，后来的在上。每次现算，不存
  谁压着() { const 父 = new Map([...this.来路]), 出 = []; for (const s of this.场.values()) 父.set(s.号, s.父); this.b.条.slice(0, this.b.i + 1).forEach((e, j) => 父.set(this.号(j), j && this.号(j - 1) !== this.号(j) ? this.号(j - 1) : 父.get(this.号(j)) ?? null)); 父.set(this.号(0), null);
    const 生日 = 号 => this.序.get(号) ?? 0, 先后 = (a, b) => 生日(a) - 生日(b), 排 = 号 => { const s = this.场.get(号); if (s?.p > 0) 出.push(s); [...父].filter(([, p]) => p === 号).map(([k]) => k).sort(先后).forEach(排); };
    [...父].filter(([, p]) => p === null || !父.has(p)).map(([k]) => k).sort(先后).forEach(排); return 出; } }

// ---------- 老规矩：现在的原型，窗口按网址认 ----------
export class 按网址 { constructor(b) { this.b = b; this.z = 0; this.now = '/'; this.场 = new Map([['/', this.一('/', '/', 1)]]); }
  备() {} 到了() {}
  一(号, href, p, 从) { return { 号, href, p, 要: 1, 字: '', 滚: 0, 从, z: ++this.z, 门们: 卡片[号].map((to, k) => ({ 门: `${号}|${to}|${k}`, to, 在: true })) }; }
  当前() { return this.场.get(this.now); } 门们(s) { return s.门们; } 开着(s) { return s.要 === 1; }
  去(href, 门, back) { const k = 路(href), 前 = this.当前(); if (k === this.now) { 前.href = href; return; } let s = this.场.get(k); if (!s) this.场.set(k, s = this.一(k, href, back ? 1 : 0, 门));
    if (back) { 前.要 = 0; if (!s.p) s.p = 1; } else { if (门) s.从 = 门; if (s.p === 1) s.p = 0; s.z = ++this.z; } s.要 = 1; s.href = href; this.now = k; }
  点(s, d) { if (路(d.to) === 路(s.href) || !this.开着(s)) return false; this.b[this.当前() !== s && this.当前().p < 1 ? 'replace' : 'push'](d.to); this.去(d.to, d.门, false); return true; }
  跳(href, 顶) { this.b[顶 ? 'replace' : 'push'](href); this.去(href, null, false); } 退(d) { if (!this.b.go(d)) return false; this.去(this.b.现.href, null, d < 0); return true; }
  刷新() { const h = this.b.现.href, k = 路(h); this.now = k; this.场 = new Map([[k, this.一(k, h, 1)]]); }
  走(dt) { for (const s of this.场.values()) s.p += Math.sign(s.要 - s.p) * Math.min(dt, Math.abs(s.要 - s.p)); }
  谁压着() { return [...this.场.values()].filter(s => s.p > 0).sort((a, b) => a.z - b.z); } }
