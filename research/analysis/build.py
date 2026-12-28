"""Turn ../datasets/*.json into LaTeX tables, figures and number macros for ../paper. Standard library only.

A dataset that is missing produces a visible "not yet measured" mark instead of a table, never a guess.
"""
import json, os, statistics as st

HERE = os.path.dirname(os.path.abspath(__file__))
DATA, TAB = os.path.join(HERE, '../datasets'), os.path.join(HERE, '../paper/tables')
os.makedirs(TAB, exist_ok=True); macros = {}

def load(name):
    path = os.path.join(DATA, name)
    if not os.path.exists(path): return None
    d = json.load(open(path)); return d if isinstance(d, list) else d.get('rows', d)

def num(x, n=1): return '--' if x is None else f'{x:.{n}f}'
def span(m, a, b, n=1): return '--' if m is None else f'{num(m, n)} {{\\scriptsize({num(a, n)}--{num(b, n)})}}'
def write(name, text): open(os.path.join(TAB, name), 'w').write(text)
def table(name, caption, label, spec, head, rows, note=''):
    if not rows: return write(name, f'\\pending{{{label}}}\n')
    body = ' \\\\\n    '.join(' & '.join(r) for r in rows)
    write(name, f'''\\begin{{table}}[t]
  \\caption{{{caption}}}
  \\label{{{label}}}
  \\footnotesize
  \\begin{{tabular}}{{{spec}}}
    \\toprule
    {' & '.join(head)} \\\\
    \\midrule
    {body} \\\\
    \\bottomrule
  \\end{{tabular}}
  {note}
\\end{{table}}
''')

# --- 01 preparation ladder
RUNG = {'r0': 'Absent, inserted on input', 'r1': 'In the document, \\texttt{display:none}', 'r2': 'Laid out, \\texttt{content-visibility:hidden}', 'r3': 'Laid out, \\texttt{visibility:hidden}', 'r4': 'Painted, covered by the current page', 'r5': 'On top, opacity 0.001', 'r6': 'As above, outside the viewport', 'r7': 'On top, opacity 0.001, animations paused', 'r5z': 'On top, opacity 0'}
d = load('01-prepare-ladder.json') or []; by = {r['rung']: r for r in d}
table('ladder.tex', 'Residual cost at input for each state in which a target page of 2{,}500 elements can wait. Medians in milliseconds, with minimum and maximum. \\emph{Memory} is the additional tile memory held at rest, in MB; \\emph{preparation} the longest task at rest when the page is prepared without slicing.', 'tab:ladder', '@{}lrrrrrr@{}',
      ['State before input', 'First frame', 'Longest task', 'Layout', 'Tiles', 'Memory', 'Preparation'],
      [[RUNG[k], span(by[k]['first_frame_ms'], by[k]['first_frame_min_ms'], by[k]['first_frame_max_ms']), num(by[k]['click_longest_task_ms']), num(by[k]['click_layout_ms']), str(by[k]['click_raster_tasks']), num(by[k].get('extra_tile_memory_mb'), 0), num(by[k]['prep_longest_task_ms'])] for k in RUNG if k in by])
for k, n in [('r0', 'Absent'), ('r1', 'None'), ('r2', 'Cv'), ('r3', 'Vis'), ('r4', 'Covered'), ('r5', 'Top'), ('r7', 'Paused')]:
    if k in by: macros['Rung' + n + 'First'] = num(by[k]['first_frame_ms'], 0 if by[k]['first_frame_ms'] >= 20 else 1); macros['Rung' + n + 'Task'] = num(by[k]['click_longest_task_ms'], 0 if by[k]['click_longest_task_ms'] >= 20 else 1)

# --- 02 commit cost
d = load('02-commit-cost.json') or []
cache = [r for r in d if r.get('part') == 'B-cache' and r.get('max_err_px')]
CH = {'整页滚动': 'page scrolled', '滚动框滚动': 'inner container scrolled', '上面内容变高': 'content above grew', '上面变高下面变矮总高不变': 'content above grew, total height unchanged', '框里插一行框高不变': 'row inserted, container height unchanged', '两条换位': 'two rows swapped', '祖先加了位移': 'transform added to an ancestor', '自己改了定位': 'own position changed', '目标自己变大': 'element itself grew', '窗口 1280 变 1000': 'viewport resized'}
table('cache.tex', 'Changes that move an element, the error of a cached rectangle, and whether a page is notified. \\emph{RO} stands for a \\texttt{ResizeObserver} on the element and its containers together with \\texttt{scroll} and \\texttt{resize} events; \\emph{IO} for an \\texttt{IntersectionObserver}. No notification arrives within the same task.', 'tab:cache', '@{}lrcc@{}',
      ['Change', 'Error (px)', 'RO', 'IO'], [[CH.get(r['change'], r['change']), num(r['max_err_px'], 0), 'yes' if r['caught_by_ro_scroll_resize'] else 'no', 'yes' if r['caught_by_intersection_observer'] else 'no'] for r in cache])
