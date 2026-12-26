# 25 给第 4 到 6 节的论断找反例

2026-12-24。纯计算，Node 26.14，假时钟，对着真的内核跑，不到一秒。重跑：`node research/experiments/25-counterexamples.mjs`，每条打印自己的数，哪条不再复现就打 ✗。
内核 sha256 前 12 位：motion aa412f11735f，model 9237e11c6f2c，compile 5d26963c66c0，run db1f2cbfea63，coordinate 68d7df77c232，idle bb6cbc95bd44。内核一个字没改；是程序错的，只在这里报。

**结论：推翻 14 条，要加条件 15 条，没推翻 6 组。** 打断的命题（prop:interrupt）位置那半、出发次序（prop:order）的前三条、一起掉头（prop:overtake）都站得住；站不住的多是命题后面顺手推广的那句话，和规则函数自己出错的几条路。英文是可以直接放进正文的半句。

## 第 4 节

| 论断 | 判 | 复现，和该加或该改的半句 |
|---|---|---|
| 默认的换规则接住位置和速度，差的退到零（eq:residual）；值换来源也一样 | 推翻（M1） | ±10 px 的方波规则，在它跳之前 0.1 ms 撤掉，画面冲到 3145 px；随机时刻撤 4000 次，9 次冲过 100 px。节拍的相位换来源，赶在归零前 0.1 ms，相位掉到 −157。速度是拿 0.5 ms 的差分估的，跨过一跳就没有意义。*provided that $y$ and $F'$ are differentiable just after $t_0$; a rule that jumps there gives the residual a meaningless velocity* |
| “a handle must not leave its track even for one frame”，标 immediate 就行 | 推翻（M2） | 夹在 0 到 100，一直没动它；途中默认地撤掉另一条 −60 的规则，画面冲出边界 104 px。*The mark protects only the change it is given to: a later continuous change to any other rule of the cell can carry the picture past a limit that has been in force all along. A limit that must hold in every frame belongs in $D$ as well* |
| 一批里有一条失败，一条都不生效 | 推翻（M8） | 三条路：里层一批失败、错被外层接住，前半条照样生效；规则函数要到以后的输入才抛错，编关键帧时抛出来，账上已经全部生效，页面没写；失败的一批碰过现场的来源，退回以后它的叫醒断了，来源给 80，画面停在 50。*This covers failures at the moment of the change, and not an exception that a rule raises only for later inputs* |
| 动作结束，它的东西一起撤走 | 推翻（M9） | 规则函数会抛错以后，`end()` 自己也抛，动作永远结束不了；规则算出 NaN 时结束，这一格一分钟后还是 NaN；循环里抛一次，整页的循环再也不醒，别的元素也停。*provided that its rules can still be evaluated* |
| “residuals do not accumulate” | 加条件（M3） | 10 px、每秒 10 次的抖动：撤一次，残差从 0.6 长到 16.9 px；踩着点开关 41 次，到 71.9 px；正好在过零点撤，一点不记，速度当场断。*Their number does not grow, but their size can: a residual inherits the velocity of what it replaces. If the contributions are constant, the picture stays between the results of the rule sets involved* |
| 夹子边上反悔，内核避开 windup | 加条件（M4） | 值域 D 当边：123 ms 才动（写成夹子 16 ms）；夹子在下游、打断的是上游的值：215 ms 才动（同一格 11 ms）。*if the limit is a rule on the interrupted cell itself; the domain $D$ and limits further downstream are not covered* |
| 新基准从旧的位置和速度出发；出发以前照旧的走 | 加条件（M5） | 手指 1 px/ms，松手不给速度，速度断到 0；现场的来源换成延迟的终点，停在最后读到的数，100 ms 后差 100 px；露出来的下一个占用是现场的，延迟不起作用。*A live base has no known velocity and no known future: the new base starts at rest unless a velocity is stated, and the cell is held at its last reading until the departure. A delay has no effect if the next claim is live* |
| prop:interrupt：自变量不在边上，速度就连续 | 加条件（M6） | 窗口缩到比东西还窄，两条边撞上；自变量离边 100 px，速度从 +1 变 −1 px/ms。*and no two bounds of $C$ coincide at $t_0$* |
| 登记时查圈，规则就不会互相震荡；released 以后一生就结束 | 加条件（M10） | 现场的来源去读画面，查不到，60 帧闪 59 次。*The check covers declared inputs; a live source that reads the page back can still close a loop.* release 以后旧的还能 attach、还能动，不留记录，和同一个 key 的新元素在一个节点上抢 |
| 跟手的贡献不许延迟 | 加条件（M11） | 两个同级动作轮着喂同一格，手指 1 px/ms，落后 151 px，追不上。*as long as one action supplies it* |
| prop:change：M′ ≠ 0 时，像是 C′ 和 D 都允许的区间 | 加条件（M12） | [0, 100] 和 [150, 200]：不管基准取多少都是 150。*if these intervals meet; otherwise the image is a single point and the earlier limit is violated for good* |

