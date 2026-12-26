# Tables for experiments 00, 02 (A, C), 04 and 05. Executed by build.py, which provides load, num, span, table, write, macros, st.
from collections import defaultdict

med = lambda l: st.median([x for x in l if x is not None]) if any(x is not None for x in l) else None

# --- 00 calibration
d = load('00-calibration.json') or []; g = defaultdict(list)
for r in d: g[(r.get('part'), r.get('condition'))].append(r)
LOAD = [('脚本：空转 12 毫秒', 'Script, busy loop of 12\\ms{}'), ('样式：八千个元素换规则', 'Style, 8{,}000 elements'), ('样式＋排版：八千个元素改宽度', 'Style and layout, 8{,}000 elements'), ('重画：主线程合计', 'Repaint without layout')]
rows = [[en, span(med([x['truth_ms'] for x in g[('准', zh)]]), min(x['truth_ms'] for x in g[('准', zh)]), max(x['truth_ms'] for x in g[('准', zh)])), span(med([x['tool_ms'] for x in g[('准', zh)]]), min(x['tool_ms'] for x in g[('准', zh)]), max(x['tool_ms'] for x in g[('准', zh)])), num(max(abs(x['diff_ms']) for x in g[('准', zh)]), 2)] for zh, en in LOAD if g.get(('准', zh))]
table('calibration.tex', 'Known loads as timed by the page and as attributed by the suite to the corresponding category, in milliseconds (four repetitions each).', 'tab:calibration', '@{}lrrr@{}', ['Load', 'Page', 'Suite', 'Largest difference'], rows)
if rows: macros['CalWorst'] = num(max(abs(x['diff_ms']) for zh, _ in LOAD for x in g.get(('准', zh), [])), 2)
for zh, k in [('录制开销·纯计算', 'OverheadCompute'), ('录制开销·两千个小任务', 'OverheadTasks'), ('录制开销·一帧画面', 'OverheadFrame')]:
    if g.get(('开销', zh)): macros[k] = num(g[('开销', zh)][0]['overhead_pct'], 0)
agree = [x for (p, c), l in g.items() if p == '对账' and c.startswith('主线程') for x in l]
if agree: macros['AgreeKinds'] = str(len(agree)); macros['AgreeWorst'] = num(max(abs(x['diff_ms']) for x in agree), 2)
press = lambda c: [x['fixed_work_ms'] for x in sorted(g.get(('冷热', c), []), key=lambda x: x['press'])]
rng = lambda l: f'{min(l):.0f}--{max(l):.0f}'
fresh, primed = press('不录，页面刚开就按'), press('先按 10 下，再开录')
if len(fresh) >= 16: macros['ColdEarly'] = rng(fresh[:9]); macros['ColdLate'] = rng(fresh[10:])
if primed: macros['ColdWarm'] = num(primed[0], 0)
PRESS = [('不录，页面刚开就按', 'New page'), ('开录，等 0.1 秒', 'New page, recorded'), ('先按 10 下，再开录', 'After ten presses, recorded')]
table('cold.tex', 'Duration of the same fixed computation for successive presses in a new page, in milliseconds. One page per row.', 'tab:cold', '@{}lrrrrrr@{}', ['Condition', '1st', '2nd', '5th', '8th', '12th', '16th'],
      [[en] + [num(press(zh)[n - 1]) if len(press(zh)) >= n else '--' for n in (1, 2, 5, 8, 12, 16)] for zh, en in PRESS if press(zh)])

# --- 02 A: animations started on input; C: motion first, content later
d = load('02-commit-cost.json') or []
A = [r for r in d if r.get('part') == 'A' and r.get('click_task_ms') is not None]; HOW = {'现造': 'Created on input', '提前造好暂停': 'Created before, paused'}
if A:
    ns = sorted({r['n'] for r in A}); hows = list(dict.fromkeys(r['how'] for r in A)); EN = ['Created on input', 'Created before, \\texttt{play()}', 'Created before, new keyframes', 'One animation on the parent']
    table('commit.tex', 'Main-thread time to start $N$ compositor animations on input: input task and the following frame task together, in milliseconds.', 'tab:commit', '@{}l' + 'r' * len(ns) + '@{}', ['Method'] + [f'$N={n}$' for n in ns], [[EN[i] if i < len(EN) else h] + [num(next((r['main_total_ms'] for r in A if r['how'] == h and r['n'] == n), None), 2) for n in ns] for i, h in enumerate(hows)])

# --- 05 A: idle work; B: cleaning up
d = load('05-idle-budget.json') or []
CN = {'0_no_work': 'No background work', '1_all_at_once': 'All at once', '2_requestIdleCallback': '\\texttt{requestIdleCallback}', '3_postTask_bg_4ms': 'Background tasks, slices of 4\\ms{}', '3b_postTask_4ms_layout_left_to_frame': 'The same, layout left to the frame', '4_postTask_bg_1.5ms': 'Background tasks, slices of 1.5\\ms{}', '5_frame_budget_30pct': 'At most 30\\,\\% of each interval'}
A = {r['condition']: r for r in d if r.get('part') == 'A'}
table('slices.tex', 'Building and laying out 3{,}000 elements while animations run (four repetitions). \\emph{Delay} is the time from a click at a random moment to its handler; \\emph{missed} counts refreshes missed by an animation driven by the main thread. The compositor animation missed none.', 'tab:slices', '@{}lrrrrr@{}', ['Schedule', 'Delay, median', 'Delay, max', 'Longest slice', 'Missed', 'Finished after'],
      [[en, num(A[k]['click_to_handler_ms_median']), num(A[k]['click_to_handler_ms_max']), num(A[k]['slice_ms_max']), num(A[k]['main_anim_dropped_frames_median'], 0), num(A[k]['finish_ms_median'], 0) if k[0] != '0' else '--'] for k, en in CN.items() if k in A])
