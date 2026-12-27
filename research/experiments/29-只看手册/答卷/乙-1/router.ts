import { useSyncExternalStore } from 'react'

export type Nav = { path: string; key: string; pop: boolean }

const newKey = () => Math.random().toString(36).slice(2)
history.scrollRestoration = 'manual'
if (!history.state?.key) history.replaceState({ key: newKey() }, '')

const read = (pop: boolean): Nav => ({ path: location.pathname.replace(/(.)\/+$/, '$1'), key: history.state?.key ?? '', pop })
let nav = read(true)
const listeners = new Set<() => void>()
const emit = (pop: boolean) => {
  nav = read(pop)
  listeners.forEach(f => f())
}
addEventListener('popstate', () => {
  if (!history.state?.key) history.replaceState({ key: newKey() }, '')
  emit(true)
})

export function go(path: string) {
  if (path === nav.path) return
  history.pushState({ key: newKey() }, '', path)
  emit(false)
}

export const useNav = () =>
  useSyncExternalStore(
    f => (listeners.add(f), () => void listeners.delete(f)),
    () => nav,
  )
