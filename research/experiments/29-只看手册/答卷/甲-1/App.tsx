import { Stage, Thing } from 'kineko'
import { Star } from 'lucide-react'
import { useState } from 'react'
import { view } from './pages'
import { Marks } from './state'

function Disc() {
  const [count, setCount] = useState(0)
  return (
    <button
      type="button"
      data-testid="disc"
      onClick={() => setCount((n) => n + 1)}
      className="size-32 cursor-pointer rounded-full border-8 border-violet-300 bg-violet-700 text-xl text-white tabular-nums"
    >
      {count}
    </button>
  )
}

/** 同一种页：没去过的页，先朝同一种里去过的位置走 */
const kind = (pathname: string) => pathname.replace(/^\/(tracks|goods)\/.*/, '/$1')

const SLOW = 'slow'

export default function App() {
  const [on, setOn] = useState<ReadonlySet<string>>(new Set())
  const toggle = (key: string) =>
    setOn((old) => {
      const next = new Set(old)
      if (!next.delete(key)) next.add(key)
      return next
    })
  const [slow, setSlow] = useState(() => localStorage.getItem(SLOW) === '1')

  return (
    <Marks value={{ on, toggle }}>
      <div className="grid h-dvh grid-cols-[minmax(0,1fr)] grid-rows-[48px_minmax(0,1fr)]">
        <header data-testid="topbar" className="flex items-center gap-2 border-b px-4">
          <Star className="size-4" />
          顶栏
        </header>
        <Stage view={view} kind={kind} slow={slow ? 5 : 1} className="h-full">
          <Thing id="disc" role="anchor">
            <Disc />
          </Thing>
        </Stage>
        <label className="fixed bottom-3 left-3 z-10 flex cursor-pointer items-center gap-1.5 rounded-full border bg-card px-3 py-1 text-sm shadow-sm">
          <input
            type="checkbox"
            data-testid="slow"
            checked={slow}
            onChange={(e) => {
              setSlow(e.target.checked)
              localStorage.setItem(SLOW, e.target.checked ? '1' : '0')
            }}
          />
          放慢 5 倍
        </label>
      </div>
    </Marks>
  )
}
