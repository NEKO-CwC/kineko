// 录一段 trace，直接写成压缩文件，中途不解析：64 位编号经 JSON.parse 会丢精度
import fs from 'node:fs'

export const BASE = ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'disabled-by-default-devtools.timeline.frame', 'toplevel', 'blink.user_timing', 'cc', 'viz', 'gpu']
export const GPU = ['gpu.service', 'disabled-by-default-gpu.service', 'disabled-by-default-gpu.device', 'disabled-by-default-gpu.graphite.dawn']

export async function record(browser, file, run, { categories = [...BASE, ...GPU] } = {}) {
  const cdp = await browser.target().createCDPSession()
  await cdp.send('Tracing.start', { transferMode: 'ReturnAsStream', streamFormat: 'json', streamCompression: 'gzip', traceConfig: { recordMode: 'recordAsMuchAsPossible', includedCategories: categories } })
  let result, lost
  try { result = await run() } finally {
    const done = new Promise(r => cdp.once('Tracing.tracingComplete', r))
    await cdp.send('Tracing.end')
    const { stream, dataLossOccurred } = await done
    lost = dataLossOccurred
    const out = fs.openSync(file, 'w')
    for (;;) {
      const { data, base64Encoded, eof } = await cdp.send('IO.read', { handle: stream, size: 1 << 20 })
      fs.writeSync(out, Buffer.from(data, base64Encoded ? 'base64' : 'utf8'))
      if (eof) break
    }
    fs.closeSync(out)
    await cdp.send('IO.close', { handle: stream })
    await cdp.detach()
  }
  return { result, lost, file }
}
