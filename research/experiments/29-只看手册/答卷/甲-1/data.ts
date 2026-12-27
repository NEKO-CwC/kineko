import { startTransition, useEffect, useState } from 'react'

export const TRACKS = [
  { id: 'a', name: '夜车', note: '一首慢慢开的歌', tone: 'bg-emerald-200 text-emerald-900' },
  { id: 'b', name: '纸月亮', note: '副歌很好记', tone: 'bg-violet-200 text-violet-900' },
  { id: 'c', name: '退潮', note: '适合收工以后听', tone: 'bg-sky-200 text-sky-900' },
  { id: 'd', name: '南风', note: '第一句就进副歌', tone: 'bg-orange-200 text-orange-900' },
] as const

export const GOODS = [
  { id: 'lamp', name: '台灯', price: '¥ 328' },
  { id: 'chair', name: '一把坐了很久也不累的椅子', price: '¥ 1,280' },
] as const

export type Track = (typeof TRACKS)[number]
export type Goods = (typeof GOODS)[number]

const load = (url: string): Promise<unknown> =>
  fetch(url).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${r.status} ${url}`))))

const cache = new Map<string, Promise<unknown>>()
function cached(url: string) {
  let got = cache.get(url)
  if (!got) {
    got = load(url)
    got.catch(() => cache.delete(url))
    cache.set(url, got)
  }
  return got
}

/** active 为 true 时去取；fresh 是不用以前取到的。重新取的时候，旧的先留着。 */
export function useFetched<T>(url: string, { active = true, fresh = false } = {}) {
  const [data, setData] = useState<T>()
  useEffect(() => {
    if (!active) return
    let live = true
    const take = (got: unknown) => {
      if (live) startTransition(() => setData(got as T))
    }
    ;(fresh ? load(url) : cached(url)).then(take, console.error)
    return () => {
      live = false
    }
  }, [url, active, fresh])
  return data
}
