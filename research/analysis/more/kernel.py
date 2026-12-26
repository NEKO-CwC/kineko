# 内核有多大：数代码行，不算空行和整行注释
KD = os.path.join(HERE, '../kernel'); KN = ['motion.js', 'model.js', 'compile.js', 'run.js', 'idle.js', 'coordinate.js']
macros['KernelLines'] = str(sum(1 for f in KN for l in open(os.path.join(KD, f)) if l.strip() and not l.strip().startswith('//')))
macros['KernelKB'] = f'{sum(os.path.getsize(os.path.join(KD, f)) for f in KN) / 1024:.0f}'
