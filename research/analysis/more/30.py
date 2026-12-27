# 实验 30：一张卡片长成整页。一张表只放一台机器、一版内核的行：取行数最全的那一组里最新的。第几版照指纹查（0-engine.py），第 5 版没过的那一格另从旧数里找
def _30():
    import glob
    A = load('30-door.json') or []; old = [r for f in sorted(glob.glob(os.path.join(DATA, 'superseded/30-door*.json'))) for r in json.load(open(f))]
    NAME = {'Apple M2': 'M2', 'Apple M4': 'M4'}; ver = lambda r: version(r.get('kernel')) or '?'; groups = {}
    for r in A: groups.setdefault((r['machine'], r['kernel'][:8]), []).append(r)
    ONE = [('点开', 'Open; a notice pushes the seat down on the way'), ('点开又收', 'Open, return after 140\\ms{}'), ('晚 300 毫秒搭好', 'Page mounted 300\\ms{} late'), ('堵着主线程，位子又挪了', 'Blocked for 110\\ms{}, then the seat moves')]
    TWO = [('停稳以前点 b，半路返回', 'Open a second card from within the first, return'), ('来回', 'Return and forward, five changes in 0.7\\,s')]; ADD = [('半路返回，接着堵主线程', 'Return after 140\\ms{}, blocked for 100\\ms{}'), ('连着改三次，最后一次堵着', 'Three changes, blocked for 90\\ms{} at the last')]
    plan = [(s, w) for s, _ in ONE for w in ('win', 'a')] + [(s, w) for s, _ in TWO for w in ('a', 'b')]
    if not groups: return write('door.tex', '\\pending{tab:door}\n')
    have = lambda l: sum((r['scene'], r['who']) in plan for r in l); (machine, sha), G = max(groups.items(), key=lambda g: (have(g[1]), int(version(g[0][1]) or 0))); R = {(r['scene'], r['who'], r['slow']): r for r in G}; slow = max(r['slow'] for r in G)
    def both(r, k, line=None):
        if not r or r.get(k) is None: return '--'
        t = f"{num(r[k])} {{\\scriptsize({num(r[k + '_worst'])})}}"; return f'\\textbf{{{num(r[k])}}} {{\\scriptsize\\textbf{{({num(r[k + "_worst"])})}}}}' if line and r[k] > line else f"{num(r[k])} {{\\scriptsize\\textbf{{({num(r[k + '_worst'])})}}}}" if line and r[k + '_worst'] > line else t
    cells = lambda s, w: [both(R.get((s, w, v)), 'off_px', 2) for v in (1, slow)]; seen = lambda s: [both(R.get((s, 'win', v)), 'first_ms') for v in (1, slow)]
    rows = [[en] + cells(s, 'win') + cells(s, 'a') + seen(s) for s, en in ONE] + [[f'{en}: {lab}', '', ''] + cells(s, w) + ['', ''] for s, en in TWO for w, lab in (('a', 'first'), ('b', 'second'))] + [['\\multicolumn{7}{@{}l}{\\emph{Added after the plan}}']] + [[en] + cells(s, 'win') + cells(s, 'a') + seen(s) for s, en in ADD]
    n, m = (next(r['reps'] for r in G if r['slow'] == v) for v in (1, slow)); macros['DoorReps'], macros['DoorRepsSlow'] = str(n), str(m)
    table('door.tex', f'A card that becomes a page (engine: kernel version {version(sha)}; {NAME.get(machine, machine)}, real window), at normal speed ({n} takes per cell) and with the engine slowed {slow} times ({m} takes). \\emph{{Outline}} and \\emph{{cover}}: largest distance in any frame between an edge as displayed and as computed by the engine, in pixels; medians over the takes with the largest take in brackets, values beyond the limit of 2\\px{{}} in bold. \\emph{{Growth}}: milliseconds from the click until a frame shows the outline moved by 2\\px{{}}.', 'tab:door', '@{}lrrrrrr@{}', ['', '\\multicolumn{2}{c}{Outline}', '\\multicolumn{2}{c}{Cover}', '\\multicolumn{2}{c}{Growth}'], rows)
    path = os.path.join(TAB, 'door.tex'); t = open(path).read(); sp = f'$1\\times$ & ${slow}\\times$'; open(path, 'w').write(t.replace('    \\midrule\n', f'    \\cmidrule(lr){{2-3}}\\cmidrule(lr){{4-5}}\\cmidrule(l){{6-7}}\n    Sequence & {sp} & {sp} & {sp} \\\\\n    \\midrule\n', 1).replace('\\begin{tabular}', '\\setlength{\\tabcolsep}{4pt}\n  \\begin{tabular}'))
    app, run = '30-door/app.jsx', '30-door/measure.mjs' # 怎么摆的
    for k, f, p in [('Back', run, r"'点开又收': .*?\['wait', (\d+)\], \['back'\]"), ('Hold', run, r"\['jam', (\d+)\]"), ('Jam', run, r"\['backjam', (\d+)\]"), ('Push', run, r"style\.height = '(\d+)px'"), ('Notice', app, r'setTimeout\(\(\) => set\(true\), (\d+)\)'), ('LateBy', app, r"q\.has\('late'\)\).*?performance\.now\(\) \+ (\d+)"), ('Still', run, r'flatMap\(p => c\.map\(q => far\(p, q\)\)\)\) > ([\d.]+)')]: macros['Door' + k] = given(f, p)
    for k, s_ in (('Window', '点开'), ('WindowTwo', '来回')): macros['Door' + k] = given(run, rf"'{s_}': \{{ size: \[(\d+), (\d+)\]", lambda x, y: f'${x}\\times{y}$')
    P = [r for r in G if (r['scene'], r['who']) in plan]; bad = [r for r in P if r['off_px_worst'] > 2]
    macros.update({'DoorVersion': version(sha) or '?', 'DoorMachine': NAME.get(machine, machine), 'DoorSlow': str(slow), 'DoorCells': str(len(P)), 'DoorTakes': str(sum(r['reps'] for r in P)), 'DoorPassed': str(len(P) - len(bad)), 'DoorFailed': str(len(bad)), 'DoorMax': num(max(r['off_px_worst'] for r in P)), 'DoorPassedMax': num(max(r['off_px_worst'] for r in P if r not in bad)), 'DoorBadFrames': str(sum(len(r.get('worst_frames') or []) for r in bad)), 'DoorGone': str(sum(r['gone_frames_worst'] for r in G)), 'DoorStop': str(max(r['stop_ms_worst'] for r in G))})
    # 判定表里的结果和正文里那一句，过没过都照数自己写
    shots = sum(len(r.get('worst_frames') or []) for r in bad); top = num(max(r['off_px_worst'] for r in P)); fine = num(max(r['off_px_worst'] for r in P if r not in bad)); one_ = len(bad) == 1
    macros['DoorPlannedOutcome'] = said(False, f"{len(bad)} of {len(P)} cells, " + (f"{shots} frame{'s' * (shots > 1)} with " if shots else 'up to ') + f'{top}\\px{{}}') if bad else said(True, f'at most {top}\\px{{}}')
    macros['DoorPlanned'] = f"In {len(P) - len(bad)} of the {len(P)} planned cells, no frame deviated by more than {fine}\\px{{}}; in the {'remaining one' if one_ else f'other {len(bad)}'}, the deviation reached {top}\\px{{}}" + (f" in {'a single frame' if shots == 1 else f'{shots} frames'}" if shots else '') + f". According to the criterion {'this cell is' if one_ else 'these cells are'} not met, and {'it was' if one_ else 'they were'} not repeated until {'it was' if one_ else 'they were'}." if bad else f'In all {len(P)} planned cells, no frame deviated by more than {top}\\px{{}}.'
    for s, k in [('点开', 'Open'), ('晚 300 毫秒搭好', 'Late')]:
        for v, w in ((1, ''), (slow, 'Slow')):
            for who, q in (('win', 'Growth'), ('a', 'Cover')):
                r = R.get((s, who, v)); macros[f'Door{k}{q}{w}'] = num(r['first_ms'], 0) if r else f'\\pending{{door {k} {q} {w}}}'; macros[f'Door{k}{q}Max{w}'] = num(r['first_ms_worst'], 0) if r else f'\\pending{{door {k} {q} {w}}}'
    a, b = (float(R[('点开', 'win', 1)][k]) for k in ('first_ms', 'first_ms_worst')); macros['DoorGrowthWorst'] = f'In one take the growth became visible only after {num(b, 0)}\\ms{{}}. We did not find the cause; the criterion concerns the late page only and does not cover this take.' if b > 3 * a else f'The slowest take showed it after {num(b, 0)}\\ms{{}}.'
    late = R.get(('晚 300 毫秒搭好', 'win', 1)); macros['DoorLateOutcome'] = said(late['first_ms_worst'] <= 50, f"at most {num(late['first_ms_worst'], 0)}\\ms{{}}")
    # 改主意的那一下主线程堵 100 毫秒，量封面：第 5 版没过，第 6 版改了。改过以后的取最新的一版
    jam = [r for r in A + old if r['scene'] == ADD[0][0] and r['who'] == 'a' and r['slow'] == 1 and ver(r).isdigit() and r['kernel'][:8] != '2662ac3e']; new = max((r for r in jam if int(ver(r)) >= 6), key=lambda r: int(ver(r)), default=None); macros['DoorNewVersion'] = ver(new) if new else '6 or later'
    for v, n, r in (('5', 'Old', next((r for r in jam if ver(r) == '5'), None)), (macros['DoorNewVersion'], 'New', new)):
        hint = f'cover, main thread blocked after the change, kernel version {v}'; where = f" ({NAME.get(r['machine'], r['machine'])})" if r and r['machine'] != machine else '' # 不在表里那台机器上量的，写明
        macros[f'Door{n}Jump'] = num(r['off_px']) + '\\px{}' if r else f'\\pending{{{hint}}}'; macros[f'Door{n}JumpMax'] = num(r['off_px_worst']) + '\\px{}' if r else '\\pending{worst take}'
        macros[f'Door{n}Outcome'] = said(r['off_px_worst'] <= 2, (f"{num(r['off_px'])}\\px{{}}, worst take " if r['off_px_worst'] > 2 else 'at most ') + f"{num(r['off_px_worst'])}\\px{{}}{where}") if r else f'\\pending{{{hint}}}'
        macros[f'Door{n}Both'] = f"{num(r['off_px'])}\\px{{}} in the median and by {num(r['off_px_worst'])}\\px{{}} in the worst take{where}" if r else f'\\pending{{{hint}}}'
    r = R.get((ADD[0][0], 'win', 1)); macros['DoorJamOutline'] = num(r['off_px_worst']) if r else '\\pending{outline, main thread blocked after the change}'
    # “连着改三次，最后一次堵着”另走 20 遍：第 7 版快停稳时退回去重走，第 8 版改了
    back = {version(r['kernel']): r['off_px'] for r in load('30-door.turnback.json') or []}; hint = '\\pending{twenty takes of the last sequence}'
    macros['DoorBackTakes'] = str(len(back['7'])) if '7' in back else hint; macros['DoorBackBad'] = str(sum(x > 2 for x in back['7'])) if '7' in back else hint; macros['DoorBackFixedMax'] = num(max(back['8'])) if '8' in back and len(back['8']) == len(back['7']) else hint
    macros['DoorBackOutcome'] = said(False, f"{macros['DoorBackBad']} of {macros['DoorBackTakes']} takes, up to {num(max(back['7']), 0)}\\px{{}}") if '7' in back else hint; macros['DoorBackFixedOutcome'] = said(max(back['8']) <= 2, f"at most {num(max(back['8']))}\\px{{}}") if '8' in back else hint
    # “半路返回，接着堵主线程”表里有一遍、一帧没过，另走 20 遍
    again = next((r['off_px'] for r in load('30-door.return.json') or [] if version(r['kernel']) == macros['DoorNewVersion']), None); macros['DoorReturnTakes'] = str(len(again)) if again else '\\pending{takes}'; macros['DoorReturnMax'] = num(max(again)) if again else '\\pending{return, blocked, further takes}'
    # 点以前主线程就堵着。freed：点了以后还堵多久；then：忙完以后多久看得见动
    busy = [r for r in A if r['scene'].startswith('点以前就堵着') and r['slow'] == 1]
    got = {ms: max((r for r in busy if r['scene'].endswith(f' {ms}')), key=lambda r: int(version(r['kernel']) or 0), default=None) for ms in (50, 200, 500)}; one = lambda r, k: f"{num(r[k], 0)} ({num(r[k + '_worst'], 0)})"
    for ms, n in ((50, 'Fifty'), (200, 'TwoHundred'), (500, 'FiveHundred')):
        for f, k in (('freed_ms', 'Freed'), ('then_ms', 'Then')): macros[f'Busy{n}{k}'] = one(got[ms], f) if got[ms] else f'\\pending{{{ms}\\ms{{}} of block left at the click}}'
    # 正文里用一整句，没有数的时候只印一处红字
    series = lambda k: '{}, {} and {}'.format(*(one(r, k) for r in got.values())); macros['BusyResult'] = 'When ' + series('freed_ms') + '\\ms{} of the block were left at the click, the growth was visible ' + series('then_ms') + '\\ms{} after its end (' + ' and '.join(sorted({f"{NAME.get(r['machine'], r['machine'])}, kernel version {ver(r)}" for r in got.values()})) + '; slowest take in brackets).' if all(got.values()) else '\\pending{50, 200 and 500\\ms{} of block left at the click}'
_30()
