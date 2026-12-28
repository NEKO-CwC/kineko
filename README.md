# kineko

接在 React 上的前端引擎，管整个网页怎样一起动。点一张卡片，它长成整页，返回时收回原处。一直在的东西从这一页的位置动到那一页的位置。途中可以返回，也可以点别的，画面从当时的位置接着走。

它也是一套设计标准。所有的页写在一张表里，每一页写明为什么有它，从哪几页来，各是什么关系，怎么动由引擎照关系算。写漏了，TypeScript 编译不过，开发时页面也打不开。为什么这样要求，见[主张](docs/主张.md)。

A motion engine for whole web pages in React. Cards grow into pages, shared elements travel between them, late content slides into place, and every motion can be interrupted. Every page is declared in one table, with why it is there and how it relates to the pages one comes from. The documentation is in Chinese.

- 点下去就动，不等新页。内容晚到了，从当时的位置和速度接过去，不用为动画写等待和占位。
- 换页前后是同一个组件，状态和 DOM 节点都接着。写了一半的字还在，正在放的 CSS 动画也不断。
- 布局和样式用 CSS 编写，不写坐标和时长。
- 换页的动画由浏览器的合成线程播放，途中不逐帧执行 JavaScript，页面不重新渲染。
- 自带路由。入口是真实的链接，前进后退照常能用，刷新和直接打开地址也到那一页。

当前版本是 0.0.1-alpha，接口可能变动，还没有发布到 npm。

## 安装

在仓库里打包，再到自己的项目里安装打出来的文件：

```bash
npm pack
```

```bash
npm install <路径>/kineko-0.0.1-alpha.tgz
```

需要 React 19.2 以上。自带 TypeScript 类型。不支持服务端渲染，不和 React Router 一起使用。

动画在 Chrome 135 以上播放，Edge 等 Chromium 浏览器相同。缺了所需功能的浏览器，例如 iPhone 上的 Safari，页面照样能看能点，没有动画。

## 快速开始

示例使用 TypeScript 和 Tailwind CSS v4，也可以用普通 CSS。在 `public/` 里放两张图片，`noodles.jpg` 和 `tofu.jpg`。

```tsx
// src/App.tsx
import { Back, Door, grow, pages, rise, Spot, Stage } from "kineko"

type Dish = { id: string; name: string; photo: string; steps: string }

const dishes: Dish[] = [
  { id: "noodles", name: "葱油拌面", photo: "/noodles.jpg", steps: "小火把葱炸到焦黄，连油一起拌进面里。" },
  { id: "tofu", name: "家常豆腐", photo: "/tofu.jpg", steps: "豆腐煎到两面发黄，再下酱油和糖。" },
]

const find = (id: string) => dishes.find((dish) => dish.id === id)

function DishFace({ id }: { id: string }) {
  const dish = find(id)
  return (
    <article className="grid gap-3 p-4 in-data-spot:grid-cols-[320px_1fr] in-data-spot:items-center in-data-spot:gap-10 in-data-spot:p-0">
      <img
        src={dish?.photo}
        alt=""
        className="aspect-video w-full rounded-lg object-cover in-data-spot:aspect-square in-data-spot:rounded-3xl"
      />
      <h2 className="text-lg in-data-spot:text-5xl">{dish?.name}</h2>
    </article>
  )
}

function Home() {
  return (
    <main className="grid min-h-full grid-cols-3 content-start gap-5 bg-stone-50 p-10">
      {dishes.map((dish) => (
        <Door key={dish.id} href={`/dishes/${dish.id}`} className="rounded-2xl border bg-white" />
      ))}
    </main>
  )
}

function DishPage({ id }: { id: string }) {
  return (
    <main className="min-h-full bg-white p-12">
      <Back>返回</Back>
      <Spot />
      <p className="mt-10">{find(id)?.steps}</p>
    </main>
  )
}

const site = pages({
  home: {
    path: "/",
    why: "挑今天做什么",
    page: Home,
    ways: { direct: { in: rise, back: null } },
  },
  dish: {
    path: "/dishes/:id",
    why: "照着做这一道菜",
    page: DishPage,
    card: DishFace,
    ways: {
      home: grow,
      direct: { in: rise, back: "home" },
    },
  },
})

export default function App() {
  return <Stage pages={site} />
}
```

- `pages` 收一张来去表，一行写一页。`home: grow` 说的是从首页来，点的那张卡片长成这一页。直接打开网址的，浮上来，返回时去首页。
- `Stage` 放在应用最外层，高是一屏，照这张表显示页面。
- `Door` 是入口，本身是一个链接，里面画的是那一页的 `card`。点一下，它从原来的位置长成 `href` 那一页。
- `Spot` 写在那一页里，`Door` 里的内容走到这里停下。坐在这里时外层有 `data-spot` 属性，大的样子照它写。
- `Back` 是返回，卡片收回原处。浏览器的后退键也一样。

别的写法和全部 API，见[使用文档](docs/使用文档.md)。

## 文档

| 文档 | 内容 |
|---|---|
| [主张](docs/主张.md) | 为什么每一页要写明来历和去处，谁不该用它 |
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
