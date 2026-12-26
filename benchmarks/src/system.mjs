// 处理器和显卡采样：整机的占用、频率、功耗、温度（macmon），和按进程累计的显卡用时（ioreg）。都不要管理员权限
import { spawn, execFile } from 'node:child_process'
import fs from 'node:fs'

const MACMON = process.env.MACMON ?? ['/opt/homebrew/bin/macmon', '/usr/local/bin/macmon'].find(p => fs.existsSync(p))
export const FASTEST = 100 // macmon 0.12.3 把更小的间隔都当 100 毫秒：传 1、10、20、50 实测都是约 100 毫秒一行（M4，2026-12-24）
export const why = process.platform !== 'darwin' ? '这个系统还没接' : !MACMON ? '没找到 macmon（brew install macmon）' : null
const live = new Set(); process.on('exit', () => { for (const p of live) p.kill() }) // 中途抛错也不留下采样进程

// 一行 = 到 t 为止那一个间隔里的平均。整机的数，别的程序也算在里面
const tidy = m => ({ t: Date.parse(m.timestamp), cpu: m.cpu_active_ratio, pMHz: m.pcpu_freq_mhz, eMHz: m.ecpu_freq_mhz, gpu: m.gpu_active_ratio, gpuMHz: m.gpu_freq_mhz, gpuW: m.gpu_power, cpuW: m.cpu_power, tempC: m.temp?.gpu_temp_avg })
export const chip = () => new Promise(done => why ? done(null) : execFile(MACMON, ['pipe', '--soc-info', '-s', '1', '-i', String(FASTEST)], (e, text) => { try { const s = JSON.parse(text.split('\n')[0]).soc; done({ name: s.chip_name, gpuCores: s.gpu_cores, gpuMax: Math.max(...s.gpu_freqs) }) } catch { done(null) } }))

// each：来一行给一行，不攒着；一直开着的悬浮窗用
export function sample({ every = 100, each } = {}) {
  const rows = []; if (why) return { why, ready: Promise.resolve(false), stop: () => rows }
  const p = spawn(MACMON, ['pipe', '-i', String(Math.max(FASTEST, Math.round(every)))], { stdio: ['ignore', 'pipe', 'ignore'] }); live.add(p)
  let rest = '', first; const ready = new Promise(r => { first = r }), out = { why: null, ready, stop: () => { p.kill(); live.delete(p); return rows } }
  p.stdout.setEncoding('utf8').on('data', s => { const l = (rest + s).split('\n'); rest = l.pop(); for (const x of l) if (x.trim()) each ? each(tidy(JSON.parse(x))) : rows.push(tidy(JSON.parse(x))); if (each || rows.length) first(true) })
  p.on('error', e => { out.why = 'macmon 起不来：' + e.message; first(false) }).on('exit', () => { live.delete(p); first(rows.length > 0) })
  return out
}

// 一段时间里的平均：每一行按它和 [a, z] 重合多少来加权。不到一个间隔的段说明不了什么，n 会很小
export function between(rows, a, z) {
  const sum = {}; let w = 0, n = 0
  for (let i = 1; i < rows.length; i++) { const o = Math.min(rows[i].t, z) - Math.max(rows[i - 1].t, a); if (o <= 0) continue; w += o; n++; for (const [k, v] of Object.entries(rows[i])) if (k !== 't' && v != null) sum[k] = (sum[k] ?? 0) + v * o }
  return w ? { n, ...Object.fromEntries(Object.entries(sum).map(([k, v]) => [k, +(v / w).toFixed(4)])) } : null
}

// 每个进程累计用了显卡多少毫秒：{ pid: 毫秒 }。前后各读一次相减，就是这段时间里它占了显卡多久。读一次约 10 毫秒；拿不到返回 null
export const gpuTime = pids => process.platform !== 'darwin' ? Promise.resolve(null) : new Promise(done => execFile('ioreg', ['-r', '-c', 'AGXDeviceUserClient', '-w0', '-l'], { maxBuffer: 1 << 26 }, (e, text) => {
  if (e || !text.includes('accumulatedGPUTime')) return done(null)
  const all = {}; for (const b of text.split('+-o ')) { const pid = b.match(/"IOUserClientCreator" = "pid (\d+),/)?.[1]; if (pid) for (const m of b.matchAll(/"accumulatedGPUTime"=(\d+)/g)) all[pid] = (all[pid] ?? 0) + +m[1] / 1e6 }
  done(pids ? Object.fromEntries(pids.map(p => [p, all[p] ?? 0])) : all)
}))

// 这个浏览器的显卡进程：网页的画面都由它提交，所以量它
export async function gpuPid(browser) { const c = await browser.target().createCDPSession(); try { return (await c.send('SystemInfo.getProcessInfo')).processInfo.find(p => p.type === 'GPU')?.id } finally { await c.detach() } }
