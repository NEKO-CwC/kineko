import { createRoot } from "react-dom/client"
import { Stage } from "kineko"
import { Clapperboard } from "lucide-react"
import { FavoritesProvider } from "./favorites"
import { about, list, pages } from "./pages"

function Logo() {
  return (
    <div className="grid size-40 place-items-center rounded-full bg-primary text-background">
      <Clapperboard className="size-20" />
    </div>
  )
}

function TopBar() {
  return (
    <nav className="fixed inset-x-0 top-0 flex h-14 items-center justify-center gap-8 border-b bg-card">
      <a href={list.url({})}>影片</a>
      <a href={about.url({})}>关于</a>
    </nav>
  )
}

createRoot(document.getElementById("root")).render(
  <FavoritesProvider>
    <Stage pages={pages} anchor={<Logo />} fixed={<TopBar />} />
  </FavoritesProvider>
)
