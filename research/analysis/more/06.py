# 实验 06：提前算得出来的和现场的值，每帧各要主线程多少。现场那一边的两个范围在 24.py
def _06():
    E = load('06-live-value.json') or []; l = [r['main_ms_per_frame'] for r in E if r['method'] == 'composited']
    if l: macros['LiveComposited'] = num(max(l), 2); macros['LiveReps'] = str(E[0]['reps']); macros['LiveFew'] = str(min(r['elements'] for r in E))
_06()
