// node 撞.mjs [跑几轮] [种子]。两套规矩各撞一遍，报出每种毛病出现几次、最短怎么走出来
import { 空位, 路, rng, 浏览器, 按步, 按网址 } from './台.mjs';
const 轮 = +(process.argv[2] ?? 20000), 种子 = +(process.argv[3] ?? 1), 记 = new Map(), 数 = { 按网址: 0, 按步: 0 };
function 一轮(谁, 种) { const r = rng(种), b = new 浏览器(), t = 谁 === '按步' ? new 按步(b) : new 按网址(b), 迹 = [], 报 = m => { const k = `${谁}｜${m}`, o = 记.get(k) ?? { 次: 0, 短: null }; o.次++; if (!o.短 || 迹.length < o.短.length) o.短 = [...迹]; 记.set(k, o); };
  // 对账本：测的人自己记的，不看两套规矩怎么记。每一步（key + 页）是哪一趟走进来的、从哪张卡片、写过什么
  const 账 = new Map(), 趟表 = new Map(), 键 = e => `${e.key}${路(e.href)}`; let 趟 = 0; const 新趟 = 从 => ({ 趟: ++趟, 从, 字: '', 拆过: false }); 账.set(键(b.现), 新趟(null));
  // 三轮里有一轮偏着走：少点卡片，多换问号、多退、多前进、多顶掉。不偏着走，几百万步也碰不上几次
  const 偏 = 种 % 3 === 0, [甲, 乙, 丙, 丁, 戊, 己, 庚] = 偏 ? [.16, .5, .74, .92, .94, .95, .96] : [.46, .74, .82, .88, .91, .925, .945];
  for (let n = 0; n < 16; n++) { const c0 = t.当前(), a0 = 账.get(键(b.现)), 旧条 = b.条.map(e => e.key), x = r(), 前p = new Map([...t.场.values()].map(s => [s, s.p])); 数[谁]++;
    // 三成的页面内容晚到；卡片里的整页有时提前备好了，有时没有。看到的都得一样
    const 盘0 = t.盘; t.晚 = r() < .3; if (r() < .4) { const d = t.门们(c0).filter(d => d.在)[Math.floor(r() * 2)]; if (d) t.备(d); }
    if (r() < .08) { const 收 = t.谁压着().filter(s => !t.开着(s))[0], d = 收 && t.门们(收).find(d => d.在 && 路(d.to) !== 路(收.href)); if (d && t.点(收, d)) { 报('正在收的那一页，点了居然算数'); return; } }
    if (x < 甲) { // 点一扇看得见的门。当前页全开着就只看得见它；还在动，就也看得见它底下那一层；底下那页的门正被一扇全开的窗盖着，点不到
      const 层 = t.谁压着(), 顶全开 = 层.findLastIndex(s => s.p === 1), 露 = 层.slice(Math.max(0, 顶全开)).filter(s => t.开着(s)), s = 露[Math.floor(r() * 露.length)]; if (!s) continue; const l = t.门们(s).filter(d => d.在), d = l[Math.floor(r() * l.length)]; if (!d) continue;
      // 点门一律是新的一步，从头看。它的窗还在台上的话，新的要从那儿接着长，不许跳
      const 旧窗 = [...t.场.values()].find(o => o.从 === d.门 && o.p > 0), 眼下 = 旧窗?.p, 旧键 = b.现.key; if (!t.点(s, d)) { if (路(d.to) !== 路(s.href)) 报('露着的卡片，点了没反应'); continue; } 迹.push(`在 ${路(s.href)} 点去 ${d.to} 的第 ${d.门.split('|')[2]} 张`); const c = t.当前(); if (!c) { 报('当前这一步没有页面'); return; }
      if (b.现.key === 旧键 && 谁 === '按步') 报('点了门，却没有记成新的一步'); 账.set(键(b.现), 新趟(d.门)); if (旧窗 && Math.abs(c.p - 眼下) > 1e-9) 报('收到一半又点它，窗口跳了一下');
      if (c.要 !== 1 || (c.p === 1 && !旧窗)) 报('往前点，没有往前的动画'); if (c.从 !== d.门) 报('没有从点的那张卡片长出来'); if (路(c.href) !== 路(d.to) || (c.搭的是 ?? 路(c.href)) !== 路(c.href)) 报('点的是去一处，到的是另一处'); if ((c.字 || c.滚)) 报('新走进来的一步，带着上一趟写的字和滚动'); if (t.谁压着().at(-1) !== c && c.p > 0) 报('新开的一页被别的压着'); }
    else if (x < 乙) { const d = r() < (偏 ? .5 : .7) ? -1 : r() < (偏 ? .2 : .5) ? -2 : 1, 从 = b.现; if (!t.退(d)) continue; 迹.push(d < 0 ? `退 ${-d} 步` : '前进一步'); const c = t.当前(), a = 账.get(键(b.现)); if (!c) { 报('当前这一步没有页面'); return; }
      if (c.要 !== 1) 报('当前这一页却在往回收'); if (a && !a.拆过 && t.场.has(c.号) && 前p.has(c) && c.字 !== a.字) 报('退回来，里面不是这一步当时的样子');
      if (d === -1 && c !== c0 && 前p.has(c0)) { if (c0.要 !== 0) 报('退一步，最上面那页没有收'); if ((c0.从 ?? null) !== (a0?.从 ?? null)) 报('收进了另一张卡片'); }
      if (d < 0 && c !== c0 && (前p.has(c) ? 前p.get(c) === 1 && c.p !== 1 : c.p !== 1)) 报('退回去的那页自己又重新开了一遍'); }
    else if (x < 丙) { const h = `${路(b.现.href)}?tab=${n}`; t.跳(h, r() < (偏 ? .15 : .5)); 账.set(键(b.现), a0); 迹.push('只换问号后面'); if (t.当前() !== c0 || [...t.场.values()].some(s => 前p.has(s) && s.p !== 前p.get(s))) 报('只换问号后面，台上却动了'); }
    else if (x < 丁) { const to = ['/', '/a', '/b', '/c'][Math.floor(r() * 4)], 顶 = r() < (偏 ? .8 : .5); if (to === 路(b.现.href)) continue; t.跳(to, 顶); 账.set(键(b.现), 新趟(null)); if (顶 && b.条.slice(0, b.i).some(e => 账.get(键(e)) === a0)) { let 后 = null; b.条.slice(b.i + 1).forEach(e => { if (账.get(键(e)) === a0) 账.set(键(e), 后 ??= { ...新趟(null), 拆过: true }); }); }      // 中间一步被顶掉：前半段还是原来那一趟，后半段算另一趟
      迹.push(`${顶 ? '顶掉这一步，跳到' : '代码跳到'} ${to}`); const c = t.当前(); if (!c || 路(c.href) !== to) { 报('台上不是要去的那一页'); return; } if (c.字 || c.滚) 报('新走进来的一步，带着上一趟写的字和滚动'); }
    else if (x < 戊) { t.刷新(); 迹.push('刷新'); for (const a of 账.values()) a.拆过 = true; const c = t.当前(); if (!c || c.p !== 1) 报('刷新以后，这一页没有直接开着'); }
    else if (x < 己) { const c = t.当前(), l = c.门们.filter(d => d.在 && 路(d.to) !== 路(c.href)); if (!l.length) continue; const d = l[Math.floor(r() * l.length)], to = ['/a', '/b', '/c'][Math.floor(r() * 3)]; if (to === 路(c.href)) continue; d.to = to; 迹.push(`同一张卡片改成去 ${to}`); }
    else if (x < 庚) { const all = [...t.场.values()], c = all[Math.floor(r() * all.length)], l = c.门们.filter(d => d.在); if (l.length < 2) continue; l[Math.floor(r() * l.length)].在 = false; 迹.push('列表里删掉一张'); }
    else { const c = t.当前(); c.字 = `写${n}`; c.滚 = n + 1; if (a0) { a0.字 = c.字; a0.拆过 = false; } 迹.push('写字、往下滚'); }
    // 随时都要成立：垫在底下的不许跟着收；那一步已经剪掉的，不许压在比它后开的那一页上面（压在它长出来的那一页上面是对的，它正往那里收）；没有东西自己跳一下；一张脸只在一处
    { const 记着 = b.条.map(e => t.场.get(谁 === '按步' ? t.号(b.条.indexOf(e)) : 路(e.href))), c = t.当前(); if (!c) { 报('走着走着，当前这一页没了'); return; } const 层 = t.谁压着(), 在 = 层.indexOf(c); if (c.p === 1 && [...t.场.values()].every(s => s.p === s.要) && 层.at(-1) !== c) 报('停稳了，最上面不是当前这一页'); if (记着.slice(0, b.i).some(s => s && s.要 !== 1)) 报('走过的页垫在底下，却自己收了起来'); 趟表.set(c, Math.max(趟表.get(c) ?? 0, 账.get(键(b.现))?.趟 ?? 0)); if (在 >= 0 && 层.slice(在 + 1).some(s => !记着.includes(s) && (趟表.get(s) ?? 0) < 趟表.get(c))) 报('已经不算数的那一页，压在后开的那一页上面'); }
    for (const [s, p] of 前p) if (t.场.has(s.号) && t.场.get(s.号) === s && Math.abs(s.p - p) > 1e-9 && !迹.at(-1).startsWith('刷新')) 报('没等时间走，窗口自己跳了一下');
    const 脸 = new Map(); for (const s of t.场.values()) if (s.从 && s.p > 0) 脸.set(s.从, (脸.get(s.从) ?? 0) + 1); if ([...脸.values()].some(v => v > 1)) 报('一张卡片同时要在两扇窗里');
    // 圆盘：准备好了就该在这一页给的空位上，没给就缩没，和从哪来的无关；没准备好就一动不动
    if (谁 === '按步') { const c = t.当前(); if (!c.好 && t.盘 !== 盘0) 报('这一页还没准备好，圆盘先动了'); if (c.好 && t.盘 !== (空位[路(c.href)] ?? '缩没')) 报('圆盘没站在这一页说的地方'); if (r() < .5) for (const s of t.场.values()) if (!s.好) t.到了(s); }
    if (r() < .6) t.走(r() < .55 ? .35 : 1);
    for (const e of b.条) { const a = 账.get(键(e)); if (a && !t.场.has(谁 === '按步' ? t.号(b.条.indexOf(e)) : 路(e.href))) a.拆过 = true; } }      // 超过三页被拆掉的，写到一半的字本来就保不住，不算毛病
  // 停稳以后，台上只由"历史 + 当前第几步"决定：换一条路走到同一份历史，结果得一样
  t.走(1); t.走(1); const c = t.当前(), 层 = t.谁压着(); if (!c) { 报('停稳了，没有当前这一页'); return; } if (层.at(-1) !== c || c.p !== 1) 报('停稳了，最上面不是当前这一页');
  const 该 = []; for (const e of b.条.slice(0, b.i + 1)) { const a = 账.get(键(e)); if (a && 该.at(-1) !== a.趟) 该.push(a.趟); } if (层.length > new Set(该).size) 报('停稳了，开着的页比走过的步还多'); }
for (const 谁 of ['按网址', '按步']) for (let k = 0; k < 轮; k++) try { 一轮(谁, 种子 * 1e6 + k); } catch (e) { const m = `${谁}｜跑不下去：${e.message}`, o = 记.get(m) ?? { 次: 0, 短: [] }; o.次++; 记.set(m, o); }
let 坏 = 0; for (const 谁 of ['按网址', '按步']) { const l = [...记].filter(([k]) => k.startsWith(谁 + '｜')).sort((a, b) => b[1].次 - a[1].次); if (谁 === '按步') 坏 = l.length; console.log(`\n${谁}认：${轮} 轮、${数[谁]} 步，${l.length ? l.length + ' 种毛病' : '一种毛病都没有'}`); for (const [k, o] of l) console.log(`  ${String(o.次).padStart(6)} 次  ${k.split('｜')[1]}\n              最短：${o.短.join(' → ')}`); }
process.exitCode = 坏 ? 1 : 0;
