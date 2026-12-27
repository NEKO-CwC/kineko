# 猜错了要多花多少：照弹簧的公式算，不是量的。位子在 600 像素外，晚 100 到 400 毫秒知道，猜的地方偏 50 到 300 像素，五个方向。用到 0-engine.py 的 travelled
def _guess(D=600, near=6):
    def go(late, err, deg): # 停稳比等着再走早多少；离位子越来越远的那几段占全程几成
        gx, gy = D + err * math.cos(math.radians(deg)), err * math.sin(math.radians(deg)); last = wait = path = back = 0; was, gone = (0, 0), D
        for q in range(1, 2000):
            p = (gx * travelled(q) + (D - gx) * travelled(q - late), gy * travelled(q) - gy * travelled(q - late)); step = math.hypot(p[0] - was[0], p[1] - was[1]); d = math.hypot(D - p[0], p[1]); path += step; back += step if d > gone else 0; was, gone = p, d
            if d > near: last = q
            if D * (1 - travelled(q - late)) > near: wait = q
        return wait - last, back / path
    plan = '../paper/骨架.md'; reach = given(plan, r'晚 (\d+) 到 (\d+) 毫秒，错 (\d+) 到 (\d+) 像素', lambda *v: [int(x) for x in v]) # 范围和线照骨架里“怎样算被推翻”，量出来以前就写死了
    if isinstance(reach, str): return macros.update({k: reach for k in ('SweepLateMin', 'SweepLateMax', 'SweepErrorMin', 'SweepErrorMax', 'SweepDistance', 'SweepDelay', 'LimitLines', 'GuessSoonerMin', 'GuessSoonerMax', 'GuessBack', 'GuessBackFrom')})
    a, b, c, d = reach
    macros.update({'SweepLateMin': str(a), 'SweepLateMax': str(b), 'SweepErrorMin': str(c), 'SweepErrorMax': str(d), 'SweepDistance': str(D), 'SweepDelay': given(plan, r'停稳比等着再飞晚 (\d+) 毫秒以上'), 'LimitLines': given(plan, r'只比我们多写 (\d+) 行以内')})
    grid = {(l, e, t): go(l, e, t) for l in range(a, b + 1, 100) for e in (c, 150, d) for t in (0, 45, 90, 135, 180)}
    macros['GuessSoonerMin'] = str(min(s for s, _ in grid.values())); macros['GuessSoonerMax'] = str(max(s for s, _ in grid.values())); macros['GuessBack'] = num(100 * max(b for _, b in grid.values()), 0)
    macros['GuessBackFrom'] = str(next((l for l in range(a, b + 1, 10) if go(l, d, 0)[1] > .2), b))
    # 量过的那一组（28 的“记错”）：照录下来的“几时才知道”再算一遍，和量到的并排
    seen = {r['net']: r for r in load('28-wrong.json') or [] if r.get('wrong') == d}
    for n, k in ((100, 'One'), (200, 'Two'), (400, 'Four')): macros[f'GuessAway{k}'] = num(100 * go(seen[n]['known_ms'], d, 0)[1], 0) if n in seen else '\\pending{remembered seats that are wrong}'
_guess()
