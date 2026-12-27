import { startTransition, useEffect, useRef, useState } from 'react'

/**
 * 从慢服务器取一样东西。url 为 null 时不取，已经取到的留着。
 * once：取到过就不再取；否则每次 effect 重新执行、或 url 从 null 变回来，都重新取。
 */
export function useLate<T>(url: string | null, once = true) {
  const [data, setData] = useState<T>()
  const got = useRef<string>(null)
  useEffect(() => {
    if (!url || (once && got.current === url)) return
    const abort = new AbortController()
    fetch(url, { signal: abort.signal })
      .then((res) => (res.ok ? (res.json() as Promise<T>) : Promise.reject(new Error(`${res.status} ${url}`))))
      .then((json) => {
        got.current = url
        // 2000 条评论分片渲染，渲染途中点别的、返回都不用等它
        startTransition(() => setData(json))
      })
      .catch((error) => {
        if (!abort.signal.aborted) console.error(error)
      })
    return () => abort.abort()
  }, [url, once])
  return data
}
