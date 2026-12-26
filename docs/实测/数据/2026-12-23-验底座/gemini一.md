**1. 怀疑对错**
不对：React非整页拆建模型。reconcileChildren按同父Fiber的(type,key)认身份，不跨父不拆；整页拆是路由条件渲染发ChildDeletion由commitDeletion执行。休眠用19.2<Activity>(OffscreenComponent)藏DOM清Effect保态；节拍走CSS/WAAPI零渲染。
对：身份绑树拓扑非实体ID，跨父必拆；react-dom独占DOM；Render→Commit是离散快照无速度轴，状态机须外置。

**2. React立不住的地方**
- 跨层moveBefore冲突：①含input/动画卡片点开出overflow变整页；②换父丢态，moveBefore后列表重排/卸载；③commitDeletion对旧父removeChild抛NotFoundError。可绕：顶层池(ID作key)+moveBefore空壳+createPortal；代价断Context/祖先CSS；标准API不断，改私有Fiber必断。
- 六态与Effect脱节：①整页预藏卡片或退场进睡态；②切<Activity>隐藏或退场重进；③display:none致useLayoutEffect测0px，重进撞车，普通Effect难辨露面/能点/停稳。可绕：Presence延卸+<Activity>+专属Hook；代价违Hook照用、难测尺寸；官方API不断，并发放大副作用。
- Commit阻打断动画：①WAAPI+linear()跑合成器抗卡顿；②展开中途重页挂载触同步Commit被打断；③getComputedStyle无速度且回流，拖慢首帧致跳变。部分可绕：物理外置按document.timeline算位置速度重算linear()；代价限合成器属性(FLIP变形)，难防业务Commit卡首帧；升级不断也不解。

**3. 自研框架得失**
换来：全局ID跨层(moveBefore)、渲染与六态/GPU统一调度、无VDOM直连。
丢掉：React开源定位与shadcn/Radix生态，80%精力耗于编译器/类型/DevTools。
何时值得：仅封闭垂直应用(游戏/设计工具)、无需React生态且动效为核心。

**4. 选型与反对理由**
选：继续用React（纯TS管物理、WAAPI linear()、Navigation API、六态与moveBefore壳，React薄适配）。
最强反对：Portal池硬塞平行场景图，毁祖先CSS与组件测量；同步Commit拖垮120Hz首帧跟手度；<Activity>与并发/严格模式坑多——换Solid类无VDOM底座少背一半包袱。

**5. 三个1小时实验**
1. 跨层压测：20张input/video卡，壳+Portal展开并发重排50次。量：报错、焦点/播放重置、Radix/祖先CSS失效、回流。判错：报错或失态≥1、样式难兜底或迁移>8ms。
2. 重页打断：1500节点<Activity>唤醒，WAAPI linear()40%注200ms阻塞并打断。量：未阻塞首帧延迟、阻塞掉帧、接续跳变。判错：首帧>16.7ms(唤醒>30ms)、停顿>1帧或跳变>4px。
3. 节拍显存：WAAPI 120Hz驱80元素，挂5个<Activity>休眠页切3分钟。量：10s纯节拍Commit、动画JS、GPU显存回收。判错：Commit>0、JS>2ms/帧或休眠释放<50%(或破300MB)。
