# kineko

接在 React 上的前端引擎，管整个网页怎样一起动。点一张卡片，它长成整页，返回时收回原处；一直在的东西从这一页的位置动到那一页的位置。途中可以返回，也可以点别的，画面从当时的位置接着走。

A motion engine for whole web pages in React. Cards grow into pages, shared elements travel between them, late content slides into place, and every motion can be interrupted. The documentation is in Chinese.

- 点下去就动，不等新页。新页、数据、图片晚到了，从当时的位置和速度接过去，不用为动画写等待和占位。
- 换页前后是同一个组件：DOM 节点、状态、写了一半的字、正在放的 CSS 动画都接着。
- 布局和样式用 CSS 编写，不写坐标和时长。
- 动画由浏览器的合成线程播放，途中不逐帧执行 JavaScript，页面不重新渲染。
- 自带路由。入口是真实的链接，前进、后退、刷新和直接打开地址都有对应的处理。

当前版本是 0.0.1-alpha，接口可能变动，还没有发布到 npm。

## 安装

在仓库里打包，再到自己的项目里安装打出来的文件：

```bash
npm pack
```

```bash
npm install <路径>/kineko-0.0.1-alpha.tgz
```

需要 React 19.2 以上、Chrome 133 以上，Edge 等 Chromium 浏览器相同。不支持服务端渲染，不和 React Router 一起使用。Safari 和 Firefox 没有测过。自带 TypeScript 类型。

## 快速开始

示例使用 TypeScript 和 Tailwind CSS v4，也可以用普通 CSS。

```tsx
// src/App.tsx
import { Door, Spot, Stage } from "kineko"

type Dish = { id: string; name: string; photo: string; steps: string }

const dishes: Dish[] = [
  { id: "noodles", name: "葱油拌面", photo: "/noodles.jpg", steps: "小火把葱炸到焦黄，连油一起拌进面里。" },
  { id: "tofu", name: "家常豆腐", photo: "/tofu.jpg", steps: "豆腐煎到两面发黄，再下酱油和糖。" },
]

function DishFace({ dish }: { dish: Dish }) {
  return (
    <article className="grid gap-3 p-4 in-data-spot:grid-cols-[320px_1fr] in-data-spot:items-center in-data-spot:gap-10 in-data-spot:p-0">
      <img
        src={dish.photo}
        alt=""
        className="aspect-video w-full rounded-lg object-cover in-data-spot:aspect-square in-data-spot:rounded-3xl"
      />
      <h2 className="text-lg in-data-spot:text-5xl">{dish.name}</h2>
    </article>
  )
}

function Home() {
  return (
    <main className="grid min-h-full grid-cols-3 content-start gap-5 bg-stone-50 p-10">
      {dishes.map((dish) => (
        <Door key={dish.id} id={dish.id} href={`/dishes/${dish.id}`} className="rounded-2xl border bg-white">
          <DishFace dish={dish} />
        </Door>
      ))}
    </main>
  )
}

function DishPage({ dish }: { dish: Dish }) {
  return (
    <main className="min-h-full bg-white p-12">
      <Spot of={dish.id}>
        <DishFace dish={dish} />
      </Spot>
      <p className="mt-10">{dish.steps}</p>
    </main>
  )
}

function view(url: URL) {
  if (url.pathname === "/") return <Home />
  const dish = dishes.find((dish) => url.pathname === `/dishes/${dish.id}`)
  return dish ? <DishPage dish={dish} /> : <p className="p-12">找不到这道菜</p>
}

export default function App() {
  return <Stage view={view} />
}
```

- `Stage` 放在应用最外层，占满一屏。`view` 按网址返回一页的内容。
- `Door` 是入口，本身是一个链接。点一下，它从原来的位置长成 `href` 那一页。
- `Spot` 写在那一页里，`of` 和 `Door` 的 `id` 相同。`Door` 里的内容走到这里停下。
- `DishFace` 在卡片里和整页里是同一个组件，不卸载。坐在 `Spot` 里时外层有 `data-spot` 属性，大的样子照它写。

返回用浏览器的后退键，或者放一个 `<a href="/">`，卡片都会收回原处。

主视觉、顶栏、页签、晚到的内容和全部 API，见[使用文档](docs/使用文档.md)。

## 文档

| 文档 | 内容 |
|---|---|
| [使用文档](docs/使用文档.md) | 写法和 API |
| [舞台](research/stage/README.md)、[内核](research/kernel/README.md) | 引擎里面怎么运转，改引擎之前看 |
| [研究](research/README.md) | 实验、数据和文献笔记 |
| [文档目录](docs/README.md) | 其余的，和做到了哪一步 |

## Acknowledgements

This project is inspired by the expressive motion design and interaction patterns of osu! and osu!framework.

Special thanks to peppy and the osu! development community for their contributions to open-source game development and interactive design.

This is an independent project and is not affiliated with, endorsed by, or officially associated with ppy Pty Ltd.

Thanks to [Claude](https://claude.com) by Anthropic for helping with the code, the experiments and the documentation.

## License

[PolyForm Noncommercial 1.0.0](LICENSE)，源码公开。研究、学习、做自己的非盈利网站，都可以免费用。学校、公益机构和政府机构也可以。

商业使用要另外授权，开一个 [issue](https://github.com/NEKO-CwC/kineko/issues) 说明用途。

转发时带上 `LICENSE` 开头的几行声明。改过的版本请换一个名字，`kineko` 这个名字不在授权之内。实验里打包进来的 React 等第三方代码，仍按它们各自的许可证。
