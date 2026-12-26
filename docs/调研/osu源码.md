# osu 源码：它为什么像一块东西

读的版本：[osu `2684b57`](https://github.com/ppy/osu/tree/2684b57ed98aa6b1439caf72923d07753188566e)，[osu-framework `25ba9ae`](https://github.com/ppy/osu-framework/tree/25ba9ae63adbaeca622dcb18f002337e08b088d8)。2026-12-22。

## 协调从哪来

**动作有统一的口音。** 数了 `osu.Game` 全部 2820 个文件，579 个里有动画，带时长的动画共 2397 处：

- 55% 用同一条曲线 `OutQuint`，22% 没写曲线（线性，多是淡入淡出），其余全加起来不到四分之一。
- 时长中位数 300 毫秒，一半落在 200 到 500 毫秒之间。
- `OutQuint` 起步极快、收尾很长。300 毫秒的动画，前 100 毫秒就走完 87%。

曲线是一处处手写上去的，没有一个统一的常量。推断：统一靠的是团队自觉。用我们库的人没有这个团队，所以要由库来守。

**颜色只有一个来源。** [`OverlayColourProvider`](https://github.com/ppy/osu/blob/2684b57ed98aa6b1439caf72923d07753188566e/osu.Game/Overlays/OverlayColourProvider.cs) 只收一个色相，算出 26 个颜色。

**斜度全局共用。** `OsuGame.SHEAR = 0.2`。

**整个画面一起反应。** [`OsuGame.cs`](https://github.com/ppy/osu/blob/2684b57ed98aa6b1439caf72923d07753188566e/osu.Game/OsuGame.cs#L1813)：

- 打开设置或通知面板，整个画面被带着挪面板宽度的 5%，上层内容挪得再多两成。
- 出现遮挡层，整个画面用 500 毫秒一起变暗。

## 页面级的移动不用那条最常用的曲线

圆盘（logo）在画面之间交接时，带动画的一共 4 处：

| 位置 | 时长 | 曲线 | 起步 |
|---|---|---|---|
| 进加载画面 `PlayerLoader.cs:473` | 500ms | InOutExpo | 慢 |
| 主菜单展开 `ButtonSystem.cs:496` | 200ms | In | 慢 |
| 主菜单直接进一个模式 `ButtonSystem.cs:522` | 400ms | InSine | 慢 |
| 退回选歌界面 `SongSelect.cs:800`，圆盘还亮着才有 | 400ms | OutQuint | 快 |

按钮都在**按下**时就开始反应，不等点击：`ShearedButton`、`OsuAnimatedButton` 按下后用 2 秒缓缓缩小，`OsuButton` 是 4 秒，松手再弹回来。

对我们的意思：小元素可以起步很快；整页级的移动从静止开始，而且从按下那一刻就算开始。

## 打断是怎么做的

[`TargetGroupingTransformTracker`](https://github.com/ppy/osu-framework/blob/25ba9ae63adbaeca622dcb18f002337e08b088d8/osu.Framework/Graphics/Transforms/TargetGroupingTransformTracker.cs)：

- 每个属性各走各的轨。改透明度不影响正在走的缩放。
- 新动画开始时先读当前值，从那里接着走，旧的同类动画被移除。
- 只接位置，不接速度。因为常用曲线起步就快，看不出来。

## 全局节拍

[`BeatSyncedContainer`](https://github.com/ppy/osu/blob/2684b57ed98aa6b1439caf72923d07753188566e/osu.Game/Graphics/Containers/BeatSyncedContainer.cs)：

- 没有人广播一个"当前节拍值"。每个组件自己拿时钟和节拍参数去算。
- 音乐停了也不停，回落到每分钟 60 拍。所以那个值每时每刻都在。
- 可以提前触发（圆盘提前 60 毫秒），让动作的顶点落在拍子上。
- 拍子太短就自动翻倍（`MinimumBeatLength`），光标的下限是 300 毫秒。

圆盘每拍最多缩到 0.98，再用两拍回来；光标每拍从 0.7 淡到 0.4。

音乐的时间有抖动，`InterpolatingFramedClock` 用自己的时钟补间，误差每 50 毫秒减半，差太多（约 33 毫秒）才直接跳过去。

## 换画面

[`ScreenStack`](https://github.com/ppy/osu-framework/blob/25ba9ae63adbaeca622dcb18f002337e08b088d8/osu.Framework/Screens/ScreenStack.cs)：

- 新画面在后台加载，加载完才触发"进入"。
- 旧画面默认立刻走，空档由常驻的背景和圆盘撑着。也有开关可以改成等新的好了再走。
- 四个时刻：进入、被盖住、重新露出、退出。退出可以拦下来。
- 圆盘不属于任何一屏。每一屏只留一个空位（`LogoTrackingContainer` 里叫 Facade），圆盘飞过去跟着它。

我们的"脸"就是从这个空位的做法来的。

## 圆盘怎么和每一屏沟通

我们"锚点"的蓝本。

**每一屏有三个和它说话的时机**（[`OsuScreen.cs`](https://github.com/ppy/osu/blob/2684b57ed98aa6b1439caf72923d07753188566e/osu.Game/Screens/OsuScreen.cs#L259)）：它来了 `LogoArriving`，我被盖住了 `LogoSuspending`，我要走了 `LogoExiting`。

- 只有当前这一屏说的话算数，执行前会再查一遍。
- 一屏什么都不写，默认是让圆盘淡出、点了没反应。
- 来的时候等上一段动作走完再开始；走的时候直接打断上一段（[`AppendAnimatingAction`](https://github.com/ppy/osu/blob/2684b57ed98aa6b1439caf72923d07753188566e/osu.Game/Screens/Menu/OsuLogo.cs#L258)）。我们改成从当下的位置和速度接着走，不等。

**每一屏只留一个空位**（[`LogoTrackingContainer.cs`](https://github.com/ppy/osu/blob/2684b57ed98aa6b1439caf72923d07753188566e/osu.Game/Graphics/Containers/LogoTrackingContainer.cs)）。空位的大小由圆盘定，圆盘花一段时间追过去，之后一直贴着它。同一时刻只能被一个地方留住，两处都要就直接报错。

**它带头，别人跟着**（[`ButtonSystem.cs`](https://github.com/ppy/osu/blob/2684b57ed98aa6b1439caf72923d07753188566e/osu.Game/Screens/Menu/ButtonSystem.cs)）：

- 从正中到菜单：圆盘 200 毫秒走到左边；第 150 毫秒按钮开始展开；第 200 毫秒圆盘"撞"一下，顶栏出来。
- 从菜单回正中：按钮先收，约 150 毫秒后圆盘才走，用 800 毫秒慢慢回去。

**每种动各占一层**（[`OsuLogo.cs`](https://github.com/ppy/osu/blob/2684b57ed98aa6b1439caf72923d07753188566e/osu.Game/Screens/Menu/OsuLogo.cs#L45)）：悬停、弹跳、波纹、音量、节拍，一个容器套一个，各改各的缩放。

## 点圆盘之前，那几个按钮在干什么

他问的：点圆盘、右边四个展开之前，它们什么时候加载、什么时候渲染。2026-12-23 读的，同一个版本。

- **什么时候建。** 开场动画还在放，主菜单就在背后加载了（[`IntroScreen.cs`](https://github.com/ppy/osu/blob/2684b57ed98aa6b1439caf72923d07753188566e/osu.Game/Screens/Menu/IntroScreen.cs#L360)）。菜单一加载，四个按钮连同它们各自的下一级，一次全建好（[`ButtonSystem.cs`](https://github.com/ppy/osu/blob/2684b57ed98aa6b1439caf72923d07753188566e/osu.Game/Screens/Menu/ButtonSystem.cs)）。
- **藏着的时候。** 全透明、宽度是 0。引擎每一帧看一眼就跳过，不更新、不画，也不接点击（[`Drawable.cs`](https://github.com/ppy/osu-framework/blob/25ba9ae63adbaeca622dcb18f002337e08b088d8/osu.Framework/Graphics/Drawable.cs#L1342)）。
- **点下去。** 只改一个状态，不新建东西。圆盘先动，150 毫秒后每个按钮自己看"这一级有没有我"，有就展开。
- **下一屏不提前备。** 点"单人"，选歌页这时才新建（[`MainMenu.cs`](https://github.com/ppy/osu/blob/2684b57ed98aa6b1439caf72923d07753188566e/osu.Game/Screens/Menu/MainMenu.cs#L519)），在背后加载；菜单不等它，马上退场。同一屏不许推进去两次，所以每次都新建。
- **被点的按钮自己缩掉，不会长成下一页。** "点下去的东西不会被换掉"是我们自己加的要求，不是 osu 的做法。

**同一屏，从不同地方进来，写法不同。** 选歌页的圆盘（[`SongSelect.cs`](https://github.com/ppy/osu/blob/2684b57ed98aa6b1439caf72923d07753188566e/osu.Game/Screens/Select/SongSelect.cs#L792)）：从菜单进，圆盘在左边缩没，再从右下角长出来；从加载画面退回来，圆盘还亮着，才是用 400 毫秒飞过去的。

**从外面的链接进来**，不单独写一种：先关掉浮层，退到选歌页或主菜单，再照平常的路进（[`PerformFromMenuRunner.cs`](https://github.com/ppy/osu/blob/2684b57ed98aa6b1439caf72923d07753188566e/osu.Game/PerformFromMenuRunner.cs)）。

## 一屏卡片背后挂着大量内容，它怎么省

- [`DelayedLoadWrapper`](https://github.com/ppy/osu-framework/blob/25ba9ae63adbaeca622dcb18f002337e08b088d8/osu.Framework/Graphics/Containers/DelayedLoadWrapper.cs)：在屏幕上停够 500 毫秒才加载里面的内容（默认值）。
- [`DelayedLoadUnloadWrapper`](https://github.com/ppy/osu-framework/blob/25ba9ae63adbaeca622dcb18f002337e08b088d8/osu.Framework/Graphics/Containers/DelayedLoadUnloadWrapper.cs)：离开屏幕 1000 毫秒后卸掉（默认值）。
- `DrawablePool`：用过的对象回收再用。

## 协议

| 仓库 | 协议 | 能不能用 |
|---|---|---|
| ppy/osu、ppy/osu-framework | MIT | 能。移植了代码，发布的包里就要带原版权声明和协议全文 |
| ppy/osu-web（网站前端） | AGPL-3.0 | **不能抄进来** |
| ppy/osu-resources（图、声音、字体） | 多数是 CC-BY-NC 4.0，部分字体另有协议 | **不能带** |

"osu!" 和 "ppy" 是商标，osu 的 README 写明不在 MIT 授权之内，不能用在包名、组件名和宣传里。
