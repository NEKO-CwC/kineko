import { useEffect, useState, useSyncExternalStore } from 'react'

const cache = new Map<string, unknown>()
const json = (r: Response) => r.json()
const blobUrl = async (r: Response) => URL.createObjectURL(await r.blob())

/** 取一次就记住，再打开时直接有 */
export function useCached<T>(url: string, as: 'json' | 'blob' = 'json') {
  const [, bump] = useState(0)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (cache.has(url)) return
    let on = true
    fetch(url)
      .then(r => (r.ok ? (as === 'blob' ? blobUrl(r) : json(r)) : Promise.reject(r.status)))
      .then(d => {
        cache.set(url, d)
        if (on) bump(n => n + 1)
      })
      .catch(() => on && setFailed(true))
    return () => void (on = false)
  }, [url, as])
  return { data: cache.get(url) as T | undefined, failed }
}

/** 每次打开这一页都重新取 */
export function useFresh<T>(url: string, open: boolean) {
  const [data, setData] = useState<T>()
  useEffect(() => {
    if (!open) return
    const c = new AbortController()
    fetch(url, { signal: c.signal })
      .then(r => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(setData)
      .catch(() => {})
    return () => c.abort()
  }, [url, open])
  return data
}

// 喜欢、关注：哪里点都是同一份
const on = new Set<string>()
const listeners = new Set<() => void>()
const subscribe = (f: () => void) => (listeners.add(f), () => void listeners.delete(f))
export function useFlag(name: string) {
  const value = useSyncExternalStore(subscribe, () => on.has(name))
  const toggle = () => {
    if (!on.delete(name)) on.add(name)
    listeners.forEach(f => f())
  }
  return [value, toggle] as const
}

/** 听后感草稿：只在内存里 */
export const drafts = new Map<string, string>()
