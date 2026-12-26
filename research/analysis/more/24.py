# 实验 24、06：规则放在哪里跑
d = load('24-where-to-run.json') or []; T = {(r['part'], r['n'], r['mode']): r for r in d if r.get('part') in ('time', 'film', 'cost', 'ref')}; V = [r for r in d if r.get('part') == 'verdict']
MN = [('loop', 'All in the loop'), (None, 'Placed by hand'), ('auto', 'Automatic')]; MAN = {30: 'manual-all', 300: 'manual-batch'}
rows = []
for n in (30, 300):
    for m, en in MN:
        m = m or MAN[n]; t, f = T.get(('time', n, m)), T.get(('film', n, m))
        if t and f: rows.append([str(n), en, span(f['first_changed_frame_ms'], f['first_changed_frame_min_ms'], f['first_changed_frame_max_ms'], 0), span(t['longest_task_ms'], t['longest_task_min_ms'], t['longest_task_max_ms']), num(t['main_100_ms'], 0), span(t['frame_main_ms'], t['frame_main_min_ms'], t['frame_main_max_ms']), num(t['main_1500_ms'], 0), f"{f['hold_new_frames_last']:g} {{\\scriptsize({f['hold_new_frames_last_min']:g}--{f['hold_new_frames_last_max']:g})}}"])
table('place.tex', 'One set of rules carried out in three ways. Medians of 12 repetitions in milliseconds, with minimum and maximum. \\emph{First change} is the time from the click to the first picture in which an element has moved, \\emph{longest} the longest main-thread task that follows the click, \\emph{100\\ms{}} and \\emph{1.5\\,s} the main-thread time in the period after the click, \\emph{frame} the main-thread time per frame during the motion. \\emph{Blocked} is the number of new pictures of the element that departs last during a block of 200\\ms{}.', 'tab:place', '@{}rlrrrrrr@{}',
      ['Elements', 'Execution', 'First change', 'Longest', '100\\ms{}', 'Frame', '1.5\\,s', 'Blocked'], rows)
for n, w in ((30, 'S'), (300, 'L')):
    for m, k in (('loop', 'Loop'), (MAN[n], 'Hand'), ('auto', 'Auto')):
        t, f = T.get(('time', n, m)), T.get(('film', n, m))
        if t and f: macros[f'Place{w}{k}Frame'] = num(t['frame_main_ms'], 1); macros[f'Place{w}{k}First'] = num(f['first_changed_frame_ms'], 0); macros[f'Place{w}{k}Long'] = num(t['longest_task_ms'], 1); macros[f'Place{w}{k}Total'] = num(t['main_1500_ms'], 0); macros[f'Place{w}{k}Styled'] = num(t['frame_styled_elements'], 0); macros[f'Place{w}{k}Err'] = num(f['max_err_px'], 1); macros[f'Place{w}{k}ErrMax'] = num(f['max_err_max_px'], 1)
if V: macros['PlaceItems'] = str(len(V)); macros['PlaceBetter'] = str(sum(r['verdict'] == 'better' for r in V)); macros['PlaceWorse'] = str(sum(r['verdict'] == 'worse' for r in V)); macros['PlaceOpen'] = str(sum(r['verdict'] == 'undecided' for r in V))
pr = next((r for r in d if r.get('part') == 'params'), None)
if pr: macros['PlaceInstant'] = str(pr['instant']); macros['PlaceBudget'] = str(pr['budget_ms'])
allc = T.get(('ref', 300, 'manual-all'))
if allc: macros['PlaceAllLong'] = num(allc['longest_task_ms'], 1); macros['PlaceAllCount'] = str(allc['created'])
E6 = load('06-live-value.json') or []
live = lambda n: [r['main_ms_per_frame'] for r in E6 if r['elements'] == n and r['method'] not in ('idle', 'composited')]
for n, w in ((30, 'S'), (300, 'L')):
    if live(n): macros['Live' + w] = f'{min(live(n)):.1f} to {max(live(n)):.1f}'
