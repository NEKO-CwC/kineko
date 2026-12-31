# 论文

*Motion on the Web Need Not Wait for Rendering: Setting Out Before the Destination Is Laid Out*，工作稿，2026 年 12 月。直接看 [main.pdf](main.pdf)。

论文写的是标签 [`kernel-v8`](https://github.com/NEKO-CwC/kineko/tree/kernel-v8) 的引擎，和现在的代码有几处不同，列在 PDF 正文最前面。实验数据来自内核第 2 到第 8 版，每一项是哪一版、哪台机器量的，见附录的表。

编译需要 [tectonic](https://tectonic-typesetting.github.io)：

```bash
make
```

`tables/` 由 [build.py](../analysis/build.py) 从[数据](../datasets)生成，其中引擎的行数和写死的参数读自 `src/`。`make tables` 读的是当前的 `src/`，要得到论文里的数，先把 `src/` 换成 `kernel-v8` 的。
