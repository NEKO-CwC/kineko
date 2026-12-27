// 实验 21：换值也换规矩，内核动不动。
// 重跑：node research/experiments/21-scenes.mjs [--reps 3] [--tag 名] [短名 …]，不写短名就全跑。要 Node 22 和 Chrome。
// 每个场景两个文件：21-scenes/<短名>.js 是应用代码，只 import 内核；<短名>.check.mjs 是查条件的，不算应用代码。
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { execFileSync } from 'node:child_process'
import { lab, sleep } from '../../benchmarks/src/lab.mjs'
import { at as source } from '../kernel/源.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, '..'), DIR = path.join(HERE, '21-scenes')
const argv = process.argv.slice(2), opt = (name, or) => { const i = argv.indexOf('--' + name); return i < 0 ? or : argv.splice(i, 2)[1] }
// 两帧隔了 GAP 毫秒以上，就是机器没空给页面画；指针比时间表晚了一帧以上，就是输入没照题目给。这一遍都不算，重来，最多 TRIES 次
const REPS = +opt('reps', 3), TRIES = +opt('tries', 6), GAP = 50, MERGE = argv.includes('--merge') && argv.splice(argv.indexOf('--merge'), 1), TAG = opt('tag', ''), OUT = opt('out', path.join(ROOT, 'datasets'))
const ORDER = ['beat-disc', 'volume-bars', 'settings', 'hue', 'header', 'card-page', 'anchor-swap', 'trail', 'labels', 'album', 'bubbles', 'sheet', 'chart']
const all = fs.readdirSync(DIR).filter(f => f.endsWith('.check.mjs')).map(f => f.slice(0, -10)).sort((a, b) => (ORDER.indexOf(a) + 1 || 99) - (ORDER.indexOf(b) + 1 || 99) || a.localeCompare(b))
const names = argv.length ? argv : all

// ---- 内核的指纹：六个文件，照这个次序接起来算 ----
const KERNEL = ['motion.js', 'model.js', 'compile.js', 'run.js', 'idle.js', 'coordinate.js']
const sha = x => createHash('sha256').update(x).digest('hex'), kernel = () => sha(Buffer.concat(KERNEL.map(f => fs.readFileSync(source(f)))))

// ---- 数行：空行和整行注释不算；一行超过 120 个字的，按 120 个字一行折算。“// ---- 页面”以后算搭页面，“// ---- 动效”以后算动效；行尾标了 //! 的是推给应用的活 ----
const KINDS = { 先后: 'order', 冲突: 'conflict', 打断: 'interrupt', 其他: 'other' }
function lines(file) {
  const n = { page: 0, motion: 0, order: 0, conflict: 0, interrupt: 0, other: 0 }; let part = 'page'
  const src = fs.readFileSync(file, 'utf8')
  for (const l of src.split('\n')) {
    if (/^\s*\/\/ ---- 动效/.test(l)) part = 'motion'
    if (/^\s*\/\/ ---- 页面/.test(l)) part = 'page'
    if (!l.trim() || /^\s*(\/\/|<!--)/.test(l)) continue
    const k = Math.ceil(l.trim().length / 120); n[part] += k
    const m = l.match(/\/\/! ?(先后|冲突|打断|其他)/); if (m) n[KINDS[m[1]]] += k
  }
  return { ...n, begins: (src.match(/\bbegin\(/g) ?? []).length, rules: (src.match(/\.rule\(/g) ?? []).length }
}

// ---- 一个小服务器：只给内核、场景和探针 ----
const shell = name => `<!doctype html><meta charset="utf-8"><title>${name}</title><link rel="icon" href="data:,"><script src="/experiments/21-scenes/probe.js"></script><body><script type="module">
import * as S from '/experiments/21-scenes/${name}.js'
window.S = S; window.s = await S.default(document.body); window.ready = true</script>`
const file = p => p.startsWith('/kernel/') ? source(path.basename(p)) : path.join(ROOT, p)
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname), page = p.match(/^\/page\/([\w-]+)$/)
  if (page) return res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(shell(page[1]))
  if (!/^\/(kernel|experiments\/21-scenes)\/[\w.-]+\.js$/.test(p) || !fs.existsSync(file(p))) return res.writeHead(404).end()
  res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' }).end(fs.readFileSync(file(p)))
})
await new Promise(r => server.listen(0, '127.0.0.1', r))
const base = `http://127.0.0.1:${server.address().port}`

