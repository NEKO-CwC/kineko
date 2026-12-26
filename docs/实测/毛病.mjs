// 审查查出来的毛病，在真 Chrome 里一条条重做。应用是同目录的 毛病.jsx，一条一个 ?case=。
// node 毛病.mjs <node_modules>。环境变量：LIB=旧舞台.jsx 换一份库；DEV=1 是开发版加严格模式；ONLY=1,4 只跑哪几条（序号或名字都行）；
// SEEDS=2,5 换乱走的种子；KEEP=目录 把画面对不上的图留下来。
// 过线标准写在每一条上面，是先定死再跑的。一条里分几趟，每趟用一个新窗口；最多四趟一起跑，连浏览器自己那个空白窗口一共五个。
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { project } from './装包.mjs';
import { cleanup, open, sleep, tap } from './浏览器.mjs';

// ---------- 装进页面里的把手 ----------
// 赶在页面自己的脚本之前跑：先装好计数器，再放几个看东西、等东西的小函数
const 把手 = () => {
  const 数 = (window.数 = { 监听: 0, 动画: 0, 建的: [] }), add = EventTarget.prototype.addEventListener, animate = Element.prototype.animate;
  EventTarget.prototype.addEventListener = function (...a) { 数.监听++; return add.apply(this ?? window, a); };
  window.Animation = class extends window.Animation { constructor(...a) { super(...a); 数.动画++; 数.建的.push(this); } };
  Element.prototype.animate = function (...a) { const x = animate.apply(this, a); 数.动画++; 数.建的.push(x); return x; };

  const 帧 = (window.帧 = (n = 1) => new Promise(r => (function f() { n-- > 0 ? requestAnimationFrame(f) : r(); })()));
  window.等 = ms => new Promise(r => setTimeout(r, ms));
  // 每一帧画出来之前叫一次 f，把结果攒着，直到叫停
  window.录 = f => { const l = []; let on = true; requestAnimationFrame(function g() { if (!on) return; const o = new ResizeObserver(() => { o.disconnect(); if (on) l.push(f()); }); o.observe(document.documentElement); requestAnimationFrame(g); });      // 在这一帧排完版、马上要画的时候看，看到的才是要上屏幕的。早了，半路改道的还没换上；晚了，会看到画完以后又变了的
  return () => { on = false; return l; }; };

  // 看得见：眼睛能看到的都算，库留的复制品也算。找：只要真的那份
  window.看得见 = (css, root = document) => [...root.querySelectorAll(css)].filter(e => e.checkVisibility({ visibilityProperty: true }));
  window.找 = (css, root) => 看得见(css, root).filter(e => !e.closest('[inert]'));
  window.字 = (css, root) => 看得见(css, root).map(e => e.textContent).join('、');
  window.当前页 = () => window.kineko?.wins.get(kineko.now.key)?.page ?? document.querySelector('.k-page') ?? document;
  window.中心 = e => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
  // 一样东西的左上角。只有字的按字算，不按盒子算
  window.左上 = e => { const g = document.createRange(); g.selectNodeContents(e); const r = (e.dataset.part === 'title' ? g : e).getBoundingClientRect(); return { x: r.left, y: r.top }; };
  window.露几成 = (e, 到 = null) => { let o = 1; for (let x = e; x && x !== 到; x = x.parentElement) o *= +getComputedStyle(x).opacity; return o; };
  // 一扇窗这一刻露出来的那块地方。左上角看第一层盒子，右下角看第二层，和库自己判断点击时用的一样
  window.窗区 = key => { const w = window.kineko?.wins.get(key); if (!w?.boxes || !w.el.checkVisibility()) return null; const a = w.boxes[0].getBoundingClientRect(), b = w.boxes[1].getBoundingClientRect(); return { left: a.left, top: a.top, right: b.right, bottom: b.bottom }; };

  // 把所有窗口的动画停在走到几成的那一格。库自己的 freezeAt 不碰还没起步的（那时浏览器正要把动画交给显卡，叫停会画错）；
  // 这里停得更早，换页的同一刻就停，浏览器手里还什么都没有
  window.定在 = u => { let n = 0; for (const w of window.kineko?.wins.values() ?? []) { clearTimeout(w.timer); for (const a of w.anims) { a.effect.updateTiming({ easing: 'linear', duration: 1000 }); a.pause(); a.currentTime = u * 1000; n++; } } return n; };
  window.放手 = () => { for (const w of [...kineko.wins.values()]) if (w.moving) kineko.settle(w); return 帧(3); };

  window.在动 = () => !!window.kineko && ([...kineko.wins.values()].some(w => w.moving) || !!document.querySelector('.k-anchor')?.getAnimations({ subtree: true }).length);
  window.停稳 = async () => { await 帧(2); const t = performance.now(); while (在动()) { if (performance.now() - t > 5000) throw new Error('五秒了还没停稳'); await 帧(); } await 帧(2); };
  // 做一件会换网址的事，等网址变了、停稳了再往下
  window.走 = async f => { const u = location.href, t = performance.now(); f(); while (location.href === u) { if (performance.now() - t > 3000) throw new Error('网址一直没变'); await 帧(); } await 停稳(); };
  window.后退 = () => 走(() => history.back()); window.前进 = () => 走(() => history.forward());
};

