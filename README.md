# kineko

React 的页面切换库。点一张卡片，它放大成整页；返回时收回原处。动画途中可以返回，也可以改点别的，画面从当前位置接着走。

Page transitions for React: a card grows into its page and shrinks back, and every motion can be interrupted. The documentation is in Chinese.

- 卡片和整页里同名的元素是同一个：位置、大小和圆角连续变化，组件不卸载，状态保留。
- 布局和样式用 CSS 编写，不需要填写坐标和时长。
- 动画由浏览器播放，途中不逐帧执行 JavaScript，页面组件不重新渲染。
- 自带路由。入口是真实的链接，前进、后退、刷新和直接打开地址都有对应的处理。

当前版本是 0.0.1-alpha，接口可能变动。

## 安装

```bash
npm install kineko@alpha
```

需要 React 19.2 以上、Chrome 135 以上，Edge 等 Chromium 浏览器相同。不支持 Safari、Firefox 和服务端渲染，不和 React Router 一起使用。自带 TypeScript 类型。

## 快速开始

示例使用 Tailwind CSS v4，也可以用普通 CSS。

```jsx
import { createRoot } from "react-dom/client"
import { back, Door, Landing, page, Stage } from "kineko"

const recipes = {
  ramen: { title: "番茄牛肉拉面", time: "40 分钟" },
  curry: { title: "椰香咖喱", time: "30 分钟" },
}

function RecipeCard({ id }) {
  return (
    <>
      <div
        data-part="photo"
        className="size-12 rounded-xl bg-amber-300 in-data-[card=open]:size-40 in-data-[card=open]:rounded-3xl"
      />
      <h2 data-part="title" className="text-base in-data-[card=open]:text-4xl">
        {recipes[id].title}
      </h2>
    </>
  )
}

function Home() {
  return (
    <main className="min-h-full bg-stone-50 p-12">
      {Object.keys(recipes).map((id) => (
        <Door
          key={id}
          to={recipe}
          params={{ id }}
          className="mb-4 flex items-center gap-4 rounded-2xl border bg-white p-3"
        />
      ))}
    </main>
  )
}

function Recipe({ id }) {
  return (
    <main className="min-h-full bg-white p-12">
      <Landing className="flex items-center gap-8" />
      <p className="mt-8">{recipes[id].time}</p>
      <button onClick={back}>返回</button>
    </main>
  )
}

const home = page("/", { view: Home })
const recipe = page("/recipes/:id", { view: Recipe, card: RecipeCard, up: home })

createRoot(document.getElementById("root")).render(<Stage pages={[home, recipe]} />)
```

- `page` 定义一页。`view` 是整页的内容，`card` 是这一页在别处显示成卡片的样子，`up` 是上一级。
- `Stage` 放在应用最外层，接收所有页面。
- `Door` 是入口，显示目标页的 `card`，点击后进入那一页。
- `Landing` 放在 `view` 里，点开的卡片停在这里。
- `data-part` 给 `card` 里的元素起名字。卡片打开时，它们从列表里的位置和大小，连续变化到整页里的位置和大小。

在各页之间移动的主视觉、固定的顶栏、入场动画、懒加载和全部 API，见[使用文档](docs/使用文档.md)。

## 文档

| 文档 | 内容 |
|---|---|
| [使用文档](docs/使用文档.md) | 写法和 API |
| [技术架构](docs/技术架构.md) | 引擎的结构和行为规则 |
| [设计文档](docs/设计文档.md) | 每条规则的理由、数据、比较过的方案和已知限制 |
| [实测](docs/实测/README.md) | 运行检查的方法 |

## Acknowledgements

This project is inspired by the expressive motion design and interaction patterns of osu! and osu!framework.

Special thanks to peppy and the osu! development community for their contributions to open-source game development and interactive design.

This is an independent project and is not affiliated with, endorsed by, or officially associated with ppy Pty Ltd.

Thanks to [Claude](https://claude.com) by Anthropic for helping with the code, the experiments and the documentation.

## License

[PolyForm Noncommercial 1.0.0](LICENSE)，源码公开。研究、学习、做自己的非盈利网站，都可以免费用。学校、公益机构和政府机构也可以。

商业使用要另外授权，开一个 [issue](https://github.com/NEKO-CwC/kineko/issues) 说明用途。

转发时带上 `LICENSE` 开头的几行声明。改过的版本请换一个名字，`kineko` 这个名字不在授权之内。实验里打包进来的 React 等第三方代码，仍按它们各自的许可证。
