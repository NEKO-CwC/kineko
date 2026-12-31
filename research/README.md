# 研究

实验、数据和文献笔记。要回答的是：网页上的东西怎样不等渲染做完就动起来，晚到的都当作途中改了一次去处；换页只是其中一个例子。引擎的正文在 [`src/`](../src)。照这些写的论文在 [paper](paper/README.md)，写的是内核第 8 版。

| 目录 | 是什么 |
|---|---|
| [kernel](kernel/README.md) | 内核的定义、保证和单元测试，正文在 `src/kernel/`。不认识 React，也不认识“页”。`node --test kernel/test/*.test.mjs`。眼下是第 10 版，每一版改了什么、哪些数是哪一版量的，记在[版本](kernel/版本.md) |
| [stage](stage/README.md) | 舞台里面怎么运转，正文在 `src/stage/` 和 `src/react.js`。改引擎以前看。怎么用在[使用文档](../docs/使用文档.md) |
| [experiments](experiments) | 实验，一个问题一个脚本，[怎么做](experiments/README.md)写在里面。00 是量具，01 到 11 是单项，20 到 25 验新骨架的论断，26 和原生、React、Motion 比开销，27 试落点晚到时改终点跳不跳，28 用一个圆盘加四个按钮验舞台，29 让没见过引擎的 AI 只看手册搭一个应用，30 试卡片点开长成整页 |
| [datasets](datasets) | 实验写出来的数，论文的表从这里生成，不手填。[superseded](datasets/superseded/README.md) 里是作废的，不参与出表 |
| [analysis](analysis) | `build.py`：数据变成论文的表格和正文里的数字，写进 `paper/`，没有这个目录就自己建；每个新实验一个 `more/<编号>.py`。缺数据的地方会印红字，不会空着或编一个。`timeline.mjs` 出第 5 节的示意图 |
| [literature](literature) | 文献笔记，包括哪些说法站不住 |
| [research-log](research-log) | 按天记：假设、改主意的地方、作废的数据 |
| [prototype](prototype) | 换页的骨架引擎，实验 10 用的，早于现在的内核 |
| [kernel-v2](kernel-v2) | 内核第 2 版，早先的论断靠它量。留着对照，不再改 |

录制和分析用的工具在 [benchmarks](../benchmarks/README.md)。