// ---------- 比两张截图 ----------
// 在页面里跑。要像人眼：字的边缘虚实差一点点（挪了不到半个像素）不算，线没了、挪了一个像素、淡了都算。两把尺子一起用：
//   点：一个像素变了，变的幅度还超过它周围反差的六成。超过 20 个，而且超过所有变过的像素的一成，不过。
//   片：16×16 一片的平均颜色变了 8 以上（满分 255）。有一片就不过。
// 这几个数是在不带库的页面上拿 23 种已知的差别定的：字挪三分之一、半个像素之类 7 种看不出的都放过；边框没了、挪一个像素、淡一成、字大 2% 之类 16 种看得出的都抓住。
const 比画面 = async (a, b) => {
  const 读 = async d => { const i = new Image(); i.src = 'data:image/png;base64,' + d; await i.decode(); const g = new OffscreenCanvas(i.width, i.height).getContext('2d'); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height); };
  const [{ data: x, width: W, height: H }, { data: y }] = await Promise.all([读(a), 读(b)]), 灰 = (d, i) => d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11;
  const 反差 = (d, c, r) => { let 低 = 255, 高 = 0; for (let j = Math.max(0, r - 1); j <= Math.min(H - 1, r + 1); j++) for (let i = Math.max(0, c - 1); i <= Math.min(W - 1, c + 1); i++) { const v = 灰(d, j * W + i); 低 = Math.min(低, v); 高 = Math.max(高, v); } return 高 - 低; };
  let 变 = 0, 严 = 0, 点 = 0, 片 = 0;
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) { const k = (r * W + c) * 4, d = Math.max(Math.abs(x[k] - y[k]), Math.abs(x[k + 1] - y[k + 1]), Math.abs(x[k + 2] - y[k + 2])); if (d) 变++; if (d >= 16) 严++; if (d > 10 && d > .6 * Math.min(反差(x, c, r), 反差(y, c, r))) 点++; }
  if (变) for (let r = 0; r < H; r += 8) for (let c = 0; c < W; c += 8) { const s = [0, 0, 0]; let n = 0; for (let j = r; j < Math.min(H, r + 16); j++) for (let i = c; i < Math.min(W, c + 16); i++, n++) for (let q = 0; q < 3; q++) s[q] += x[(j * W + i) * 4 + q] - y[(j * W + i) * 4 + q]; if (Math.max(...s.map(Math.abs)) / n > 8) 片++; }
  return { 严, 点, 片, 一致: 点 <= Math.max(20, 严 / 10) && !片 };
};

// ---------- 场景 ----------
// 每一趟收到 p（一个新窗口）和 要（对不对、坏了怎么说）。全都对的话，交回一句要紧的数；交回 false 是说这份库套不上，不算
const 点歌 = n => `[data-testid=song-${n}] [data-part=title]`, 距 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), 成 = v => `${Math.round(v * 100)}%`, 几首 = l => l.map(i => `第 ${i} 首`).join('、');

