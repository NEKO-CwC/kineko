# React 内部和性能库：能借什么

读的版本：[React `0572957`](https://github.com/facebook/react/tree/0572957be4b113c763d7345f58ccfa79de80bc0e)，2026-12-22。

## React 在哪里花钱，在哪里省

**没活的子树整棵跳过。** 每个 fiber 记着子树里有没有待办（`childLanes`）。更新走到这里，自己的属性没变、下面也没活，就整棵跳过，不管里面有多少东西。[ReactFiberBeginWork.js:3703](https://github.com/facebook/react/blob/0572957be4b113c763d7345f58ccfa79de80bc0e/packages/react-reconciler/src/ReactFiberBeginWork.js#L3703)

**贵的是新属性一路传下去。** 父组件重跑，默认会给每个子组件新的属性对象，跳过的条件就不成立，一直算到底。

**收着的子树排到最后。** `<Activity mode="hidden">` 里的更新改排到 `OffscreenLane`，几乎是最低的优先级，看得见的部分先提交。里面的 effect 会被清掉，显示时再重建，状态和 DOM 留着。[ReactFiberBeginWork.js:737](https://github.com/facebook/react/blob/0572957be4b113c763d7345f58ccfa79de80bc0e/packages/react-reconciler/src/ReactFiberBeginWork.js#L737)

**备用的那棵树用到才建。** React 用两棵树轮换，第二棵只在更新过之后才分配。从没更新过的整页，不用付第二份内存。[ReactFiber.js:323](https://github.com/facebook/react/blob/0572957be4b113c763d7345f58ccfa79de80bc0e/packages/react-reconciler/src/ReactFiber.js#L323)

**一次提交里的顺序可以利用。** 旧子树的布局 effect 先清理，新子树的布局 effect 后执行，中间不会绘制。活着的组件就是在这个空当里从旧空位搬到新空位的。

## 从别人那里借的

| 从哪借 | 它怎么省 | 我们怎么用 |
|---|---|---|
| React fiber | 属性没变就在门口跳过 | 门只许传参数，不许传别的。整页在门口就被跳过 |
| React Activity | 收着的子树最后算，effect 停掉 | 整页用它收着，不用透明度 |
| [osu](https://github.com/ppy/osu-framework/blob/25ba9ae63adbaeca622dcb18f002337e08b088d8/osu.Framework/Graphics/Containers/DelayedLoadUnloadWrapper.cs) | 停够 0.5 秒才加载，离开 1 秒后卸掉 | 照搬这两道门槛 |
| [FlashList](https://github.com/Shopify/flash-list) | 滑出屏幕的格子换个数据再用 | 只回收外壳。它的文档提醒状态会串，带状态的脸不能回收 |
| [Preact Signals](https://github.com/preactjs/signals/tree/main/packages/react) | 值直接绑到 DOM，跳过组件树 | 动画的每一帧都不经过 React |
| React Compiler | 自动加记忆，让上面的"跳过"更容易成立 | 库自己不依赖它，但要和它兼容 |

看过但暂不借：Million.js（换一套更快的比对）、TanStack Virtual 和 Virtua（只渲染看得见的，长列表时交给用户自己选）、Solid 和 Qwik（要换框架）。

## 怎么知道谁渲染了

React 每次提交都会通知一个约定好的全局钩子，DevTools 就靠它。组件真的跑过，节点上会留一个 `PerformedWork` 标记；没轮到的子树原样留着上次的节点，所以只在子节点换过时才往下走。DevTools 自己就是这么判断的，[源码](https://github.com/facebook/react/blob/0572957be4b113c763d7345f58ccfa79de80bc0e/packages/react-devtools-shared/src/backend/fiber/shared/DevToolsFiberChangeDetection.js#L120)。

三个工具接的都是这个钩子，拿同一套操作对过表（24 张卡片，组件跑了几次）：

| | 第一次出现 | 列表更新一次 | 点开 | 返回 |
|---|---|---|---|---|
| 我们的[计数器](../实测/数渲染.js) | 81 | 25 | 13 | 13 |
| [bippy](https://github.com/aidenybai/bippy) 0.7.3 | 81 | 25 | 13 | 13 |
| [react-scan](https://github.com/aidenybai/react-scan) 0.5.7 的无界面模式 | 112 | **80** | **174** | **174** |

- react-scan 的无界面模式（`react-scan/lite`）每次提交都把整棵树走一遍，不标哪些真的跑了，没动过的组件会带着上次的记录混进来。画火焰图够用，数次数不行。
- bippy 是 react-scan 自己用的底层，MIT，能给出每次渲染的原因。它的接口还在变，0.5 有的几个函数 0.7 就没了，所以版本要锁死。
- react-scan 的依赖里有两个包写着 `latest`，每次装到的可能不一样，更不适合当审计的依据。

## React 允许我们自己动手的手段

从便宜到贵，能用前面的就不用后面的：

1. **挡在门口。** `memo`、稳定的参数，让 React 自己跳过。
2. **绕开渲染。** 用 ref 拿到节点，动画直接交给浏览器；共享状态放在 React 外面，用 `useSyncExternalStore` 接进来。
3. **自己管宿主节点。** 用 `createPortal` 渲染进我们自己建的节点，由我们决定这个节点挂在哪里。活着搬组件靠的就是这一条。
4. **自己写渲染器。** [`react-reconciler`](https://github.com/facebook/react/blob/0572957be4b113c763d7345f58ccfa79de80bc0e/packages/react-reconciler/README.md) 是公开的包，但官方写明是实验性的，不按常规版本号走。除非量出前三条都不够，否则不碰。

**边界：** 发布的包只用公开接口，上面的计数器只在开发时用。节点上的 `__reactFiber$` 之类的私有字段不读不写，React 一升级就坏。
