# 研究

论文、内核、实验和数据放在一起，改一处能从头重跑到 PDF。论文讲一个网页怎样像一个东西那样协调地运转；换页只是其中一个例子。

| 目录 | 是什么 |
|---|---|
| [paper](paper) | 论文，ACM 模板。`cd paper && make` 重建表格并编译成 `main.pdf`（要装 tectonic）。[骨架](paper/骨架.md)是下一版要说什么、每一节靠哪个实验；[论断对照](paper/论断对照.md)记每条论断的证据在哪，验过没有 |
| [kernel](kernel/README.md) | 最小内核，不认识 React，也不认识“页”。定义和用法在它的 README。`node --test kernel/test/*.test.mjs`。眼下是第 5 版，每一版改了什么、哪些数是哪一版量的，记在[版本](kernel/版本.md)；论文第 4 到 6 节照第 2 版写，原样在 [kernel-v2](kernel-v2) |
| [stage](stage/README.md) | 舞台：把内核接进 React 的那一层，管换页时不拆的东西几时出现、坐在哪、几时拆。`stage.js` 不认识 React，`react.jsx` 是接头。怎么用写在它的 README |
| [experiments](experiments) | 实验，一个问题一个脚本，[怎么做](experiments/README.md)写在里面。00 是量具，01 到 11 是单项，20 到 25 验新骨架的论断，26 和原生、React、Motion 比开销，27 试落点晚到时改终点跳不跳，28 用一个圆盘加四个按钮验舞台，29 让没见过引擎的 AI 只看手册搭一个应用（正在做），30 试卡片点开长成整页 |
| [datasets](datasets) | 实验写出来的数，论文的表从这里生成，不手填。[superseded](datasets/superseded/README.md) 里是作废的，不参与出表 |
| [analysis](analysis) | `build.py`：数据变成表格和正文里的数字，每个新实验一个 `more/<编号>.py`。缺数据的地方会印红字，不会空着或编一个。`timeline.mjs` 出第 5 节的示意图 |
| [literature](literature) | 文献笔记，包括哪些说法站不住 |
| [research-log](research-log) | 按天记：假设、改主意的地方、作废的数据 |
| [prototype](prototype) | 换页的骨架引擎，实验 10 用的，早于现在的内核 |
| [paper-v0-transition](paper-v0-transition) | 旧稿，只讲换页的第一帧。留着对照，不再改 |

录制和分析用的工具在 [benchmarks](../benchmarks/README.md)。