const 场景 = {
  // 停稳后等 300 毫秒，全局的值变一次：只有露着的那张重新渲染，还活着的定时器只剩它的。
  // 返回：40 张都醒着；从第一次画出来起，每一帧每张显示的都是最新的值，空着也算错。
  收着的卡片停没停: [async (p, 要) => {
    await p.去('/'); await p.点(点歌(4)); await p.做(() => 停稳());
    const 开 = await p.做(async () => { await 等(300); 测.渲染 = []; 测.过一秒(); await 等(200); return { 跑: [...new Set(测.渲染)], 活: [...测.定时器].map(t => t.id) }; });
    要(String(开.跑) === '4', `开着第 4 张时，全局的值变一次，重新渲染了 ${开.跑.length} 张`); 要(String(开.活) === '4', `那时还活着的定时器有 ${开.活.length} 个`);
    const 回 = await p.做(async () => {
      const 停 = 录(() => 看得见('[data-testid=list] [data-k-door]').map(d => 字('[data-testid=sec]', d) || '空着')); await 后退(); const 每帧 = 停().filter(l => l.length); await 等(200);
      测.渲染 = []; 测.过一秒(); await 等(200); return { 张: 每帧[0]?.length, 头: 每帧[0]?.filter(v => v !== '1').length, 后: 每帧.slice(1).filter(l => l.some(v => v !== '1')).length, 跑: new Set(测.渲染).size, 活: new Set([...测.定时器].map(t => t.id)).size };
    });
    要(回.张 === 40 && !回.头, `返回后第一次画出来，${回.张} 张里有 ${回.头} 张不是最新的值`); 要(!回.后, `再往后有 ${回.后} 帧露过旧的`); 要(回.跑 === 40 && 回.活 === 40, `返回以后醒着 ${回.跑} 张，定时器 ${回.活} 个`);
    return '点开停稳后全局的值变一次，只渲染露着的那张，定时器只剩它的；返回后第一眼 40 张都是最新的，全醒着';
  }],

  // 甲：门的 id 从 1 换成 2，两帧以内卡片内容跟着换。
  // 乙：序号当 key 的列表倒过来，每张卡片对得上自己的门；第 3 首里打的字跟着第 3 首走。
  // 丙：开着第 1 首时，列表里那扇门换成第 2 首。返回：不报错，列表上是第 2 首，窗口没缩小过（始终占满屏幕的 98% 以上）；再前进，整页还是第 1 首。
  // 甲和丙各跑两种写法："正在放哪首"存在全局状态里，和存在最外层组件里往下传。
  门的参数变了: [
    ...['store', 'context'].map(by => async (p, 要) => {
      const 写法 = by === 'store' ? '存在全局状态里' : '从外层往下传', 门上 = () => { const d = 找('[data-testid=playing]')[0]; return d ? `${d.querySelector('.k-hit').getAttribute('href')} ${字('[data-part=title]', d)}` : '没有门'; };
      await p.去('/', { by }); await p.做(async () => { 测.换成('2'); await 帧(2); }); const 甲 = await p.做(门上); 要(甲 === '/songs/2 第 2 首', `${写法}：门换成第 2 首，门上是「${甲}」`);
      await p.去('/', { by }); await p.点('[data-testid=playing] [data-part=title]'); await p.做(() => 停稳());
      const 最小 = await p.做(async () => { 测.换成('2'); await 等(150); const 停 = 录(() => 窗区('/songs/1')); await 后退(); return Math.min(1, ...停().filter(Boolean).map(r => Math.min((r.right - r.left) / innerWidth, (r.bottom - r.top) / innerHeight))); });
      const 丙 = await p.做(门上); 要(丙 === '/songs/2 第 2 首', `${写法}：开着时门换了，返回后门上是「${丙}」`); if (p.有库) 要(最小 >= .98, `${写法}：返回途中窗口缩进了别人的卡片，最小缩到 ${成(最小)}`);
      const 前 = await p.做(async () => { await 前进(); return 字('[data-testid=detail] [data-part=title]'); }); 要(前 === '第 1 首', `${写法}：再前进，整页是「${前}」`); 要(!p.错.length, `${写法}：报错 ${p.错[0]}`);
      return `${写法}，换参数、开着时换门再返回、再前进，都对`;
    }),
    async (p, 要) => {
      const 看 = () => p.做(() => 找('[data-testid=song]').map(d => [d.querySelector('.k-hit').getAttribute('href').split('/').pop(), 字('[data-part=title]', d), 找('input', d).map(e => e.value).join('、')]));
      await p.去('/', { part: 'list' }); await p.点('[data-testid=song]:nth-child(3) input'); await p.写('跟着我'); if ((await 看())[2][2] !== '跟着我') throw new Error('字没打进去');
      await p.做(async () => { 测.倒过来(); await 帧(2); }); const 后 = await 看(), 错位 = 后.filter(([id, 名]) => 名 !== `第 ${id} 首`).length, 字在 = 后.filter(r => r[2]).map(r => r[0]).join();
      要(后.map(r => r[0]).join('') === '654321' && !错位, `序号当 key，倒过来以后 ${错位} 张对不上自己的门`); 要(字在 === '3', `第 3 首里打的字，倒过来以后跑到第 ${字在 || '无'} 首`);
      return '序号当 key 倒过来，6 张都对得上，第 3 首里打的字还在第 3 首';
    },
  ],

  // 点开、返回各建不超过 60 条动画，返回前先滚到一半。
  // 四处画面一致：点之前和第一帧、停稳前后，点开和返回都比。最后拿两处故意弄出来的差别，验一下尺子还灵。
  正文平铺: [async (p, 要) => {
    const 滚一半 = () => { const g = 当前页(); g.scrollTop = (g.scrollHeight - g.clientHeight) / 2; return 帧(3); }, 归零 = () => { 数.动画 = 0; }, 几条 = () => 数.动画, 图 = {};
    await p.去('/');
    if (!p.有库) { await p.做(归零); await p.点(点歌(2)); await p.做(滚一半); await p.做(() => 后退()); const n = await p.做(几条); 要(n <= 60, `点开加返回建了 ${n} 条动画`); return `点开加返回建了 ${n} 条动画`; }
    await p.移(点歌(2)); 图.点之前 = await p.照(); await p.做(归零); await p.先定(0); await p.点(点歌(2)); await p.定好了(); const 开 = await p.做(几条); 图.点开第一帧 = await p.照(); await p.拨到(1); 图.点开最后一格 = await p.照(); await p.做(() => 放手()); 图.点开停稳 = await p.照();
    await p.做(滚一半); 图.返回之前 = await p.照(); await p.做(归零); await p.先定(1); await p.做(() => history.back()); await p.定好了(); const 回 = await p.做(几条); 图.返回第一帧 = await p.照(); await p.拨到(0); 图.返回最后一格 = await p.照(); await p.做(() => 放手()); 图.返回停稳 = await p.照();
    要(开 <= 60, `点开建了 ${开} 条动画`); 要(回 <= 60, `返回建了 ${回} 条动画`); let 虚 = 0;
    for (const [名, a, b] of [['点开第一帧和点之前', '点之前', '点开第一帧'], ['点开停稳前后', '点开最后一格', '点开停稳'], ['返回第一帧和返回之前', '返回之前', '返回第一帧'], ['返回停稳前后', '返回最后一格', '返回停稳']]) 虚 = Math.max(虚, await p.比(名, 图[a], 图[b], 要));
    for (const [什么, css] of [['一张卡片的细边框没了', '[data-testid=song-5]{border-color:transparent!important}'], ['一个歌名挪了一个像素', '[data-testid=song-5] [data-part=title]{transform:translateX(1px)}']]) {
      await p.做(css => { const e = document.createElement('style'); e.id = '弄坏'; e.textContent = css; document.head.append(e); return 帧(2); }, css); const 坏图 = await p.照(); await p.做(() => document.getElementById('弄坏').remove());
      要(!(await p.差(图.返回停稳, 坏图)).一致, `尺子坏了：${什么}都看不出来`);
    }
    return `点开建 ${开} 条动画，返回 ${回} 条；四处画面都一致${虚 ? `（被点那张的字边上最多有 ${虚} 个像素虚实不同，看不出来）` : ''}`;
  }],

  // 正文晚 200 毫秒、晚 1500 毫秒各一趟。不报错；到了以后 250 毫秒内露出来（React 自己会压一压，"加载中"露够 300 毫秒才换，晚 200 的那趟要多等 100）；
  // 停稳后正文完全不透明，列表看不见；返回以后列表和六张卡片都对。
  // 晚 200 的那趟，封面要从卡片一路走到终点：窗口在动的每一帧，至少有一份看得见（露出一成以上）；头一眼离卡片不超过全程的两成；
  // 两帧之间不超过全程的两成，掉了帧就按弹簧最快的速度（每秒 5.15 个全程）乘 1.5 放宽。
  整页按需加载: [200, 1500].map(late => async (p, 要) => {
    const 说 = `晚 ${late} 毫秒：`; await p.去('/', { late }); const 卡 = await p.做(() => 中心(找('[data-testid=song-2] [data-part=cover]')[0]));
    await p.做(() => {
      const 最清楚的封面 = () => { const w = window.kineko?.wins.get('/songs/2'), 区 = 窗区('/songs/2'); return !w?.moving || !区 ? null : 看得见('[data-part=cover]', w.el).map(e => { const r = e.getBoundingClientRect(), 宽 = Math.min(r.right, 区.right) - Math.max(r.left, 区.left), 高 = Math.min(r.bottom, 区.bottom) - Math.max(r.top, 区.top); return { ...中心(e), o: 宽 > r.width * .3 && 高 > r.height * .3 ? 露几成(e, w.el.parentElement) : 0 }; }).sort((a, b) => b.o - a.o)[0] ?? { o: 0 }; };
      window.停录 = 录(() => ({ t: document.timeline.currentTime, 现在: performance.now(), 封面: 最清楚的封面(), 正文: !!找('[data-testid=body]').length, 走到: window.kineko?.wins.get('/songs/2')?.p.at(performance.now()) }));
    });
    await p.点(点歌(2));
    const r = await p.做(async () => { const t = performance.now(); while (!测.到了 && performance.now() - t < 4000) await 帧(); await 等(400); await 停稳(); await 等(300); const 帧们 = 停录(), 正文 = 找('[data-testid=body]')[0], 封 = 找('[data-testid=detail] [data-part=cover]')[0]; return { 帧们, 晚: 帧们.find(f => f.正文)?.现在 - 测.到了, 正文: 正文 ? 露几成(正文) : 0, 终: 封 && 中心(封), 列表: 看得见('[data-testid=list]').length, 等着: 看得见('[data-testid=wait]').length }; });
    要(r.晚 <= 250, `${说}正文到了以后${r.晚 == null ? '一直没' : `过了 ${Math.round(r.晚)} 毫秒才`}露出来`); 要(r.正文 > .99 && !r.等着, `${说}停稳后正文只露出 ${成(r.正文)}`); 要(!r.列表, `${说}停稳后列表还露着，没收起来`);
    if (late === 200 && p.有库) {
      const 路 = r.帧们.filter(f => f.封面), 全程 = r.终 ? 距(卡, r.终) : NaN, 见 = 路.filter(f => f.封面.o >= .1), 没 = 路.filter(f => f.封面.o < .1); let 跳 = 0, 在 = null;
      for (let i = 1; i < 见.length; i++) { const d = 距(见[i].封面, 见[i - 1].封面) / 全程, 准 = Math.max(.2, (见[i].t - 见[i - 1].t) / 1000 * 5.15 * 1.5); if (d > 准 && d > 跳) { 跳 = d; 在 = 见[i]; if (process.env.DETAIL) console.log(见.slice(Math.max(0, i - 3), i + 3).map(f => `t=${f.t.toFixed(0)} 剩${(距(f.封面, r.终) / 全程).toFixed(2)} 露${f.封面.o.toFixed(2)} 窗${f.走到.toFixed(3)}`).join(' ｜ ')); } }
      const 头 = 见.length ? 距(卡, 见[0].封面) / 全程 : NaN; 要(头 <= .2, `${说}封面${见.length ? `头一眼就已经离开卡片，走了全程的 ${成(头)}` : '从头到尾没露过'}`);
      要(!没.length, `${说}封面半路不见了，窗口从 ${成(没[0]?.走到)} 走到 ${成(没.at(-1)?.走到)} 那 ${没.length} 帧一份都看不见（一共 ${路.length} 帧）`); 要(!跳, `${说}封面一帧跳了全程的 ${成(跳)}，跳完离终点只剩 ${成(在 && 距(在.封面, r.终) / 全程)}`);
    }
    const 回 = await p.做(async () => { await 后退(); return { 列表: 找('[data-testid=list]').length, 详情: 看得见('[data-testid=detail]').length, 卡: 看得见('[data-testid=list] [data-k-door]').map(d => 字('[data-part=title]', d) || '空的').join('、') }; });
    要(回.列表 === 1 && !回.详情 && 回.卡 === 几首([1, 2, 3, 4, 5, 6]), `${说}返回后${回.列表 ? '' : '列表没露出来，'}${回.详情 ? '详情还露着，' : ''}卡片是 ${回.卡}`); 要(!p.错.length, `${说}报错 ${p.错[0]}`);
    return `${说}到了 ${Math.round(r.晚)} 毫秒后露出来，列表收好了，返回也对${late === 200 && p.有库 ? '，封面一路看得见、没有跳' : ''}`;
  }),

  // 走一趟，圆盘动到一半最外层重新渲染一次，逐帧记下它走了多久、在哪。再走一趟不重渲染的，把动画拨到同样的时刻，两边的位置相差不超过 3 像素。
  途中最外层重渲染: [async (p, 要) => {
    await p.去('/'); if (!p.有库) return false; let 样;
    for (let 次 = 0; 次 < 3; 次++) {      // 机器太忙时，重渲染以后可能一帧都没赶上，那样不算数，重来
      await p.做(() => { const el = document.querySelector('.k-anchor'); let 起 = null, 叫了 = null; window.停录 = 录(() => { const a = el.getAnimations()[0]; if (a?.startTime != null) 起 = a.startTime; const 走了 = 起 === null ? 0 : document.timeline.currentTime - 起, c = 中心(el.firstElementChild); if (a && 走了 >= 110 && 叫了 === null) { 叫了 = 走了; 测.来消息(); } return { 走了, ...c, 叫了 }; }); });
      await p.点(点歌(2)); 样 = await p.做(async () => { await 停稳(); return 停录(); }); await p.做(() => 后退()); await sleep(500); if (样.filter(s => s.叫了 !== null && s.叫了 < 300 && s.走了 > s.叫了 && s.走了 < 450).length >= 3) break; 样 = null;
    }
    if (!样) throw new Error('三趟都没赶上途中，机器太忙');
    await p.点(点歌(2)); const 差 = await p.做(async 样 => { const el = document.querySelector('.k-anchor'), 动 = () => el.getAnimations({ subtree: true }); for (let i = 0; i < 100 && !动().length; i++) await 帧(); const l = 动(); for (const a of l) a.pause(); await Promise.all(l.map(a => a.ready)); return 样.map(s => { for (const a of l) a.currentTime = s.走了; const c = 中心(el.firstElementChild); return Math.hypot(c.x - s.x, c.y - s.y); }); }, 样);
    const 叫 = 样.at(-1).叫了, 前 = Math.max(...差.filter((_, i) => 样[i].走了 <= 叫)), 后 = Math.max(...差.filter((_, i) => 样[i].走了 > 叫)), 说 = `圆盘走了 ${Math.round(叫)} 毫秒时最外层重渲染，之后和不重渲染时最多差 ${后.toFixed(1)} 像素`;
    要(parseInt(await p.做(() => 字('[data-testid=unread]'))) > 0, '最外层没有真的重渲染'); 要(前 <= 3, `还没重渲染就差了 ${前.toFixed(1)} 像素，量法有问题`); 要(后 <= 3, 说); return 说;
  }],

  // 点开以后定在 0、25%、50%、75%、走完五格。左边那几张卡片和里面的零件，互相之间一点不许错开（0.5 像素以内），大小不变；
  // 整列一起挪可以：只有一边有的东西现在跟着旁边的零件走。原来的标准是整列也不许动，2026-12-23 改了走法以后跟着改的。要抓的是其中哪一个自己飞走。
  // PageFace 里的封面和歌名，第一格就在被点的那张卡片上（差不到 3 像素），走到一半时离两头都超过全程的一成。
  左边列表右边详情: [async (p, 要) => {
    await p.去('/'); if (!p.有库) return false;
    const 卡 = await p.做(() => ['cover', 'title'].map(n => 左上(找(`[data-testid=song-2] [data-part=${n}]`)[0]))); await p.先定(0); await p.点(点歌(2)); await p.定好了();
    const 格 = await p.做(async () => {
      const 看 = () => { const 页 = 当前页(), o = 页.getBoundingClientRect(); return { 左: 找('[data-testid=others] [data-k-door],[data-testid=others] [data-part]', 页).map(e => { const r = e.getBoundingClientRect(); return [r.left - o.left, r.top - o.top, r.width, r.height]; }), 右: ['cover', 'title'].map(n => 左上(找(`[data-testid=right] [data-part=${n}]`, 页)[0])) }; }, l = [];
      for (const u of [0, .25, .5, .75, 1]) { 定在(u); await 帧(2); l.push(看()); } await 放手(); l.push(看()); return l;
    });
    const 停 = 格.at(-1), 挪 = Math.max(...格.flatMap(g => { const 整 = [g.左[0][0] - 停.左[0][0], g.左[0][1] - 停.左[0][1], 0, 0]; return g.左.flatMap((r, i) => r.map((v, j) => Math.abs(v - 停.左[i][j] - 整[j]))); })), 起差 = Math.max(...格[0].右.map((c, i) => 距(c, 卡[i]))), 半路 = 格[2].右.map((c, i) => Math.min(距(c, 卡[i]), 距(c, 停.右[i])) / 距(卡[i], 停.右[i]));
    要(停.左.length === 15, `左边该有 5 张卡片，数到 ${停.左.length / 3}`); 要(挪 <= .5, `左边的卡片在途中互相错开了 ${挪.toFixed(1)} 像素`); 要(起差 <= 3, `PageFace 里的封面和歌名，第一格离被点的卡片 ${起差.toFixed(0)} 像素`); 要(半路.every(v => v > .1), `走到一半时，PageFace 里的封面和歌名离最近的一头只有 ${半路.map(成).join('、')} 的路，没在飞`);
    return `飞的是 PageFace 里的封面和歌名，左边 5 张互相最多错开 ${挪.toFixed(1)} 像素`;
  }],

  // 走到三成时换成"已退出"，等 1.5 秒：没报错，live、wins 都空，没有还在跑的动画。
  // 再登录：露着的是网址写的那一页；返回、再点开另一首、再返回，每一步露着的页和内容都对，圆盘在空位正中（差不到 1 像素）。
  整个拆掉: [async (p, 要) => {
    const 现状 = () => { const 页 = 当前页(), 位 = 看得见('i[aria-hidden=true]', 页)[0], 盘 = document.querySelector('.k-anchor')?.firstElementChild, a = 位 && 中心(位), b = 盘 && 中心(盘); return { 页: ['list', 'detail'].filter(n => 看得见(`[data-testid=${n}]`).length).join('、'), 名: 看得见('[data-testid=list],[data-testid=detail]').map(e => 字('[data-part=title]', e)).join('、'), 盘偏: window.kineko && a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0 }; };
    const 对 = async (步, 页, 名) => { const s = await p.做(现状); 要(s.页 === 页 && s.名 === 名, `${步}，露着的是 ${s.页 || '空白'}，写着 ${s.名 || '没有字'}`); 要(s.盘偏 <= 1, `${步}，圆盘离它的空位 ${s.盘偏.toFixed(0)} 像素`); }; let r;
    for (let 次 = 0; 次 < 3 && !r?.途中; 次++) {      // 机器太忙时可能已经停稳了，那样不算途中，重来
      await p.去('/'); p.错.length = 0; await p.点(点歌(2));
      r = await p.做(async () => { const w = window.kineko?.win('/songs/2'); for (let i = 0; i < 300 && w && w.p.at(performance.now()) < .3; i++) await 帧(); const 途中 = !w || w.moving; 测.退出(); await 等(1500); return { 途中, 界面: 看得见('[data-testid=bye]').length, 脸: window.kineko?.live.size ?? 0, 窗: window.kineko?.wins.size ?? 0, 动画: new Set([...document.getAnimations(), ...数.建的.filter(a => a.playState === 'running')]).size }; });
    }
    if (!r.途中) throw new Error('三趟都没赶上途中，机器太忙'); 要(!p.错.length, `拆掉以后报错 ${p.错[0]}`); 要(r.界面 === 1, '"已退出"没露出来'); 要(!r.脸 && !r.窗 && !r.动画, `拆掉 1.5 秒后还攥着 ${r.脸} 张脸、${r.窗} 扇窗、${r.动画} 条动画`);
    const 拆完 = p.错.length; await p.做(async () => { 测.登录(); await 停稳(); }); await 对('再登录', 'detail', 几首([2])); await p.做(() => 后退()); await 对('再登录后返回', 'list', 几首([1, 2, 3, 4, 5, 6])); await p.点(点歌(5)); await p.做(() => 停稳()); await 对('再登录后点开第 5 首', 'detail', 几首([5])); await p.做(() => 后退()); await 对('再返回', 'list', 几首([1, 2, 3, 4, 5, 6])); 要(p.错.length === 拆完, `再登录以后报错 ${p.错[拆完]}`);
    return '途中拆掉，没报错，什么都没留下；再登录，返回、点开、再返回都对';
  }],

  // 一页 100 张比一页 10 张多挂的监听，平均每张不超过 5 个
  事件监听: [async (p, 要) => {
    const l = []; for (const n of [10, 100]) { await p.去('/', { n }); await sleep(300); l.push(await p.做(() => ({ 监听: 数.监听, 张: 找('[data-k-door] [data-part=title]').length }))); }
    const 每张 = (l[1].监听 - l[0].监听) / 90, 说 = `10 张时挂了 ${l[0].监听} 个，100 张时 ${l[1].监听} 个，平均每张多 ${每张.toFixed(1)} 个`; 要(l[0].张 === 10 && l[1].张 === 100, `卡片数不对：${l[0].张}、${l[1].张}`); 要(每张 <= 5, 说); return 说;
  }],

  // 从门里点进去，和直接打开那个网址，Face 收到的东西写出来一字不差（数字和字符串写出来不一样）；而且编号就是原来那个
  脸收到的参数: [[7, '夜车'], ['Blue Moon', 'AC/DC']].map((组, 半) => async (p, 要) => {
    const 收到 = () => 字('[data-testid=detail] [data-testid=props]') || '什么都没有', 安 = async f => { try { return await f(); } catch { return `什么都没有（${p.错.at(-1) ?? '应用没起来'}）`; } };
    for (const [i, id] of 组.entries()) {
      await p.去('/'); await p.点(点歌(半 * 2 + i)); const 点进 = await 安(async () => { await p.做(() => 停稳()); return p.做(收到); }), 路 = await p.做(() => location.pathname), 直开 = await 安(async () => { await p.去(路); return p.做(收到); });
      let 编号; try { 编号 = String(JSON.parse(直开).id); } catch {} 要(点进 === 直开, `${JSON.stringify(id)}：点进去收到 ${点进}，直接打开收到 ${直开}`); 要(编号 === String(id), `${JSON.stringify(id)}：直接打开收到的是 ${直开}`);
    }
    return `${组.map(v => JSON.stringify(v)).join('、')}，点进去和直接打开收到的一样`;
  }),

  // 第一次出现时在 useLayoutEffect 里量到的宽，等于停稳后的真实宽度（差不到 0.5 像素）。四种出现：打开列表、点没有门的链接进去、直接打开整页、点开一张时新页面里"接着听"的卡片。
  // 被点的那张不算过不过：它没有重新出现，是同一张脸搬过去的。量到多少写在说明里。
  一出现就量得到自己: [async (p, 要) => {
    const 量 = css => 找(`${css} [data-testid=wave]`).map(e => [Number(e.dataset.measured ?? NaN), e.getBoundingClientRect().width]), 查 = async (步, css, 几张) => { const l = await p.做(量, css), 坏 = l.filter(([a, b]) => !(Math.abs(a - b) <= .5) || b < 5); 要(l.length === 几张, `${步}，该有 ${几张} 张，数到 ${l.length}`); 要(!坏.length, `${步}，${坏.length} 张量错了，比如量到 ${Math.round(坏[0]?.[0])}，其实 ${Math.round(坏[0]?.[1])}`); };
    await p.去('/'); await 查('打开列表', '[data-testid=list]', 6); await p.点('[data-testid=link]'); await p.做(() => 停稳()); await 查('点没有门的链接进去', '[data-testid=detail]', 3); await p.去('/songs/3'); await 查('直接打开整页', '[data-testid=detail]', 3);
    await p.去('/'); await p.点(点歌(2)); await p.做(() => 停稳()); await 查('点开一张时新出现的', '[data-testid=detail] [data-testid^=next]', 2); const [[a, b]] = await p.做(量, '[data-testid=detail]');
    return `四种第一次出现，14 张都量对了；被点的那张不算，它量到 ${Math.round(a)}，停稳后其实 ${Math.round(b)}`;
  }],

  // 开着第 2 首时把它从列表删掉。返回：不报错，列表剩 1、3、4、5；前进：整页还是第 2 首，备注和长评里打的字都在；再走 6 个不同的页，live 里没有第 2 首
  页面开着时门被删: [async (p, 要) => {
    await p.去('/'); await p.点(点歌(2)); await p.做(() => 停稳()); await p.点('input'); await p.写('备注还在'); await p.点('textarea'); await p.写('长评还在');
    const 回 = await p.做(async () => { 测.删掉('2'); await 等(150); await 后退(); return { 列表: 字('[data-testid=list] [data-part=title]'), 详情: 看得见('[data-testid=detail]').length }; }); 要(回.列表 === 几首([1, 3, 4, 5]) && !回.详情, `删了再返回，列表是 ${回.列表}${回.详情 ? '，详情还露着' : ''}`);
    const 前 = await p.做(async () => { await 前进(); return [字('[data-testid=detail] [data-part=title]'), 找('[data-testid=detail] input')[0]?.value, 找('[data-testid=detail] textarea')[0]?.value]; }); 要(前.join() === '第 2 首,备注还在,长评还在', `再前进，整页是「${前[0]}」，备注里是「${前[1]}」，长评里是「${前[2]}」`);
    for (let i = 0; i < 6; i++) { await p.点('[data-testid=next]'); await p.做(() => 停稳()); } await sleep(300); const 到 = await p.做(() => location.pathname); if (到 !== '/songs/8') throw new Error(`没走到第 8 首，停在 ${到}`);
    const 剩 = p.有库 ? await p.做(() => [...kineko.live].map(f => decodeURIComponent(f.url))) : []; 要(!剩.includes('/songs/2'), `又走了 6 页，第 2 首的脸还没放掉（手里一共 ${剩.length} 张）`); 要(!p.错.length, `报错 ${p.错[0]}`);
    return `删了以后返回、前进都对，打的字都在${p.有库 ? `；又走 6 页，手里剩 ${剩.length} 张脸，第 2 首放掉了` : ''}`;
  }],

  // 种子固定是 1，乱走 60 下，每下隔 0 到 250 毫秒：一半点卡片，三成后退，两成前进。停稳后：.k-face 的个数等于 live；没有不能碰的复制品；
  // 露着的那页和直接打开的，HTML 一字不差，画面一致。
  连着乱走不积: (process.env.SEEDS ?? '1').split(',').map(种 => async (p, 要) => {
    await p.去('/'); let x = +种, 动了 = 0; const 骰 = n => (x = (x * 48271) % 2147483647) % n, 首 = await p.做(() => navigation.currentEntry.index);
    for (let i = 0; i < 60; i++) {
      const k = 骰(10), 号 = 骰(1000), 前 = await p.做(() => location.pathname);
      if (k < 5) { const 门 = await p.做(() => 找('[data-k-door]', 当前页()).map(d => 中心(d)).filter(c => c.x > 0 && c.y > 0 && c.x < innerWidth && c.y < innerHeight)); if (门.length) await tap(p, 门[号 % 门.length].x, 门[号 % 门.length].y); }
      else if (k < 8) await p.做(首 => { if (navigation.currentEntry.index > 首) history.back(); }, 首); else await p.做(() => { if (navigation.canGoForward) history.forward(); });
      await sleep(骰(250)); if (await p.做(() => location.pathname) !== 前) 动了++;
    }
    const 看 = () => p.做(async () => { await 停稳(); await 等(300); return { 路: location.pathname, 页: 当前页().innerHTML.replace(/ style=""/g, ''), 露: 看得见('[data-testid=list],[data-testid=detail]').length, 脸: document.querySelectorAll('.k-face').length, 活: window.kineko?.live.size, 复制品: document.querySelectorAll('[inert]').length }; }), 走完 = await 看(), 图 = await p.照(); if (动了 < 25) throw new Error(`60 下只换了 ${动了} 次页，不算乱走`);
    await p.去(走完.路); const 直开 = await 看(); 要(走完.露 === 1, `停在 ${走完.路}，露着 ${走完.露} 页`); 要(走完.页 === 直开.页, `停在 ${走完.路}，和直接打开的不一样：${头一处不同(走完.页, 直开.页)}`); await p.比(`停在 ${走完.路}，和直接打开的`, 图, await p.照(), 要);
    if (p.有库) { 要(走完.脸 === 走完.活, `页面里有 ${走完.脸} 张脸，手里只有 ${走完.活} 张`); 要(!走完.复制品, `多出 ${走完.复制品} 份没收掉的复制品`); }
    return `换了 ${动了} 次页${p.有库 ? `，页面里 ${走完.脸} 张脸、手里 ${走完.活} 张，没有多余的复制品` : ''}；停在 ${走完.路}，和直接打开的一样`;
  }),
};
const 头一处不同 = (a, b) => { const [x, y] = [a, b].map(s => s.split('<')), i = x.findIndex((v, i) => v !== y[i]); return i < 0 ? '少了后半截' : `<${x[i]} 应该是 <${y[i]}`; };
const 自己查报错的 = ['门的参数变了', '整页按需加载', '整个拆掉', '页面开着时门被删'], 慢的 = ['连着乱走不积', '页面开着时门被删', '整个拆掉', '脸收到的参数', '门的参数变了', '整页按需加载'];      // 慢的先开始，免得最后只剩一趟在跑

