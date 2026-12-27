import { createContext, use, useState, type ReactNode } from 'react'

// 几处共用的状态，放在 Stage 外面：喜欢、关注、写了一半的听后感。
function useShared() {
  const [liked, setLiked] = useState<Record<string, boolean>>({})
  const [followed, setFollowed] = useState(false)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  return {
    liked,
    toggleLike: (id: string) => setLiked((all) => ({ ...all, [id]: !all[id] })),
    followed,
    toggleFollow: () => setFollowed((on) => !on),
    drafts,
    setDraft: (id: string, text: string) => setDrafts((all) => ({ ...all, [id]: text })),
  }
}

const Shared = createContext<ReturnType<typeof useShared> | null>(null)

export function SharedProvider({ children }: { children: ReactNode }) {
  return <Shared value={useShared()}>{children}</Shared>
}

export const useStore = () => use(Shared)!

const cache = new Map<string, Promise<unknown>>()

/** 给 use() 用：同一个地址只取一次，取不到给 null。 */
export function load<T>(url: string): Promise<T | null> {
  let hit = cache.get(url)
  if (!hit) {
    hit = fetch(url)
      .then((res) => (res.ok ? res.json() : null))
      .catch(() => null)
    cache.set(url, hit)
  }
  return hit as Promise<T | null>
}
