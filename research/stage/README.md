# 舞台

`Stage` 让 React 页面里的一个组件在换页时一直是同一个：DOM 节点、组件状态、输入框里的字、正在放的 CSS 动画都留着，从旧页的位置动到新页的位置。点了就动，不等新页；新页晚到，从眼下的位置转过去。途中可以随时再点，以最后一次为准。

动画交给浏览器的合成线程播放，动起来以后不靠主线程：主线程忙的时候偶尔多停一两帧，不会整段停住。例外写在[限制](#限制)里。

`Stage` 自己就是路由，用来代替 React Router、TanStack Router 这类库，不和它们一起用。不支持服务器渲染，不能用在 Next.js 里。

需要 React 19.2 以上、Chrome 133 以上，在 React 19.3、Chrome 159 上测过。Safari 和 Firefox 没有测过，也没有准备退路。

没有发布成包：把 `stage/` 和 `kernel/` 两个目录并排拷进项目，直接引用源码。没有别的依赖，不用另外引 CSS，没有 TypeScript 类型。

## 最小的例子

```html
<!doctype html>
<meta charset="utf-8">
<style>body { margin: 0 }</style>
<div id="root"></div>
<script type="module" src="/main.js"></script>
```

```jsx
// main.jsx
import { createRoot } from 'react-dom/client'
import { Spot, Stage, Thing } from './stage/react.jsx'

const Home = () => <main><a href="/song">打开</a><Spot of="cover" style={{ width: 320, height: 320 }} /></main>
const Song = () => <main><a href="/">返回</a><Spot of="cover" style={{ width: 96, height: 96 }} /></main>
const view = url => url.pathname === '/song' ? <Song /> : <Home />

createRoot(document.getElementById('root')).render(
  <Stage view={view}>
    <Thing id="cover"><img src="/cover.jpg" width="320" height="320" /></Thing>
  </Stage>
)
```

JSX 用自动引入的写法打包：

```bash
npx esbuild main.jsx --bundle --jsx=automatic --outfile=main.js
```

`Thing` 是会动的东西，`Spot` 是它在每一页里的位置。点“打开”，封面从 320 像素的 `Spot` 缩到 96 像素的 `Spot`；点“返回”，再回去。

服务器对 `/` 和 `/song` 要返回同一份 HTML，否则刷新 `/song` 会 404。

## 四种写法

### 每一页都可能用到的

`Thing` 直接写在 `Stage` 里，例如上面的封面。哪一页有它的 `Spot`，它就出现在哪一页；没有的页上淡掉，状态留着。

常驻的顶栏、播放条也这样写：每一页放一个 `Spot`，位置相同，换页时它不动。页面滚动时要它留在顶上，给 `Spot` 写 `position: 'sticky'`。

### 写在一页里，点中才借给下一页的

`Thing` 写在页里，例如列表里的一张卡片。它归这一页，读得到这一页的 context 和 props。

```jsx
import { createRoot } from 'react-dom/client'
import { Spot, Stage, Thing } from './stage/react.jsx'

const songs = [{ id: '1', name: '第一首' }, { id: '2', name: '第二首' }, { id: '3', name: '第三首' }]
const Cover = ({ song }) => <img src={`/covers/${song.id}.jpg`} alt={song.name} style={{ display: 'block', width: '100%', aspectRatio: 1 }} />

const List = () => (
  <ul>
    {songs.map(song => (
      <li key={song.id} style={{ width: 120 }}>
        <Thing id={'song-' + song.id}>
          <a href={'/songs/' + song.id} style={{ display: 'block' }}><Cover song={song} /></a>
        </Thing>
      </li>
    ))}
  </ul>
)
const Detail = ({ song }) => (
  <main>
    <a href="/">返回</a>
    <Spot of={'song-' + song.id} style={{ width: 480, height: 480 }}><Cover song={song} /></Spot>
  </main>
)
const view = url => {
  const song = songs.find(song => url.pathname === '/songs/' + song.id)
  return song ? <Detail song={song} /> : <List />
}

createRoot(document.getElementById('root')).render(<Stage view={view} />)
```

点一张卡片，它飞到下一页同名的 `Spot`，列表里留着一样大的空；返回时回到原处。

链接写在 `Thing` 里面，点下去卡片当场就动，在它里面的点击事件中调用 `navigation.navigate()` 也一样。从别处去 `/songs/2`（旁边的按钮、浏览器的“前进”），等新页到了，列表里那张再出发；列表已经看不见的，直接在 `Spot` 里淡入。

`Spot` 里的 `Cover` 是替身，只在列表那一页没有去过时显示，例如直接打开 `/songs/2`。替身不缩放。这时返回，没有飞回去的动画。

卡片借出去以后仍然属于列表那一页：点击照样往那一页冒泡，那一页的 effect 也不停，直到卡片还回去。

### 点开变成整页的

```jsx
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Door, Spot, Stage } from './stage/react.jsx'
import './song.css'

const songs = [{ id: '1', name: '第一首' }, { id: '2', name: '第二首' }, { id: '3', name: '第三首' }]

function Song({ song }) {
  const [note, write] = useState('')
  return (
    <article className="song">
      <img src={`/covers/${song.id}.jpg`} alt="" />
      <h2>{song.name}</h2>
      <input value={note} onChange={e => write(e.target.value)} placeholder="写一句" />
    </article>
  )
}

const List = () => (
  <main className="list">
    {songs.map(song => <Door key={song.id} id={song.id} href={'/songs/' + song.id} className="card"><Song song={song} /></Door>)}
  </main>
)
const Detail = ({ song }) => (
  <main>
    <a href="/">返回</a>
    <Spot of={song.id}><Song song={song} /></Spot>
    <p>歌词</p>
  </main>
)
const view = url => {
  const song = songs.find(song => url.pathname === '/songs/' + song.id)
  return song ? <Detail song={song} /> : <List />
}

createRoot(document.getElementById('root')).render(<Stage view={view} />)
```

```css
/* song.css */
.list { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px }
.card { overflow: hidden; background: #fff; border: 1px solid #ddd; border-radius: 20px }
.song { display: grid; gap: 8px }
.song img { width: 100%; aspect-ratio: 4 / 3; object-fit: cover }
.song h2 { font-size: 20px }

[data-spot] .song { grid-template-columns: 360px 1fr; align-items: center }
[data-spot] .song img { grid-row: span 2; aspect-ratio: 1; border-radius: 16px }
[data-spot] .song h2 { font-size: 54px }
```

点一张卡片，它从自己的位置长成整页，里面的内容走到 `Spot`；返回时收回卡片。卡片里和整页里的 `Song` 是同一个：DOM 节点、状态、写了一半的字、正在放的 CSS 动画都在。

两种排法都由 CSS 写。坐在整页里的，外面有 `data-spot`；在卡片里的，外面有 `data-door`。两头的差别由 `Stage` 补上：

- 只是换了地方的，挪过去。
- 换了字号、换了行数的，旧的淡掉，新的淡进来，走同一条路。
- 换了长宽比的图片，边走边改裁切，图不拉变形。
- 只在一头有的，淡掉，或者淡进来。

整页还没渲染好，卡片照样马上长大；`Spot` 到了，里面的内容再走过去。整页里可以再放别的 `Door`，几张可以同时在路上，随时能点别的、能返回。正在收回的那一张，再点它一下，从眼下的样子掉头长大。

直接打开 `/songs/1` 的，`Spot` 里显示的是替身，返回时没有收回去的动画。

### 页里开开关关的一块

```jsx
import { useState } from 'react'
import { Panel } from './stage/react.jsx'

export function Menu() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button onClick={() => setOpen(!open)}>菜单</button>
      <Panel open={open}>菜单的内容</Panel>
    </>
  )
}
```

`Panel` 也要写在 `Stage` 里面。打开时马上占位置，别的内容让开，它自己淡入；关上时马上让出位置，自己在原处淡掉。关上以后状态留着。

## 新页来得晚的时候

| 点下去的时候 | 会怎样 |
|---|---|
| 新页已经提前渲染好 | 直接去它的 `Spot` |
| 新页没到，但这一页或同一种页去过 | 先朝上次的位置走；新页到了，`Spot` 不在那里的，从眼下的位置和速度转过去 |
| 新页没到，也没去过 | 被点的 `Thing` 和主视觉（`role` 写成 `'anchor'` 的）原地弹一下；新页到了，朝 `Spot` 走 |
| 新页到了，里面没有它的 `Spot` | 原地淡掉，下次出现还是同一个 |

新页到了以后，又来的内容把 `Spot` 顶开，`Thing` 跟着滑过去。改窗口大小时直接跟上，不滑。

新页先显示“加载中”、数据来了再显示内容的，要让 `Stage` 知道 `Spot` 还没来，两种写法选一种：

- “加载中”里也放同一个 `Spot`。`Thing` 先去那里，内容来了再跟着挪。
- 给加载中的那一块写 `aria-busy="true"`，在页里哪一层都行，内容来了去掉。`Thing` 等 `Spot` 出现再走。

两种都没写的，这一页或同一种页去过，先朝上次的位置走，点下去 800 毫秒后还没有 `Spot` 就淡掉；没去过，当场淡掉。

用 `use()` 让整页挂起的不用写，`Stage` 会等，等的时候这一页是空的。要在等的时候显示内容，在页里套一层 `<Suspense>`，`fallback` 照上面两种写。

没去过、也没有提前渲染的页，要整页排完版才知道 `Spot` 在哪。列表很长的，给每一项写上大概的高度，屏幕外的先不排：

```css
li { content-visibility: auto; contain-intrinsic-size: auto 150px }
```

500 张卡片的一页，点下去到开始飞从 83 毫秒降到 47 毫秒（M4 MacBook Air，2026-12-26）。这样写以后，伸到这一项外面的阴影会被裁掉。

## 组件

### `<Stage>`

默认占满一屏（`100dvh`）。每一页在自己的盒子里滚动，`window.scrollY` 一直是 0。`kind`、`keep`、`ahead`、`manners` 只在第一次渲染时读，`slow` 随时能改。

| 属性 | 类型 | 默认 | 说明 |
|---|---|---|---|
| `view` | `(url: URL) => ReactNode` | 必填 | 返回这个网址的页面。返回 `null` 的网址不归 `Stage`，点了由浏览器照常打开。写在组件外面，或者用 `useCallback` 包住：每次都传新函数，留着的页会全部重新渲染 |
| `children` | `ReactNode` | 无 | 每一页都可能用到的 `Thing`，以及不显示内容的组件。别的内容会被页盖住 |
| `ahead` | `boolean` | `true` | 提前渲染要去的页：动画都停下 400 毫秒后，渲染眼前看得见的链接，多于 6 个就不渲染；指到、聚焦到、按下一个链接时，渲染那一个。渲染时发出的请求会真的发出去，effect 不执行。要自己挑哪些页，设成 `false`，再调用 `prepare()` |
| `keep` | `number` | `5` | 去过的页，除了眼前这页最多留几页，多出来的拆掉，下次重新渲染。提前渲染、还没去过的另算，最多 6 页 |
| `kind` | `(pathname: string) => string` | 忽略每一段里从第一个数字起的部分 | 哪些网址算同一种页：返回的字符串相同就是同一种。默认 `/songs/12` 和 `/songs/7` 是同一种，`/songs/12` 没去过时，先朝 `/songs/7` 里的位置走 |
| `manners` | `object` | 见下表 | 进场和退场的样子，只写要改的几项 |
| `slow` | `number` | `1` | 放慢几倍，调动效的时候用。随时能改，正在动的不跳 |
| 其余 | `div` 的属性 | 无 | 落在最外层的 `<div>` 上。旁边还有别的版面时，在这里写大小，例如 `style={{ height: '100%' }}` |

| `manners` 里的 | 默认 | 说明 |
|---|---|---|
| `page` | `12` | 页进来时从下面多少像素浮上来，离开时往上走同样多；浏览器后退时方向相反 |
| `after` | `50` | 点下去多少毫秒以后新页进来。新页到得比这晚的，到了就进来 |
| `answer` | `0.06` | 不知道去哪时原地弹一下，最多缩小多少，`0.06` 是 6% |
| `gone` | `0.96` | `Thing` 淡掉时缩小到几倍；淡入时从这个倍数放大到 1 倍 |
| `panel` | `12` | `Panel` 打开时从下面多少像素浮上来，关上时往下走同样多 |
| `head` | `50` | 最先动的走多少毫秒以后，别的才开始动 |
| `speed` | `6` | 离最先动的越远，出发越晚：每毫秒往外传多少像素 |
| `cap` | `160` | 最晚的在多少毫秒内出发 |

### `<Thing>`

| 属性 | 类型 | 默认 | 说明 |
|---|---|---|---|
| `id` | `string` | 必填 | 名字。一页里不能重复，也不能和直接写在 `Stage` 里的重名；不同的页可以用同一个 |
| `role` | `string` | `'primary'` | 几样一起动时谁先动，见下表 |
| `children` | `ReactNode` | 必填 | 写在页里的 `Thing` 只能放一个根元素 |

被点的 `Thing` 总是马上动。其余的看 `role`：

| `role` | 说明 |
|---|---|
| `'anchor'` | 整页的主视觉。要动时最先动，飞的时候盖在别的上面 |
| `'primary'` | 主要内容。`anchor` 不动、被点的也不是 `Thing` 时，离画面中心最近的一个最先动 |
| `'secondary'` | 次要内容、控件。按离最先动的有多远，依次出发 |
| `'backdrop'` | 背景。不排先后，马上动 |

### `<Door>`

写在页里，点开变成整页的卡片。

| 属性 | 类型 | 默认 | 说明 |
|---|---|---|---|
| `id` | `string` | 必填 | 名字，和整页里 `Spot` 的 `of` 对上。一页里不能重复 |
| `href` | `string` | 必填 | 点开是哪一页 |
| `label` | `string` | 里面第一个标题，没有标题就取开头 80 个字 | 链接的名字，读屏软件念的 |
| `children` | `ReactNode` | 必填 | 卡片里的内容，和 `Spot` 里写同一个组件 |
| 其余 | `div` 的属性 | 无 | 落在卡片最外层的 `<div>` 上。底色、边框、圆角写在这里，展开时由 `Stage` 照着画 |

里面的链接、按钮、输入框、`label`、音频和视频，以及带 `role="button"`、`role="switch"`、`role="slider"`、`tabindex`、`contenteditable` 的元素照常能点，点在别处都算点开。

### `<Spot>`

| 属性 | 类型 | 默认 | 说明 |
|---|---|---|---|
| `of` | `string` | 必填 | 放哪个 `Thing` 或 `Door`。一页里有两个同名的，用排在后面的 |
| `children` | `ReactNode` | 无 | 替身，`Thing` 或 `Door` 的内容不在时显示 |
| `ref` | `Ref<HTMLDivElement>` | 无 | `Spot` 的 `<div>` |
| 其余 | `div` 的属性 | 无 | 落在 `Spot` 的 `<div>` 上，例如 `className`、`style`、`onClick` |

大小和排法写在 `className` 或 `style` 里。`Door` 的内容坐进来，照 `Spot` 的宽度重新排版，不缩放。`Thing` 保持比例，缩放到放得下的最大，居中。用的是 CSS 的 `scale`，不重新排版，字和圆角跟着一起放大，停稳以后字是清楚的。没写大小的 `Spot`，和 `Thing` 本来的大小一样。大小是 0 的、在 `inert` 元素里的 `Spot` 当作没有。

`Spot` 上的点击事件，点它里面的 `Thing` 时触发，所以同一个 `Thing` 可以在不同的页做不同的事。支持 `onClick`、`onDoubleClick`、`onContextMenu`、`onPointerDown`、`onPointerUp`、`onPointerOver`、`onPointerOut`、`onKeyDown`、`onKeyUp`。这些事件不往 `Spot` 的外层冒泡。

### `<Panel>`

| 属性 | 类型 | 默认 | 说明 |
|---|---|---|---|
| `open` | `boolean` | 必填 | 开着还是关着 |
| `children` | `ReactNode` | 必填 | 内容 |
| 其余 | `div` 的属性 | 无 | 落在直接包着内容的 `<div>` 上 |

### `useStage()`

在 `Stage` 里面的组件中调用，返回：

| 名称 | 说明 |
|---|---|
| `prepare(url)` | 提前渲染一页。`url` 是字符串或 `URL` |
| `cell(id, name)` | 一个 `Thing` 的一项属性，用来挂规则。`name` 可以是 `x`、`y`（像素）、`scale`、`scaleX`、`scaleY`（1 是原样）、`rotate`（度）、`opacity`（0 到 1）、`brightness`（1 是原样）。写在页里的 `Thing` 还回去以后，取到的作废，要重新取 |
| `E` | 内核的 `Engine`，用法见[内核](../kernel/README.md#三用法) |

## 跟着别的值动

规则加在 `Stage` 算出来的位置和大小之外，有三种：`add` 加，`mul` 乘，`clamp` 夹在 `fn` 返回的 `[下限, 上限]` 之间。下面让封面每 500 毫秒一起一伏：

```jsx
// pulse.jsx
import { useEffect } from 'react'
import { cycle } from './kernel/motion.js'
import { useStage } from './stage/react.jsx'

export function Pulse() {
  const stage = useStage()
  useEffect(() => {
    const action = stage.E.begin({ purpose: 'decor' }), beat = stage.E.value('beat')
    action.feed(beat, cycle(500, p => Math.cos(2 * Math.PI * p)))
    action.rule({ on: stage.cell('cover', 'scale'), op: 'mul', inputs: [beat], fn: b => 1 + 0.02 * b })
    return () => action.end()
  }, [stage])
  return null
}
```

把 `<Pulse />` 放进 `Stage`，和封面的 `Thing` 并排。

规则读的值能提前算出来时（例如 `cycle`），动画照样由合成线程播放。读的是音量这类现场的值时（写法见[内核](../kernel/README.md#三用法)），这一项在主线程上逐帧算，主线程忙的时候会停。

## 路由、滚动和焦点

- 归 `Stage` 的：普通的 `<a href>`、`navigation.navigate()`、前进、后退、用 GET 提交的表单。
- 照浏览器原来的：别的网站、`target="_blank"`、带 `download` 的链接、同一页里只改 `#` 的、刷新、用 POST 提交的表单，以及 `view` 返回 `null` 的网址。
- 网址里的参数，从 `view` 收到的 `URL` 里取，用 props 往下传。
- 换网址不留历史，用 `navigation.navigate(url, { history: 'replace' })`。
- 拦下一次离开（例如表单没有保存），在 `navigation` 的 `navigate` 事件里调用 `preventDefault()`。
- 只改查询参数的还是同一页，不重新挂载，`view` 收到新的 `URL`。
- 标题写在各页自己的 `<title>` 里，跟着眼前的页变。
- 每一页记住自己的滚动位置，后退和点链接回去都在原处。网址带 `#` 的，滚到那个元素。
- 滚动的盒子是页面最外层元素的父元素，要监听 `scroll` 就监听它。`scrollIntoView()` 和 `IntersectionObserver` 照常用。
- 换页后焦点移到新页，回来时移回离开前的元素。焦点在直接写在 `Stage` 里的 `Thing` 上时不动。

## 藏起来的页

离开的页不拆，状态留着，effect 停掉，回来时重新执行，和 React 的 [`Activity`](https://react.dev/reference/react/Activity) 一样。没有页要用的 `Thing`、关上的 `Panel` 也是这样。要一直运行的（例如播放音乐）写在 `Stage` 外面。

一页渲染时抛错，只空那一页，错误照常打印，下次进来重新渲染。要显示提示，在页里写自己的错误边界。

系统开了“减少动态效果”时，`Thing` 和页不移动，直接到位，只留淡入淡出；`purpose: 'decor'` 的规则停掉。

## 限制

| 情形 | 会怎样 |
|---|---|
| 提前渲染的页里写了 `autoFocus` | 不起作用。在 effect 里调用 `focus()` |
| 借出去的卡片，样式靠外层的选择器（`.list .card`） | 借出去时失效。样式写在卡片自己身上。从外层继承来的字体、颜色、行高和 CSS 变量不受影响 |
| 直接写在 `Stage` 里的 `Thing`，字体和颜色靠继承 | 停在页里时继承那一页的，飞的时候继承 `Stage` 外面的。写在它自己身上 |
| 借出去的卡片在原来那页被删了 | 淡掉。`Door` 展开着的，换成替身留在整页里 |
| 写在 `Door`、`Spot` 上，靠 `.card > *` 这类选择器排里面的内容（例如 Tailwind 的 `space-y-*`） | 不起作用，中间隔着一层 `Stage` 的盒子。用 `gap`，或者写在自己的组件里 |
| `Spot` 上的点击事件，里面坐的是 `Door` 的内容 | 不触发。写在内容自己身上 |
| `Door` 的底色写在里面那一层上 | 展开时底色跟着内容走，不跟着整页长大。写在 `Door` 上 |
| `Door` 有阴影 | 展开和收回的路上不画 |
| 整页里晚到的内容把 `Spot` 顶开 | `Spot` 里的滑过去，整页其余的内容当场换位置 |
| `Thing`、`Door` 里面再放 `Thing`、`Door` 或 `Spot` | 不支持 |
| 一个网页里放两个 `Stage` | 不支持，两个都会接管链接 |
| 一次开始的动画超过 48 项（一个 `Thing` 的位置、大小、透明度各算一项） | 主线程忙的时候，只有最先动的和被点的不停，别的停住，忙完接着走 |
| 大小或透明度变到一半又改了终点，这时主线程停了 48 毫秒以上 | 大小或透明度会跳一下，位置不会 |
| `Door` 开到一半又改主意，这时主线程停了 48 毫秒以上 | 里面的图和字会跳一下，框不会 |