## 第 5 节

| 论断 | 判 | 复现，和该加或该改的半句 |
|---|---|---|
| “Replacing the policy”：换一套协调函数，“反悔”那几句照样成立，因为是内核的性质 | 推翻（C1） | 函数给在动的东西 160 ms 延迟：反悔时在 93 px，还朝作废的终点跑到 257 px（马上掉头只到 118）。前一小节自己说的“早先的版本”就是这个反例。*Only Proposition~\ref{prop:interrupt} is a property of the kernel. The statements on changes of mind are properties of our policy, which lets everything that moves depart at once, and have to be shown again for a new one* |
| “Reactions of the whole page”：读同一个数的，什么时候加入都散不开 | 推翻（M7） | 整场挪了 40 px 时另一样才加入：差 40 px，475 ms 后才到 1% 以内。和 prop:change 冲突。*An element that joins later is the exception: it either jumps into line or approaches the others while its residual fades* |
| prop:order（iv）：一组的同时出发 | 推翻（C4） | 组里有一样是背景：卡片等 137.5 ms，它的底 0 ms 就走。*(iv) the members of a group, none of which is a backdrop, depart at the same instant*，或者改 `coordinate.js` |
| 主视觉的位置或去留要变才由它带头 | 推翻（C5） | 它这次不变，只是上一次还没停稳，带头的仍是它；按钮旁边的列表等 160 ms，本该 64 ms。*or if it is still moving from an earlier change* |
| 让位的不会压在别的东西上 | 推翻（C7） | 没有空位时，控件挪过去正好压在一块次要内容上。*A control may be placed over other content if there is no free position* |
| 没有一样还朝作废的终点走 | 加条件（C2） | 第二次改动只写了函数点到名的，还没出发、前后位置一样的那样没写到：照样到点出发，永远停在作废的 200 px。`23-stage` 每次把全部东西的终点写上，在那里成立；直接用 `perform` 的不一定。*provided that every change states the targets of all elements, including those it does not move* |
| 最晚 c 以后，全部都在往新终点去 | 加条件（C3） | 每 33 ms 换一次终点（按住方向键），2 秒里带头的走到 205 px，等波的一直是 0。间隔小于 50 ms，等的一样都不动。*within $c$ of the last change; under a run of changes closer together than its delay, a waiting element does not move at all* |
| 小场面里，加减别的东西不改变延迟 | 加条件（C6） | 加一样离中心更近的，带头的换了，75 ms 变 129 ms。*as long as the leader stays the same* |
| “No element overtakes another” | 加条件（C8） | 都走 300 px，200 ms 时后面的已经跑到前面 158 px。*in progress; on the screen, elements can still pass each other* |

## 第 6 节

