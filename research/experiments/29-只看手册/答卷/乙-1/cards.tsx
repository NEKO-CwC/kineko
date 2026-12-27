import { Car, Heart, Moon, Share2, Waves, Wind } from 'lucide-react'
import { Switch } from 'radix-ui'
import { useContext, useState, type MouseEvent, type ReactNode } from 'react'
import { useCached, useFlag } from './data'
import { LayerContext, M } from './motion'
import { go } from './router'
import { cn } from './lib/utils'

export const TRACKS = {
  a: { title: '夜车', note: '一首慢慢开的歌', Icon: Car, color: 'bg-emerald-200 text-emerald-900' },
  b: { title: '纸月亮', note: '副歌很好记', Icon: Moon, color: 'bg-violet-200 text-violet-900' },
  c: { title: '退潮', note: '适合收工以后听', Icon: Waves, color: 'bg-sky-200 text-sky-900' },
  d: { title: '南风', note: '第一句就进副歌', Icon: Wind, color: 'bg-orange-200 text-orange-900' },
}
export type TrackId = keyof typeof TRACKS
export const GOODS = {
  lamp: { name: '台灯', price: '¥ 328' },
  chair: { name: '一把坐了很久也不累的椅子', price: '¥ 1,280' },
}
export type GoodsId = keyof typeof GOODS
export const HEADLINE = 'When a page is a place, you never really leave the one you were on'
export const ARABIC = 'موسيقى هادئة'

export const CARD_LOOK = 'border border-border bg-card shadow-sm'

/** 整张卡片可点；里面的按钮、开关只管自己 */
export function Card({ name, to, testid, label, look = CARD_LOOK, radius = 16, className, children }: {
  name: string; to: string; testid: string; label: string; look?: string
  radius?: number | [number, number, number, number]; className?: string; children: ReactNode
}) {
  const { active } = useContext(LayerContext)
  const open = (e: MouseEvent) => {
    if ((e.target as HTMLElement).closest('[data-own]')) return
    if (e.metaKey || e.ctrlKey || e.shiftKey) return
    e.preventDefault()
    go(to)
  }
  return (
    <div data-testid={active ? testid : undefined} className={cn('relative cursor-pointer', className)} onClick={open}>
      <M kind="surface" id={`${name}/surface`} radius={radius} className={look}>
        <a href={to} aria-label={label} className="absolute inset-0 rounded-[inherit]" />
      </M>
      {children}
    </div>
  )
}

/** 商品小图。看过一次就从内存里拿，返回首页时不会空一下 */
export function Photo({ g, alt, className }: { g: GoodsId; alt: string; className: string }) {
  const url = `/photos/${g}.png`
  const { data } = useCached<string>(url, 'blob')
  const [src] = useState(() => data ?? url) // 挂上以后不换地址
  return <img src={src} alt={alt} decoding="sync" className={className} />
}

export function Cover({ t, big }: { t: TrackId; big?: boolean }) {
  const { Icon, color } = TRACKS[t]
  return (
    <M kind="box" id={`track-${t}/cover`} testid={`cover-${t}`} slot={cn('shrink-0', big ? 'size-36' : 'size-12')}
      className={cn('pointer-events-none grid size-full place-items-center', big ? 'rounded-3xl' : 'rounded-lg', color)}>
      <Icon className="size-1/2" />
    </M>
  )
}

export function TrackActions({ t }: { t: TrackId }) {
  const [liked, toggle] = useFlag(`like-${t}`)
  return (
    <div className="flex shrink-0 gap-1">
      <M kind="box" id={`track-${t}/like`} testid={`like-${t}`}>
        <button data-own aria-label="喜欢" aria-pressed={liked} onClick={toggle}
          className="grid size-7 cursor-pointer place-items-center rounded-full hover:bg-accent">
          <Heart className={cn('size-5 transition-[fill,color,scale] duration-(--t) active:scale-80', liked && 'scale-110 fill-rose-500 text-rose-500')} />
        </button>
      </M>
      <M kind="box" id={`track-${t}/share`}>
        <button data-own aria-label="分享" className="grid size-7 cursor-pointer place-items-center rounded-full hover:bg-accent"
          onClick={() => void navigator.clipboard?.writeText(`${location.origin}/tracks/${t}`).catch(() => {})}>
          <Share2 className="size-5" />
        </button>
      </M>
    </div>
  )
}

export function TrackCard({ t, prefix }: { t: TrackId; prefix: 'track' | 'next' }) {
  const { title, note } = TRACKS[t]
  return (
    <Card name={`track-${t}`} to={`/tracks/${t}`} testid={`${prefix}-${t}`} label={title} className="min-w-0">
      <div className="flex items-center gap-4 p-3">
        <Cover t={t} />
        <div className="min-w-0 flex-1">
          <M kind="text" id={`track-${t}/title`} testid={`title-${t}`} slot="w-fit" className="pointer-events-none text-base leading-6 font-bold">{title}</M>
          <M kind="text" id={`track-${t}/note`} testid={`note-${t}`} slot="w-fit" className="pointer-events-none text-sm leading-5 text-muted-foreground">{note}</M>
        </div>
        <TrackActions t={t} />
      </div>
    </Card>
  )
}

export function Follow({ big }: { big?: boolean }) {
  const [on, toggle] = useFlag('follow')
  const { active } = useContext(LayerContext)
  return (
    <M kind="box" id="person/follow" testid="follow" slot="w-fit" className="w-fit">
      <label data-own className="flex cursor-pointer items-center gap-2 text-sm">
        <Switch.Root checked={on} onCheckedChange={toggle} tabIndex={active ? 0 : -1}
          className="h-5 w-9 cursor-pointer rounded-full bg-neutral-300 p-0.5 transition-colors duration-(--t) data-[state=checked]:bg-primary">
          <Switch.Thumb className="block size-4 rounded-full bg-white shadow transition-transform duration-(--t) data-[state=checked]:translate-x-4" />
        </Switch.Root>
        关注
      </label>
    </M>
  )
}

export function Avatar({ big }: { big?: boolean }) {
  return (
    <M kind="box" id="person/avatar" testid="avatar" slot={big ? 'size-40' : 'size-16'}
      className={cn('pointer-events-none grid size-full place-items-center rounded-full bg-linear-135 from-pink-300 to-indigo-400 font-bold text-white', big ? 'text-6xl' : 'text-2xl')}>
      林
    </M>
  )
}
