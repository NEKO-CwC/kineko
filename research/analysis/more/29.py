# 实验 29：没见过引擎的 AI 只看手册搭同一个应用。甲用引擎，乙不用，各三份；试教的（甲试）另算。判卷的行在 29-判卷.json，逐条的毛病在 29-毛病.json，读代码数出来的在 29-答卷.json。还没考的印红字
def _29():
    rows = [r for r in load('29-判卷.json') or [] if '不算' not in r['leg']]; read = {r['who']: r for r in load('29-答卷.json') or []}
    KINDS = (('cover-a', 'Song'), ('photo-lamp', 'Product'), ('headline', 'Article')); WAIT = '\\pending{applications still to be written}'; top = lambda r, k: max(r.get(k) or 0, r.get(k + '_worst') or 0)
    def sheet(w):
        l = [r for r in rows if r['who'] == w]; first = {r['thing']: r for r in l if r['leg'] == '头一次点'}; once = {r['thing']: r for r in l if r['leg'] == '头一次点，全都马上到'}
        if len(first) < 3 or len(once) < 3: return None
        o = {'who': w, 'rows': l, 'first': [first[t]['first_ms'] for t, _ in KINDS], 'worst': [first[t]['first_ms_worst'] for t, _ in KINDS], 'more': [first[t]['stop_ms'] - once[t]['stop_ms'] for t, _ in KINDS], 'stop': [first[t]['stop_ms'] for t, _ in KINDS], 'once': [once[t]['stop_ms'] for t, _ in KINDS], 'reps': first['cover-a']['reps'],
             'jump': max(top(r, 'jump_hot_px') for r in l), 'gone': int(max(top(r, 'gone_frames') for r in l)), 'end': max((r.get('end_px') or 0) for r in l), 'slow': {t: next((r['first_ms'] for r in l if r['leg'] == '处理器放慢 4 倍' and r['thing'] == t), None) for t, _ in KINDS}, **{k: v for k, v in read.get(w, {}).items() if k != 'who'}}
        o['met'] = [o.get('wrong') == 0 if 'wrong' in o else None, o['jump'] <= line('Jump'), o['gone'] == 0 and o['end'] <= line('End'), max(o['first']) <= line('Visible'), max(o['more']) <= STEP_MS + .4]; return o
    ours, others = ([s for i in (1, 2, 3) if (s := sheet(f'{g}-{i}'))] for g in '甲乙')
    # 表：没过线的格子印粗
    mark = lambda ok, text: text if ok in (True, None) else f'\\textbf{{{text}}}'; many = lambda l, n=0: '\\,/\\,'.join(num(x, n) for x in l)
    def cells(name, s):
        m = s['met']; return [name, str(s['wrong']) if m[0] else f"\\textbf{{{s['wrong']}}}" if m[0] is False else '--', mark(m[1], num(s['jump'])), mark(s['gone'] == 0, str(s['gone'])), mark(s['end'] <= line('End'), num(s['end'])), mark(m[3], many(s['first'])), mark(m[4], num(max(0, *s['more']), 0)), many([s[k] for k in ('motion_lines', 'wait_lines', 'keep_lines')]) if 'motion_lines' in s else '--']
    table('manual.tex', 'Applications written from the same specification by instances of a language model, with the engine and its manual or without the engine. \\emph{Faults}: departures from the specification on the prescribed paths and in the random runs. \\emph{Jump}: the largest jump at a change of destination or an arrival. \\emph{Missing}: the most pictures in one recording that lack an element that should be there. \\emph{Rest}: distance from its place at rest. \\emph{Visible}: median time from the first click to visible movement for a song, a product and an article. \\emph{Hold}: the largest increase of the longest hold over the same page with all content arriving at once. \\emph{Lines} written for movement, for waiting and placeholders, and for keeping state. Bold: criterion not met.', 'tab:manual', '@{}lrrrrrrr@{}',
          ['', 'Faults', 'Jump (px)', 'Missing', 'Rest (px)', 'Visible (ms)', 'Hold (ms)', 'Lines'], [cells(f'Engine {i}', s) for i, s in enumerate(ours, 1)] + [cells(f'Without {i}', s) for i, s in enumerate(others, 1)])
    # 正文里的数：两边各几份、过了几份、每条线过了几份、范围
    WORD = ('none', 'one', 'two', 'three')
    for n, l in (('Ours', ours), ('Others', others)):
        put = lambda k, f: macros.__setitem__(f'Manual{n}{k}', f() if l else WAIT); macros['Manual' + n] = str(len(l)) if l else WAIT; put('Passed', lambda: WORD[sum(all(x is not False for x in s['met']) for s in l)])
        for i, k in enumerate(('Paths', 'Still', 'Shown', 'Prompt', 'Held')): put('Met' + k, lambda: WORD[sum(s['met'][i] is not False for s in l)])
        for k, f, n1 in (('Visible', 'first', 0), ('Hold', 'more', 0)): put(k + 'Min', lambda: num(min(x for s in l for x in s[f]), n1)); put(k + 'Max', lambda: num(max(x for s in l for x in s[f]), n1))
        put('VisibleWorst', lambda: num(max(x for s in l for x in s['worst']), 0)); put('JumpMin', lambda: num(min(s['jump'] for s in l))); put('JumpMax', lambda: num(max(s['jump'] for s in l))); put('GoneMax', lambda: str(max(s['gone'] for s in l))); put('RestMax', lambda: num(max(s['end'] for s in l)))
        for k in ('motion_lines', 'wait_lines', 'keep_lines', 'wraps', 'minutes', 'wrong', 'guesses'):
            v = [s[k] for s in l if k in s]; name = ''.join(x.capitalize() for x in k.split('_')); full = v and len(v) == len(l); macros[f'Manual{n}{name}Min'] = str(min(v)) if full else WAIT; macros[f'Manual{n}{name}Max'] = str(max(v)) if full else WAIT
        for t, k in KINDS:
            v = [s['slow'][t] for s in l if s['slow'][t] is not None]; macros[f'Manual{n}Slow{k}Max'] = num(max(v), 0) if v else WAIT; macros[f'Manual{n}Slow{k}Min'] = num(min(v), 0) if v else WAIT
    macros['ManualFirstReps'] = str((ours + others)[0]['reps']) if ours + others else WAIT; macros['ManualTrials'] = str(sum(w.startswith('甲试') for w in read)) if read else WAIT
    # 不用引擎的第一份，正文里单说的几处
    if (s := next((s for s in others if s['who'] == '乙-1'), None)):
        l = s['rows']; c = {r['slow']: r for r in l if r['flow'] == '4' and r['thing'] == 'cover-c'}; hot = lambda r: top(r, 'jump_hot_px')
        for (t, n), a, b, e, g in zip(KINDS, s['first'], s['worst'], s['stop'], s['once']): macros[f'Manual{n}Visible'] = num(a, 0); macros[f'Manual{n}VisibleMax'] = num(b, 0); macros[f'Manual{n}Stop'] = num(e, 0); macros[f'Manual{n}StopAtOnce'] = num(g, 0)
        macros['ManualJump'] = num(hot(c[1]), 0); macros['ManualJumpSlow'] = num(hot(c[5]), 0); macros['ManualJumpRest'] = num(max(hot(r) for r in l if r not in c.values())); macros['ManualGone'] = 'one picture' if s['gone'] == 1 else f"{s['gone']} pictures"
        b = {r['slow']: r for r in l if r['flow'] == '2' and r['leg'] == '返回 a' and r['thing'] == 'cover-b'}; macros['ManualCut'] = num(b[1]['jump_px'], 0)
_29()