if cache: macros['CacheChanges'] = str(len(cache)); macros['CacheMissed'] = str(sum(not r['caught_by_ro_scroll_resize'] for r in cache))

# --- 03 retargeting
d = load('03-retarget.json') or []
METHOD = [('1', 'Start when shown'), ('2', 'Explicit start time'), ('3c', 'Future commit time'), ('4', 'Added motion, nested element'), ('6', 'Added motion, \\texttt{translate} beside \\texttt{transform}'), ('5', 'Added motion, \\texttt{composite:add}')]
rt = {(r['method'], r['block_ms']): r for r in d if r.get('scenario') == 'one_retarget'}
big = lambda v: f'{v:.0f}' if v >= 10 else f'{v:.1f}'
table('retarget.tex', 'Displacement that is not explained by the spring when a 1{,}000-pixel motion is reversed after 0.15\\,s and the main thread is blocked for a given time in the input handler. Median and largest absolute value of five repetitions (four at 150\\ms{}), in pixels, measured on the presented frames at 60\\,Hz.', 'tab:retarget', '@{}lrrrrr@{}',
      ['Construction', '0\\ms{}', '8\\ms{}', '20\\ms{}', '50\\ms{}', '150\\ms{}'],
      [[name] + [(f"{abs(rt[(m, b)]['jump_px_median']):.1f} {{\\scriptsize({big(max(abs(rt[(m, b)]['jump_px_min']), abs(rt[(m, b)]['jump_px_max'])))})}}" if (m, b) in rt and rt[(m, b)].get('jump_px_median') is not None else '--') for b in (0, 8, 20, 50, 150)] for m, name in METHOD if any((m, b) in rt for b in (0, 8, 20, 50))])

# --- 10 minimal chain
rows = [r for f in ('10-skeleton.json',) for r in (load(f) or [])]
if not rows: rows = [r for f in ('10-skeleton-old.json', '10-skeleton-cold.json', '10-skeleton-ready.json') for r in (load(f) or [])]
MODE = [('旧次序', 'All work on input'), ('新路没备', 'Moves first, nothing prepared'), ('新路备好', 'Moves first, content prepared')]
sk = {(r['mode'], r['phase']): r for r in rows}
f3 = lambda s, n=1: '--' if not s or s.get('median') is None else span(s['median'], s['min'], s['max'], n)
table('skeleton.tex', 'A transition on a synthetic page with a target of 2{,}500 elements. The three conditions perform the same visible transition and differ only in when the work is done. Medians in milliseconds, with minimum and maximum. \\emph{Script} is the engine\'s own code in the input handler; \\emph{content} is the time from input until the new content starts to appear.', 'tab:skeleton', '@{}lrrrrr@{}',
      ['Opening', 'First frame', 'Longest task', 'Script', 'Content', 'Late frames'],
      [[name, f3(sk[(m, '点开')]['first_frame_ms']), f3(sk[(m, '点开')]['longest_task_ms']), f3(sk[(m, '点开')]['script_ms']), f3(sk[(m, '点开')]['content_ms'], 0), f3(sk[(m, '点开')]['dropped'], 0)] for m, name in MODE if (m, '点开') in sk])
for m, n in [('旧次序', 'Old'), ('新路没备', 'Cold'), ('新路备好', 'Ready')]:
    if (m, '点开') in sk: macros['Sk' + n + 'First'] = num(sk[(m, '点开')]['first_frame_ms']['median'], 0); macros['Sk' + n + 'Script'] = num(sk[(m, '点开')]['script_ms']['median'], 0 if sk[(m, '点开')]['script_ms']['median'] >= 10 else 1); macros['Sk' + n + 'Content'] = num(sk[(m, '点开')]['content_ms']['median'], 0); macros['Sk' + n + 'Task'] = num(sk[(m, '点开')]['longest_task_ms']['median'], 1)

extra = os.path.join(HERE, 'extra.py')
if os.path.exists(extra): exec(open(extra).read())
for f in sorted(os.listdir(os.path.join(HERE, 'more'))):
    if f.endswith('.py'): exec(open(os.path.join(HERE, 'more', f)).read())
write('numbers.tex', '% generated by analysis/build.py\n' + ''.join(f'\\newcommand{{\\{k}}}{{{v}}}\n' for k, v in sorted(macros.items())))
print('tables:', sorted(os.listdir(TAB))); print(macros)
