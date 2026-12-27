# 实验 28：真的路由，四种晚到。停了几遍、停几格，汇总行里没有，从存下来的每一帧数；照实验脚本里 book()、read() 的算法，先和汇总行对上
import math
def _28():
    S = {(r['cond'], r['scene'], r['state']): r for r in load('28-stage.json') or []}; F = load('28-stage.frames.json') or []
    if not S or not F: return write('kinds.tex', '\\pending{tab:kinds}\n'), write('kinds-loads.tex', '\\pending{tab:kinds-loads}\n')
    one_ = next(iter(S.values())); macros['KindVersion'] = version(one_.get('kernel')) or '4'; macros['KindMachine'] = {'Apple M2': 'M2'}.get(one_.get('machine'), 'M4') # 存下来的数里没有指纹，照实验说明：第 4 版，M4 那台
    COND = [('平常', '', 'Ordinary load'), ('读屏', 'Reader', 'Accessibility tree'), ('慢', 'Slow', 'Slowed main thread')]
    K, GAP = 14 / 1000, 1000 / 60; ease = lambda q: 0 if q <= 0 else 1 - (1 + K * q) * math.exp(-K * q); med = lambda v: st.median(v) if v else None; far = lambda a, b: max(math.hypot(a[0] - b[0], a[1] - b[1]), abs(a[2] - b[2]))
    def book(r, i, who): # 账：每次改去处的距离和起点，按弹簧加起来
        h = r['home'][i]; mine = {g[2] for l in r['log'] for g in l['goals'] if g[0] == who}
        def track(css, k, at=0):
            l = []
            for n in r['notes']:
                if n['group'] not in {f's:{b}:{css}' for b in mine}: continue
                if (n.get('step') or {}).get(k): l.append((n['t0'], n['step'][k], None))
                elif k in (n.get('turn') or {}): assert css == 'scale'; l = [e for e in l if e[2] is None or e[0] < n['at']] + [(n['at'], None, n['turn'][k])]
            out = []
            for t, d, to in sorted(l, key=lambda e: e[0]): d = to - at if d is None else d; at += d; out.append((d, t))
            return out
        x, y, k = track('translate', 'x'), track('translate', 'y'), track('scale', 'scale', h['w'] / h['W']); kick = [(g[4], l['at']) for l in r['log'] for g in l['goals'] if g[0] == who and len(g) > 4 and g[4]]; total = lambda l, t: sum(d * ease(t - t0) for d, t0 in l)
        def at(t): z = total(k, t) - sum(v * (max(t - t0, 0) + GAP) * math.exp(-K * (max(t - t0, 0) + GAP)) for v, t0 in kick if t > t0 - GAP); return h['x'] + total(x, t) + h['own'] * z, h['y'] + total(y, t), h['w'] + h['W'] * z
        return at
    def size(a, A, b, B): return (lambda x: A + (x - a) * (B - A) / (b - a)) if b and B and abs(a / b - 1) > .2 else (lambda x: x * A / a)
    stops, strict = {}, []
    for c in F:
        key = (c['cond'], c['name'], c['state']); out = []; late = med([q['t'] - q['b'] for q in c['frames'] if q['b'] is not None]); T = lambda q: q['b'] if q['b'] is not None else q['t'] - late
        for r in c['reps']:
            rest = [q for q in c['frames'] if q['t'] < r['click']][-1]; f = [q for q in c['frames'] if r['click'] <= q['t'] < r['done']]; worst = 0
            for i, who in enumerate(c['who']):
                j = 0 if who == 'disc' else 1; h = r['home'][i]; end = f[-1]['at'][j]; wide = size(rest['at'][j][2], h['w'], end and end[2], (r['end'][i] or {}).get('w')); l = [(q, (q['at'][j][0] - rest['at'][j][0] + h['x'], q['at'][j][1] - rest['at'][j][1] + h['y'], wide(q['at'][j][2]))) for q in f if q['at'][j]]; at = book(r, i, who)
                first = next((k for k, (_, v) in enumerate(l) if far(v, (h['x'], h['y'], h['w'])) > 2), None); still = max((k for k, (_, v) in enumerate(l) if far(v, l[-1][1]) > 6), default=-1)
                strict.append(max(far(v, at(T(q))) for q, v in l)) # 不容它晚一格
                if first is None: continue
                was = l[first]
                for x in l[first + 1:still + 1]: # 账上该停着的那一段不算
                    if far(x[1], was[1]) <= .4: continue
                    q = T(was[0]); a = at(q)
                    while q < T(x[0]) and far(at(q), a) < .5: q += 1
                    worst = max(worst, min(x[0]['t'] - was[0]['t'], T(x[0]) - q + GAP)); was = x
            out.append(worst)
        stops[key] = out; assert abs(max(out) - max(S[key]['stop_ms_worst'], S[key].get('card_stop_ms_worst', 0))) <= .1, key
    SC = [('选歌', 'Songs', 'Song list', 'mounting 500 cards'), ('设置', 'Settings', 'Settings', 'local store, 60\\ms{}; pushes the seat 69\\px{} down'), ('联机', 'Online', 'Online rooms', 'network, 400\\ms{}'), ('关于', 'About', 'About', 'laying out 400 paragraphs')]
    ST = [('没去过', 'New'), ('去过', 'Seen'), ('备好', 'Ready')]; both = lambda r, k: f"{num(r[k], 0)} {{\\scriptsize({num(r[k + '_worst'], 0)})}}"
    # 平常状况放正文，另外两种状况放附录
    def sheet(name, conds, cap, lab):
        rows = []
        for cond, _, en in COND:
            if cond not in conds: continue
            if len(conds) > 1: rows.append([f'\\multicolumn{{7}}{{@{{}}l}}{{\\emph{{{en}}}}}'])
            for zh, _, name_, why in SC: a, b, c = (S[(cond, zh, s)] for s, _ in ST); rows.append([name_, both(a, 'first_ms'), both(a, 'known_ms'), both(a, 'fly_ms'), both(b, 'known_ms'), both(b, 'fly_ms'), both(c, 'fly_ms')])
        table(name, cap, lab, '@{}lrrrrrr@{}', ['', '\\multicolumn{3}{c}{Never visited, not prepared}', '\\multicolumn{2}{c}{Visited before}', '\\multicolumn{1}{c}{Prepared}'], rows)
        path = os.path.join(TAB, name); t = open(path).read(); open(path, 'w').write(t.replace('    \\midrule\n', '    \\cmidrule(lr){2-4}\\cmidrule(lr){5-6}\\cmidrule(l){7-7}\n    Page & Answer & Seat & Flight & Seat & Flight & Flight \\\\\n    \\midrule\n', 1))
    sheet('kinds.tex', ('平常',), 'Four pages whose content is late for different reasons, under ordinary load (engine: kernel version \\KindVersion{}; \\KindMachine{}, no window). \\emph{Answer}: a frame shows any reaction; \\emph{seat}: the position of the seat has been measured in the new page; \\emph{flight}: a frame shows the disc on its way. Milliseconds after the click, medians of five takes with the slowest take in brackets. \\autoref{tab:kinds-loads} gives the other loads.', 'tab:kinds')
    sheet('kinds-loads.tex', ('读屏', '慢'), 'The pages of \\autoref{tab:kinds} under the other two loads (engine: kernel version \\KindVersion{}; \\KindMachine{}, no window). Milliseconds after the click, medians of five takes with the slowest take in brackets.', 'tab:kinds-loads')
    for cond, w, _ in COND:
        for zh, n, _, _ in SC:
            for s, m in ST:
                r = S[(cond, zh, s)]
                for k, q in [('fly_ms', 'Flight'), ('known_ms', 'Seat'), ('shown_ms', 'Mounted')]:
                    if r.get(k) is not None: macros[f'Kind{m}{n}{q}{w}'] = num(r[k], 0)
        far_ = [S[(cond, zh, s)] for zh, *_ in SC for s in ('去过', '备好')]; new = [S[(cond, zh, '没去过')] for zh, *_ in SC]; span_ = lambda l, k: f"{num(min(r[k] for r in l), 0)} to {num(max(r[k] for r in l), 0)}"
        macros[f'KindKnownFlight{w}'] = span_(far_, 'fly_ms'); macros[f'KindKnownFlightMax{w}'] = num(max(r['fly_ms_worst'] for r in far_), 0); macros[f'KindAnswer{w}'] = span_(new, 'first_ms'); macros[f'KindNewFlight{w}'] = span_(new, 'fly_ms')
        allc = [r for (c, _, _), r in S.items() if c == cond]; l = [x for (c, _, _), v in stops.items() if c == cond for x in v]
        macros[f'KindFirstMax{w}'] = num(max(r[k] for r in allc for k in ('first_ms_worst', 'card_first_ms_worst') if r.get(k) is not None), 0); macros[f'KindHeld{w}'] = str(sum(x > 25 for x in l)); macros[f'KindTakes{w}'] = str(len(l)); macros[f'KindStopMax{w}'] = num(max(l), 0); macros[f'KindLong{w}'] = str(sum(x > 41.7 for x in l)); macros[f'KindAim{w}'] = f"{num(min(r['aim_ms'] for r in allc))} to {num(max(r['aim_ms'] for r in allc))}"; macros[f'KindFailed{w}'] = str(sum(not r['pass'] for r in allc)); macros[f'KindCells{w}'] = str(len(allc))
    macros['KindAll'] = str(sum(len(v) for v in stops.values())); macros['KindCellsAll'] = str(len(S)); macros['KindHeldTwoSlow'] = str(int(macros['KindHeldSlow']) - int(macros['KindLongSlow'])); macros['KindOff'] = num(max(r[k] for r in S.values() for k in ('jump_px_worst', 'card_jump_px_worst') if r.get(k) is not None)); macros['KindGone'] = str(sum(r[k] for r in S.values() for k in ('gone_frames_worst', 'card_gone_frames_worst') if r.get(k) is not None)); macros['KindEnd'] = num(max(r[k] for r in S.values() for k in ('end_px_worst', 'card_end_px_worst') if r.get(k) is not None), 0)
    macros['KindOffStrict'] = num(max(strict))
    # 开跑前定的四条线，过没过。停三格的有几格，落在哪几种状况里
    long_ = {en: sum(max(v) > 41.7 for (c, _, _), v in stops.items() if c == cond) for cond, _, en in COND}; n = sum(long_.values()); where = [en.lower().replace('ordinary load', 'under ordinary load').replace('accessibility tree', 'with the accessibility tree').replace('slowed main thread', 'with a slowed main thread') for en, k in long_.items() if k]
    macros['KindFirstOutcome'] = said(float(macros['KindFirstMax']) <= line('Visible'), f"at most {macros['KindFirstMax']}\\ms{{}}"); macros['KindOffOutcome'] = said(float(macros['KindOff']) <= line('Jump'), f"at most {macros['KindOff']}\\px{{}}"); macros['KindSameOutcome'] = said(macros['KindGone'] == '0' and float(macros['KindEnd']) <= line('End'))
    macros['KindHeldOutcome'] = said(not n, f'{n} of {len(S)} cells' + (f", {'both' if n == 2 else 'all'} {where[0]}" if len(where) == 1 and n > 1 else ', ' + ' or '.join(where) if where else ''))
    # 设置那页，去过的：先去记得的地方；页搭好、数据没到，量到的位子高一截；数据到了又回来。三次去处的时刻和竖着差多少
    c = next(c for c in F if (c['cond'], c['name'], c['state']) == ('平常', '设置', '去过')); goals = [[(l['at'] - r['click'], g[3]['y']) for l in r['log'] for g in l['goals'] if g[0] == 'disc'] for r in c['reps']]; assert all(len(g) == 3 for g in goals)
    macros['PushFirstAt'], macros['PushSecondAt'] = (num(med([g[i][0] for g in goals]), 0) for i in (1, 2)); macros['PushAway'] = num(med([abs(g[1][1] - g[0][1]) for g in goals]), 0); macros['PushBack'] = num(max(abs(g[2][1] - g[0][1]) for g in goals), 1); macros['PushOff'] = num(S[('平常', '设置', '去过')]['jump_px_worst'])
    seen = [S[('平常', zh, '去过')] for zh, *_ in SC]; span4 = lambda k: f"{num(min(r[k] for r in seen), 0)} to {num(max(r[k] for r in seen), 0)}"; macros['KindSeenFlight'], macros['KindSeenSeat'] = span4('fly_ms'), span4('known_ms'); macros['KindSettingsReaderLead'] = num(S[('读屏', '设置', '去过')]['fly_ms'] - S[('读屏', '设置', '去过')]['known_ms'], 0) # 去过的四页放在一起说
    a, b = (num(S[('平常', zh, '去过')]['fly_ms'], 0) for zh in ('选歌', '联机')); macros['KindSeenPair'] = f'{a}\\ms{{}}' if a == b else f'{a} and {b}\\ms{{}}' # 两页一样时不写两遍
    app, run = '28-stage/app.jsx', '28-stage.mjs' # 怎么摆的
    for k, f, p in [('Songs', app, r"q\.get\('n'\) \?\? (\d+)"), ('Disk', app, r"q\.get\('disk'\) \?\? (\d+)"), ('Text', app, r"q\.get\('p'\) \?\? (\d+)"), ('Net', run, r'NET = (\d+)'), ('TurnBack', run, r"then: \[\[(\d+), 'back'\]\]"), ('Hop', run, r"then: \[\[(\d+), '/settings'\]")]: macros['Kind' + k] = given(f, p)
    macros['KindReps'] = str(next(iter(S.values()))['reps'])
    # 半路返回，圆盘正在放大：位置当场转，大小晚三格才转。画面里两样各自走完了自己那一截的几成，最多差几成
    apart = []
    for c in F:
        if (c['name'], c['state']) != ('选歌，半路返回', '备好'): continue
        late = med([q['t'] - q['b'] for q in c['frames'] if q['b'] is not None]); T = lambda q: q['b'] if q['b'] is not None else q['t'] - late
        for r in c['reps']:
            h = r['home'][0]; mine = {g[2] for l in r['log'] for g in l['goals'] if g[0] == 'disc'}; rest = [q for q in c['frames'] if q['t'] < r['click']][-1]; of = lambda css: [n for n in r['notes'] if n['group'] in {f's:{b}:{css}' for b in mine} and (n.get('step') or n.get('turn'))]
            (x1, x2), (s1, s2) = of('translate')[:2], of('scale')[:2]; k0 = h['w'] / h['W']; went = x1['step']['x']; grew, began = (s1['step']['scale'], s1['t0']) if s1.get('step') else (s1['turn']['scale'] - k0, s1['at']); more = s2['turn']['scale'] - k0 - grew; w = 0
            for q in c['frames']:
                if not (r['click'] <= q['t'] < r['done'] and q['at'][0] and T(q) >= x2['t0']): continue
                pos = (q['at'][0][0] - rest['at'][0][0] - went * ease(T(q) - x1['t0'])) / x2['step']['x']; big = ((q['at'][0][2] / rest['at'][0][2] - 1) * k0 - grew * ease(T(q) - began)) / more; w = max(w, pos - big)
            apart.append(w)
    macros['KindApartMin'] = num(100 * min(apart), 0); macros['KindApartMax'] = num(100 * max(apart), 0); macros['KindApartTakes'] = str(len(apart))
_28()
