# 实验怎么做（写实验的人先读这一页）

一个实验只回答一个问题，在空白页上做，不用任何现成的演示页，也不碰引擎源码。结论只有三种：通、有条件地通（条件写清）、不通。

## 工具

`benchmarks/src/lab.mjs`，Node 20 以上。起浏览器一律经过它或 `benchmarks/src/chrome.mjs`，不要自己起：这两处会保证 Chrome 是原生的，不是由系统翻译着跑的。

```js
import { lab, sleep, median } from '../../benchmarks/src/lab.mjs'
const L = await lab()                       // 无头，1280×800，2 倍屏，60 Hz 的刷新信号稳定。{ headless: false } 是接真屏幕的窗口，会抢一下前台，非用不可再用
try {
  const r = await L.run('短名', {
    html: '<style>…</style>…<script>…</script>',   // 整个页面写在这里
    reps: 6, warm: 5,                               // 前 5 遍热身，名字带“热身 ”，不算数。热身在开录之前做完，只留一遍在开录之后
    setup: async page => {},                        // 每个页面一次，page 是 puppeteer 的 Page
    each: async (page, step, i) => {                // 每一遍
      await step('点开')                            // 打一个记号；从这个记号到下一个记号算一段
      await page.mouse.click(300, 300); await sleep(400)
      await step('静'); await sleep(200)
    },
  })
  r.of('点开')              // 每一遍这一段的结果
  r.帧                      // 每个刷新信号一行
} finally { await L.close() }
```

`of(名)` 里每一段有（毫秒）：`主线程` 合计、`分类`（脚本、样式、排版、预绘、绘制、分层、提交、回收、其他）、`最长`（最长的五个任务，各带分类和函数名）、`到第一帧`（记号之后，第一次带着主线程新内容上屏）、`合成线程`、`光栅化`、`解码`、`出图`、`GPU进程`、`等显卡`、`次数`（样式、排版、预绘、绘制、提交、图块：[次数, 合计毫秒, 最大一次的元素数]）、`帧`（共、好、丢、缺主线程、空闲、谁拖的）。
每个刷新信号一行：`t`、`状态`、`谁`、`出屏`、`主线程` 分类……
要更准的起点，就在页面的事件处理函数第一行 `performance.mark('go:点开')`，外面不再 step 同名的。页面里的 `performance.measure` 会出现在 `r.量`。
要逐帧看画面：`categories` 里加 `disabled-by-default-devtools.screenshot`，而且录制要从页面那条会话发起（写法见 `02-commit-cost.mjs` 的 `film`），从浏览器会话发起的一张截图也没有。每个上屏的帧有一张 `Screenshot`（base64 的 JPEG，带时刻，最长边 500 像素）。一次录制最多存 450 张，满 60 帧时是 7.5 秒，再往后的悄悄丢掉，不报错；更长的分几遍录。原始事件用 `load(file)`（`benchmarks/src/analyse.mjs`）读，文件是 `r.dir + '/trace.json.gz'`。

`lab()` 会排队：同一时刻只有一个实验在量，免得互相干扰。所以每次 run 控制在 15 秒内，用完马上 `close()`；想清楚再跑，不要一直占着。调页面、只看对不对的时候用 `lab({ alone: false })`。

## 规矩

- 取中位数，同时给最小和最大。写明日期、机器（M4 MacBook Air，用电池还是插电；两种不混着比）、Chrome 159、有头还是无头、窗口大小。
- 结果和预期不合，先怀疑实验，再怀疑结论：换一种办法再量一次。拿不准就写拿不准。
- 不改 `benchmarks/src/` 里别人的文件；发现工具有错，把错写在交回的话里。
- 不装东西，不连外网。只关自己开的浏览器。

## 交三样

1. `research/experiments/<编号-短名>.mjs`：能一条命令重跑，把整理好的数写进 `research/datasets/<编号-短名>.json`（扁平的数组，一行一个条件，字段名用英文，带单位，如 `first_frame_ms`）。
2. `research/experiments/<编号-短名>.md`：40 行以内。问题、做法一句话、一张结果表、结论（通／有条件地通／不通）、它决定了设计里的什么、没量到的。
3. 交回的话：10 行以内，先说结论和最关键的三个数。
