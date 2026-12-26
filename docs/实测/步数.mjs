// 同一页走到两次，算两步还是一步。首页 → 退潮 → 纸月亮 → 退潮，再一步步退回来。
// node 步数.mjs <node_modules>。LIB=不用库.jsx 是普通 React 换页的对照：它不留旧页面，也不记滚到哪，所以只看前两条。
// 2026-12-23：浏览器的编号四条都过，我们的窗口四条都坏，因为窗口按地址认。改成按第几步认以后要全过。
import { cleanup, open, sleep, tap } from './浏览器.mjs';
import { project } from './装包.mjs';

const nm = process.argv[2], lib = process.env.LIB ?? '舞台.jsx', plain = lib === '不用库.jsx', app = await project(nm, { app: '步数.jsx', lib }), b = await open({ '*': app.serve }, ['--window-size=1200,900']), p = await b.page('/', 1, true); await sleep(700);
let bad = 0; const judge = (ok, what, got) => { if (!ok) bad++; console.log(`  ${ok ? '过' : '坏'}  ${what}：${got}`); }, page = plain ? 'document' : 'kineko.win(location.pathname).page';
const go = async id => { const at = await p.run(`(()=>{const e=[...${page}.querySelectorAll('[data-testid=${id}]')].find(e=>e.checkVisibility()&&!e.closest('[inert]'));e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()`); await tap(p, ...at); await sleep(1300); };
const back = async () => { await p.run('history.back()'); await sleep(1300); };
const see = () => p.run(`(()=>{const n=${page}.querySelector('[data-testid=note]');let e=n;while(e&&!(e.scrollHeight>e.clientHeight+50&&getComputedStyle(e).overflowY!=='visible'))e=e.parentElement;return {在:location.pathname,滚到:Math.round((e??document.scrollingElement).scrollTop),字:n.value}})()`);
const write = t => p.run(`(()=>{const n=${page}.querySelector('[data-testid=note]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(n,${JSON.stringify(t)});n.dispatchEvent(new Event('input',{bubbles:true}))})()`);
// ---------- 一、浏览器给每一步的编号：窗口要是按第几步认，就挂在它上面 ----------
if (!plain) {
  const q = await open({ '*': '<!doctype html><script>navigation.addEventListener("navigate",e=>{if(e.canIntercept&&e.navigationType!=="reload")e.intercept({handler:async()=>{}})})</script>' }), w = await q.page('/a', 1, true);
  const step = async (js, wait = 250) => { if (js) { await w.run(js + ';0'); await sleep(wait); } return w.run('({key:navigation.currentEntry.key,第几步:navigation.currentEntry.index})'); };
  const a = await step(), c = await step(`navigation.navigate('/b')`), again = await step(`navigation.navigate('/a')`), swap = await step(`navigation.navigate('/c',{history:'replace'})`), same = await step(`navigation.navigate(location.href,{history:'push'})`), old = await step('navigation.back()'), fresh = await step('location.reload()', 700);
  judge(a.key !== again.key && a.key !== c.key, '同一个地址走到两次，是两个编号', `第 ${a.第几步} 步和第 ${again.第几步} 步`); judge(swap.key === again.key, '顶掉一步，编号不变', `还是第 ${swap.第几步} 步`);
  judge(same.key !== swap.key && same.第几步 === swap.第几步 + 1, '同一个地址能再走一步', `第 ${same.第几步} 步`); judge(old.key === swap.key && fresh.key === swap.key, '退回来、刷新，编号都不变', `第 ${fresh.第几步} 步`);
}
// ---------- 二、我们的窗口 ----------
console.log(`  ${lib}：首页 → 退潮 → 纸月亮 → 退潮，再一步步退回来`);
await go('home-2'); await write('第一次写的'); await go('next-b'); await go('next-c');
const second = await see(); judge(second.滚到 === 0, '第二次进退潮，从头看', `滚到 ${second.滚到}`); judge(second.字 === '', '第二次进退潮，输入框是空的', `"${second.字}"`);
await write('第二次写的'); await back(); await back(); const first = await see();
if (!plain) {
  judge(first.字 === '第一次写的', '退回第一次的退潮，还是第一次的样子', `"${first.字}"`);
  await p.run('history.back()'); await sleep(250); const door = await p.run(`kineko.win('/tracks/c').door?.dataset.testid`); await sleep(1000); judge(door === 'home-2', '退回首页，收进当初点的那张', `点的是 home-2，收进 ${door}`);
}
for (const c of cleanup) await c(); app.clean(); console.log(bad ? `  ${bad} 条没过` : '  全过'); process.exit(bad ? 1 : 0);
