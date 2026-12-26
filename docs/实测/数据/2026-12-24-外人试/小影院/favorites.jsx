import { createContext, useContext, useState } from "react"

const Favorites = createContext(null)

export function FavoritesProvider({ children }) {
  const [ids, setIds] = useState(() => new Set())
  const toggle = (id) =>
    setIds((old) => {
      const next = new Set(old)
      if (!next.delete(id)) next.add(id)
      return next
    })
  return <Favorites value={{ ids, toggle }}>{children}</Favorites>
}

export const useFavorites = () => useContext(Favorites)
