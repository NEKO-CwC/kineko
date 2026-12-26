#!/usr/bin/env node
// 网页性能检测的命令行。用法见 node benchmarks/cli.mjs help
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { lab, sleep } from './src/lab.mjs'
import { sample, between, gpuTime, gpuPid } from './src/system.mjs'
import { snapshot, diff } from './src/memory.mjs'
import { judge, median } from './src/compare.mjs'
import { load as readTrace } from './src/analyse.mjs'

const RUNS = path.join(path.dirname(fileURLToPath(import.meta.url)), 'runs')
const HELP = `网页性能检测：录一次操作，看每一段花在哪；反复做，看漏不漏内存；两份记录比快慢。

  node benchmarks/cli.mjs record <网址> [--click x,y] [--back] [--reps 5] [--headed] [--name 名] [--wait 700]
      录这个位置上的一次点击（--back：再退回来，走 history.back()），重复 reps 遍，存进 benchmarks/runs/。
      不写 --click 就只看着，适合自己会动的页面。不带 --back 时每遍都点同一处，页面不重新加载。
      --wait 是每一步之后等多少毫秒，要比动画长。--headed 开真窗口，会抢一下前台。
  node benchmarks/cli.mjs record <旧网址> --vs <新网址> [--reps 10] …
      两个网址交替录，每遍重开浏览器，出两份记录。要下“快了还是慢了”的结论，用这一种。
  node benchmarks/cli.mjs memory <网址> [--click x,y] [--back] [--times 20] [--name 名] [--wait 400]
      先做 3 遍热身，拍一次内存快照；再做 times 遍，再拍一次。报多了什么、是谁留着的。
  node benchmarks/cli.mjs compare <记录 A> <记录 B> [--line 5]
      同名的段逐项比中位数。p ≤ 0.01，并且差的 95% 区间整个越过界线（默认 A 的 5%），才说变小或变大。
      每边不到 5 遍不下结论。写“分不出来”时，加遍数再比。
  node benchmarks/cli.mjs watch <网址>
      开一个窗口，每一页的左下角都挂着性能悬浮窗，随便逛。显卡负载、每帧用时、上一次点击花在哪都在里面。关掉窗口就结束。
  node benchmarks/cli.mjs open <记录>      备一份 DevTools 性能面板能读的文件，并说明怎么打开
  node benchmarks/cli.mjs list [个数]      最近的记录

记录可以写目录，也可以写目录名里的几个字，取最新的一份。每个数怎么来的，见 benchmarks/README.md。`

const { values: o, positionals: [cmd, ...rest] } = parseArgs({ allowPositionals: true, options: { click: { type: 'string' }, back: { type: 'boolean' }, reps: { type: 'string' }, headed: { type: 'boolean' }, name: { type: 'string' }, times: { type: 'string' }, wait: { type: 'string' }, vs: { type: 'string' }, line: { type: 'string', default: '5' }, help: { type: 'boolean', short: 'h' } } })
const fail = m => { console.error(m); process.exit(1) }
const num = (v, d, what) => { if (v === undefined) return d; const n = Number(v); return Number.isInteger(n) && n > 0 ? n : fail(`${what} 要写大于 0 的整数，收到的是 ${v}`) }
const site = u => { if (!u) fail('要写网址，例：record http://localhost:5173 --click 300,300'); try { return new URL(/^[a-z]+:/i.test(u) && !/^localhost:/i.test(u) ? u : 'http://' + u).href } catch { return fail(`这不是网址：${u}`) } }
const spot = () => { if (!o.click) return null; const p = o.click.split(',').map(Number); return p.length === 2 && p.every(Number.isFinite) ? p : fail(`--click 要写成 x,y，收到的是 ${o.click}`) }
const slug = u => o.name ?? (new URL(u).host || path.basename(new URL(u).pathname) || '页面').replace(/[^\p{L}\p{N}.-]+/gu, '-')
const all = () => fs.existsSync(RUNS) ? fs.readdirSync(RUNS).filter(d => fs.existsSync(path.join(RUNS, d, 'result.json'))).sort() : []
const find = d => { if (!d) fail('要写一份记录：目录，或者目录名里的几个字'); if (fs.existsSync(path.join(d, 'result.json'))) return path.resolve(d); const hit = all().filter(x => x.includes(path.basename(d))).at(-1); return hit ? path.join(RUNS, hit) : fail(`没有这份记录：${d}。用 list 看有哪些`) }
const load = dir => JSON.parse(fs.readFileSync(path.join(dir, 'result.json'), 'utf8'))
const f = (v, d = 1) => v == null ? '—' : (+v).toFixed(d), mb = v => (v / 1048576).toFixed(2) + ' MB', sign = (v, g) => (v > 0 ? '+' : v < 0 ? '−' : '') + g(Math.abs(v)), wide = s => [...String(s)].reduce((n, c) => n + (c.charCodeAt(0) > 255 ? 2 : 1), 0), pad = (s, n) => String(s) + ' '.repeat(Math.max(0, n - wide(s)))
const act = async (page, at, wait) => { if (at) await page.mouse.click(...at); await sleep(wait) }, back = async (page, wait) => { await page.evaluate(() => { history.back() }); await sleep(wait) }

