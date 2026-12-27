// 全部换页动画和“内容晚到时的让位”都走这里：一个时钟、一组临界阻尼弹簧。
// 每个会动的东西 = 占位的 slot（只量它，从不变形）+ 实际画出来的 el（往 slot 的位置追）。
// 目标随时可以变，值和速度都保留，所以中途改主意、内容晚到，都从当时的位置接着走。
import { createContext, useContext, useLayoutEffect, useRef, type ReactNode } from 'react'
import { cn } from './lib/utils'

export type Kind = 'move' | 'box' | 'text' | 'surface' | 'grow'
type Radius = [number, number, number, number] // 左上、右上、右下、左下

export const LayerContext = createContext({ key: '', active: true })
export const slow = { k: 1 }

// 状态向量的下标
const X = 0, Y = 1, W = 2, H = 3, R = 4, OP = 8, GHOST = 9, N = 10
const OMEGA = 19

type Node = {
  layer: string
  active: boolean
  kind: Kind
  id?: string
  page: boolean // 整页的底面
  cross: boolean // 两头换行不一样的字：旧的跟着飞并淡出
  rtl: boolean
  radius: Radius
  slot: HTMLElement
  el: HTMLElement
  ghost: HTMLElement | null
  s: number[]
  v: number[]
  init: boolean
  handed: boolean // 已经交给另一页的同一样东西
  hero: boolean
  clone?: { el: HTMLElement; font: number; o: number; vo: number }
}

const nodes = new Set<Node>()
let raf = 0, last = 0, queued = false, booted = false
let forward = true
let leaving = new Set<string>()
let onGone: (layer: string) => void = () => {}
export const setOnGone = (f: (layer: string) => void) => { onGone = f }

const scroller = (n: Node) => n.slot.closest<HTMLElement>('[data-scroll]')
const scrollTop = (n: Node) => scroller(n)?.scrollTop ?? 0

function target(n: Node): number[] {
  const r = n.slot.getBoundingClientRect()
  const t = new Array<number>(N).fill(0)
  t[X] = n.rtl ? r.right : r.left
  t[Y] = r.top + scrollTop(n)
  if (n.kind === 'text') t[W] = t[H] = parseFloat(getComputedStyle(n.el).fontSize)
  else if (n.kind === 'grow') t[W] = t[H] = 1
  else { t[W] = r.width; t[H] = r.height }
  n.radius.forEach((v, i) => (t[R + i] = Math.min(v, r.width / 2, r.height / 2)))
  t[OP] = n.active && !n.handed ? 1 : 0
  return t
}

function step(x: number, v: number, to: number, dt: number): [number, number] {
  const d = x - to, c = v + OMEGA * d, e = Math.exp(-OMEGA * dt)
  return [to + (d + c * dt) * e, (v - OMEGA * c * dt) * e]
}

function apply(n: Node, t: number[], moving: boolean) {
  const { el, s } = n
  const st = el.style
  const dx = s[X] - t[X], dy = s[Y] - t[Y]
  st.opacity = s[OP] > 0.995 ? '' : String(Math.max(0, s[OP]))
  const still = !moving || (Math.abs(dx) < 0.3 && Math.abs(dy) < 0.3 && Math.abs(s[W] - t[W]) < 0.3 && Math.abs(s[H] - t[H]) < 0.3)
  if (n.kind === 'surface') {
    st.left = `${dx}px`
    st.top = `${dy}px`
    st.width = `${s[W]}px`
    st.height = `${s[H]}px`
    st.borderRadius = `${s[R]}px ${s[R + 1]}px ${s[R + 2]}px ${s[R + 3]}px`
    // 还比自己的位置大很多时，不挡住下面的东西
    st.pointerEvents = s[W] > t[W] * 1.2 ? 'none' : ''
    if (n.ghost) n.ghost.style.opacity = String(Math.max(0, s[GHOST]))
  } else if (n.kind === 'grow') {
    st.clipPath = s[W] > 0.998 ? '' : `inset(0 0 ${(1 - s[W]) * 100}% 0)`
  } else if (still) {
    st.transform = ''
  } else {
    const sx = n.kind === 'move' ? 1 : s[W] / (t[W] || 1)
    const sy = n.kind === 'move' ? 1 : s[H] / (t[H] || 1)
    st.transformOrigin = n.rtl ? '100% 0' : '0 0'
    st.transform = `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`
  }
  // 打开：旧内容(3) < 变大的底面(4) < 新内容(5) < 变过去的东西(6)
  // 返回：原来页的其他东西(1、2) < 缩回去的底面(4) < 退场内容(5) < 变回去的东西(6)
  st.zIndex = String(
    n.page ? (n.hero && moving ? 4 : 0)
    : !n.active ? (forward ? 3 : 5)
    : n.hero ? (n.kind === 'surface' ? 4 : 6)
    : forward ? 5
    : n.kind === 'surface' ? 1 : 2,
  )
  if (n.clone) {
    const c = n.clone
    c.el.style.transform = `translate(${s[X]}px, ${s[Y] - scrollTop(n)}px) scale(${s[W] / c.font})`
    c.el.style.opacity = String(Math.max(0, c.o))
  }
}