// ---------- 开窗口 ----------
async function 开窗(b, 名, strict) {
  const p = await b.page('/blank', 1, true), 错 = (p.错 = []), 听 = d => {
    if (d.sessionId !== p.session) return;
    if (d.method === 'Runtime.exceptionThrown') { const e = d.params.exceptionDetails; 错.push((e.exception?.description ?? `${e.text} ${e.exception?.value ?? ''}`).split('\n')[0]); }
    if (d.method === 'Runtime.consoleAPICalled' && ['error', 'assert'].includes(d.params.type)) 错.push(d.params.args.map(a => a.value ?? a.description ?? '').join(' ').split('\n')[0].slice(0, 200));
  };
  b.events.add(听); await p.cdp('Runtime.enable'); await p.cdp('Page.enable'); await p.cdp('Emulation.setFocusEmulationEnabled', { enabled: true }); await p.cdp('Emulation.setScrollbarsHidden', { hidden: true });
  await p.cdp('Emulation.setDeviceMetricsOverride', { width: 1200, height: 800, deviceScaleFactor: 1, mobile: false }); await p.cdp('Page.addScriptToEvaluateOnNewDocument', { source: `(${把手})()` });
  // 在页面里跑一个函数
  p.做 = (f, ...a) => p.run(`(${f})(${a.map(v => JSON.stringify(v)).join(',')})`);
  // 打开这个场景的某个网址，等它搭好。先在旧页面上做个记号，免得问到旧页面头上
  p.去 = async (路, 参数 = {}) => {
    await p.run('window.旧页=1;0'); await p.cdp('Page.navigate', { url: `http://127.0.0.1:${b.port}${路}?${new URLSearchParams({ case: 名, ...参数, ...(strict ? { strict: '' } : {}) })}` });
    for (let i = 0; ; i++) { try { if (await p.run(`!window.旧页&&document.readyState==='complete'&&!!document.querySelector('[data-k-stage]')`)) break; } catch {} if (i > 250) throw new Error(`应用没起来${错[0] ? '：' + 错[0] : ''}`); await sleep(20); }
    await p.做(async () => { await document.fonts.ready; await 帧(4); await 停稳(); }); p.有库 = await p.做(() => !!window.kineko);
  };
  // 真的鼠标。先在当前这一页里找，找不到再满屏找
  p.移 = async css => { const [x, y] = await p.做(css => { const e = 找(css, 当前页())[0] ?? 找(css)[0]; if (!e) throw new Error('找不到 ' + css); const c = 中心(e); return [c.x, c.y]; }, css); await p.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); return [x, y]; };
  p.点 = async css => tap(p, ...await p.移(css));
  p.写 = async text => { await p.cdp('Input.insertText', { text }); await p.做(() => 帧(2)); };
  // 下一次换页，赶在画出第一帧之前就把动画定在 u。等它跑起来再定的话，机器一忙，屏幕上会有几块跟不上，截到的是半截样子
  p.先定 = u => p.做(u => { window.定住了 = new Promise(r => navigation.addEventListener('navigatesuccess', () => r(定在(u)), { once: true })); }, u);
  p.定好了 = async () => { if (!await p.做(() => Promise.race([定住了, 等(3000)]))) throw new Error('换页以后没有动画可以定住'); await p.做(() => 帧(2)); };
  p.拨到 = u => p.做(u => { 定在(u); return 帧(3); }, u);
  // 截图。机器忙时画面会晚到，连着两张一样才算数
  p.照 = async () => { const 拍 = async () => (await p.cdp('Page.captureScreenshot', { format: 'png' })).result.data; let a = await 拍(); for (let i = 0; i < 12; i++) { await sleep(40); const c = await 拍(); if (c === a) break; a = c; } return a; };
  p.差 = (a, b) => p.做(比画面, a, b);
  // 比两张图，记一条，交回有几个像素虚实不同
  p.比 = async (名, 前, 后, 要) => {
    const r = await p.差(前, 后); 要(r.一致, `${名}画面不一样：${r.点} 个像素变了，${r.片} 片深浅变了`);
    if (!r.一致 && process.env.KEEP) for (const [k, v] of [['前', 前], ['后', 后]]) fs.writeFileSync(path.join(process.env.KEEP, `${名.replaceAll('/', '-')}-${k}.png`), Buffer.from(v, 'base64')); return r.严;
  };
  p.关 = async () => { b.events.delete(听); await p.close(); }; return p;
}

