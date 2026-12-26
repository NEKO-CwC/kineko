// 真的 React 内容，两个版本共用：主视觉和卡片
import { createContext, useContext, useEffect, useState } from 'react'

export const PageName = createContext('none')
export const CARDS = Array.from({ length: 10 }, (_, i) => 'card' + (i + 1))

// 每个组件实例领一个号：初始函数一个实例只认一次。号换了，就是 React 拆掉重建过
let next = 0
const useBorn = () => useState(() => ++next)[0]
// 组件体每跑一遍记一次
export const ran = name => { const r = (window.renders ??= {}); r[name] = (r[name] ?? 0) + 1 }

// 自己走的计时：它的数在 React 状态里，每 0.1 秒自己渲染一次
function Clock() {
  ran('Clock'); const [n, set] = useState(0)
  useEffect(() => { const t = setInterval(() => { if (!window.freeze) set(x => x + 1) }, 100); return () => clearInterval(t) }, [])
  return <output>{n}</output>
}
export function Disc() {
  ran('Disc'); const born = useBorn(), [n, add] = useState(0), [text, write] = useState(''), page = useContext(PageName)
  return (
    <div className="disc" data-me="disc" data-born={born} data-context={page}>
      <i className="spin" /><Clock />
      <button onClick={() => add(n + 1)}>{n}</button>
      <input value={text} onChange={e => write(e.target.value)} aria-label="disc" />
    </div>
  )
}
export function Card({ id }) {
  ran('Card'); const born = useBorn(), [n, add] = useState(0), page = useContext(PageName)
  return (
    <div className="card" data-me={id} data-born={born} data-context={page}>
      <span>{id}</span><button onClick={() => add(n + 1)}>{n}</button><input aria-label={id} />
    </div>
  )
}
// 顶上的一排按钮。按下去不抢焦点，和编辑器的工具栏一样，这样才看得出换页以后焦点还在不在
export function Bar({ on }) {
  ran('Bar')
  return <nav>{['A', 'B', 'C', 'shuffle', 'drop', 'restore', 'hide', 'show', 'render'].map(k => <button key={k} data-do={k} tabIndex={-1} onMouseDown={e => e.preventDefault()} onClick={() => on(k)}>{k}</button>)}</nav>
}