function dropClone(n: Node) {
  n.clone?.el.remove()
  n.clone = undefined
}

/** 走 dt 秒并画出来；返回还有没有东西在动 */
function frame(dt: number) {
  let busy = false
  const alive = new Set<string>()
  // 先全部量完再写，避免反复排版
  const measured = [...nodes].map(n => [n, target(n)] as const)
  for (const [n, t] of measured) {
    if (!n.init) {
      n.s = [...t]
      n.v = new Array<number>(N).fill(0)
      if (booted) {
        n.s[OP] = n.kind === 'grow' ? 1 : 0
        if (n.kind === 'grow') n.s[W] = 0
      }
      n.init = true
    }
    let moving = false
    for (let i = 0; i < N; i++) {
      // 交出去的立刻不画，接手的那一个正在原地
      if (i === OP && n.handed) { n.s[i] = 0; n.v[i] = 0; continue }
      ;[n.s[i], n.v[i]] = step(n.s[i], n.v[i], t[i], dt)
      const eps = i === OP || i === GHOST || n.kind === 'grow' ? 0.004 : 0.3
      if (Math.abs(n.s[i] - t[i]) < eps && Math.abs(n.v[i]) < eps * 8) { n.s[i] = t[i]; n.v[i] = 0 }
      else moving = true
    }
    if (n.clone) {
      ;[n.clone.o, n.clone.vo] = step(n.clone.o, n.clone.vo, 0, dt)
      if (n.clone.o < 0.01) dropClone(n)
      else moving = true
    }
    apply(n, t, moving)
    if (moving) busy = true
    if (!n.active && (moving || n.s[OP] > 0)) alive.add(n.layer)
  }
  for (const key of leaving)
    if (!alive.has(key)) { leaving.delete(key); queueMicrotask(() => onGone(key)) }
  return busy
}

function loop(now: number) {
  const dt = Math.min((now - last) / 1000, 1 / 30) / slow.k
  last = now
  raf = frame(Math.max(dt, 0)) || leaving.size ? requestAnimationFrame(loop) : 0
}

/** 立刻按当前排版重画（不走时间），然后继续动 */
export function flush() {
  queued = false
  frame(0)
  if (nodes.size) booted = true
  if (!raf) { last = performance.now(); raf = requestAnimationFrame(loop) }
}

function wake() {
  if (queued) return
  queued = true
  queueMicrotask(flush) // 在这次提交之后、画到屏幕之前
}

/** 窗口改了大小：直接到位 */
export function snap() {
  for (const n of nodes) { n.init = false; dropClone(n) }
  const was = booted
  booted = false
  frame(0)
  booted = was
}

