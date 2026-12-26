// 三样小检查，和接头的代价。由 20-identity.mjs --part checks 调用
const TABS = 12
export async function checks({ part: which, name, p, js, at, go, press, key, type, sleep, tap, when, rand, save }) {
  const kernel = !name.startsWith('plain'), r = rand(77), part = () => sleep(Math.max(0, when(.1 + r() * .8) - 4)), rest = 1100
  const count = async () => { await p.cdp('HeapProfiler.collectGarbage'); await p.cdp('HeapProfiler.collectGarbage'); return (await p.cdp('Memory.getDOMCounters')).result }
  await js('probe.listen();0')

  // 残留：同一个页面连走 20 趟，每趟换页 6 次、打乱、删了再加、藏起再回来，都在半路打断
  const frames = which === 'frames' // 这一半跟帧率有关，要在刷新稳定的机器上跑；另一半在哪跑都行
  if (kernel && frames) await js('probe.watch();0')
  const loop = async () => { for (const k of ['B', 'C', 'A', 'C', 'B', 'A', 'shuffle', 'drop', 'restore', 'hide', 'show']) { await go(k); await part() } await sleep(rest); await go('C'); await sleep(rest); await go('A'); await sleep(rest); await js('probe.waiting.length=0;0') }
  const lap = async n => save({ kind: 'residue', condition: name, after_trips: n, ...await js('probe.residue()'), ...await count().then(c => ({ dom_nodes: c.nodes, event_listeners: c.jsEventListeners })) })
  for (let n = 1; n <= (frames ? 4 : 20); n++) { await loop(); if (!frames && (n === 1 || n === 10 || n === 20)) { await sleep(1500); await lap(n) } } // 数之前等全停下来：远的卡片一秒多才停稳
  if (kernel && frames) { const { px, scale, slow, ...f } = await js('(()=>{const f=probe.frames;probe.frames=null;return f})()'); save({ kind: 'frames', condition: name, ...f, position_error_max_px: px, scale_error_max: scale, frames_over_34ms: slow }) }

  // 谁能点：换页走到一半，朝主视觉的正中真的点一下
  if (kernel && frames) {
    await js('probe.clicks.length=0;0'); for (let i = 0; i < 60; i++) { await go(['C', 'A', 'B', 'C', 'B', 'A'][i % 6]); await part(); await tap(p, ...await at('[data-box=disc]')) }
    const c = await js('probe.clicks'); await go('A'); await sleep(rest)
    save({ kind: 'clicks', condition: name, moment: 'moving', clicks: c.length, outside: c.filter(x => x.outside).length, usable: c.filter(x => !x.inert && !x.outside).length, hit_when_usable: c.filter(x => !x.inert && !x.outside && x.under).length, hit_when_not: c.filter(x => x.inert && (x.under || x.hit)).length, disagree_with_rule: c.filter(x => x.inert !== x.rule < .5).length, disagree_worst: Math.max(0, ...c.filter(x => x.inert !== x.rule < .5).map(x => Math.abs(x.rule - .5))) })
    // 停稳以后：点得到吗，Tab 走一整圈进得去吗
    for (const page of ['A', 'B', 'C']) {
      const spot = await at('[data-box=disc]'); await go(page); await sleep(rest); await js('probe.clicks.length=0;probe.focused.length=0;0')
      await tap(p, ...await at('[data-box=disc]')); await tap(p, ...spot); const hit = await js('probe.clicks.filter(c=>c.hit).length')
      await js('document.activeElement?.blur();probe.focused.length=0;0'); for (let i = 0; i < 40; i++) await key('Tab', 9)
      const f = await js('probe.focused'), ids = new Set(f.map(x => x.id)), shown = await js('document.querySelectorAll("main [data-place]").length')
      save({ kind: 'reach', condition: name, page, disc_clicked: hit > 0, disc_tabbed: ids.has('disc'), cards_tabbed: [...ids].filter(x => x !== 'disc').length, cards_shown: page === 'A' ? shown - 1 : shown, tab_into_inert: f.filter(x => x.inert).length })
      await go('A'); await sleep(rest)
    }
    // 按 Tab 的时候正在淡出：焦点原来在主视觉的按钮上，下一站是它里面的输入框
    let inside = 0, usable = 0, wrong = 0; for (let i = 0; i < TABS; i++) { await press("[data-me=disc] button"); await go('C'); await part(); await js('probe.focused.length=0;0'); await key('Tab', 9); const s = await js('({in:probe.focused.some(f=>f.id==="disc"),inert:probe.stage.all.get("disc").box.inert})'); inside += s.in; usable += !s.inert; wrong += s.in && s.inert; await go('A'); await sleep(rest) }
    save({ kind: 'clicks', condition: name, moment: 'tab while fading', tabs: TABS, usable, landed_in_disc: inside, landed_when_not: wrong })
  }

  if (frames) return

  // 焦点和选区：焦点在一张三页都有位子的卡片里，选中两个字，换页
  const state = id => js(`(()=>{const s=probe.state('${id}');return s&&{focus:s.focus,sel:s.sel,text:s.text}})()`)
  const mark = async id => { await press(`[data-me=${id}] input`); await key('End', 35); if ((await state(id)).text.length < 5) await type('abcde'); await key('ArrowLeft', 37); await key('ArrowLeft', 37, 8); await key('ArrowLeft', 37, 8); return state(id) }
  const tally = {}, note = (what, was, now) => { const t = tally[what] ??= { tries: 0, focus_kept: 0, selection_kept: 0, text_kept: 0 }; t.tries++; t.focus_kept += +!!(now?.focus); t.selection_kept += +(!!now && now.sel === was.sel); t.text_kept += +(!!now && now.text === was.text) }
  let was = await mark('card3')
  for (let i = 0; i < 10; i++) for (const k of ['B', 'C', 'A', 'C', 'B', 'A', 'shuffle']) { await go(k); await part(); const now = await state('card3'); note(k === 'shuffle' ? 'list shuffled' : 'page changed', was, now); if (!now?.focus || now.sel !== was.sel) { await sleep(rest); was = await mark('card3') } }
  await go('A'); await sleep(rest)
  for (let i = 0; i < 5; i++) {
    was = await mark('card3'); await go('drop'); await sleep(rest); await go('restore'); await sleep(rest); note('card removed and put back', was, await state('card3'))
    was = await mark('disc'); await go('B'); await sleep(rest); note('hero moved aside', was, await state('disc')); await go('A'); await sleep(rest)
    was = await mark('disc'); await go('C'); await sleep(rest); await go('A'); await sleep(rest); note('hero hidden and back', was, await state('disc'))
  }
  for (const [what, t] of Object.entries(tally)) save({ kind: 'focus', condition: name, what, ...t })
  // 输入法正在组字的时候换页
  let kept = 0; for (const k of ['B', 'C', 'A', 'B', 'C', 'A']) { await press('[data-me=card3] input'); await js('probe.composed=0;0'); await p.cdp('Input.imeSetComposition', { text: 'zhong', selectionStart: 5, selectionEnd: 5 }); await go(k); await sleep(rest); kept += +(await js('probe.composed===0&&probe.state("card3").text.includes("zhong")')); await p.cdp('Input.insertText', { text: '' }); await js('document.activeElement?.blur();0') }
  save({ kind: 'focus', condition: name, what: 'input method composing', tries: 6, composition_kept: kept })

  // 接头的代价
  const context = {}; for (const k of ['A', 'B']) { await go(k); await sleep(rest); context[k] = await js(`(()=>{const n=[...document.querySelectorAll('main [data-me]')];return n.filter(x=>x.dataset.context===${JSON.stringify(k)}).length+'/'+n.length})()`) }
  await go('A'); await sleep(rest); await js('probe.bubbled=0;window.native=0;document.querySelector("main").addEventListener("click",()=>{native++});0'); for (let i = 0; i < 5; i++) await press('[data-me=card5] button')
  const heard = await js('({react:probe.bubbled,native})'); await go('C'); await sleep(rest); const ticks = await js('(async()=>{const n=window.renders.Clock,c=commits;await new Promise(r=>setTimeout(r,2000));return{clock:renders.Clock-n,commits:commits-c}})()'); await go('A'); await sleep(rest)
  const own = kernel ? await (async () => { const { result: { result } } = await p.cdp('Runtime.evaluate', { expression: 'document.querySelector("[data-box=card5]")' }); return (await p.cdp('DOMDebugger.getEventListeners', { objectId: result.objectId })).result.listeners.length })() : 0
  save({ kind: 'cost', condition: name, reads_page_context_A: context.A, reads_page_context_B: context.B, clicks_in_card: 5, page_onclick_heard: heard.react, page_native_heard: heard.native, commits_while_hidden_2s: ticks.commits, listeners_per_box: own, box_moves: kernel ? await js('probe.stage.moves') : 0 })
  // 真的删掉，再加回来：是新的一个，旧的一点不剩
  if (kernel) save({ kind: 'erase', condition: name, ...await js(`(async()=>{const w=ms=>new Promise(r=>setTimeout(r,ms)),a=probe.residue(),old=probe.state('card10').born;probe.erase('card10');await w(1200);const b=probe.residue(),el=probe.engine.elements.has('card10');probe.erase(null);await w(1200);const c=probe.residue();return{boxes:[a.boxes,b.boxes,c.boxes].join('>'),live_actions:[a.live_actions,b.live_actions,c.live_actions].join('>'),claims:[a.claims,b.claims,c.claims].join('>'),rules:[a.rules,b.rules,c.rules].join('>'),unmounted_cards:b.unmounted_cards-a.unmounted_cards,element_left:el,new_instance:probe.state('card10').born!==old}})()`) })
}