// ---------- 跑 ----------
export async function 毛病(modules, { lib = '舞台.jsx', dev = false, strict = false, only } = {}) {
  const 选 = only == null ? null : [only].flat().flatMap(v => String(v).split(/[,，]/)), 名单 = Object.keys(场景).filter((名, i) => !选 || 选.some(v => v === String(i + 1) || (isNaN(v) && 名.includes(v))));
  const 应用 = await project(modules, { app: '毛病.jsx', lib, dev }), 记 = new Map(名单.map(名 => [名, []])), 别处的错 = [], 先后 = 名 => (慢的.indexOf(名) + 1 || 99), 队 = 名单.flatMap(名 => 场景[名].map((趟, i) => ({ 名, 趟, i }))).sort((a, b) => 先后(a.名) - 先后(b.名)); let 关浏览器;
  try {
    const b = await open({ '/blank': '<!doctype html>', '*': 应用.serve }); 关浏览器 = cleanup.pop();
    await Promise.all(Array.from({ length: 4 }, async () => {
      for (let 活; (活 = 队.shift());) {
        const { 名, 趟, i } = 活, p = await 开窗(b, 名, strict), 坏 = []; let 好 = '';
        try { 好 = await 趟(p, (对, 说) => { if (!对) 坏.push(说); }); } catch (e) { 坏.push(`走到一半走不下去了：${e.message.split('\n')[0]}`); }
        if (好 !== false) 记.get(名)[i] = { 坏, 好 }; if (!自己查报错的.includes(名)) 别处的错.push(...p.错.map(e => `${名}：${e}`)); await p.关();
      }
    }));
  } finally { await 关浏览器?.(); 应用.clean(); }
  const 结果 = []; for (const [名, 趟们] of 记) { if (!趟们.length) continue; const 坏 = 趟们.flatMap(t => t.坏); 结果.push([!坏.length, 名, (坏.length ? 坏 : 趟们.map(t => t.好)).join('；')]); }
  结果.push([!别处的错.length, '别的场景也没有报错', 别处的错.length ? [...new Set(别处的错)].join('；') : '控制台一个错都没有']); return 结果;
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { LIB: lib = '舞台.jsx', DEV, ONLY: only } = process.env; if (!process.argv[2]) { console.log('node 毛病.mjs <装好依赖的 node_modules>'); process.exit(2); }
  const t = Date.now(), 指纹 = createHash('md5').update(fs.readFileSync(path.join(import.meta.dirname, lib))).digest('hex').slice(0, 7), 结果 = await 毛病(process.argv[2], { lib, dev: !!DEV, strict: !!DEV, only });
  for (const [过, 名, 说] of 结果) console.log(`  ${过 ? '过' : '坏'}  ${名}：${说}`); console.log(`  ${lib}（指纹 ${指纹}）${DEV ? '，开发版加严格模式' : ''}，用了 ${((Date.now() - t) / 1000).toFixed(0)} 秒`); process.exit(结果.every(r => r[0]) ? 0 : 1);
}
