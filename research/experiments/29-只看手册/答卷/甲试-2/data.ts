import { Car, Moon, Waves, Wind, type LucideIcon } from 'lucide-react'

export type Track = { id: string; name: string; line: string; icon: LucideIcon; color: string }
export type Goods = { id: string; name: string; price: string }

export const tracks: Track[] = [
  { id: 'a', name: '夜车', line: '一首慢慢开的歌', icon: Car, color: 'bg-emerald-200 text-emerald-900' },
  { id: 'b', name: '纸月亮', line: '副歌很好记', icon: Moon, color: 'bg-violet-200 text-violet-900' },
  { id: 'c', name: '退潮', line: '适合收工以后听', icon: Waves, color: 'bg-sky-200 text-sky-900' },
  { id: 'd', name: '南风', line: '第一句就进副歌', icon: Wind, color: 'bg-orange-200 text-orange-900' },
]

export const goods: Goods[] = [
  { id: 'lamp', name: '台灯', price: '¥ 328' },
  { id: 'chair', name: '一把坐了很久也不累的椅子', price: '¥ 1,280' },
]

export const headline = 'When a page is a place, you never really leave the one you were on'