| 论断 | 判 | 复现，和该加或该改的半句 |
|---|---|---|
| 准备的好处是阶梯函数，3 ms 减到 1 ms 看不出来（eq:missed） | 推翻（X3） | 式子当改动总在刷新刚开始时到。到的时刻随机时，平均晚的刷新数正好是 (R + o)/T，是直线：160 Hz、o 取 1 ms，3 减到 1 平均省 0.32 次刷新，7 减到 3 省 0.64 次。实验 01 里同一阶的第一帧自己就差出近一次刷新（8.3–21.7 ms）。*for a change that arrives at the start of a refresh interval. Over random arrivals the expected number of missed refreshes is $(R+o)/T$, which is linear in $R$*；“按刷新数排名”跟着要改 |
| 共用一个钟，什么关系都保得住 | 推翻（X1） | 在半径 100 的圆上转：停 200 ms 半径不变，停 1000 ms 塌到 43。*for pauses of up to 400\ms{}; what exceeds this is absorbed by the residual of each cell, and relations that are not linear are broken until it has faded* |
| 主线程上的格子一帧只在同一个时刻算一次 | 推翻（X2） | 循环跑完、画出来以前又有改动（后面的 rAF 回调、ResizeObserver）：碰到的按那一刻重写，同一帧里两样差 41 px。*A change made after the loop has run is drawn at its own time, so that for one frame the cells it touches are ahead of the others* |
| 几个周期用公倍数，一段放到底 | 推翻（X4） | 每分钟 128 拍加 3 秒的呼吸：没有够小的公倍数，一直续约。*if they have one below 12 s; otherwise the last case applies*。程序错：100 ms 和 2000 ms，先登记 2000 的能循环，先登记 100 的不能 |
| 关键帧差不超过 0.1 px；停稳了写一次 | 推翻（X5） | 0 到 1 的值推着整页走 1920 px：停稳以后永远差 1.1 px（合成线程）、1.75 px（循环）。*The time of rest is taken from the cells upstream at their own precision, so the final error is that precision times the gain* |
| “any function of its inputs … remains computable” | 加条件（X6） | 读了外面的窗口宽：宽变了，画面不变，不报；带随机数：半秒编出 1819 个关键帧；高 30 px、前后 14 ms 的一个尖整个漏掉。*provided that it is a pure function of them, which the kernel cannot check; features shorter than 16\ms{} (4\ms{} under a limit) can be missed* |
| 续约断了，元素停在尽头 | 加条件（X7） | 主线程回来就跳，±40 px 的晃动最多跳 65 px。*and jumps to the current course when the thread returns* |
| 一整场在改动那一刻就交出去 | 加条件（X8） | 48 个属性当场造 48 条动画；49 个当场 0 条，堵 300 ms 全停着。*if it concerns few properties (\autoref{sec:choice})* |
| “Reactions of the whole page”：两条路上的，堵住时会不一样 | 加条件（X9） | 堵 200 ms，主线程回来以后还差 54 px，再过 250 ms 才并回。*and until the clock of the loop has caught up* |

## 没推翻，试过什么

- 打断和默认换规则的**位置**连续（N1）：现场的值、延迟、夹子边、同一批又换规则又换终点、换来源、三层值连着，1500 个随机场景、48000 次比较，都在故意不记的半个 eps 以内。
- 贡献是常数时来回换，含乘 0 马上换回来（N2）：3 万次开关，画面不出两头。响应处处为正，画面是各次结果的加权平均，可以写成一句证明。
- prop:overtake（N3）：连着反悔六次、27131 对，没有一对超过。可以写得更强：*for any number of recalls*，因为两样之差满足同一条齐次方程，而 $p$ 和 $\dot p+Kp$ 的先后始终一致。
- prop:order（i）到（iii）（N4）：4000 个随机版面。占用和露出、迟到的、结束后再用的（N5）：800 串。正文里的 132、170、474 ms、“约两倍”（N6）：重算都对。

## 内核里真的错（只报，没修），按要紧排

1. 循环里规则抛一次错，`raf` 没有清，整页再也不动；会抛错的规则让 `end()` 也结束不了；NaN 进了残差就退不掉。
2. `batch` 里 `runner.changed` 在 try 外面，编关键帧时抛错，账已生效；退回时现场来源的叫醒没接回来；里层的批没有自己的退路。
3. 残差的起始速度跨过一跳时没有上限（M1）。
4. `rest` 不看下游放大几倍（X5）；`common` 和登记次序有关（X4）；露出来的是现场的占用时，`delay` 被丢掉（M5）。
5. `coordinate`：组里有背景时不一起走（C4）；没变但还在动的主视觉会带头（C5）。

没试：这些数在真的浏览器里是多少；合成线程的提交时刻。页面那几条（M8、M9 的后半、X1、X2、X5 到 X9）用的是测试里的假页面。