// 一段里的各项。每一遍一个数，都是越小越好
const ITEMS = { 到第一帧: s => s.到第一帧, 最长任务: s => s.最长[0]?.长 ?? 0, 主线程: s => s.主线程, 脚本: s => s.分类.脚本 ?? 0, 样式: s => s.分类.样式 ?? 0, 排版: s => s.分类.排版 ?? 0, 绘制: s => (s.分类.绘制 ?? 0) + (s.分类.预绘 ?? 0), 合成线程: s => s.合成线程, 光栅化: s => s.光栅化, GPU进程: s => s.GPU进程, 显卡用时: s => s.显卡用时, 丢帧: s => s.帧.丢 + s.帧.缺主线程 }
const groups = r => { const m = new Map(); for (const s of r.段 ?? []) if (!s.名.startsWith('热身')) m.set(s.名, [...m.get(s.名) ?? [], s]); return m }
const get = (l, k) => l.map(ITEMS[k]).filter(v => v != null)

function show(r) {
  console.log(`${r.名}　${r.时间}　${r.有头 ? '有头' : '无头'}　${r.环境.浏览器}　${r.环境.窗口.join('×')}　刷新 ${f(r.一格, 2)} 毫秒一次`)
  for (const [n, l] of groups(r)) {
    console.log(`\n${n}（${l.length} 遍，毫秒，中位数，括号里是最小到最大）`)
    for (const k of Object.keys(ITEMS)) { const v = get(l, k); if (v.length && Math.max(...v) > 0) console.log(`  ${pad(k, 10)} ${pad(f(median(v)), 8)}（${f(Math.min(...v))} 到 ${f(Math.max(...v))}）${k === '丢帧' ? `，一共 ${f(median(l.map(s => s.帧.共)), 0)} 格` : ''}`) }
    const who = {}; for (const s of l) for (const [k, c] of Object.entries(s.帧.谁)) who[k] = (who[k] ?? 0) + c; if (Object.keys(who).length) console.log('  丢在哪　　' + Object.entries(who).sort((a, b) => b[1] - a[1]).map(([k, c]) => `${k} ${c}`).join('，'))
    const top = l.flatMap(s => s.最长.slice(0, 1)).sort((a, b) => b.长 - a.长)[0]; if (top) console.log(`  最长的一个 ${f(top.长)} 毫秒：${Object.entries(top.分类).map(([k, v]) => `${k} ${f(v)}`).join('，') || '零碎'}${top.函数.length ? `；函数 ${top.函数.join('、')}` : ''}`)
    const m = l.map(s => s.整机).filter(Boolean); if (m.length) console.log(`  整机　　　 处理器 ${f(median(m.map(x => x.cpu)) * 100, 0)}%，显卡 ${f(median(m.map(x => x.gpu)) * 100, 0)}%（${f(median(m.map(x => x.gpuMHz)), 0)} MHz，${f(median(m.map(x => x.gpuW)), 2)} W），别的程序也算在内`)
  }
  for (const w of r.提醒 ?? []) console.log('\n注意：' + w)
}

