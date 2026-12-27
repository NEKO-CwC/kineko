import { Car, Moon, Waves, Wind } from 'lucide-react'

export const tracks = [
  { id: 'a', title: '夜车', note: '一首慢慢开的歌', Icon: Car, color: 'bg-emerald-200 text-emerald-900' },
  { id: 'b', title: '纸月亮', note: '副歌很好记', Icon: Moon, color: 'bg-violet-200 text-violet-900' },
  { id: 'c', title: '退潮', note: '适合收工以后听', Icon: Waves, color: 'bg-sky-200 text-sky-900' },
  { id: 'd', title: '南风', note: '第一句就进副歌', Icon: Wind, color: 'bg-orange-200 text-orange-900' },
]
export type Track = (typeof tracks)[number]

export const goods = [
  { id: 'lamp', name: '台灯', price: '¥ 328' },
  { id: 'chair', name: '一把坐了很久也不累的椅子', price: '¥ 1,280' },
]
export type Goods = (typeof goods)[number]
