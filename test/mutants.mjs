// 考检查的：把引擎故意改坏一处，看该照出来的那条检查红不红。检查改过、添过，就跑一遍
// 用法：HEADED=1 node test/mutants.mjs <node_modules> [只考名字里有这几个字的]。JOBS 是同时考几份，默认 2，每份一个浏览器；PART=1/2 只考一半
// 改坏的是一份临时拷贝，仓库里的 src/ 不动。改了 src/ 以后，要换掉的那一句可能对不上，会报“找不到要改坏的那一句”，照新的写法改这里
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url'
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), [, , NM, only] = process.argv

// 名字：[哪个文件, 原来的, 改成的, 哪一份检查, 检查名字里的几个字]
const BAD = {
  '推开的不滑，当场换位置': ['stage/flow.js', 'this.#go(still || s.still?.matches ? [] : went,', 'this.#go([],', 'flow', '上面来了一条：'],
  '滑的起点偏 6 像素': ['stage/flow.js', 'from = b - clip(d);', 'from = b - clip(d) + 6;', 'flow', '上面来了一条：'],
  '一块里面插了一段，里外都滑，滑了两遍': ['stage/flow.js', 'comp.set(n, d); went.push([n, x, y])', 'comp.set(n, up); went.push([n, x, y])', 'flow', '上面来了一条：'],
  '浏览器补过的滚动，没有减掉': ['stage/flow.js', 'this.own = S; return S - last', 'this.own = S; return 0', 'flow', '滚下去以后'],
  '新来的不淡进来': ['stage/flow.js', 'const news = this.#fresh(now, S, H);', 'const news = [];', 'flow', '上面来了一条：'],
  '量位子时，外面正在滑的不减': ['stage/flow.js', 'return o }\n  busy(', 'return { x: 0, y: 0 } }\n  busy(', 'flow', '朝一个自己也正在滑'],
  '钉在窗口角上的，跟着外面滑走': ['stage/flow.js', '|| this.#pins(n)) continue // 自己滑不了的', ') continue // 自己滑不了的', 'flow', '圆盘钉在窗口角上'],
  '朝钉在窗口上的位子飞，跟着页滚走': ['stage/dom.js', "!getComputedStyle(n).position.startsWith('fixed')", 'true', 'flow', '朝钉在窗口上'],
  '别人一帧一帧地改，也掺和': ['stage/flow.js', 'const STREAK = 4', 'const STREAK = 1e9', 'flow', '别人一帧一帧'],
  '使用者自己的 CSS 过渡，也另外滑': ['stage/flow.js', '(went.length && this.#driven(was, now))', 'false', 'flow', '自己用 CSS 过渡'],
  '整页内容不分先后，一起出来': ['stage/flow.js', "if (P !== this.P || !this.map", 'if (true || !this.map', 'flow', '整页跟着窗进来'],
  '虚线边框，路上画成实线': ['stage/door.js', 'kind = SIDES.map(k => css.getPropertyValue(`border-${k}-style`))', "kind = SIDES.map(() => 'solid')", 'door', '虚线边框'],
  '整页里没有位子的，等 800 毫秒才淡': ['stage/door.js', '(!guess || E.now()', '(E.now()', 'door', '虚线边框'],
  '底色写在里面那一层，不认': ['stage/door.js', "if (painted(getComputedStyle(door))) return door; const d", 'return door; const d', 'door', '底色、边框、裁切'],
  '从右往左排的，照左边对齐': ['stage/door.js', "rtl = ca.direction === 'rtl'", 'rtl = false', 'door', '从右往左排'],
  '点开以前就说已经开着': ['stage/door.js', 'some(F => F.door === door && !F.wait) }\n  #say', 'some(F => F.door === door) || true }\n  #say', 'door', '大图点开才下载'],
  '按着点开，先弹回原来的大小': ['stage/door.js', 'k = F.squeeze, R', 'k = 1, R', 'door', '按住一会儿'],
  '按着不缩': ['stage/door.js', "1 - Math.min(m,", '1 - 0 * Math.min(m,', 'door', '按着：缩一点点'],
  '去过同一种的，不朝上次的地方走': ['stage/stage.js', "return m?.get(id) ?? (m?.has(id) ? null : m?.main) ?? null }", 'return null }', 'door', '晚到的整页'],
  '新页出错，不退回去': ['stage/stage.js', 'broke(P) { const { way } = P;', 'broke(P) { return; const { way } = P;', 'rest', '新页出错：'],
  '外面换深浅色，借出去的不跟着换': ['stage/stage.js', '#dye() { for', '#dye() { return; for', 'rest', '借出去以后'],
  '放慢时，使用者自己的动画不跟着慢': ['stage/stage.js', "#pace(a) { if (", '#pace(a) { if (true || ', 'rest', '放慢 5 倍'],
  '写过字的页照样拆': ['stage/stage.js', 'if (P) P.typed = true', 'if (P) P.typed = false', 'rest', '写过字的页'],
  '同时关一块开一块，没有先记下位置': ['stage/stage.js', 'all = this.stood ??= (', 'all = (', 'rest', '先开的那块'],
  '重活排在动起来以前': ['stage/stage.js', 'after(f) { this.#after(() => {', 'after(f) { queueMicrotask(() => {', 'rest', '点击里的重活'],
  '侧栏里的网址不跟着换': ['react.js', "navigation.addEventListener('currententrychange', later)", '0', 'rest', 'useUrl'],
  '开发时什么都不报': ['stage/tell.js', 'export function tell(key, text, node) { if (', 'export function tell(key, text, node) { if (true || ', 'tell', '两个同名的'],
}

const [k, of] = (process.env.PART ?? '1/1').split('/').map(Number), list = Object.entries(BAD).filter(([n], i) => (!only || n.includes(only)) && i % of === k - 1), t0 = Date.now(); let missed = 0
await Promise.all(Array.from({ length: Math.min(+process.env.JOBS || 2, list.length) }, async () => {
  for (let it; it = list.shift();) {
    const [name, [file, a, b, suite, test]] = it, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kineko-bad-')), at = path.join(dir, 'src', file)
    try {
      fs.cpSync(path.join(root, 'src'), path.join(dir, 'src'), { recursive: true }); const s = fs.readFileSync(at, 'utf8'); if (s.split(a).length !== 2) { missed++; console.log(`✗ ${name}：找不到要改坏的那一句`); continue } fs.writeFileSync(at, s.replace(a, () => b))
      const { code, text } = await new Promise(done => { let text = ''; const p = spawn(process.execPath, [path.join(root, 'test/run.mjs'), NM, suite, test], { env: { ...process.env, JOBS: '1', SRC: path.join(dir, 'src') } }); for (const s of [p.stdout, p.stderr]) s.on('data', d => { text += d }); p.on('close', code => done({ code, text })) })
      const red = text.split('\n').find(l => l.startsWith('✗')); if (code && red) console.log(`✓ ${name}：照出来了（${red.slice(2, 90)}…）`); else { missed++; console.log(`✗ ${name}：没照出来\n${text.slice(0, 600)}`) }
    } finally { fs.rmSync(dir, { recursive: true, force: true }) }
  }
}))
console.log(`漏掉 ${missed}，用 ${Math.round((Date.now() - t0) / 1000)} 秒`); process.exit(missed ? 1 : 0)