// 录一份：lab 录和算，这里补上每一段的显卡用时和整机占用
async function once(url, name, { reps, warm }) {
  const at = spot(), wait = num(o.wait, 700, '--wait'), L = await lab({ headless: !o.headed }); let S, moved = false
  try {
    const gpu = await gpuPid(L.browser), walls = []; S = sample(); await S.ready
    const r = await L.run(name, { url, reps, warm,
      setup: async page => { const c = await page.createCDPSession(); await c.send('Page.enable'); c.on('Page.frameNavigated', e => { if (!e.frame.parentId) moved = true }) },
      each: async (page, step) => { const mark = async n => { walls.push({ g: (await gpuTime([gpu]))?.[gpu], t: Date.now() }); await step(n) }; await mark(at ? '点开' : '看着'); await act(page, at, wait); if (o.back) { await mark('返回'); await back(page, wait) } await mark('静'); await sleep(300) } })
    await sleep(120); const rows = S.stop(), out = load(r.dir)
    out.段.forEach((s, i) => { const a = walls[i], z = walls[i + 1]; if (!a || !z) return; s.显卡用时 = a.g == null || z.g == null ? null : +(z.g - a.g).toFixed(2); s.整机 = between(rows, a.t, z.t) })
    out.网址 = url; out.操作 = { 点: at, 返回: !!o.back, 等: wait }; out.提醒 = [moved && '操作换掉了整个文档。这个工具只量同一个文档里的切换，换文档前后的数不能用。', out.丢数据 && '录制时丢了数据，这一份不能用。', out.页面报错.length && `页面报错 ${out.页面报错.length} 次，第一条：${out.页面报错[0].split('\n')[0]}`].filter(Boolean)
    fs.writeFileSync(path.join(r.dir, 'result.json'), JSON.stringify(out)); fs.writeFileSync(path.join(r.dir, 'system.json'), JSON.stringify(rows)); return { dir: r.dir, out }
  } finally { S?.stop(); await L.close() }
}

