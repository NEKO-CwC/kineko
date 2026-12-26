# 23 coordination: random layouts (23a) and pages written by a newcomer (23b)
d = load('23a-order.json') or []
C = {r['rule']: r for r in d if r['part'] == 'check'}; B = [r for r in d if r['part'] == 'break']; M = {(r['method'], r['metric']): r for r in d if r['part'] == 'compare'}
big = lambda n: f'{n:,}'.replace(',', '{,}')
if C:
    meta = next(r for r in d if r['part'] == 'meta')
    macros['CoordLayouts'] = big(meta['layouts']); macros['CoordEvents'] = big(meta['events']); macros['CoordInMotion'] = big(meta['events_interrupting_motion'])
    macros['CoordRules'] = str(len(C)); macros['CoordChecks'] = num(sum(r['judged'] for r in C.values()) / 1e6); macros['CoordViolations'] = str(sum(r['violations'] for r in C.values()))
    macros['CoordFirstRun'] = str(sum(r['violations'] for r in load('23a-order.first-run.json') if r['part'] == 'check'))
    macros['CoordScattered'] = num(100 * meta['group_scattered'] / meta['group_gave_way'], 0)
    macros['CoordBroken'] = str(len(B)); macros['CoordBrokenLayouts'] = big(B[0]['layouts']); macros['CoordBrokenSeen'] = str(sum(r['changed_and_caught'] == r['layouts_changed'] for r in B))
    recall = [100 * r['changed_and_caught'] / r['layouts_changed'] for r in B]; macros['CoordRecallMin'] = num(min(recall), 0); macros['CoordBrokenFewest'] = str(min(r['layouts_changed'] for r in B))
    m = lambda how, k, f='median': M[(how, k)][f]
    for how, n in [('together', 'All'), ('list30', 'List'), ('wave_all', 'Wave'), ('kineko', 'Ours')]:
        macros['Coord' + n + 'Covered'] = num(m(how, 'covered_px2_ms', 'mean') / 1e6, 1); macros['Coord' + n + 'CoveredMed'] = num(m(how, 'covered_px2_ms') / 1e6, 1)
        macros['Coord' + n + 'Stale'] = num(m(how, 'stale_ms', 'mean'), 0); macros['Coord' + n + 'StalePx'] = num(m(how, 'stale_px', 'max'), 0); macros['Coord' + n + 'Settle'] = num(m(how, 'settle_ms'), 0)
        macros['Coord' + n + 'Add'] = num(100 * m(how, 'neighbour_add_ms', 'nonzero_share'), 0 if m(how, 'neighbour_add_ms', 'nonzero_share') > .1 else 1); macros['Coord' + n + 'Drop'] = num(100 * m(how, 'neighbour_drop_ms', 'nonzero_share'), 0 if m(how, 'neighbour_drop_ms', 'nonzero_share') > .1 else 1)
    macros['CoordOursLateStart'] = num(100 * m('kineko', 'first_ms', 'nonzero_share'), 1); macros['CoordOursLateMean'] = num(m('kineko', 'first_ms', 'mean') / m('kineko', 'first_ms', 'nonzero_share'), 0); macros['CoordOursLateMax'] = num(m('kineko', 'first_ms', 'max'), 0); macros['CoordCoveredLess'] = num(100 * (1 - m('kineko', 'covered_px2_ms', 'mean') / m('together', 'covered_px2_ms', 'mean')), 0)
MN = [('together', 'All at once'), ('list30', 'List order, 30\\ms{} apart'), ('wave_all', 'Wave for all elements'), ('kineko', 'Kineko')]
two = lambda how, k, s=1, n=0: f"{num(M[(how, k)]['median'] / s, n)} / {num(M[(how, k)]['mean'] / s, n)}"
table('coordination.tex', 'Four ways to time the same changes on the same random layouts; positions and targets are identical. \\emph{Covered}: area of secondary elements and controls under an overlying element, weighted by the opacity of both and summed over time, per change (10$^6$\\,px$^2$\\ms{}). \\emph{Revoked}: time and distance for which an element recalled in flight still approached its old target. \\emph{At rest}: from the last change until nothing is off by more than half a pixel. \\emph{Neighbours}: other elements whose departure changed when one element was added or removed.', 'tab:coordination', '@{}lrrrrr@{}',
      ['Timing', 'Covered', 'Revoked (ms)', 'Revoked (px)', 'At rest (ms)', 'Neighbours'],
      [[en, two(h, 'covered_px2_ms', 1e6, 1), two(h, 'stale_ms'), two(h, 'stale_px', 1, 1), two(h, 'settle_ms'), f"{num(100 * M[(h, 'neighbour_add_ms')]['nonzero_share'], 0 if h == 'list30' else 1)}\\,\\% / {num(100 * M[(h, 'neighbour_drop_ms')]['nonzero_share'], 0 if h == 'list30' else 1)}\\,\\%"] for h, en in MN] if M else [],
      '\\par\\smallskip\\raggedright\\scriptsize Median / mean, except for the last column: element added / removed.')
