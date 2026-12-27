# 实验 26：点一下，圆盘飞走，同时搭 3000 张卡片。只取背景一节要的，和细心写法打平的那两格
def _26():
    d = load('26-four-way.json') or []; R = {(r['scene'], r['who']): r for r in d if r.get('scene') in ('fly', 'film') and r.get('n') == 3000}
    a, f, slow = R.get(('fly', 'react')), R.get(('film', 'react')), R.get(('fly', 'react@4x'))
    if a:
        macros['MountCards'] = f"{a['n']:,}".replace(',', '{,}'); macros['MountReps'] = str(a['reps'])
        for k, n in [('main_ms', 'MountMain'), ('main_min_ms', 'MountMainMin'), ('main_max_ms', 'MountMainMax'), ('longest_task_ms', 'MountLongest'), ('script_ms', 'MountScript'), ('style_ms', 'MountStyle'), ('layout_ms', 'MountLayout'), ('paint_ms', 'MountPaint')]: macros[n] = num(a[k], 0)
        macros['MountRest'] = num(a['gc_ms'] + a['other_ms'], 0)
    if f: macros['MountVisible'] = num(f['first_move_ms'], 0); macros['MountFilmReps'] = str(f['reps'])
    if a and slow:
        for k, n in [('main_ms', 'SlowMain'), ('layout_ms', 'SlowLayout'), ('script_ms', 'SlowScript')]: macros[n] = num(slow[k] / a[k])
    for who, n in [('react-tr-own', 'Careful'), ('ours-tr', 'Trial')]: # Trial 是第 3 版内核加试做的接头，不是舞台
        for k, m in [('first_move_ms', 'Visible'), ('first_screen_ms', 'Screen')]: macros[n + m] = num(R[('film', who)][k]) if ('film', who) in R else f'\\pending{{{n} {m}}}'
        if ('fly', who) in R: macros[n + 'Longest'] = num(R[('fly', who)]['longest_task_ms'])
    w = {r['who']: r for r in load('26-four-way-window.json') or []}
    if 'react' in w: macros['WindowCareful'] = num(w['react-tr-own']['longest_ms'], 0); macros['WindowTrial'] = num(w['ours-tr']['longest_ms'], 0)
_26()
