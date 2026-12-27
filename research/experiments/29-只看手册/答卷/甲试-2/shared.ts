import { createContext } from 'react'

/** 几处共用的状态：喜欢和关注，在哪里点都一样 */
export const Shared = createContext({
  liked: [] as string[],
  toggleLike: (_id: string) => {},
  following: false,
  setFollowing: (_on: boolean) => {},
})