const LIMIT = { translate: 0.5, scale: 0.002, rotate: 0.2, opacity: 0.012, filter: 0.012 } // 页面和内核对得上：各属性的容差
const NAME = { translate: '位置', scale: '缩放', rotate: '转角', opacity: '不透明度', filter: '亮度' }

async function once(browser, name, mod) {
  const page = await browser.newPage(), errors = [], checks = []; let lateness = async () => 0
  page.on('pageerror', e => errors.push(String(e.stack ?? e).slice(0, 400))); page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)) })
  await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 })
  try {
    await page.goto(`${base}/page/${name}`, { waitUntil: 'load' }); await page.waitForFunction('window.ready', { timeout: 5000 })
    const T = {
      page, sleep, errors,
      run: (fn, ...a) => page.evaluate(fn, ...a),
      watch: (ms, pick) => page.evaluate((ms, src) => probe.watch(ms, src ? (0, eval)('(' + src + ')') : undefined), ms, pick?.toString()),
      jump: fn => page.evaluate(src => probe.jump((0, eval)('(' + src + ')')), fn.toString()),
      // 照时间表放：zero 是页面的钟上的第 0 毫秒。at(毫秒) 等到那一刻；read(毫秒, 函数) 在那一刻画完的那一帧里读
      clock: async (lead = 250) => {
        const a = performance.now(), here = await page.evaluate(() => performance.now()), off = (a + performance.now()) / 2 - here, zero = here + lead
        let sent = null; const plan = []; await page.evaluate(() => { window.got = []; addEventListener('pointermove', e => got.push([e.timeStamp, e.clientX, e.clientY]), true) })
        lateness = async () => { const got = await page.evaluate(() => window.got); return Math.max(0, ...plan.map(([ms, x, y]) => (got.find(g => g[0] > zero + ms - 40 && Math.abs(g[1] - x) < 1 && Math.abs(g[2] - y) < 1)?.[0] ?? Infinity) - zero - ms)) }
        const at = async ms => { const w = zero + ms + off - performance.now(); if (w > 0) await sleep(w) }
        const read = (ms, fn) => page.evaluate((t, src) => new Promise(r => setTimeout(async () => { const now = await probe.after(); r((0, eval)('(' + src + ')')(s, now)) }, Math.max(0, t - performance.now()))), zero + ms, fn.toString())
        // 从 t1 到 t2 沿直线匀速挪过去，约 16 毫秒一次，不等页面回话；最后一次正好在 t2。最后还要核它晚了多少
        const slide = async (t1, t2, [x1, y1], [x2, y2]) => { for (let t = t1; ; t += 16) { const k = Math.min(1, (t - t1) / (t2 - t1)); await at(Math.min(t, t2)); sent = page.mouse.move(x1 + (x2 - x1) * k, y1 + (y2 - y1) * k); if (k === 1) break } await sent; plan.push([t2, x2, y2]) }
        return { zero, at, read, slide }
      },
      asleep: (...a) => page.evaluate((...a) => probe.asleep(...a), ...a),
      ok: (check, pass, detail = '') => checks.push({ check, pass: !!pass, detail: typeof detail === 'string' ? detail : JSON.stringify(detail) }),
      // 最差的那个不超过 limit 就算过
      within: (check, worst, limit, unit = '') => checks.push({ check, pass: worst <= limit, worst: +(+worst).toFixed(5), limit, unit }),
      // 这一下画面跳没跳
      still: (check, off, limit = LIMIT) => checks.push({ check, pass: Object.entries(off).every(([k, x]) => x.d <= limit[k]), detail: Object.entries(off).filter(([, x]) => x.d > 0).map(([k, x]) => `${NAME[k]} ${+x.d.toFixed(4)}`).join('，') || '一点没动' }),
    }
    await mod.default(T)
    const off = await page.evaluate(() => probe.off)
    for (const k in off) checks.push({ check: `页面上的${NAME[k]}和内核里同一刻的数对得上`, pass: off[k].d <= LIMIT[k], worst: +off[k].d.toFixed(5), limit: LIMIT[k], detail: off[k].d <= LIMIT[k] ? '' : JSON.stringify(off[k]) })
    const rest = await T.asleep(), count = await page.evaluate(() => probe.count()), paths = await page.evaluate(() => ({ report: s.R.report(), moved: s.E.log.filter(x => x.group).map(x => `${x.group}：${x.from ?? '新'}→${x.to}${x.why ? '（' + x.why + '）' : ''}`), stalls: s.R.stalls.length }))
    checks.push({ check: '页面没有报错', pass: !errors.length, detail: errors.join(' | ') })
    return { checks, rest, count, paths, ...await page.evaluate(() => ({ gap: probe.gap, ahead: probe.ahead })), late: await lateness() }
  } catch (e) { checks.push({ check: '跑完没有中断', pass: false, detail: String(e.stack ?? e).slice(0, 500) + (errors.length ? ' | 页面：' + errors.join(' | ') : '') }); return { checks, errors } } finally { await page.close() }
}

