# 引擎：多大、是第几版、几个写死的数，和由它们算出来的几样。名字带 0 是为了最先跑，后面的要用 version 和 travelled。大小数代码行，不算空行和整行注释；第 6 版起正文在 src/
import hashlib, math, re
SRC = os.path.join(HERE, '../../src')
def _code(*names): return [l for f in names for l in open(os.path.join(SRC, f), encoding='utf-8') if l.strip() and not l.strip().startswith('//')]
def _size(name, *files): macros[name + 'Lines'] = str(len(_code(*files))); macros[name + 'KB'] = f'{sum(os.path.getsize(os.path.join(SRC, f)) for f in files) / 1024:.0f}'
KN = [f'kernel/{n}.js' for n in ('motion', 'model', 'compile', 'run', 'coordinate')]; SN = [f'stage/{n}.js' for n in ('stage', 'door', 'flow', 'dom', 'tell')]
_size('Kernel', *KN); _size('Stage', *SN); _size('Layer', 'react.js'); macros['EngineLines'] = f"{sum(int(macros[k + 'Lines']) for k in ('Kernel', 'Stage', 'Layer')):,}".replace(',', '{,}')

# 版本：指纹的算法见 kernel/源.mjs，哪个指纹是第几版见 kernel/版本.md
KDIR = os.path.join(HERE, '../kernel'); VERSIONS = {}
for l in open(os.path.join(KDIR, '版本.md'), encoding='utf-8'):
    m = re.match(r'## 第 (\d+) 版', l); n = re.match(r'`([0-9a-f]{64})`', l)
    if m: _now = m[1]
    elif n: VERSIONS[n[1]] = _now
def version(sha): return next((v for k, v in VERSIONS.items() if sha and k.startswith(sha[:8])), None)
KSHA = hashlib.sha256(b''.join(open(os.path.join(KDIR if n == 'idle' else os.path.join(SRC, 'kernel'), n + '.js'), 'rb').read() for n in ('motion', 'model', 'compile', 'run', 'idle', 'coordinate'))).hexdigest()
macros['KernelVersion'] = version(KSHA) or '\\pending{kernel version}'

# 哪天量的，从数据里取，重量以后自己跟着变
def _noted(f): # 早先的数据行里没写日期，照实验说明里的第一个
    import glob
    return [m[0] for p in glob.glob(os.path.join(HERE, '../experiments', f[:3] + '*.md')) if (m := re.search(r'\d{4}-\d\d-\d\d', open(p, encoding='utf-8').read()))][:1]
def _days():
    import datetime
    name = lambda d: f"{d.day} {d:%b}"; seen = []
    for n, f, keep in [('Live', '06-live-value.json', None), ('Fix', '03-retarget.json', None), ('Prop', '22-same-property.json', None), ('Mount', '26-four-way.json', lambda r: r.get('scene') in ('fly', 'film') and r.get('n') == 3000 and r.get('who') in ('react', 'react@4x', 'react-tr-own', 'ours-tr')), ('Late', '27-late-landing.json', None), ('Kind', '28-stage.json', None), ('Wrong', '28-wrong.json', None), ('Manual', '29-判卷.json', lambda r: r['who'] in ('甲-1', '乙-1')), ('Door', '30-door.json', None)]:
        l = sorted({datetime.date.fromisoformat(r['date'][:10]) for r in load(f) or [] if r.get('date') and (not keep or keep(r))}) or [datetime.date.fromisoformat(d) for d in _noted(f)]; seen += l; macros[n + 'Day'] = '\\pending{day}' if not l else name(l[0]) + ('' if len(l) == 1 else f'--{name(l[-1])}')
    if seen: a, z = min(seen), max(seen); macros['RecordedBetween'] = (f'{a.day} and {z.day} {z:%B %Y}' if (a.year, a.month) == (z.year, z.month) else f'{a.day} {a:%B %Y} and {z.day} {z:%B %Y}')
_days()

# 写死的数，从源码里取
def _const(file, pattern):
    m = re.search(pattern, open(os.path.join(SRC, file), encoding='utf-8').read()); assert m, (file, pattern); return float(m[1])
SPRING = _const('kernel/motion.js', r'export const K = ([\d.]+) / 1000'); GRACE_MS = _const('kernel/run.js', r'const GRACE = (\d+)'); STEP_MS = 1000 / 60
for k, f, p in [('ConstGrace', 'kernel/run.js', r'const GRACE = (\d+)'), ('ConstBack', 'kernel/run.js', r'const BACK = (\d+)'), ('ConstSpan', 'kernel/compile.js', r'SPAN = (\d+)'), ('ConstMany', 'kernel/run.js', r'instant = (\d+)'), ('ConstLook', 'stage/stage.js', r'const PAUSE = (\d+)'), ('ConstHold', 'stage/door.js', r'const HOLD = (\d+)'), ('ConstPatience', 'stage/stage.js', r'const PATIENCE = (\d+)'), ('ConstRest', 'stage/stage.js', r'const REST = (\d+)'), ('ConstKeep', 'stage/stage.js', r'keep = (\d+)'), ('ConstAfter', 'stage/stage.js', r'after: (\d+)'), ('ConstHead', 'kernel/coordinate.js', r'head: (\d+)'), ('ConstCap', 'kernel/coordinate.js', r'cap: (\d+)')]: macros[k] = f'{_const(f, p):.0f}'
macros['CurvePoints'] = f"{_const('kernel/compile.js', r'length: ([0-9]+)'):.0f}"; macros['CurveError'] = num(_const('kernel/compile.js', r'const TOL = ([0-9]+)') * _const('kernel/model.js', r"x: . css: 'translate', eps: ([0-9.]+)")); macros['ConstK'] = f'{SPRING:.0f}'; macros['ConstAnswer'] = f"{100 * _const('stage/stage.js', r'answer: ([0-9.]+)'):.0f}"; macros['ConstPrepare'] = f"{_const('stage/stage.js', r'const FEW = ([0-9]+)'):.0f}"; macros['ConstHover'] = f"{_const('stage/stage.js', r'pointerover., hint\((\d+)\)'):.0f}"

# 场面怎么摆、线定在哪，从实验脚本里取。脚本换了写法、取不到，印红字，不拦着别的表
def given(file, pattern, f=str):
    try: m = re.search(pattern, open(os.path.join(HERE, '../experiments', file), encoding='utf-8').read())
    except OSError: m = None
    return f(*m.groups()) if m else f"\\pending{{setting, {os.path.basename(file).split('.')[0]}}}"
for k, p in [('LimitVisible', r'LINE = \{ first_ms: (\d+)'), ('LimitJump', r' jump_px: (\d+)'), ('LimitEnd', r' end_px: (\d+)')]: macros[k] = given('28-stage.mjs', p) # 27、28、30 三个实验的线一样
line = lambda k: float(macros['Limit' + k]) # 判定表里过没过，由数据照这几条线自己写
said = lambda ok, text='': ('met' if ok else '\\textbf{not met}') + (': ' + text if text else '')

# 由弹簧的公式算，不是量的
def travelled(ms): return 0 if ms <= 0 else 1 - (1 + SPRING * ms / 1000) * math.exp(-SPRING * ms / 1000)
macros['CurveRest'] = f"{100 * (1 - travelled(float(macros['ConstSpan']))):.3f}"; macros['CalcFirst'] = num(100 * travelled(STEP_MS)); macros['CalcApart'] = num(100 * max(travelled(q) - travelled(q - GRACE_MS) for q in range(1000)), 0); macros['CalcNinetyNine'] = str(next(q for q in range(2000) if travelled(q) >= .99))
