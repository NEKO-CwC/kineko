# 正文里有些结论是写死的句子，数由宏填。数据重量以后，句子可能不再成立：最后跑一遍，不成立的在终端里列出来，照着改正文
def _prose():
    import sys
    v = lambda k: float(macros[k].replace('{,}', '').replace('\\px{}', '').replace('\\ms{}', '')); LOAD = ('', 'Reader', 'Slow')
    CLAIMS = [ # 哪几节，句子大意，什么时候成立
        ('00 01 07c 09', '位置改去处不跳', lambda: v('LateEngineJump') <= 2 and v('LateLayerJump') <= 2 and v('AddJump') <= .5),
        ('00 07c', 'A2 没过；位子在点击时就知道的，一次也没多停', lambda: v('LateEngineHeld') > 0 and v('LateRightHeld') == 0),
        ('07c', '每一次多停都从还不知道位子的时候开始', lambda: macros['LateHeldEarly'] == macros['LateEngineHeld']),
        ('07c', '整条换掉的，前两种状况不跳，放慢才跳', lambda: v('LateSwapJumpRest') <= 2 < v('LateSwapJump')),
        ('07c', '到达的时刻几乎不受影响', lambda: max(v('LateSettledSooner'), v('LateSettledLater')) <= 34),
        ('01 07c', '猜在位子后面、知道得太晚，要过第二条线', lambda: v('GuessBack') > 20),
        ('00 01 07d 09', '去过的页，位子还量不到就看得见动', lambda: all(v(f'KindSeen{n}Flight{w}') < v(f'KindSeen{n}Seat{w}') for n in ('Songs', 'Online', 'About') for w in LOAD)),
        ('07d', '设置那页，看得见动和量到位子几乎同时', lambda: abs(v('KindSeenSettingsFlight') - v('KindSeenSettingsSeat')) <= 5),
        ('07d', '选歌页先搭好，圆盘才看得见动', lambda: 0 < v('KindSeenSongsFlight') - v('KindSeenSongsMounted') <= 17),
        ('07d', '设置那页改了两次去处，第一次白改', lambda: v('PushFirstAt') < v('PushSecondAt') and v('PushBack') < 1),
        ('07d', 'B3 没过，只在放慢的时候停三格', lambda: v('KindLong') == v('KindLongReader') == 0 < v('KindLongSlow')),
        ('01 07d', '记错了位子：不跳，停稳比等着再走早；错 300 像素的，每一格往远处走的都超过两成', lambda: v('WrongJumpMax') <= 2 and v('WrongSoonerMin') > 0 and min(v(f'WrongAway{k}') for k in ('One', 'Two', 'Four')) > 20),
        ('07d', '记错的那组，React 压到 300 毫秒以后才露', lambda: min(v('WrongKnownOne'), v('WrongKnownTwo')) >= 300),
        ('07e', '第 8 版半路返回那一格，只有一遍、一帧没对上，晚了一格', lambda: 2 < v('DoorNewJumpMax') < 5 and v('DoorNewJump') <= 2),
        ('07e', '另加的场面里，框不跳；第 5 版的封面跳', lambda: v('DoorJamOutline') <= 2 and ('pending' in macros['DoorOldJump'] or v('DoorOldJump') > 2)),
        ('A', '标准曲线放一秒', lambda: v('ConstSpan') == 1000),
        ('07e', '画面没有停过', lambda: v('DoorStop') == 0),
        ('07e', '整页晚搭好，框照样开始长', lambda: v('DoorLateGrowth') < v('DoorLateBy') / 2),
        ('07a', '去处早知道的时候，和细心写的 React 差不多', lambda: abs(v('TrialVisible') - v('CarefulVisible')) <= 8),
        ('07a', '只看跳不跳，和不用引擎的几乎分不出高下：手写的那份、不用引擎的应用（除了一种点法，处理器不放慢时）都没超过 3 像素', lambda: max(v('LateLayerJump'), v('ManualJumpRest')) <= 3),
    ]
    bad = []
    for where, what, ok in CLAIMS:
        try: good = ok()
        except (KeyError, ValueError): good = None
        if not good: bad.append(f"  {'数据里没有' if good is None else '对不上'}：{what}（sections/{where}）")
    if bad: print('正文里这几句要照新的数改：\n' + '\n'.join(bad), file=sys.stderr)
_prose()
