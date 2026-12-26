import { lab, sleep, median } from '../src/lab.mjs'
const L = await lab()
try {
  const r = await L.run('试-十二毫秒脚本', { html: `<style>i{position:absolute;width:200px;height:200px;background:#46f;will-change:transform}</style><i></i><script>document.querySelector('i').animate([{transform:'none'},{transform:'translateX(600px)'}],{duration:800,iterations:1e9,direction:'alternate'});addEventListener('mousedown',function burn(){const t=performance.now();while(performance.now()-t<12);document.body.style.background='#'+Math.random().toString(16).slice(2,8)})</script>`,
    each: async (page, step) => { await step('按'); await page.mouse.move(600, 500); await page.mouse.down(); await sleep(250); await page.mouse.up(); await step('静'); await sleep(200) } })
  console.log(JSON.stringify({ 一格: r.一格, 事件: r.事件, 环境: r.环境, 报错: r.页面报错, 目录: r.dir }))
  for (const s of r.of('按')) console.log(JSON.stringify(s))
  console.log(JSON.stringify(r.帧.slice(0, 4)))
} finally { await L.close() }
