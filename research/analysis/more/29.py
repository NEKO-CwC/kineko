# 实验 29：没见过引擎的 AI 只看手册搭同一个应用。甲用引擎，乙不用，各一份；试教的（甲试）另算。判卷的行在 29-判卷.json，逐条的毛病在 29-毛病.json，读代码数出来的在 29-答卷.json。还没考的印红字
def _29():
    rows = [r for r in load('29-判卷.json') or [] if '不算' not in r['leg']]; read = {r['who']: r for r in load('29-答卷.json') or []}
    KINDS = (('cover-a', 'Song'), ('photo-lamp', 'Product'), ('headline', 'Article')); WAIT = '\\pending{applications still to be written}'; top = lambda r, k: max(r.get(k) or 0, r.get(k + '_worst') or 0)
    def sheet(w):
        l = [r for r in rows if r['who'] == w]; first = {r['thing']: r for r in l if r['leg'] == '头一次点'}; once = {r['thing']: r for r in l if r['leg'] == '头一次点，全都马上到'}
        if len(first) < 3 or len(once) < 3: return None
        o = {'who': w, 'rows': l, 'first': [first[t]['first_ms'] for t, _ in KINDS], 'worst': [first[t]['first_ms_worst'] for t, _ in KINDS], 'more': [first[t]['stop_ms'] - once[t]['stop_ms'] for t, _ in KINDS], 'stop': [first[t]['stop_ms'] for t, _ in KINDS], 'once': [once[t]['stop_ms'] for t, _ in KINDS], 'reps': first['cover-a']['reps'],
             'jump': max(top(r, 'jump_hot_px') for r in l), **{f'jump{v}': max(top(r, 'jump_hot_px') for r in l if r['slow'] == v and r['leg'] != '处理器放慢 4 倍') for v in (1, 5)}, 'gone': int(max(top(r, 'gone_frames') for r in l)), 'end': max((r.get('end_px') or 0) for r in l), 'slow': {t: next((r['first_ms'] for r in l if r['leg'] == '处理器放慢 4 倍' and r['thing'] == t), None) for t, _ in KINDS}, **{k: v for k, v in read.get(w, {}).items() if k != 'who'}}
        o['met'] = [o.get('wrong') == 0 if 'wrong' in o else None, o['jump'] <= line('Jump'), o['gone'] == 0 and o['end'] <= line('End'), max(o['first']) <= line('Visible'), max(o['more']) <= STEP_MS + .4]; return o
    ours, others = ([s for i in (1, 2, 3) if (s := sheet(f'{g}-{i}'))] for g in '甲乙')
    # 表：一列一份，没过线的格子印粗。跳多少，平常和放慢 5 倍分开列；处理器放慢的没有设线，不算在这两行里
    mark = lambda ok, text: text if ok in (True, None) else f'\\textbf{{{text}}}'; got = ours + others
    def line_of(name, limit, f): return [name, limit] + [f(s) for s in got]
    two = lambda s, i: f"{num(s['first'][i], 0)} ({num(s['worst'][i], 0)})"; have = lambda k, f=str: lambda s: f(s[k]) if k in s else '--'
    body = [line_of('Departures from the specification', '0', lambda s: mark(s['met'][0], str(s['wrong'])) if 'wrong' in s else '--'),
            line_of('Largest jump at a change of destination or an arrival (px)', f"{line('Jump'):.0f}", lambda s: mark(s['jump1'] <= line('Jump'), num(s['jump1']))),
            line_of('The same with the movement slowed five times (px)', f"{line('Jump'):.0f}", lambda s: mark(s['jump5'] <= line('Jump'), num(s['jump5']))),
            line_of('Frames that lack the element', '0', lambda s: mark(s['gone'] == 0, str(s['gone']))),
            line_of('Distance from its place at rest (px)', f"{line('End'):.0f}", lambda s: mark(s['end'] <= line('End'), num(s['end'])))]
    body += [line_of(f'First click to visible movement, {k.lower()} (ms)', f"{line('Visible'):.0f}", lambda s, i=i: mark(s['first'][i] <= line('Visible'), two(s, i))) for i, (_, k) in enumerate(KINDS)]
    slow = lambda s: ' / '.join(num(s['slow'][t], 0) for t, _ in KINDS if s['slow'][t] is not None)
    body += [line_of('The same with the processor slowed 4 times, song / article (one take)', '--', slow), line_of('Longest hold, beyond that with all content at once (ms)', '17', lambda s: mark(s['met'][4], num(max(0, *s['more']), 0))),
             line_of('Lines written for movement', '--', have('motion_lines')), line_of('Lines written for waiting and placeholders', '--', have('wait_lines')), line_of('Lines written for keeping state', '--', have('keep_lines')), line_of('Lines written for routing', '--', have('route_lines')),
             line_of('Durations, delays and curves written for movement', '--', have('fixed_values'))]
    head = ['', 'Limit'] + ([f'With the engine{" " + str(i) if len(ours) > 1 else ""}' for i in range(1, len(ours) + 1)]) + ([f'Without it{" " + str(i) if len(others) > 1 else ""}' for i in range(1, len(others) + 1)])
    table('manual.tex', 'Applications written from the same specification by two instances of a language model. Movement and jumps concern the clicked element and the disc. Times are medians of ten first clicks, with the slowest in parentheses. Bold: limit exceeded.', 'tab:manual', '@{}lr' + 'r' * len(got) + '@{}', head, body if got else [])
    # 正文里的数：两边各几份、过了几份、每条线过了几份、范围
    WORD = ('none', 'one', 'two', 'three')
    for n, l in (('Ours', ours), ('Others', others)):
        put = lambda k, f: macros.__setitem__(f'Manual{n}{k}', f() if l else WAIT); macros['Manual' + n] = str(len(l)) if l else WAIT; put('Passed', lambda: WORD[sum(all(x is not False for x in s['met']) for s in l)])
        for i, k in enumerate(('Paths', 'Still', 'Shown', 'Prompt', 'Held')): put('Met' + k, lambda: WORD[sum(s['met'][i] is not False for s in l)])
        for k, f, n1 in (('Visible', 'first', 0), ('Hold', 'more', 0)): put(k + 'Min', lambda: num(max(0, min(x for s in l for x in s[f])), n1)); put(k + 'Max', lambda: num(max(x for s in l for x in s[f]), n1))
        put('VisibleWorst', lambda: num(max(x for s in l for x in s['worst']), 0)); put('JumpMin', lambda: num(min(s['jump'] for s in l))); put('JumpMax', lambda: num(max(s['jump'] for s in l))); put('GoneMax', lambda: str(max(s['gone'] for s in l))); put('RestMax', lambda: num(max(s['end'] for s in l)))
        for k in ('motion_lines', 'wait_lines', 'keep_lines', 'route_lines', 'all_lines', 'fixed_values', 'minutes', 'wrong', 'guesses'):
            v = [s[k] for s in l if k in s]; name = ''.join(x.capitalize() for x in k.split('_')); full = v and len(v) == len(l); macros[f'Manual{n}{name}Min'] = str(min(v)) if full else WAIT; macros[f'Manual{n}{name}Max'] = str(max(v)) if full else WAIT
        for t, k in KINDS: # 处理器放慢 4 倍那一遍只走了歌曲和文章
            if v := [s['slow'][t] for s in l if s['slow'][t] is not None]: macros[f'Manual{n}Slow{k}Max'] = num(max(v), 0); macros[f'Manual{n}Slow{k}Min'] = num(min(v), 0)
        for i, (_, k) in enumerate(KINDS): macros[f'Manual{n}{k}First'] = num(l[0]['first'][i], 0) if l else WAIT
        rest = [sum(s[k] for k in ('wait_lines', 'keep_lines', 'route_lines')) for s in l if 'keep_lines' in s]; macros[f'Manual{n}OtherLines'] = str(rest[0]) if rest else WAIT
    many = {n: sum(l[0].get(k, 0) for k in ('motion_lines', 'wait_lines', 'keep_lines', 'route_lines')) for n, l in (('Ours', ours), ('Others', others)) if l and 'motion_lines' in l[0]}; macros['ManualMoreLines'] = str(many['Others'] - many['Ours']) if len(many) == 2 else WAIT
    if ours and 'guesses' in ours[0]: macros['ManualOursGuessesWord'] = ('no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine')[ours[0]['guesses']]
    # 走法 1 到 8 里点卡片，要去的那一页备好了、同一种的去过、都没有，各几次。平常和放慢各走一遍，不带引擎的那份不数
    book = load('29-毛病.json') or {}; known = [p['known'] for p in book.get('甲-1', {}).values() if sum(p.get('known', {}).values())]
    for k, n in (('在了', 'Ready'), ('同一种的去过', 'Same'), ('没去过', 'None')): macros['Known' + n] = str(sum(p[k] for p in known)) if known else WAIT
    macros['KnownAll'] = str(sum(sum(p.values()) for p in known)) if known else WAIT
    macros['ManualFirstReps'] = str((ours + others)[0]['reps']) if ours + others else WAIT; macros['ManualTrials'] = str(sum(w.startswith('甲试') for w in read)) if read else WAIT
    # 甲-1 去掉“等待”那两行（估的行高、startTransition）再判一次，只走歌曲和文章，平常速度
    bare = [r for r in rows if r['who'] == '甲-1去掉两处']; one = {(r['leg'], r['thing']): r for r in bare}
    for t, k in (('cover-a', 'Song'), ('headline', 'Article')): r = one.get(('头一次点', t)); macros[f'ManualBare{k}First'] = num(r['first_ms'], 0) if r else WAIT
    if bare: macros['ManualBareJumpMax'] = num(max(top(r, 'jump_hot_px') for r in bare)); macros['ManualBareGone'] = str(int(max(top(r, 'gone_frames') for r in bare))); macros['ManualBareHoldMax'] = num(max(0, *(one['头一次点', t]['stop_ms'] - one['头一次点，全都马上到', t]['stop_ms'] for t in ('cover-a', 'headline'))), 1)
    # 去过的页再点开：走法里只有三处，各录一遍
    AGAIN = (('1', '通知正好在半路到', 'cover-a'), ('2', '点开 a', 'cover-a'), ('7', '再点开', 'avatar'))
    for n, l in (('Ours', ours), ('Others', others)):
        v = [r['first_ms'] for r in (l[0]['rows'] if l else []) if r['slow'] == 1 and (r['flow'], r['leg'], r['thing']) in AGAIN]; macros[f'Manual{n}AgainMin'] = num(min(v), 0) if len(v) == 3 else WAIT; macros[f'Manual{n}AgainMax'] = num(max(v), 0) if len(v) == 3 else WAIT
    # 尺子自己的考试，两次，答案都是已知的。读原始输出，不手抄
    import glob, re
    still, big, small, fine = [], [], [], []
    for f in sorted(glob.glob(os.path.join(HERE, '../experiments/29-只看手册/试尺记录/*.log'))):
        for l in open(f, encoding='utf-8'):
            if (m := re.match(r'[✓✗] 27 存下来的 Motion 15.*? (\d+) 遍，跳中位 ([\d.]+)', l)): macros['RulerMotion'] = num(float(m[2]), 0); macros['RulerMotionTakes'] = f"{int(m[1]) - 1} of {m[1]}" # 五遍里一遍没跳，另四遍一样多，见 29 的说明
            read_px = lambda t: [float(x) for x in re.findall(r'(\d+\.\d)(?=（|、|，|$| )', t)]
            if (m := re.match(r'[✓✗] (手写的另起一条|引擎，|起步很猛|两份字淡入淡出).*? 跳 (.*?) 看见动', l)): still += [float(x) for x in re.findall(r'\d+\.\d', m[2])]
            if (m := re.match(r'  断开 (-?\d+) 像素(，放慢 5 倍)?：量到 (.*?)，在第', l)):
                v = [float(x) for x in re.findall(r'(?:^|、)(\d+\.\d)', m[3])]; J = abs(int(m[1])); (big if J == 48 and not m[2] else small if J == 12 and not m[2] else fine if J == 6 and m[2] else []).extend(v)
    if still: macros.update({'RulerStill': str(len(still)), 'RulerStillMax': num(max(still)), 'RulerBigMin': num(min(big), 0), 'RulerBigMax': num(max(big), 0), 'RulerSmallMax': num(max(small)), 'RulerSlowMin': num(min(fine)), 'RulerSlowMax': num(max(fine))})
    # 不用引擎的第一份，正文里单说的几处
    if (s := next((s for s in others if s['who'] == '乙-1'), None)):
        l = s['rows']; c = {r['slow']: r for r in l if r['flow'] == '4' and r['thing'] == 'cover-c'}; hot = lambda r: top(r, 'jump_hot_px')
        for (t, n), a, b, e, g in zip(KINDS, s['first'], s['worst'], s['stop'], s['once']): macros[f'Manual{n}Visible'] = num(a, 0); macros[f'Manual{n}VisibleMax'] = num(b, 0); macros[f'Manual{n}Stop'] = num(e, 0); macros[f'Manual{n}StopAtOnce'] = num(g, 0)
        macros['ManualJump'] = num(hot(c[1]), 0); macros['ManualJumpSlow'] = num(hot(c[5]), 0); busy = [r for r in l if r['leg'] == '处理器放慢 4 倍']; macros['ManualJumpRest'] = num(max(hot(r) for r in l if r not in c.values() and r not in busy)); macros['ManualJumpBusy'] = num(max(hot(r) for r in busy), 0); macros['ManualGone'] = 'one frame' if s['gone'] == 1 else f"{s['gone']} frames"
        b = {r['slow']: r for r in l if r['flow'] == '2' and r['leg'] == '返回 a' and r['thing'] == 'cover-b'}; macros['ManualCut'] = num(b[1]['jump_px'], 0)
_29()