BN = {'0_nothing_to_clean': 'Nothing to undo', '1_all_at_once': 'All at once', '2_per_frame_1.5ms': 'Slices of 1.5\\ms{} per frame', '2b_per_frame_8_ops': 'Eight operations per frame', '3_postTask_background': 'Background task', '4_keep_layers': 'Layers kept, values changed'}
B = {r['condition']: r for r in d if r.get('part') == 'B'}
table('cleanup.tex', 'Undoing a transition: cancelling 40 animations, demoting 40 layers and removing 30 nodes. Medians of four repetitions; the last column is a maximum.', 'tab:cleanup', '@{}lrrrr@{}', ['Schedule', 'Longest frame (ms)', 'Raster tiles', 'Finished after (ms)', 'Click delay (ms)'],
      [[en, num(B[k]['worst_frame_main_ms_median']), num(B[k]['raster_tiles_median'], 0), num(B[k]['cleanup_took_ms_median'], 0), num(B[k]['click_to_handler_ms_max'])] for k, en in BN.items() if k in B])

# --- 11 first execution of the plan
d = load('11-cold-plan.json') or []
P = lambda how, call, k: med([r[k] for r in d if r['method'] == how and r['call'] == call])
if d:
    table('coldplan.tex', 'Time to compute a plan and to create its animations for successive calls in a new page, in milliseconds. Medians of six pages.', 'tab:coldplan', '@{}lrrrrr@{}', ['Planner', '1st call', '2nd', '3rd', '5th', '10th'],
          [[en] + [num(P(h, c, 'plan_ms') + P(h, c, 'animate_ms')) for c in (1, 2, 3, 5, 10)] for h, en in [('sampled', 'Springs sampled on input'), ('standard', 'One standard curve')]])
    macros['PlanSampled'] = num(P('sampled', 1, 'plan_ms') + P('sampled', 1, 'animate_ms'), 0); macros['PlanStandard'] = num(P('standard', 1, 'plan_ms') + P('standard', 1, 'animate_ms'), 1)

# --- 04 first click in a new page, and rest. Every row of the native batch; the browser reports presentation in steps of 8 ms and nothing below 16 ms
raw = [r for r in (load('04-idle-cold-start.reps.json') or []) if not r.get('error')]
F = [('dry_0', 'Nothing, new browser'), ('dry_0_gpu_warm', 'Nothing, browser had shown such a page'), ('dry_1', 'Complete operation once'), ('dry_10', 'Complete operation ten times'), ('dry_10_then_10s', 'Ten times, then 10\\,s of rest')]
def shown(c, n):
    l = sorted((r['event_ms'] if r['event_ms'] is not None else 0) for r in raw if r.get('question') == 'first_click' and not r.get('headed') and r['condition'] == c and r['nth'] == n)
    return l
low = lambda v: '$<$16' if v < 16 else f'{v:.0f}'
def lst(l): return ', '.join(low(v) for v in l) if l else '--'
rows = [[en, str(len(shown(c, 1))), lst(shown(c, 1)), lst(shown(c, 2))] for c, en in F if shown(c, 1)]
table('first.tex', 'First and second click in a new page: time from the event until its frame is presented, for every repetition, in milliseconds. The browser reports this time in steps of 8\\ms{} and omits values below 16\\ms{}.', 'tab:first', '@{}lrll@{}', ['Done at rest before the click', 'Pages', 'First click', 'Second click'], rows)

I = [r for r in raw if r.get('question') == 'idle' and not r.get('headed') and r.get('first_frame_ms') is not None]
first_of = {}
for r in I: first_of.setdefault(r['dir'], id(r))
I = [r for r in I if id(r) != first_of[r['dir']]] # the first repetition after the start of a recording is a warm-up
W = [('a', .05, 'Nothing, 0.05\\,s'), ('a', 1, 'Nothing, 1\\,s'), ('a', 4, 'Nothing, 4\\,s'), ('a', 10, 'Nothing, 10\\,s'), ('b', 4, 'Minimal animation, 4\\,s'), ('c', 4, 'Computation of 1\\ms{} every 200\\ms{}, 4\\,s'), ('d', 4, 'Next page painted, animations paused, 4\\,s')]
pw = {r['condition']: r for r in (load('04-idle-cold-start.json') or []) if r.get('question') == 'idle_power'}
def cell(m, s_, k, n=1):
    l = [r[k] for r in I if r['condition'] == m and r['idle_s'] == s_ and r.get(k) is not None]
    return (span(med(l), min(l), max(l), n) if l else '--'), len(l)
rows = [[en, str(cell(m, s_, 'first_frame_ms')[1]), cell(m, s_, 'first_frame_ms')[0], cell(m, s_, 'main_ms')[0], cell(m, s_, 'gpu_process_ms')[0], (num(pw[m]['idle_all_w'], 2) if s_ == 4 and m in pw else '--')] for m, s_, en in W if cell(m, s_, 'first_frame_ms')[1]]
table('rest.tex', 'The first interaction after a period of rest in a page in which the operation had been exercised: time to the first frame, main-thread time and time in the GPU process, in milliseconds, with minimum and maximum. \\emph{Power} is the consumption of the chip during the rest period, in watts, recorded separately.', 'tab:rest', '@{}lrrrrr@{}', ['During rest', 'Clicks', 'First frame', 'Main thread', 'GPU process', 'Power'], rows)
