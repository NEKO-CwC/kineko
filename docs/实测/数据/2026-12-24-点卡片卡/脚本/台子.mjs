// 照他的条件起一个浏览器：窗口大小、几倍屏、限不限帧。给出点击和录像两样
import { cleanup, open, sleep } from '<仓库>/docs/实测/浏览器.mjs'
export { cleanup, sleep }
export const HIS = { w: 2560, h: 1271, z: 1.5 }, OLD = { w: 1200, h: 813, z: 2 }
export async function stage(serve, { w, h, z } = HIS, { free = false, flags = [] } = {}) {
  const b = await open({ '*': serve }, [`--window-size=${w},${h + 100}`, `--force-device-scale-factor=${z}`, ...(free ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : []), ...flags])
  const page = async url => { const p = await b.page(url, 1, true); await p.cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 0, mobile: false }); return p }
  const trace = async (cats, act, extra = {}) => { const ev = [], f = d => { if (d.method === 'Tracing.dataCollected') ev.push(...d.params.value) }; b.events.add(f); await b.send('Tracing.start', { traceConfig: { includedCategories: cats, excludedCategories: ['*'], ...extra }, transferMode: 'ReportEvents', bufferUsageReportingInterval: 0 }); await act(); const done = new Promise(r => { const g = d => { if (d.method === 'Tracing.tracingComplete') { b.events.delete(g); r() } }; b.events.add(g) }); await b.send('Tracing.end'); await done; b.events.delete(f); return ev }
  return { b, page, trace }
}
export const tapAt = async (p, x, y) => { await p.cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await sleep(120); await Promise.all([p.cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }), p.cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 })]) }
