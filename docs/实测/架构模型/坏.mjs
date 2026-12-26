// 故意弄坏一条规矩，随机乱点就该抓得住。抓不住，说明尺子不灵。node 坏.mjs，要十来秒
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFile } from 'node:child_process';
const 临 = fs.mkdtempSync(path.join(os.tmpdir(), 'kineko-')), 原 = fs.readFileSync(path.join(import.meta.dirname, '台.mjs'), 'utf8'), 撞 = fs.readFileSync(path.join(import.meta.dirname, '撞.mjs'), 'utf8'), 坏法 = [
  ['场号改回按网址推', "state = { 场: this.开(备?.场 ?? this.生()), 从: d.门", "state = { 场: this.开('s-' + 路(d.to)), 从: d.门"],
  ['收到一半又点它，当没收过、从卡片重新长', "起 = 旧?.p ?? 0;", "起 = 0;"],
  ['中间被顶掉一步，前后两段还算同一场', "this.断(旧号);", ""],
  ['脸不交接，两扇窗共用', "if (旧) this.场.delete(旧.号);", ""],
  ['谁压着谁，倒过来排', "sort(先后).forEach(排); };", "sort((a, b) => 先后(b, a)).forEach(排); };"],
  ['谁压着谁，只按出生先后排', "return 出; } }", "return 出.sort((a, b) => 先后(a.号, b.号)); } }"],
  ['新的一步不接在点中的那一场后面', "if (末 < b.i) b.go(末 - b.i);", ""],
  ['目标不看历史，只管当前这一场', "s.要 = this.开着(s) ? 1 : 0;", "s.要 = s.号 === b.现.state.场 ? 1 : 0;"],
  ['只换问号也算新的一场', "同 = 路(href) === 路(b.现.href)", "同 = false"],
  ['退回去的页从头演一遍', "this.建(号, 底 ? 1 : 0)", "this.建(号, 0)"],
  ['点击只归当前这一页', "if (!this.开着(s) || !d.在", "if (s !== this.当前() || !d.在"],
  ['正在收的也接点击', "if (!this.开着(s) || !d.在", "if (!d.在"],
  ['备着的整页不干净，是上次用过的', "to: d.to, 字: '', 滚: 0 }", "to: d.to, 字: '上次写的', 滚: 9 }"],
  ['卡片改了去处，备着的没换', "d.备?.to === d.to ? d.备 : null", "d.备"],
  ['没给空位，圆盘停在上一页的地方', "?? '缩没'; }", "?? this.盘; }"],
  ['还没准备好，圆盘先缩没', "if (!c.好) return; this.盘", "if (!c.好) return void (this.盘 = '缩没'); this.盘"],
];
// 每一种坏法各自一个目录，一起跑
const 行 = await Promise.all(坏法.map(([名, a, b], k) => new Promise(done => { if (原.split(a).length !== 2) return done(`  没换上  ${名}`); const d = path.join(临, String(k)); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(`${d}/台.mjs`, 原.replace(a, () => b)); fs.writeFileSync(`${d}/撞.mjs`, 撞);
  execFile('node', [`${d}/撞.mjs`, '60000', '3'], { maxBuffer: 1e8 }, (e, o, err) => { const l = o.slice(o.indexOf('按步认')), 抓 = o && /次  /.test(l); done(`  ${抓 ? '抓住' : o ? '漏了' : '崩了'}  ${名}：${!o ? err.split('\n').find(x => /Error/.test(x)) : (l.match(/次  (.*)/g) ?? []).slice(0, 2).map(x => x.replace('次  ', '')).join('；')}`); }); })));
console.log(行.join('\n')); fs.rmSync(临, { recursive: true, force: true }); process.exitCode = 行.some(l => !l.startsWith('  抓住')) ? 1 : 0;
