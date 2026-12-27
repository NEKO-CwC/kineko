// 内核的正文在 src/kernel/，只有 idle.js 在这里（库不用它，实验 26 用）。要直接读源码、算指纹的实验从这里取，不读同目录那几个转出的
import { createHash } from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'
const here = path.dirname(fileURLToPath(import.meta.url))
export const FILES = ['motion', 'model', 'compile', 'run', 'idle', 'coordinate']
export const at = f => { const name = f.replace(/\.js$/, ''); return path.join(here, name === 'idle' ? '.' : '../../src/kernel', name + '.js') }
export const sha = () => { const h = createHash('sha256'); for (const f of FILES) h.update(fs.readFileSync(at(f))); return h.digest('hex') } // 算法见 版本.md
