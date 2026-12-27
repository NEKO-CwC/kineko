# kineko 文档

kineko 是 React 的页面切换库。点一张卡片，它放大成整页；返回时收回原处；切换页面时元素各自移动到新位置，不卸载重建。动作设计参考 osu!lazer 客户端。

尚未发布到 npm。可以运行的实现在[骨架](实测/骨架)。

| 需要 | 文档 |
|---|---|
| 用它编写页面 | [使用文档](使用文档.md) |
| 修改引擎，或编写正式版本 | [技术架构](技术架构.md) |
| 查一项设计的理由、比较过的方案、踩过的坑 | [设计文档](设计文档.md) |
| 查性能数据 | [开销账本](开销账本.md) |
| 运行检查 | [实测](实测/README.md) |
| 查需求的原始表述 | `原话.md`（不公开，仓库里没有） |

## 进度

1. 骨架：完成。
2. 补齐：类型声明、弹窗、入场预设、首屏底色的构建插件。和没有动画的原生页面重新对比耗时，在 4K 160Hz 屏幕上复测。
3. 由没有接触过 kineko 的 AI 只看使用文档，重建完整的示例应用。较小的应用试过两次，都搭成了，见[记录](实测/数据/2026-12-24-外人试/记录.md)。
4. 发布 0.0.1-alpha，需要发起人确认。
5. 新引擎：[内核](../research/kernel/README.md)第 5 版和接进 React 的[舞台](../research/stage/README.md)能用了，用一个圆盘加四个按钮的应用[验过](../research/experiments/28-stage.md)。卡片点开长成整页[试通了](../research/experiments/30-door.md)，还没有合进手册。骨架还是上一代引擎，没有换。接下来补齐、打包、换掉旧库，再和平常的 React、细心写的 React、Motion 15、View Transitions 比，重写论文。

待定的两件：文字经过正在放大的图片时，在它上面还是从下面穿过，两种都能试，见[记录](实测/数据/2026-12-24-跟随/记录.md#还没定的标题和海报谁在上面)；停稳后列表增删，其余项是否滑到新位置。

已知限制见[设计文档](设计文档.md#14-已知限制)。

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
- 状态分三种：“想好了”是只有设计，“试通了”是在原型里运行过，“有了”是已经进入骨架并有检查。
- 数据注明日期、条件和来源。没有测量过的写明没有测量。
- 需求确认之后，在 `原话.md` 里记录原文。

## Acknowledgements

This project is inspired by the expressive motion design and interaction patterns of osu! and osu!framework.

Special thanks to peppy and the osu! development community for their contributions to open-source game development and interactive design.

This is an independent project and is not affiliated with, endorsed by, or officially associated with ppy Pty Ltd.
