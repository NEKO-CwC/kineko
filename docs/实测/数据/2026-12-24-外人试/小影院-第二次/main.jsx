import { createRoot } from "react-dom/client"
import { Stage } from "kineko"
import { FavoritesProvider } from "./favorites"
import { Logo } from "./Logo"
import { pages } from "./pages"
import { TopBar } from "./TopBar"

createRoot(document.getElementById("root")).render(
  <FavoritesProvider>
    <Stage pages={pages} anchor={<Logo />} fixed={<TopBar />} />
  </FavoritesProvider>
)
