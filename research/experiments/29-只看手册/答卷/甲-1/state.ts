import { createContext } from 'react'

/** 喜欢和关注：在哪里点都一样，所以放在 Stage 外面 */
export const Marks = createContext<{ on: ReadonlySet<string>; toggle: (key: string) => void }>({
  on: new Set(),
  toggle: () => {},
})
