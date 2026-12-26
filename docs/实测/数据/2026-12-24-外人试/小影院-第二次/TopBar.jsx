import { useCurrentPage } from "kineko"
import { about, film, filmList } from "./pages"

export function TopBar() {
  const current = useCurrentPage()
  const link = "aria-[current=page]:font-semibold aria-[current=page]:text-primary"

  return (
    <nav className="absolute inset-x-0 top-0 flex h-14 items-center gap-6 border-b bg-card px-6">
      <a
        href={filmList.url()}
        aria-current={current.page === filmList || current.page === film ? "page" : undefined}
        className={link}
      >
        影片
      </a>
      <a href={about.url()} aria-current={current.page === about ? "page" : undefined} className={link}>
        关于
      </a>
    </nav>
  )
}
