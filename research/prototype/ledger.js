// 账本：唯一可以读页面的一层。一批读完，中间不写；每条带版本，对不上就作废重量，不修补
export class Ledger {
  rev = 0; views = new Map(); reads = 0
  constructor(list) {
    this.list = list; const bump = () => { this.rev++ }
    this.ro = new ResizeObserver(bump); this.ro.observe(list); for (const e of list.children) this.ro.observe(e)
    this.mo = new MutationObserver(bump); this.mo.observe(list, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['style', 'class', 'hidden'] })
    addEventListener('resize', bump); document.fonts?.addEventListener('loadingdone', bump)
  }
  get version() { return [this.rev, innerWidth, innerHeight, devicePixelRatio].join() }
  // 点下去那一刻只读被点的那一张，在任何写之前。页面干净时直接从现成的排版里取，不缓存：网页收不到“它被挪了”的全部通知
  rect(e) { this.reads++; const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height } }
  inside(e, box) { this.reads++; const r = e.getBoundingClientRect(), o = box.getBoundingClientRect(); return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height } }
}
