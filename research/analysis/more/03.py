# 实验 03：几种改去处的接法。表在 build.py 里，这里只补正文要引的几个数
def _03():
    d = load('03-retarget.json') or []; R = {(r['method'], r['block_ms']): r for r in d if r.get('scenario') == 'one_retarget'}
    if not R: return
    worst = lambda r: max(abs(r['jump_px_min']), abs(r['jump_px_max'])); whole = lambda v: num(v, 0)
    a, n, t = R[('2', 50)], [R[k] for k in R if k[0] in '46'], R[('3c', 150)]
    macros['FixBlock'] = str(a['block_ms']); macros['FixReps'] = str(a['reps']); macros['FixRepsLong'] = str(t['reps']); macros['FixDistance'] = f"{a['distance_px']:,}".replace(',', '{,}'); macros['FixOffset'] = whole(abs(a['offset_from_old_px_median'])); macros['FixJump'] = whole(abs(a['jump_px_median'])); macros['FixJumpMax'] = whole(worst(a)); macros['FixTwentyMax'] = whole(worst(R[('2', 20)]))
    macros['AddJump'] = num(max(worst(r) for r in n)); macros['AddBlock'] = str(max(r['block_ms'] for r in n)); macros['AddRuns'] = str(sum(r['reps'] for r in n))
    macros['HoldJump'] = whole(abs(t['jump_px_median'])); macros['HoldJumpMax'] = whole(worst(t)); hold = [r for k, r in R.items() if k[0] == '3c' and k[1] <= 50]; macros['HoldOk'] = num(max(worst(r) for r in hold))
    macros['FixTheory'] = num(max(r['offset_vs_theory_error_px_max'] for k, r in R.items() if k[0] == '2'))
_03()