const commands = {
  async record(u) {
    const url = site(u); if (!o.vs) { const { dir, out } = await once(url, slug(url), { reps: num(o.reps, 5, '--reps'), warm: 2 }); show(out); return console.log(`\n存在 ${dir}`) }
    process.setMaxListeners(0); const reps = num(o.reps, 10, '--reps'), sides = [url, site(o.vs)].map((x, i) => ({ url: x, name: (o.name ?? slug(x)) + '-' + '旧新'[i], got: [] }))
    for (let i = 0; i < reps; i++) for (const s of i % 2 ? [...sides].reverse() : sides) { s.got.push(await once(s.url, s.name, { reps: 1, warm: 1 })); console.error(`第 ${i + 1}/${reps} 遍　${s.name}`) } // 单双遍调换先后，机器越跑越热时两边一样吃亏
    for (const s of sides) { const [first, ...more] = s.got; for (const [i, x] of more.entries()) { first.out.段.push(...x.out.段); first.out.提醒.push(...x.out.提醒); fs.renameSync(path.join(x.dir, 'trace.json.gz'), path.join(first.dir, `trace-${i + 2}.json.gz`)); fs.rmSync(x.dir, { recursive: true }) } first.out.交替 = true; first.out.提醒 = [...new Set(first.out.提醒)]; fs.writeFileSync(path.join(first.dir, 'result.json'), JSON.stringify(first.out)); console.log(`存在 ${first.dir}`) }
    commands.compare(...sides.map(s => s.got[0].dir))
  },

  async memory(u) {
    const url = site(u), at = spot(), times = num(o.times, 20, '--times'), wait = num(o.wait, 400, '--wait'), L = await lab({ headless: !o.headed, alone: false }) // 不量时间，不用独占
    try {
      const page = await L.browser.newPage(); await page.goto(url, { waitUntil: 'load' }); await sleep(800); const loop = async n => { for (let i = 0; i < n; i++) { await act(page, at, wait); if (o.back) await back(page, wait) } }
      const dir = path.join(RUNS, new Date(Date.now() + 288e5).toISOString().slice(0, 19).replace('T', '-').replace(/:/g, '') + '-内存-' + slug(url)); fs.mkdirSync(dir, { recursive: true })
      await loop(3); const a = await snapshot(page, { file: path.join(dir, '前.heapsnapshot') }); await loop(times); const b = await snapshot(page, { file: path.join(dir, '后.heapsnapshot') }), d = diff(a, b, { times })
      fs.writeFileSync(path.join(dir, 'result.json'), JSON.stringify({ 类: '内存', 名: slug(url), 时间: new Date(Date.now() + 288e5).toISOString().slice(0, 19), 网址: url, 操作: { 点: at, 返回: !!o.back, 等: wait }, 前: a, 后: b, 差: d }))
      const line = (k, p, g) => console.log(`  ${pad(k, 12)} ${pad(g(p.前), 12)} → ${pad(g(p.后), 12)} ${sign(p.差, g)}`), n0 = v => String(Math.round(v))
      console.log(d.漏 === null ? `做了 ${times} 遍，少于 10 遍，不判漏没漏。` : d.漏 ? `在漏：每做一遍，堆多 ${sign(d.每遍.堆字节 / 1024, v => v.toFixed(1))} KB，节点多 ${d.每遍.节点} 个，监听器多 ${d.每遍.监听器} 个。` : `没看出漏：${times} 遍之后，堆差 ${sign(d.堆.差 / 1024, v => v.toFixed(1))} KB，节点差 ${d.网页.节点.差} 个。`)
      console.log(`\n做 ${times} 遍的前后（都先回收过）`); line('JS 堆', d.堆, mb); for (const [k, p] of Object.entries(d.网页)) line(k, p, n0)
      if (d.图层.拿不到) console.log('  图层：拿不到，' + d.图层.拿不到); else { line('图层', d.图层.有内容, n0); line('图层上限', d.图层.上限字节, mb) }
      if (d.显存.拿不到) console.log('  显存：拿不到，' + d.显存.拿不到); else { line('本页图块', d.显存.本页图块, mb); line('全部贴图', d.显存.全部贴图, mb) }
      if (d.涨得最多.length) { console.log('\n堆里涨得最多的'); for (const r of d.涨得最多) console.log(`  ${pad(sign(r.多多少字节 / 1024, v => v.toFixed(1)) + ' KB', 14)} ${pad(sign(r.多几个, n0) + ' 个', 12)} ${r.名}`) }
      for (const r of d.留下的.filter(r => r.来路)) console.log(`\n每遍都留下 ${r.每遍} 个 ${r.名}，留着它的是\n  ${r.来路}`)
      console.log(`\n存在 ${dir}\n两份 .heapsnapshot 可以拖进 DevTools 的 Memory 面板看`)
    } finally { await L.close() }
  },

  compare(x, y) {
    const [da, db] = [find(x), find(y)], a = load(da), b = load(db), line = Number(o.line) / 100; if (!(line >= 0)) fail('--line 要写百分数，例：--line 5'); if (!a.段 || !b.段) fail('compare 只比 record 出来的记录'); const A = groups(a), B = groups(b), same = [...A.keys()].filter(k => B.has(k)); if (!same.length) fail(`两份记录没有同名的段。A 有 ${[...A.keys()].join('、')}；B 有 ${[...B.keys()].join('、')}`)
    console.log(`A　${path.basename(da)}\nB　${path.basename(db)}`); if (JSON.stringify([a.环境, a.有头]) !== JSON.stringify([b.环境, b.有头])) console.log(`注意：两份的条件不同，A 是 ${JSON.stringify(a.环境)}，B 是 ${JSON.stringify(b.环境)}`); if (!(a.交替 && b.交替)) console.log('注意：两份不是交替录的，机器冷热、别的程序在忙，都会算成差别。要下结论，用 record --vs')
    let fewest = Infinity
    for (const n of same) { console.log(`\n${n}`); for (const k of Object.keys(ITEMS)) { const p = get(A.get(n), k), q = get(B.get(n), k); if (!p.length || !q.length || Math.max(...p, ...q) === 0) continue; const j = judge(p, q, { line, floor: k === '丢帧' ? .5 : .2 }); fewest = Math.min(fewest, ...j.遍数); console.log(`  ${pad(k, 10)} ${pad(`${f(j.前)} → ${f(j.后)}`, 18)} ${pad(j.判, 10)} ${j.区间 ? `差 ${sign(j.差, f)}，95% 区间 ${sign(j.区间[0], f)} 到 ${sign(j.区间[1], f)}，p ${j.p < .0001 ? '< 0.0001' : j.p.toFixed(4)}` : `A ${j.遍数[0]} 遍，B ${j.遍数[1]} 遍，至少各 5 遍`}`) } }
    if (fewest < 10) console.log(`\n最少的一边只有 ${fewest} 遍。不到 10 遍，小的差别看不出来。`)
  },

  async watch(u) {
    const url = site(u), [{ launch }, { dress }] = await Promise.all([import('./src/chrome.mjs'), import('./src/watch.mjs')]), { browser, close } = await launch({ size: [1440, 900] }), stop = await dress(browser, { saved: name => console.log('存在 ' + path.join(RUNS, name)) }), [page] = await browser.pages()
    await page.goto(url).catch(e => console.error('打不开：' + e.message)); console.log('窗口开着，左下角是悬浮窗，Alt+G 收起。关掉窗口就结束。'); if (browser.connected) await new Promise(r => browser.once('disconnected', r)); stop(); await close()
  },

  // 从浏览器级开录的 trace 里没有“页面是哪一个”，DevTools 读到会出错，所以补上这一条另存一份
  open(d) {
    const dir = find(d), file = path.join(dir, 'trace.json.gz'), out = path.join(dir, 'devtools.json.gz'); if (!fs.existsSync(file)) fail(`这份记录里没有录制：${dir}`)
    if (!fs.existsSync(out)) {
      const ev = readTrace(file), m = ev.find(e => e.name.startsWith('go:')), n = {}; for (const e of ev) if (e.name === 'DrawFrame' && e.pid === m.pid) n[e.args.layerTreeId] = (n[e.args.layerTreeId] ?? 0) + 1
      const tree = +Object.entries(n).sort((x, y) => y[1] - x[1])[0]?.[0], frame = ev.find(e => e.name === 'SetLayerTreeId' && e.pid === m.pid && e.args.data.layerTreeId === tree)?.args.data.frame ?? 'x', start = { name: 'TracingStartedInBrowser', cat: 'disabled-by-default-devtools.timeline', ph: 'I', s: 't', pid: m.pid, tid: m.tid, ts: ev[0].ts, args: { data: { frameTreeNodeId: 1, persistentIds: true, frames: [{ frame, url: 'http://localhost/', name: '', processId: m.pid, isInPrimaryMainFrame: true, isOutermostMainFrame: true }] } } }
      fs.writeFileSync(out, zlib.gzipSync(JSON.stringify({ traceEvents: [start, ...ev.filter(e => e.name !== start.name)], metadata: { source: 'perf-base' } })))
    }
    console.log(`在 Chrome 里按 F12，打开 Performance 面板，把这个文件拖进去：\n  ${out}\n也可以拖进 https://ui.perfetto.dev，文件只在本机的浏览器里读。`)
  },

  list(n) { const l = all().slice(-num(n, 15, 'list 的个数')).reverse(); if (!l.length) return console.log('还没有记录'); for (const d of l) { const r = load(path.join(RUNS, d)); console.log(`${pad(d, 52)} ${r.类 === '内存' ? `内存　${r.差.漏 === null ? '不判' : r.差.漏 ? '在漏' : '没看出漏'}` : [...groups(r)].filter(([k]) => k !== '静').slice(0, 3).map(([k, s]) => `${k} ${s.length} 遍，到第一帧 ${f(median(get(s, '到第一帧').length ? get(s, '到第一帧') : [NaN]))} 毫秒`).join('；')}`) } },
}

if (o.help || !cmd || cmd === 'help') console.log(HELP); else if (!Object.hasOwn(commands, cmd)) fail(`没有这个命令：${cmd}\n\n${HELP}`); else await commands[cmd](...rest)