# pages written from the one-page guide. The first author had the background in its context, so it does not count for the requirement
WHO = [('codex', '23b-pages-codex.json', 'GPT-6.3 Astra'), ('gemini', '23b-pages-gemini.json', 'Gemini 4 Neon'), ('told', '23b-pages.json', 'Third agent, briefed')]
P = {k: [r for r in (load(f) or []) if r['part'] == 'page' and 'interrupts' in r] for k, f, _ in WHO}; tot = lambda l, k: sum(r[k] for r in l); top = lambda l, k: max(r[k] for r in l)
marked = lambda l: sum(sum(r['roles'].values()) for r in l)
fresh = P['codex'] + P['gemini']
if fresh:
    WORD = {2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six'}
    macros['PageCount'] = WORD.get(len(fresh), str(len(fresh))); macros['PageMarked'] = str(marked(fresh)); macros['PageHand'] = str(tot(fresh, 'handwritten_total')); macros['PageControls'] = str(tot(fresh, 'clickable_with_effect')); macros['PageDepartures'] = str(tot(fresh, 'departures_measured'))
    macros['PageOrder'] = str(tot(fresh, 'order_violations')); macros['PagePairs'] = str(tot(fresh, 'order_pairs')); macros['PageLate'] = str(tot(fresh, 'over_cap')); macros['PageLatest'] = num(top(fresh, 'latest_ms'), 0); macros['PageGap'] = num(top(fresh, 'plan_gap_max_ms'), 1)
    macros['PageInterrupts'] = str(tot(fresh, 'interrupts')); macros['PageInMotion'] = str(tot(fresh, 'interrupts_in_motion')); macros['PageJump'] = num(top(fresh, 'jump_max_px'), 2); macros['PageErrors'] = str(sum(len(r['errors']) for r in fresh)); macros['PageDrawn'] = num(top(fresh, 'drawn_vs_engine_max_px'), 2)
    # 正文写的是“三样接不上，都在同一页：两样跳，一样挪进正在出现的容器”和“差不到 1 毫秒”，数据变了要改正文
    bad = [(r['page'], j) for r in fresh for j in r['worst_jumps'] if j.get('into') or j['worst'] > .5]; into = [j['d'] for _, j in bad if j.get('into')]; jumped = sorted(j['worst'] for _, j in bad if not j.get('into'))
    assert len(into) == tot(fresh, 'moved_into_appearing_container') == 1 and len(jumped) == 2 and {p for p, _ in bad} == {'itinerary.html'} and top(fresh, 'plan_gap_max_ms') < 1
    macros['PageIntoNear'] = num(into[0], 0); macros['PageJumpMin'], macros['PageJumpMax'] = num(jumped[0], 1), num(jumped[-1], 1)
    # 另外三轮：同一台再一轮，Mac mini 两轮
    again = [r for r in load('23b-repeats.json') if r['author'] != 'briefed agent']; hop = lambda r: max([j['worst'] for j in r['worst_jumps'] if not j.get('into')] + [0])
    assert not tot(again, 'order_violations') and not tot(again, 'over_cap') and not tot(again, 'handwritten_total') and {r['page'] for r in again if hop(r) > .5} == {'itinerary.html'} and all(hop(r) > .5 for r in again if r['page'] == 'itinerary.html')
    macros['RepGap'] = num(top(again, 'plan_gap_max_ms'), 1); macros['RepJump'] = num(max(hop(r) for r in again if 'mini' in r['machine']), 0)
    # 第一遍：先后错的那几对，每次改动里晚得最多的那一样晚了多少
    run1 = [r for k in ('codex', 'gemini') for r in load(f'23b-pages-{k}.first-run.json')]; p1 = [r for r in run1 if r['part'] == 'page']
    late1 = [max(e['measured_ms'] - e['planned_ms'] for e in r['departures']) for r in run1 if r['part'] != 'page' and r['order_violations']]
    macros['PageFirstOrder'] = str(tot(p1, 'order_violations')); macros['PageFirstPairs'] = str(tot(p1, 'order_pairs')); macros['PageFirstLate'] = str(tot(p1, 'over_cap')); macros['PageFirstWait'] = str(tot(p1, 'not_at_once')); macros['PageFirstJump'] = num(top(p1, 'jump_max_px'), 0)
    macros['PageFirstGapMin'], macros['PageFirstGapMax'] = num(min(late1), 0), num(max(late1), 0)
table('newcomers.tex', 'Three pages each by language models that received a one-page guide. \\emph{Hand-written}: durations, delays, curves, animations and coordinates of motion in the source. \\emph{Out of order}: departures, recovered from the drawn positions, that contradict \\autoref{sec:order}, of all pairs compared. \\emph{Jump}: largest discontinuity at an interruption, leaving out one element moved into an appearing container (\\PageIntoNear\\px{}). The context of the third agent contained the background of this work.', 'tab:newcomers', '@{}lrrrrrr@{}',
      ['Author', 'Marked', 'Hand-written', 'Departures', 'Out of order', 'Interrupted', 'Jump (px)'],
      [[en, str(marked(P[k])), str(tot(P[k], 'handwritten_total')), str(tot(P[k], 'departures_measured')), f"{tot(P[k], 'order_violations')} of {tot(P[k], 'order_pairs')}", str(tot(P[k], 'interrupts')), num(top(P[k], 'jump_max_px'), 2)] for k, _, en in WHO if P[k]])