/** 从 from 页换到 to 页。toName / fromName 是两页各自“由哪张卡片变来”的名字 */
export function transition(from: string, to: string, fromName: string, toName: string) {
  const src = new Map<string, Node>()
  for (const n of nodes) {
    n.hero = false
    n.active = n.layer === to
    if (n.layer === from && n.id && !src.has(n.id)) src.set(n.id, n)
  }
  const has = (layer: string, id: string) => [...nodes].some(n => n.layer === layer && n.id === id)
  // 一次只让一张卡片变形：要打开的那张；否则是正要合上的那一页
  const hero = toName && has(from, `${toName}/surface`) ? toName
    : fromName && has(to, `${fromName}/surface`) ? fromName
    : ''
  forward = !hero || hero === toName
  leaving.delete(to)
  leaving.add(from)
  for (const n of nodes) {
    if (n.layer !== to) continue
    n.handed = false
    dropClone(n)
    if (n.init && n.s[OP] < 0.01) n.init = false
    if (!hero || !n.id?.startsWith(`${hero}/`)) continue
    const o = src.get(n.id)
    if (!o?.init || (o.s[OP] < 0.01 && !o.clone)) continue
    n.s = [...o.s]
    n.v = [...o.v]
    n.s[Y] += scrollTop(n) - scrollTop(o)
    n.init = true
    n.hero = true
    if (n.ghost) {
      n.ghost.className = cn('absolute inset-0 rounded-[inherit]', o.el.dataset.look)
      n.s[GHOST] = 1
      n.v[GHOST] = 0
    }
    if (n.cross) {
      const el = o.el.cloneNode(true) as HTMLElement
      el.removeAttribute('data-testid')
      Object.assign(el.style, { position: 'fixed', left: '0', top: '0', width: `${o.slot.offsetWidth}px`, transformOrigin: '0 0', zIndex: '40', pointerEvents: 'none', opacity: '1' })
      el.setAttribute('aria-hidden', 'true')
      el.inert = true
      document.body.append(el)
      n.clone = { el, font: parseFloat(getComputedStyle(o.el).fontSize), o: o.s[OP], vo: o.v[OP] }
      // 中途折返时，现在这个样子的字可能还没淡完，从它那儿接
      n.s[OP] = o.clone?.o ?? 0
      n.v[OP] = o.clone?.vo ?? 0
    }
    o.handed = true
    dropClone(o)
  }
}

type Props = {
  kind?: Kind
  id?: string
  testid?: string
  slot?: string
  className?: string
  radius?: number | Radius
  page?: boolean
  cross?: boolean
  rtl?: boolean
  children?: ReactNode
}

export function M({ kind = 'move', id, testid, slot, className, radius = 0, page = false, cross = false, rtl = false, children }: Props) {
  const layer = useContext(LayerContext)
  const slotRef = useRef<HTMLDivElement>(null)
  const elRef = useRef<HTMLDivElement>(null)
  const ghostRef = useRef<HTMLDivElement>(null)
  const node = useRef<Node>(null)

  useLayoutEffect(() => {
    const n: Node = (node.current ??= {
      layer: layer.key, active: layer.active, kind, id, page, cross, rtl,
      radius: [0, 0, 0, 0], slot: slotRef.current!, el: elRef.current!, ghost: ghostRef.current,
      s: [], v: [], init: false, handed: false, hero: false,
    })
    nodes.add(n)
    wake()
    return () => {
      nodes.delete(n)
      // StrictMode 会卸了马上再装，所以等一拍
      queueMicrotask(() => nodes.has(n) || dropClone(n))
    }
  }, [])

  useLayoutEffect(() => {
    const n = node.current!
    n.active = layer.active
    n.id = id
    n.radius = typeof radius === 'number' ? [radius, radius, radius, radius] : radius
    wake()
  })

  const surface = kind === 'surface'
  return (
    <div ref={slotRef} className={cn(surface ? 'absolute inset-0' : 'relative', slot)}>
      <div
        ref={elRef}
        data-testid={layer.active ? testid : undefined}
        data-look={surface ? className : undefined}
        className={cn(surface ? 'absolute left-0 top-0 h-full w-full' : 'relative', className)}
      >
        {surface && <div ref={ghostRef} style={{ opacity: 0 }} />}
        {children}
      </div>
    </div>
  )
}
