// 照 数行.md 数一份答卷。用法：node 数行.mjs <应用目录> <归类.json>。归类是人读代码写的：文件 → 类 → 行号，或者 [从, 到]
// 空行、整行注释、只有括号的行不算；一行归了两类，算在前面那一类
import fs from 'node:fs'; import path from 'node:path'
const [, , dir, sheet] = process.argv, plan = JSON.parse(fs.readFileSync(sheet)), KINDS = ['动画', '等待', '状态', '路由'], sum = Object.fromEntries(KINDS.map(k => [k, 0])); let all = 0
const bare = l => !l.trim() || /^\s*(\/\/|\/\*|\*|\{\/\*)/.test(l) || /^[\s()[\]{};,<>/]*$/.test(l)
for (const f of fs.readdirSync(path.join(dir, 'src'), { recursive: true }).filter(f => /\.(tsx?|css)$/.test(f)).sort()) {
  if (/^(api\.ts|main\.tsx|lib\/)/.test(f)) continue; const l = fs.readFileSync(path.join(dir, 'src', f), 'utf8').split('\n'), used = new Set(), out = []; if (f !== 'index.css') all += l.filter(x => !bare(x)).length
  for (const k of KINDS) { let n = 0; for (const x of plan.files[f]?.[k] ?? []) { const [a, b] = Array.isArray(x) ? x : [x, x]; for (let i = a; i <= b; i++) if (!used.has(i)) { if (l[i - 1] === undefined) throw new Error(`${f} 没有第 ${i} 行`); used.add(i); if (!bare(l[i - 1])) n++ } } sum[k] += n; if (n) out.push(`${k} ${n}`) }
  if (process.env.SHOW) for (const i of [...used].sort((a, b) => a - b)) console.log(`${f}:${i} ${l[i - 1].trim().slice(0, 120)}`); console.log(f, out.join('，') || '没有')
}
console.log('合计', JSON.stringify(sum), `，他写的一共 ${all} 行`)
