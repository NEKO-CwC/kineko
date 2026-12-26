import { Profiler, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { probe } from './probe.js'
import './checks.js'

const q = new URLSearchParams(location.search)
const { App, setup } = q.get('app') === 'plain' ? await import('./plain.jsx') : await import('./kernel.jsx')
window.probe = probe; probe.profiled = 0
await setup?.({ move: q.get('move') ?? 'auto', mode: q.get('mode') ?? 'auto' })
// Profiler 只在开发构建里报数；正式构建看 commits
createRoot(document.getElementById('root')).render(<StrictMode><Profiler id="app" onRender={() => { probe.profiled++ }}><App /></Profiler></StrictMode>)
