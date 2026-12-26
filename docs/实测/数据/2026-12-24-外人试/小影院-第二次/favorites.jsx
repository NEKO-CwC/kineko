import { createContext, useContext, useState } from "react"

const Favorites = createContext(null)

export function FavoritesProvider({ children }) {
  const [saved, setSaved] = useState(() => new Set())
  const toggle = (id) =>
    setSaved((old) => {
      const next = new Set(old)
      if (!next.delete(id)) next.add(id)
      return next
    })
  return <Favorites value={{ saved, toggle }}>{children}</Favorites>
}

export const useFavorites = () => useContext(Favorites)
