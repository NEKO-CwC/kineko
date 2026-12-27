# 实验 27：一边搭 3000 张卡片，一边改去处。停了几格、走了多长的路，汇总行里没有，从存下来的每一帧数；照实验脚本里 read() 的算法，先和汇总行对上
import math
def _27():
    S = {(r['cond'], r['how'], r['build'], r['scene']): r for r in load('27-late-landing.json') or []}; F = load('27-late-landing.frames.json') or []
    if not S or not F: return write('late.tex', '\\pending{tab:late}\n')
    one_ = next(iter(S.values())); macros['LateVersion'] = version(one_.get('kernel')) or '4'; macros['LateMachine'] = {'Apple M2': 'M2'}.get(one_.get('machine'), 'M4') # 存下来的数里没有指纹，照实验说明：第 4 版，M4 那台
    COND = [('平常', '', 'O'), ('读屏', 'Reader', 'A'), ('慢', 'Slow', 'S')]
    HOW = [('wait', 'Wait', 'Waits for the seat'), ('right', 'Right', 'Told the seat at the click'), ('layer', 'Layer', 'Added motion by hand'), ('engine', 'Engine', 'This engine'), ('swap', 'Swap', 'Motion replaced'), ('motion', 'Motion', 'Motion 15, \\texttt{animate}')]
    med = lambda v: st.median(v) if v else None; far = lambda a, b: math.hypot(a[0] - b[0], a[1] - b[1]); takes = {}
    for c in F: # 每一遍：几时看得见动，最长停多久，停的时候知道去处了没有，走了多长，往错的一边走了多远
        press, known = ([m[1] for m in c['marks'] if m[0] == k][-len(c['reps']):] for k in ('点', '改')); goal = c['more'][-1][1:] if c.get('more') else [540, -300]; out = []
        for i, r in enumerate(c['reps']):
            t0 = press[i]; home = [f for f in c['frames'] if f['t'] < t0][-1]; end = min(t0 + 1700, (press[i + 1] if i + 1 < len(press) else math.inf) - 150, r['log'].get('done') or math.inf)
            l = [(f['t'] - t0, f['x'] - home['x'], f['y'] - home['y']) for f in c['frames'] if t0 <= f['t'] < end]; k = next(i for i, f in enumerate(l) if far(f[1:], (0, 0)) > 3); still = max((i for i, f in enumerate(l) if far(f[1:], goal) > 6), default=-1); stop, was, early = 0, l[k], None
            for f in l[k + 1:still + 1]:
                if far(f[1:], was[1:]) > .4:
                    if f[0] - was[0] > stop: stop, early = f[0] - was[0], was[0] < known[i] - t0
                    was = f
            path = [(0, 0)] + [f[1:] for f in l[:still + 2]]; out.append(dict(first=l[k][0], settled=l[still + 1][0] if still + 1 < len(l) else None, stop=stop, early=early, length=sum(far(a, b) for a, b in zip(path, path[1:])), wrong=max(p[1] for p in path)))
        key = (c['cond'], c['how'], c['build'], c['name']); takes[key] = out; s = S[key]
        for a, b in [(med([o['stop'] for o in out]), s['longest_stop_ms']), (max(o['stop'] for o in out), s['longest_stop_ms_worst']), (med([o['first'] for o in out]), s['first_move_ms'])]: assert abs(a - b) <= .1, (key, a, b)
    pick = lambda cond, how, **k: [r for (c, h, b, n), r in S.items() if c == cond and h == how and all({'build': b, 'scene': n}[x] == y for x, y in k.items())]
    runs = lambda cond, how: [o for (c, h, b, n), l in takes.items() if c == cond and h == how for o in l]
    one = lambda cond, how: S[(cond, how, 'sync', '一次')]
    def jump(cond, how):
        v = [abs(r[k + '_worst']) for r in pick(cond, how) for k in ('jump_px', 'jump_back_px') if r.get(k + '_worst') is not None]; return max(v) if v else None
    held = lambda cond, how, over=25: sum(o['stop'] > over for o in runs(cond, how)); rows = []; whole = lambda r, k: f"{num(r[k], 0)} {{\\scriptsize({num(r[k + '_worst'], 0)})}}"
    for how, _, name in HOW: j = [jump(c, how) for c, _, _ in COND]; rows.append([name] + [whole(one(c, how), k) for k in ('first_move_ms', 'arrive_ms') for c in ('平常', '慢')] + [num(x) if x is not None else '--' for x in j] + [f'{held(c, how)}/{len(runs(c, how))}' for c, _, _ in COND])
    table('late.tex', 'A destination that is corrected while \\LateCards{} cards are mounted (engine: kernel version \\LateVersion{}; \\LateMachine{}, no window). \\emph{Visible}: the disc is seen to have moved; \\emph{settled}: it stays within 6\\px{} of its seat. Both are milliseconds after the click for the synchronous mount and one correction, medians of five takes with the slowest take in brackets. \\emph{Jump}: largest displacement in any take of any sequence that no smooth change of destination explains. \\emph{Held}: takes of all sequences with a frame held for two refreshes or more during the motion; three sequences for the added motions, two for the other corrections, one for the references. Loads: ordinary (O), accessibility tree (A), slowed main thread (S); the medians omitted for A differ from those for O by at most \\LateReaderApart\\ms{}.', 'tab:late', '@{}lrrrrrrrrrr@{}', ['', '\\multicolumn{2}{c}{Visible (ms)}', '\\multicolumn{2}{c}{Settled (ms)}', '\\multicolumn{3}{c}{Jump (px)}', '\\multicolumn{3}{c}{Held (takes)}'], rows)
    path = os.path.join(TAB, 'late.tex'); t = open(path).read(); open(path, 'w').write(t.replace('  \\footnotesize\n', '  \\footnotesize\n  \\setlength{\\tabcolsep}{3.5pt}\n', 1).replace('    \\midrule\n', '    \\cmidrule(lr){2-3}\\cmidrule(lr){4-5}\\cmidrule(lr){6-8}\\cmidrule(l){9-11}\n    Method & O & S & O & S & O & A & S & O & A & S \\\\\n    \\midrule\n', 1))
    macros['LateReaderApart'] = num(max(abs(one('读屏', how)[k] - one('平常', how)[k]) for how, _, _ in HOW for k in ('first_move_ms', 'arrive_ms')), 0)
    c = next(c for c in F if c['how'] == 'engine' and c['name'] == '一次'); macros['LateCards'] = f"{c['reps'][0]['cards']:,}".replace(',', '{,}'); macros['LateError'] = num(math.hypot(*c['reps'][0]['book'][1]['d']), 0)
    macros['LateReps'] = str(one('平常', 'engine')['reps']); macros['LateTakes'] = str(len(runs('平常', 'engine')))
    for cond, w, _ in COND:
        for how, n, _ in HOW: r = one(cond, how); macros[f'Late{n}Visible{w}'] = num(r['first_move_ms'], 0); macros[f'Late{n}Settled{w}'] = num(r['arrive_ms'], 0); macros[f'Late{n}Held{w}'] = str(held(cond, how))
        for how, n in [('engine', 'Engine'), ('right', 'Right')]: o = takes[(cond, how, 'sync', '一次')]; macros[f'Late{n}Path{w}'] = f"{med([x['length'] for x in o]):,.0f}".replace(',', '{,}'); macros[f'Late{n}Wrong{w}'] = num(med([x['wrong'] for x in o]), 0)
        macros[f'LateKnown{w}'] = num(one(cond, 'engine')['known_ms'], 0)
    for how, n, _ in HOW[2:]: macros[f'Late{n}Jump'] = num(max(jump(c, how) for c, _, _ in COND), 1 if how != 'motion' else 0)
    macros['LateEngineVisibleMax'] = num(max(r['first_move_ms_worst'] for r in pick('平常', 'engine')), 0); macros['LateLayerVisibleMax'] = num(max(r['first_move_ms_worst'] for r in pick('平常', 'layer')), 0)
    macros['LateBook'] = num(max(abs(r['book_error_px_worst']) for c, _, _ in COND for r in pick(c, 'engine'))); macros['LateClock'] = num(max(r['clock_error_ms_worst'] for r in S.values() if r['how'] == 'motion'), 0); macros['LateClockRest'] = num(max(r['clock_error_ms_worst'] for r in S.values() if r['how'] != 'motion' and r.get('clock_error_ms_worst') is not None))
    pair = [(S[(c, 'wait', b, '一次')], S[(c, 'engine', b, '一次')]) for c, _, _ in COND for b in ('tr', 'sync')]; sooner = [w['first_move_ms'] - e['first_move_ms'] for w, e in pair]; later = [e['arrive_ms'] - w['arrive_ms'] for w, e in pair]
    macros['LateSoonerSync'] = num(one('平常', 'wait')['first_move_ms'] - one('平常', 'engine')['first_move_ms'], 0); sure = lambda c: [r for r in pick(c, 'motion') if r['clock_error_ms_worst'] <= 3]; macros['LateSureClock'] = '3'; macros['LateSureError'] = num(math.ceil(3 * 14 / 1000 / math.e * math.hypot(540, 300)), 0) # 钟差 3 毫秒，最快的时候位置最多差这么多
    for c, n in (('平常', 'Ordinary'), ('慢', 'Slow')): macros[f'LateSure{n}'] = num(max(abs(r[k]) for r in sure(c) for k in ('jump_px_worst', 'jump_back_px_worst') if r.get(k) is not None), 0)
    macros['LateSoonerMin'] = num(min(sooner), 0); macros['LateSoonerMax'] = num(max(sooner), 0); macros['LateSettledLater'] = num(max(later), 0); macros['LateSettledSooner'] = num(-min(later), 0)
    app, run = '27-late-landing/app.jsx', '27-late-landing.mjs' # 怎么摆的
    macros['LateStraight'] = given(app, r'real = \[(-?\d+), (-?\d+)\]', lambda x, y: num(math.hypot(int(x), int(y)), 0)); macros['LateWindow'] = given(app, r'- (\d+), r\.y \+ r\.height / 2 - (\d+)', lambda x, y: f'${2 * int(x)}\\times{2 * int(y)}$')
    macros['LateBack'] = given(run, r"name: '再返回', more: \[\[(\d+), 0, 0\]\]"); more = given(run, r"name: '连着改', more: \[(\[.*?\])\] \}"); l = re.findall(r'\[(\d+), ', more); macros['LateBursts'] = {5: 'five'}.get(len(l), str(len(l))) if l else more; macros['LateBurstEnd'] = l[-1] if l else more
    macros['HandLines'] = str(sum(1 for _ in open(os.path.join(HERE, '../experiments/27-late-landing/two.js'), encoding='utf-8')))
    # 图 1：一口气搭、改一次、平常状况里，看得见动的时刻排在正中间的那一遍；另放一条等着的。时刻从点下去算起
    FIG = os.path.join(HERE, '../paper/figures'); os.makedirs(FIG, exist_ok=True)
    for how, n in (('engine', 'Go'), ('wait', 'Wait')):
        c = next(c for c in F if (c['cond'], c['how'], c['build'], c['name']) == ('平常', how, 'sync', '一次')); o = takes[('平常', how, 'sync', '一次')]; i = sorted(range(len(o)), key=lambda i: o[i]['first'])[len(o) // 2]; t0 = [m[1] for m in c['marks'] if m[0] == '点'][-len(o):][i]; r = c['reps'][i]; home = [f for f in c['frames'] if f['t'] < t0][-1]; l = [(f['t'] - t0, f['x'] - home['x'], f['y'] - home['y']) for f in c['frames'] if t0 <= f['t'] <= t0 + 660]
        open(os.path.join(FIG, f'late-{how}.dat'), 'w').write('t x up\n' + ''.join(f'{t:.1f} {x:.1f} {-y:.1f}\n' for t, x, y in l)); macros[f'Fig{n}First'] = num(o[i]['first']); macros[f'Fig{n}Settled'] = num(o[i]['settled'])
        if how == 'engine': # 转弯头一回看得见：竖着的位置离“一直朝猜的地方走”有 3 像素
            macros['FigBuild'] = num(r['log']['build'] - t0); macros['FigSeat'] = num(r['log']['at'] - t0); macros['FigTurn'] = num(next(t for t, x, y in l if t > r['log']['at'] - t0 and abs(y - x * 300 / 540) > 3))
    stops = [o for o in runs('平常', 'engine') if o['stop'] > 25]; macros['LateHeldEarly'] = str(sum(o['early'] for o in stops)); macros['LateStopMax'] = num(max(o['stop'] for c, _, _ in COND for o in runs(c, 'engine')), 0)
    # 主线程开始那段长活时，屏幕先等它一格。六种走法都碰得上，看碰上的时候动起来了没有。等着的那一种本来就不动，不数
    gap = {'engine': [], 'rest': []}
    for c in F:
        if c['cond'] != '平常' or c['build'] != 'sync' or c['how'] == 'wait': continue
        press, known = ([m[1] for m in c['marks'] if m[0] == k][-len(c['reps']):] for k in ('点', '改'))
        for p, k in zip(press, known): home = [f for f in c['frames'] if f['t'] < p][-1]; l = [f for f in c['frames'] if f['t'] >= p]; gap['engine' if c['how'] == 'engine' else 'rest'].append(next((far((a['x'], a['y']), (home['x'], home['y'])) for a, b in zip(l, l[1:]) if b['t'] - a['t'] > 25 and a['t'] < k), None)) # 顿的那一刻已经走了多远；没顿的是 None
    hit = {w: [x for x in v if x is not None] for w, v in gap.items()}
    macros['LateGapEngine'] = f"{len(hit['engine'])} of {len(gap['engine'])}"; macros['LateGapRest'] = f"{len(hit['rest'])} of {len(gap['rest'])}"; macros['LateGapRestStill'] = str(sum(x <= 3 for x in hit['rest'])); macros['LateGapRestHit'] = str(len(hit['rest']))
    macros['LateSwapJumpRest'] = num(max(jump(c, 'swap') for c in ('平常', '读屏')))
    # 开跑前定的三条线，过没过。停多久和“点的时候就告诉它位子”的比，多出半格以上算停久了
    top = max(jump(c, 'engine') for c, _, _ in COND); n, base = held('平常', 'engine'), max(o['stop'] for o in runs('平常', 'right'))
    macros['LateJumpOutcome'] = said(top <= line('Jump'), f'at most {num(top)}\\px{{}}'); macros['LateHeldOutcome'] = said(all(o['stop'] <= base + 8 for o in runs('平常', 'engine')), f"{n} of {len(runs('平常', 'engine'))} takes under ordinary load"); macros['LateVisibleOutcome'] = said(max(r['first_move_ms_worst'] for r in pick('平常', 'engine')) <= line('Visible'), f"at most {macros['LateEngineVisibleMax']}\\ms{{}}")
    # 画面和独立的答案比：只借每次改去处的时刻（浏览器报的）和去处，弹簧照微分方程四阶龙格-库塔一小步一小步积，不用引擎的公式。帧的时刻用录制里 BeginFrame 的，和动画是同一个钟
    def solve(ev, times):
        acc = lambda x, v, to: -2 * SPRING * v - SPRING * SPRING * (x - to); x = v = to = 0.; t, i, out = ev[0][0], 0, []
        for T in times:
            while t < T - 1e-9:
                while i < len(ev) and ev[i][0] <= t + 1e-9: to = ev[i][1]; i += 1
                stop = min(T, ev[i][0] if i < len(ev) else T); n = max(1, math.ceil((stop - t) / .25)); h = (stop - t) / n
                for _ in range(n): v1 = acc(x, v, to); b = v + h / 2 * v1; v2 = acc(x + h / 2 * v, b, to); c_ = v + h / 2 * v2; v3 = acc(x + h / 2 * b, c_, to); e = v + h * v3; v4 = acc(x + h * c_, e, to); x, v = x + h / 6 * (v + 2 * b + 2 * c_ + e), v + h / 6 * (v1 + 2 * v2 + 2 * v3 + v4)
                t = stop
            out.append(x)
        return out
    SPRING, off, turns = 14 / 1000, [], []
    for c in F:
        if c['how'] != 'engine': continue
        lag = med([f['t'] - f['b'] for f in c['frames'] if f.get('b') is not None]); tick = lambda f: f['b'] if f.get('b') is not None else f['t'] - lag; press = [m[1] for m in c['marks'] if m[0] == '点'][-len(c['reps']):]
        for i, r in enumerate(c['reps']):
            t0 = press[i]; home = [f for f in c['frames'] if f['t'] < t0][-1]; end = min(t0 + 1700, (press[i + 1] if i + 1 < len(press) else math.inf) - 150, r['log'].get('done') or math.inf); l = [f for f in c['frames'] if t0 <= f['t'] < end]; at, ev = [0, 0], []
            for b in sorted(r['book'], key=lambda b: b['t0']): at = [at[0] + b['d'][0], at[1] + b['d'][1]]; ev.append((b['t0'], *at))
            T = [max(ev[0][0], tick(f)) for f in l]; X, Y = solve([(t, x) for t, x, _ in ev], T), solve([(t, y) for t, _, y in ev], T); off += [math.hypot(f['x'] - home['x'] - x, f['y'] - home['y'] - y) for f, x, y in zip(l, X, Y)]; turns.append(len(ev) - 1)
    macros['LateOdeMax'] = num(max(off)); macros['LateOdePictures'] = f'{len(off):,}'.replace(',', '{,}'); macros['LateOdeTakes'] = str(len(turns)); macros['LateOdeTurns'] = {5: 'five', 6: 'six'}.get(max(turns), str(max(turns)))
_27()
