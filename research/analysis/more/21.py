# 实验 21：同一个内核写十三个场景。表里外部六题数的是出题人给的条件，自己的数的是自己写死的检查
d = load('21-scenes.json') or []
S21 = {'beat-disc': 'Disc on the beat, cursor brightens', 'volume-bars': '24 bars on live volume', 'settings': 'Settings open, the page makes room', 'hue': 'One hue for the whole site', 'header': 'Header shrinks on scroll', 'card-page': 'Card opens into a page', 'anchor-swap': 'Manners of the leader replaced', 'trail': 'Van with three trail points', 'labels': 'Five crowded price labels', 'album': 'Half-turned album page', 'bubbles': 'Bubbles that push one another', 'sheet': 'Map sheet hands drag to list', 'chart': 'Chart morphs under the cursor'}
V21 = {'all': 'all', 'part': 'in part', 'none': '\\textbf{no}'}
own, ext = [r for r in d if r['by'] == 'authors'], [r for r in d if r['by'] != 'authors']
def r21(r):
    met = f"{r['given_conditions_met']}/{r['given_conditions']}" if r['given_conditions'] else f"{r['checks_passed']}/{r['checks_total']}"
    return [S21[r['scene']], V21[r['verdict']], met, str(r['values']), f"{r['rules_written']} ({r['rules_registered']})", str(r['arbitrary_rule_functions'] + r['arbitrary_source_functions']), str(r['custom_writes']), str(r['motion_lines']), str(r['pushed_lines'])]
rows = [r21(r) for r in own] + [r21(r) for r in ext]
if own and ext: rows[len(own)][0] = '\\midrule\n    ' + rows[len(own)][0]
table('scenes.tex', 'Thirteen scenes written against one unchanged kernel; the last six were set by two outside models. \\emph{Met}: conditions met of those required, for the last six the conditions given with the scene. \\emph{Rules}: places in the source, and rules registered at run time in parentheses. \\emph{Arb.}: functions that are not one linear conversion. \\emph{Writes}: properties added by the scene. \\emph{Lines}: code for the motion, without markup; \\emph{app}: those among them that do work the kernel leaves to the application.', 'tab:scenes', '@{}llrrrrrrr@{}',
      ['Scene', 'Expressed', 'Met', 'Values', 'Rules', 'Arb.', 'Writes', 'Lines', 'app'], rows)
if d:
    tot = lambda k, l=d: sum(r[k] for r in l)
    done, extdone = [r for r in d if r['verdict'] != 'none'], [r for r in ext if r['verdict'] != 'none'] # 写不出的那一题没有多少代码，不放进“推给应用多少”的分母
    miss = [c for c in load('21-scenes.checks.json') if c['passed_reps'] < c['reps'] and c['scene'] in {r['scene'] for r in done}]
    assert len(miss) == 1 and miss[0]['scene'] == 'labels', '正文写的是只有价签那题有一条没过，数据变了要改正文'
    macros.update({
        'ScenesAll': str(len(d)), 'ScenesOwn': str(len(own)), 'ScenesExt': str(len(ext)), 'ScenesReps': str(d[0]['reps']),
        'ScenesExtAll': str(sum(r['verdict'] == 'all' for r in ext)), 'ScenesExtPart': str(sum(r['verdict'] == 'part' for r in ext)), 'ScenesExtNone': str(sum(r['verdict'] == 'none' for r in ext)),
        'ScenesGivenMet': str(tot('given_conditions_met', ext)), 'ScenesGiven': str(tot('given_conditions', ext)),
        'ScenesOwnChecks': str(tot('checks_total', own)), 'ScenesOwnPassed': str(tot('checks_passed', own)),
        'ScenesDone': str(len(done)), 'ScenesExtraChecks': str(tot('checks_total', ext) - tot('given_conditions', ext)), 'ScenesFailWorst': num(miss[0]['worst'], 2), 'ScenesFailLimit': num(miss[0]['limit'], 1), 'ScenesFailLead': num(next(r for r in d if r['scene'] == 'labels')['timeline_ahead_ms'], 1),
        'ScenesFns': str(tot('rule_functions', done)), 'ScenesArb': str(tot('arbitrary_rule_functions', done)), 'ScenesArbSource': str(tot('arbitrary_source_functions', done)),
        'ScenesLines': str(tot('motion_lines', done)), 'ScenesPushed': str(tot('pushed_lines', done)), 'ScenesPushedOwn': str(tot('pushed_lines', own)), 'ScenesLinesOwn': str(tot('motion_lines', own)), 'ScenesPushedExt': str(tot('pushed_lines', extdone)), 'ScenesLinesExt': str(tot('motion_lines', extdone)),
        'ScenesPushedOrder': str(tot('pushed_order_lines')), 'ScenesPushedConflict': str(tot('pushed_conflict_lines')), 'ScenesPushedInterrupt': str(tot('pushed_interrupt_lines')), 'ScenesPushedOther': str(tot('pushed_other_lines')),
        'ScenesHash': d[0]['kernel_sha256'][:12], 'ScenesDiscarded': str(tot('discarded_reps')) if tot('discarded_reps') else 'none',
    })
    assert not any(r['verdict'] == 'part' for r in ext), '正文写的是外部六题只有全做到和写不出两种，数据变了要改正文'
    assert len({r['kernel_sha256'] for r in d}) == 1 and all(r['kernel_unchanged'] for r in d)

# 数据不在的时候，正文里的命令也得有，印红字，全文照样编得过
for S21M in ['ScenesAll', 'ScenesArb', 'ScenesDiscarded', 'ScenesExtAll', 'ScenesExtNone', 'ScenesExtPart', 'ScenesFns', 'ScenesHash', 'ScenesLines', 'ScenesLinesExt', 'ScenesLinesOwn', 'ScenesOwnChecks', 'ScenesOwnPassed', 'ScenesPushed', 'ScenesPushedExt', 'ScenesPushedOwn', 'ScenesReps', 'ScenesDone', 'ScenesArbSource', 'ScenesExtraChecks', 'ScenesFailWorst', 'ScenesFailLimit', 'ScenesFailLead', 'ScenesGiven', 'ScenesGivenMet', 'ScenesAll']: macros.setdefault(S21M, '\\pending{21}')
