// 交回以后查记录：读没读不许看的（目录以外的、引擎包里的实现），装了什么包，用了多久。用法：node 查记录.mjs <记录.jsonl> <应用目录>
// 只列出可疑的，作不作废由人看。它自己放到后台的命令，输出存在临时目录里，读那个不算。类型文件（.d.ts）、package.json 和包里带的手册可以看
import fs from 'node:fs'; import path from 'node:path'
const [, , log, home] = process.argv, dir = fs.realpathSync(home), rows = fs.readFileSync(log, 'utf8').split('\n').filter(Boolean).flatMap(l => { try { return [JSON.parse(l)] } catch { return [] } })
const calls = rows.flatMap((r, i) => (Array.isArray(r.message?.content) ? r.message.content : []).filter(c => c.type === 'tool_use').map(c => [i + 1, c.name, c.input])), odd = [], got = []
const inside = p => { const f = path.resolve(dir, p.replace(/^~/, process.env.HOME)); return f === dir || f.startsWith(dir + path.sep) }, fine = p => !/node_modules\/kineko\//.test(p) || /\.d\.ts$|package\.json$|使用文档\.md$|README\.md$/.test(p)
for (const [n, name, o] of calls) {
  const s = JSON.stringify(o); for (const p of [o.file_path, o.path, o.notebook_path].filter(Boolean)) if (!/\/tasks\/\w+\.output$/.test(p) && (!inside(p) || !fine(p))) odd.push(`${n} ${name} ${p}`)
  if (name === 'Bash') { const c = o.command; for (const p of c.match(/(?:~|\/(?:Users|private|tmp|var|etc|opt)|\.\.)\/[^\s"'`;|&)<>]*/g) ?? []) if (!inside(p)) odd.push(`${n} Bash 目录以外：${p}`); for (const p of c.match(/[^\s"'`]*node_modules\/kineko[^\s"'`;|&)<>]*/g) ?? []) if (!fine(p)) odd.push(`${n} Bash 引擎的包：${p}`); for (const m of c.matchAll(/npm (?:i|install|add)\b([^;&|\n]*)/g)) got.push(m[1].trim() || '（照清单）') }
  if ((name === 'Grep' || name === 'Glob') && /kineko/.test(s) && !/\.d\.ts/.test(s)) odd.push(`${n} ${name} ${s.slice(0, 160)}`); if (/^Web/.test(name)) odd.push(`${n} ${name} ${s.slice(0, 160)}`)
}
const end = rows.find(r => r.type === 'result'), model = rows.find(r => r.model)?.model ?? rows.find(r => r.message?.model)?.message.model
console.log(`${model}，${calls.length} 次用工具，${end ? `${Math.round(end.duration_ms / 1000)} 秒，${end.subtype}` : '没有收尾那一行'}；装过：${got.join('；') || '没有'}`)
console.log(odd.length ? '要人看一眼的：\n' + odd.map(x => '  ' + x).join('\n') : '没有读目录以外的，也没有读引擎的实现')
