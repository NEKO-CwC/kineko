# kineko 文档

kineko 是接在 React 上的前端引擎，管整个网页怎样一起动。动作设计参考 osu!lazer 客户端。

尚未发布到 npm。代码在 [`src/`](../src)，`npm pack` 打出来的包可以装进自己的项目。

| 需要 | 文档 |
|---|---|
| 用它编写页面 | [使用文档](使用文档.md) |
| 修改引擎 | [舞台](../research/stage/README.md)和[内核](../research/kernel/README.md)：里面怎么运转、哪几条不能破、改完跑什么 |
| 查一个结论靠什么、数是怎么量的 | [研究](../research/README.md) |
| 查需求的原始表述 | `原话.md`（不公开，仓库里没有） |

## 进度

1. 引擎：[内核](../research/kernel/README.md)第 8 版和[舞台](../research/stage/README.md)接进 React，照手册补齐，带类型，打包装进空的 Vite 项目验过。还有一处没改：开发模式下刚打开页面，写在 `Stage` 里的 `Thing` 会多淡进来一次，正式构建没有，[记录](../research/research-log/2026-12-28.md#新项目里又照出一处开发模式下刚打开圆盘多淡进来一次)。旧库换下来，放在[旧稿](旧稿/旧库/README.md)。
2. 手册：[使用文档](使用文档.md)照新引擎重写，每段代码都有检查真的跑（`test/manual.mjs`）。
3. 只看手册的 AI 搭一遍示例应用，和不用引擎的对照，各一份：用引擎的过线，不用的没有，[结果](../research/experiments/29-只看手册.md)。
4. 论文：正文写完，还没有公开，不在仓库里。同一套页面上和四种常见做法比、120 Hz 以上的屏幕，没有量。
5. 发布 0.0.1-alpha：需要发起人确认。

待定的一件：文字经过正在放大的图片时，在它上面还是从下面穿过，见[记录](实测/数据/2026-12-24-跟随/记录.md#还没定的标题和海报谁在上面)。现在在上面。

不支持的情形见[使用文档](使用文档.md#不支持什么)。

## 旧库

2026-12-27 以前的一版，讲的是换页和节拍，用 `page`、`Landing`、`useBeat` 这套写法。代码和它的使用文档在[旧稿/旧库](旧稿/旧库/README.md)。下面几份讲的也是它，留着查理由、数据和踩过的坑，写法和现在不一致：

| 文档 | 内容 |
|---|---|
| [技术架构](技术架构.md) | 旧库的结构和行为规则 |
| [设计文档](设计文档.md) | 每条规则的理由、比较过的方案、踩过的坑 |
| [开销账本](开销账本.md) | 一路做过来时量的性能数据 |
| [实测](实测/README.md) | 旧库和更早几版原型的检查 |

## 调研

| 文档 | 内容 |
|---|---|
| [osu 源码](调研/osu源码.md) | 打断、节拍、切换界面的实现，许可证的限制 |
| [游戏引擎的转场](调研/游戏引擎的转场.md) | 七个引擎的转场接口 |
| [浏览器能力](调研/浏览器能力.md) | 可用的 API、不能替换的部分、已知问题 |
| [点击归谁](调研/点击归谁.md) | 浏览器、React、osu! 的点击判定，Chrome 的误触防护，人的反应时间 |
| [同类库和参考站](调研/同类库和参考站.md) | 现有的库，接管整页的先例，jiejoe.com |
| [同行做到哪一步](调研/同行做到哪一步.md) | 让组件不卸载地进入下一页：已有的做法和放弃的原因 |
| [React 内部和性能库](调研/React内部和性能库.md) | 渲染的开销来源，可以借用的技术 |
| [React 立不立得住](调研/React立不立得住.md) | 是否需要离开 React |
| [别家怎么记步骤](调研/别家怎么记步骤.md) | 前进到已经打开的界面，十一家的处理 |
| [架构互审](调研/架构互审.md) | 两个外部模型对架构的意见和处理结果 |
| [Gemini 体验核对](调研/Gemini体验核对.md) | 外部模型对示例的报告，逐条核对 |
| [和 Motion 比](调研/和Motion比.md) | 阅读源码的结论 |

## 旧稿

[旧稿](旧稿)是动手之前的设计，保留来由，写法与现在不一致：[舞台](旧稿/舞台.md)、[架构](旧稿/架构.md)、[协议](旧稿/协议.md)、[点击](旧稿/点击.md)、[底座](旧稿/底座.md)、[定位](旧稿/定位.md)、[计划](旧稿/计划.md)、[开发规范](旧稿/开发规范.md)、[早先定的和提议](旧稿/早先定的和提议.md)。

## 编辑约定

- 一项内容只在一处写全，其他地方放链接。
- 状态分三种：“想好了”是只有设计，“试通了”是在原型里运行过，“有了”是已经进入 `src/` 并有检查。
- 数据注明日期、条件和来源。没有测量过的写明没有测量。
- 需求确认之后，在 `原话.md` 里记录原文。

## Acknowledgements

This project is inspired by the expressive motion design and interaction patterns of osu! and osu!framework.

Special thanks to peppy and the osu! development community for their contributions to open-source game development and interactive design.

This is an independent project and is not affiliated with, endorsed by, or officially associated with ppy Pty Ltd.
