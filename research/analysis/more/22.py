# 实验 22：几条规则争同一个属性
d = load('22-same-property.json') or []; sc = {r['condition']: r for r in d if r.get('part') == 'screen'}; nd = [r for r in d if r.get('part') == 'node']
CN = [('1', 'Computable'), ('2', 'Computable, blocked for 200\\ms{}'), ('3', 'Live'), ('4', 'Live, blocked for 200\\ms{}'), ('5', 'Changing places')]; BN = [('readback', 'Baseline: displayed result as new base'), ('split', 'Baseline: pair split, blocked for 200\\ms{}')]
opt = lambda r, k, n=2: num(r[k], n) if r.get(k) is not None else '--'
table('property.tex', 'Two elements whose position is determined by a base, two added contributions, a factor and a limit, under random interruptions and changes of rules. Error of the position measured in each presented picture against a separately written reference, in pixels on the screen after a twofold enlargement. \\emph{Pair} is the largest difference between the errors of the two elements, \\emph{return} the largest deviation of the first step after the block. \\emph{Blocked} is the median number of new pictures during the block. The two baselines are short programs written without the kernel; they run sequences that contain only changes of target.', 'tab:property', '@{}lrrrrrrr@{}',
      ['Condition', 'Sequences', 'Pictures', 'Median', 'Largest', 'Pair', 'Blocked', 'Return'],
      [[en, str(sc[k]['seeds']), f"{sc[k]['frames']:,}".replace(',', '{,}'), num(sc[k]['err_median_px'], 2), num(sc[k]['err_max_px'], 2 if sc[k]['err_max_px'] < 10 else 0), num(sc[k]['spread_max_px'], 2 if sc[k]['spread_max_px'] < 10 else 0), opt(sc[k], 'frames_while_blocked_median', 0), opt(sc[k], 'recover_jump_max_px', 2 if (sc[k].get('recover_jump_max_px') or 0) < 10 else 0)] for k, en in CN + BN if k in sc])
five = [sc[k] for k, _ in CN if k in sc]
if len(five) == 5:
    macros['PropPictures'] = f"{sum(r['frames'] for r in five):,}".replace(',', '{,}'); macros['PropEvents'] = str(sum(r['events'] for r in five)); macros['PropMax'] = num(max(r['err_max_px'] for r in five), 2); macros['PropPair'] = num(max(r['spread_max_px'] for r in five), 2)
    macros['PropReturn'] = num(max(r['recover_jump_max_px'] for r in five if r.get('recover_jump_max_px') is not None), 2); macros['PropCatch'] = num(sc['4']['catch_up_step_max_ms'], 1); macros['PropBlockComp'] = num(sc['2']['frames_while_blocked_median'], 0); macros['PropLoopMax'] = num(max(sc['3']['err_max_px'], sc['4']['err_max_px']), 2)
    macros['PropReadback'] = num(sc['readback']['err_max_px'], 0); macros['PropSplit'] = num(sc['split']['spread_max_px'], 0); macros['PropSeeds'] = str(sc['1']['seeds'])
if nd: macros['PropNodePoints'] = f"{sum(r['points'] for r in nd):,}".replace(',', '{,}'); macros['PropNodeMax'] = num(max(r['kernel_vs_oracle_max_px'] for r in nd), 3); macros['PropNodeScenes'] = str(sum(r['scenes'] for r in nd))
# 图：同一条随机序列，算得出的和现场的各一条；点是上屏的画面，线是标准答案
fr = load('22-same-property.frames.json') or []; FIG = os.path.join(HERE, '../paper/figures'); os.makedirs(FIG, exist_ok=True)
for c in ('2', '4'):
    rows = [r for r in fr if r['condition'] == c and r['seed'] == 3]
    if rows: open(os.path.join(FIG, f'property-{c}.dat'), 'w').write('t a b ra rb blocked\n' + ''.join(f"{r['shown_ms']} {r['a_px']} {r['b_px']} {r['a_ref_px']} {r['b_ref_px']} {int(r['blocked'])}\n" for r in rows))
