// 写在谁里面就归谁
import { eq, ok, sleep } from './lab.mjs'
export const APP = 'owner', T = new Map()
const test = (n, f, ms = 24000) => T.set(n, [f, ms])
// 截图里一块地方各样颜色各有多少点
const paint = async (v, [x, y, w, h]) => v.run(async (data, x, y, w, h) => {
  const b = await createImageBitmap(await (await fetch('data:image/png;base64,' + data)).blob()), g = new OffscreenCanvas(w, h).getContext('2d'); g.drawImage(b, -x, -y); const p = g.getImageData(0, 0, w, h).data, n = { green: 0, blue: 0, orange: 0, red: 0, white: 0 }
  for (let i = 0; i < p.length; i += 4) { const [r, e, u] = [p[i], p[i + 1], p[i + 2]]; if (r < 60 && e > 180 && u < 110) n.green++; else if (r < 60 && e < 110 && u > 200) n.blue++; else if (r > 220 && e > 110 && e < 180 && u < 60) n.orange++; else if (r > 170 && e < 70 && u < 70) n.red++; else if (r > 245 && e > 245 && u > 245) n.white++ } return n
}, await v.p.screenshot({ encoding: 'base64' }), x, y, w, h)
const card = v => v.run(() => { const r = lab.door.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map(Math.round) })
// 第八张有一大截在屏幕下面。点开、返回，刚往回收就往下滚：那一截露出来，窗的下边还没到
const half = async open => {
  const v = await open('/', { size: [900, 620] }); await v.rest(); await v.run(() => { lab.door = document.querySelector('.tile:nth-child(8)') }); const [x, y] = await card(v)
  await v.p.mouse.click(x + 40, y + 30); await v.rest(); await sleep(300); await v.p.mouse.move(450, 300)
  await v.run(() => { lab.held = false; lab.stage.slow(8); history.back(); setTimeout(() => { lab.hold(); lab.held = true }, 480) }); await v.p.waitForFunction('lab.held')
  // 第八张的下边在 740。滚动 160 个 CSS 像素后，在一倍像素密度下也能完整取到它的底边。
  await v.p.mouse.wheel({ deltaY: 160 })
  await v.p.waitForFunction(() => lab.door.getBoundingClientRect().bottom < 600, { timeout: 1500 })
  await sleep(120)
  ok(await v.run(() => !!document.querySelector('[data-k-win=out]')), '窗已收完，没测到返回途中')
  return v
}
const strip = ([x, y, w, h]) => [x - 8, y + h - 44, w + 16, 52]
test('返回时滚动，底下不露出卡片的空壳；落地以后底、边、阴影都在', async open => {
  const v = await half(open), at = await card(v); ok(at[1] + at[3] < 600 && at[1] > 0, '没滚出来，白测', at)
  const beside = await paint(v, strip([at[0] - 280, ...at.slice(1)])); ok(beside.green > 5000 && beside.blue > 1000, '旁边那张没画，白测', beside)
  const gone = await paint(v, strip(at)); ok(gone.green + gone.blue + gone.orange < 40, '露出一个空壳', gone)
  await v.run(() => { lab.tones = new Set(); const go = () => { lab.tones.add(getComputedStyle(lab.door).backgroundColor); if (!lab.enough) requestAnimationFrame(go) }; go(); lab.stage.slow(1) })
  await v.rest(); await v.run(() => { lab.enough = true }); const back = await paint(v, strip(await card(v))); ok(back.green > 5000 && back.blue > 1000 && back.orange > 300, '落地以后底没还回来', back)
  eq(await v.run(() => [lab.door.hasAttribute('data-k-bare'), [...lab.tones].filter(c => c !== 'rgba(0, 0, 0, 0)' && c !== 'rgb(0, 207, 69)')]), [false, []], '底是慢慢变回来的'); eq((await v.left()).copies, 0, '留有替身')
})
test('空壳藏着的时候换深浅色：飞着的那块还画得出底，落地是新的颜色', async open => {
  const v = await half(open), at = await card(v); await v.run(() => { document.documentElement.classList.add('dark') }); await sleep(250)
  const plate = await v.run(() => [...document.querySelectorAll('[data-k-back] [data-k-bit]')].map(n => getComputedStyle(n).backgroundColor).filter(c => c !== 'rgba(0, 0, 0, 0)')); ok(plate.length && plate.every(c => c === 'rgb(200, 30, 30)'), '飞着的那块没换颜色', plate)
  const gone = await paint(v, strip(at)); ok(gone.green + gone.red + gone.blue < 40, '露出一个空壳', gone); await v.run(() => { lab.stage.slow(1) }); await v.rest(); const back = await paint(v, strip(await card(v))); ok(back.red > 5000, '落地以后颜色不对', back)
})
const top = v => v.run(() => { const r = document.querySelector('.seat').getBoundingClientRect(), n = document.elementsFromPoint(r.x + 75, r.y + 50).find(n => /lid|dot/.test(n.className)); return n.className })
test('坐着的圆点，谁盖着谁听那一页的 CSS', async open => {
  for (const [k, want] of [['over', 'lid'], ['up', 'dot'], ['apart', 'dot']]) { const v = await open('/seat?' + k, { quiet: true }); await v.rest(); eq(await top(v), want, k) }
})
test('坐着的圆点给盖住了：开发时说是谁盖的，盖住一部分的也说；没盖住的不说', async open => {
  const warnings = {
    over: ['"dot"', 'seat', '<div class="lid">', '盖住了。'],
    half: ['"dot"', '盖住了一部分']
  }
  const failures = []
  const clear = ['up', 'glass', 'ghost', 'mix', 'apart', 'mid', 'smoke', 'dense', 'faint', 'faintParent', 'hiddenParent']
  for (const k of [...Object.keys(warnings), ...clear]) {
    const v = await open('/seat?' + k, { quiet: true })
    await v.rest()
    await v.p.waitForFunction(() => lab.stage.at.told, { timeout: 4500 })
    const l = v.said.filter(x => x.startsWith('kineko：')), words = warnings[k]
    if (words ? l.length !== 1 || words.some(w => !l[0].includes(w)) : l.length) failures.push([k, l])
  }
  eq(failures, [], '遮挡提示不符合画面')
}, 44000)
