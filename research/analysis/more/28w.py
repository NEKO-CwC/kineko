# 实验 28 的“记错”那一组：上次来的时候位子在别处，这次的内容又晚到。线照骨架里写死的（guess.py 读的就是那几句）：停稳比等着再走晚 100 毫秒以上，或者往远处走的超过全程两成，主张就要再加条件
def _wrong():
    keys = ['Takes', 'Reps', 'Version', 'Machine', 'JumpMax', 'SoonerMin', 'SoonerMax', 'AwayOne', 'AwayTwo', 'AwayFour', 'AwayMax', 'PathMax', 'Straight', 'FlightMin', 'FlightMax', 'WaitOne', 'WaitFour', 'KnownOne', 'KnownFour', 'HeldMax']
    l = load('28-wrong.json') or []
    if not l: return macros.update({f'Wrong{k}': '\\pending{remembered seats that are wrong}' for k in keys})
    S = {(r['net'], r['wrong']): r for r in l}; nets = sorted({n for n, _ in S}); errs = sorted({w for _, w in S if w}); bad = [S[n, w] for n in nets for w in errs]; wait = {n: S[n, None] for n in nets}
    sooner = [wait[r['net']]['arrive_ms'] - r['arrive_ms'] for r in bad]; away = lambda n, k='away_share': max(S[n, w][k] for w in errs)
    macros.update({'WrongTakes': str(sum(r['reps'] for r in l)), 'WrongReps': str(l[0]['reps']), 'WrongVersion': version(l[0].get('kernel')) or '7', 'WrongMachine': {'Apple M2': 'M2'}.get(l[0].get('machine'), 'M4'), 'WrongJumpMax': num(max(r['jump_px_worst'] for r in l)), 'WrongSoonerMin': num(min(sooner), 0), 'WrongSoonerMax': num(max(sooner), 0),
        'WrongAwayOne': num(away(nets[0]), 0), 'WrongAwayTwo': num(away(nets[1]), 0), 'WrongAwayFour': num(away(nets[2]), 0), 'WrongAwayMax': num(away(nets[2], 'away_share_worst'), 0), 'WrongPathMax': num(max(r['path_px'] for r in bad), 0), 'WrongStraight': num(st.median([r['straight_px'] for r in l]), 0),
        'WrongFlightMin': num(min(r['fly_ms'] for r in bad), 0), 'WrongFlightMax': num(max(r['fly_ms'] for r in bad), 0), 'WrongWaitOne': num(wait[nets[0]]['fly_ms'], 0), 'WrongWaitFour': num(wait[nets[2]]['fly_ms'], 0), 'WrongKnownOne': num(st.median([S[nets[0], w]['known_ms'] for w in errs]), 0), 'WrongKnownFour': num(st.median([S[nets[2], w]['known_ms'] for w in errs]), 0), 'WrongHeldMax': num(max(r['stop_ms_worst'] for r in l), 0)})
_wrong()