const before = kernel(), rows = [], detail = []
const got = {}, mods = {}; for (const name of names) mods[name] = await import(pathToFileURL(path.join(DIR, name + '.check.mjs')))
const L = await lab({ dpr: 1 }), chrome = (await L.browser.version()).replace(/^\D+/, '') // 经实验台排队，独占着跑
try {
  for (const name of names) for (got[name] = []; got[name].length < REPS;) {
    let r; for (let i = 0; i < TRIES; i++) { r = await once(L.browser, name, mods[name]); r.discarded = i; if (!(r.gap > GAP || r.late > 17)) break } // 只看帧隔了多久、输入晚没晚过一帧，不看过没过
    got[name].push(r)
  }
} finally { await L.close() }
server.close()
{
  for (const name of names) {
    const mod = mods[name], runs = got[name]
    const n = lines(path.join(DIR, name + '.js')), c = runs.at(-1).count, checks = [...new Set(runs.flatMap(r => r.checks.map(x => x.check)))].map(check => {
      const got = runs.map(r => r.checks.find(x => x.check === check)), pass = got.filter(x => x?.pass).length, bad = got.find(x => x && !x.pass) ?? got.find(Boolean)
      const w = got.filter(x => x?.worst !== undefined).map(x => x.worst)
      return { scene: name, by: mod.by, ...(mod.given?.[check] ? { condition_en: mod.given[check] } : {}), check, passed_reps: pass, reps: REPS, ...(w.length ? { worst: Math.max(...w), limit: bad.limit, unit: bad.unit ?? '' } : {}), detail: bad.detail ?? '' }
    })
    detail.push(...checks); const bad = checks.filter(x => x.passed_reps < REPS), arbitrary = c?.fns.filter(f => !f.affine) ?? []
    // 外部的题：它给的条件过了几条。全过算全做到，过一部分算部分做到；内核根本表达不了的在检查脚本里写明 none
    const given = checks.filter(x => x.condition_en), met = given.filter(x => x.passed_reps === REPS).length
    rows.push({
      scene: name, title: mod.title, title_en: mod.title_en, by: mod.by, verdict: mod.verdict === 'none' ? 'none' : given.length ? (met === given.length ? 'all' : 'part') : (bad.length ? 'part' : 'all'), given_conditions: given.length, given_conditions_met: met, reps: REPS, checks_total: checks.length, checks_passed: checks.length - bad.length, failed_checks: bad.map(x => x.check).join('；'),
      values: c?.values, elements: c?.elements, rules_written: n.rules, rules_registered: c?.rules, action_kinds: n.begins, actions_started: c?.actions,
      rule_functions: c?.fns.length, arbitrary_rule_functions: arbitrary.length, arbitrary_source_functions: mod.sourceFunctions ?? 0, custom_writes: c?.writes.length, custom_write_names: c?.writes.join(' '),
      app_lines: n.page + n.motion, page_lines: n.page, motion_lines: n.motion, pushed_lines: n.order + n.conflict + n.interrupt + n.other, pushed_order_lines: n.order, pushed_conflict_lines: n.conflict, pushed_interrupt_lines: n.interrupt, pushed_other_lines: n.other,
      discarded_reps: runs.reduce((n, r) => n + r.discarded, 0), input_late_ms: +Math.max(...runs.map(r => r.late ?? NaN)).toFixed(1), timeline_ahead_ms: +Math.max(...runs.map(r => r.ahead ?? NaN)).toFixed(1), longest_frame_gap_ms: +Math.max(...runs.map(r => r.gap ?? NaN)).toFixed(1), sleeps_at_rest: runs.every(r => r.rest?.asleep), sleep_after_ms: Math.max(...runs.map(r => r.rest?.took ?? NaN)), awkward: mod.awkward ?? '',
    })
    console.log(`\n${bad.length ? '没全过' : '过'}　${name}　${mod.title}　${checks.length - bad.length}/${checks.length}　动效 ${n.motion} 行，推给应用 ${n.order + n.conflict + n.interrupt + n.other} 行，帧隔最长 ${rows.at(-1).longest_frame_gap_ms} 毫秒，输入最多晚 ${rows.at(-1).input_late_ms} 毫秒，时间轴最多靠前 ${rows.at(-1).timeline_ahead_ms} 毫秒，因为没空画重来 ${rows.at(-1).discarded_reps} 遍`)
    for (const x of checks) console.log(`  ${x.passed_reps === REPS ? '✓' : '✗'} ${x.check}${x.worst !== undefined ? `：最差 ${x.worst}${x.unit}，限 ${x.limit}` : ''}${x.passed_reps < REPS ? `　${x.passed_reps}/${REPS} 遍过` : ''}${x.detail ? '　' + x.detail : ''}`)
    if (c) { console.log(`  值 ${c.values}，规则写了 ${n.rules} 处、登记 ${c.rules} 条，动作 ${n.begins} 种、发生 ${c.actions} 次，自定义写法 ${c.writes.join('、') || '无'}；停稳后循环${runs.every(r => r.rest.asleep) ? '睡了' : '没睡'}`); for (const f of arbitrary) console.log(`  任意函数（${f.op}，用了 ${f.used} 次）：${f.src}`) }
    if (process.env.VERBOSE) console.log(JSON.stringify(runs.at(-1).paths, null, 1))
  }
  const same = before === kernel(), stamp = { kernel_sha256: before, kernel_unchanged: same, date: new Date().toLocaleDateString('sv', { timeZone: 'America/Los_Angeles' }), machine: `${os.cpus()[0].model}, ${/AC Power/.test(execFileSync('pmset', ['-g', 'batt'])) ? 'plugged in' : 'on battery'}`, chrome, headless: true, window_px: '1280x800' }
  console.log(`\n内核 sha256 ${before}，跑前跑后${same ? '一样' : '不一样！'}`)
  // --merge：只重跑点名的几个，换掉数据里那几行；内核的指纹得和原来的一样
  if (!argv.length || TAG || MERGE) {
    const file = TAG ? `21-scenes.${TAG}` : '21-scenes'
    const save = (name, list) => {
      const to = path.join(OUT, name); if (MERGE) { const old = JSON.parse(fs.readFileSync(to, 'utf8')); if (old.some(r => r.kernel_sha256 && r.kernel_sha256 !== before)) throw new Error('内核换过了，不能只补几个'); list = [...old.filter(r => !names.includes(r.scene)), ...list].sort((a, b) => ORDER.indexOf(a.scene) - ORDER.indexOf(b.scene)) }
      fs.writeFileSync(to, JSON.stringify(list, null, 1) + '\n')
    }
    save(file + '.json', rows.map(r => ({ ...r, ...stamp }))); save(file + '.checks.json', detail)
    console.log(`写进 ${file}.json 和 ${file}.checks.json`)
  }
}
process.exit(0)
