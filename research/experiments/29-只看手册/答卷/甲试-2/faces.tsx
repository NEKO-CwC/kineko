// 卡片和整页里是同一个组件。卡片里的样子是默认值，整页里的写在 in-data-spot: 上。
import { use, useEffect, useState } from 'react'
import { useOpen } from 'kineko'
import { Check, Heart, Share2, Star } from 'lucide-react'
import { Switch } from 'radix-ui'
import type { GoodsDetail } from './api'
import { headline, type Goods, type Track } from './data'
import { useLate } from './late'
import { cn } from './lib/utils'
import { Shared } from './shared'

const iconButton = 'grid size-8 shrink-0 cursor-pointer place-items-center rounded-full hover:bg-muted'

function ShareButton({ path }: { path: string }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1500)
    return () => clearTimeout(timer)
  }, [copied])
  const Icon = copied ? Check : Share2
  return (
    <button
      type="button"
      aria-label={copied ? '链接已复制' : '分享'}
      className={iconButton}
      onClick={() => {
        setCopied(true)
        navigator.clipboard?.writeText(new URL(path, location.href).href).catch(() => {})
      }}
    >
      <Icon className="size-4.5" />
    </button>
  )
}

export function TrackFace({ track, compact }: { track: Track; compact?: boolean }) {
  const { liked, toggleLike } = use(Shared)
  const on = liked.includes(track.id)
  const Cover = track.icon
  return (
    <article className={cn('flex items-center gap-4', compact ? 'p-2' : 'p-3', 'in-data-spot:gap-10 in-data-spot:p-0')}>
      <div
        data-testid={`cover-${track.id}`}
        className={cn('grid size-12 shrink-0 place-items-center rounded-xl in-data-spot:size-36 in-data-spot:rounded-3xl', track.color)}
      >
        <Cover className="size-6 in-data-spot:size-18" />
      </div>
      <div className="min-w-0 flex-1">
        <h2 data-testid={`title-${track.id}`} className="truncate font-semibold in-data-spot:text-5xl in-data-spot:font-bold">
          {track.name}
        </h2>
        <p data-testid={`note-${track.id}`} className="truncate text-sm text-muted-foreground in-data-spot:mt-2 in-data-spot:text-lg">
          {track.line}
        </p>
      </div>
      <div className="flex shrink-0">
        <button type="button" data-testid={`like-${track.id}`} aria-label="喜欢" aria-pressed={on} className={iconButton} onClick={() => toggleLike(track.id)}>
          <Heart className={cn('size-4.5', on && 'fill-rose-500 text-rose-500')} />
        </button>
        <ShareButton path={`/tracks/${track.id}`} />
      </div>
    </article>
  )
}

export function GoodsFace({ item }: { item: Goods }) {
  // 大图和说明点开以后才要
  const open = useOpen()
  const detail = useLate<GoodsDetail>(open ? `/api/goods/${item.id}` : null)
  return (
    <article className="in-data-spot:grid in-data-spot:grid-cols-2 in-data-spot:items-start in-data-spot:gap-14">
      <div data-testid={`photo-${item.id}`} className="relative aspect-4/3 overflow-hidden in-data-spot:rounded-2xl">
        <img src={`/photos/${item.id}.png`} alt="" className="absolute inset-0 size-full object-cover" />
        {open && <img src={`/photos/${item.id}-large.png`} alt="" className="absolute inset-0 size-full object-cover" />}
      </div>
      <div className="p-4 in-data-spot:p-0">
        <h2 data-testid={`name-${item.id}`} className="text-sm font-semibold in-data-spot:text-4xl in-data-spot:font-bold">
          {item.name}
        </h2>
        <p data-testid={`price-${item.id}`} className="mt-1 text-sm text-muted-foreground in-data-spot:mt-5 in-data-spot:text-2xl">
          {item.price}
        </p>
        {open && detail && <p className="mt-6 leading-7">{detail.description}</p>}
      </div>
    </article>
  )
}

export function PostFace() {
  return (
    <header className="p-2 in-data-spot:p-0 in-data-spot:text-center">
      <p className="text-xs tracking-wider text-primary in-data-spot:text-sm">NOTES</p>
      <h2 data-testid="headline" className="mt-1 font-serif text-lg leading-snug in-data-spot:mt-4 in-data-spot:text-5xl in-data-spot:leading-tight">
        {headline}
      </h2>
    </header>
  )
}

export function PersonFace() {
  const { following, setFollowing } = use(Shared)
  return (
    <div className="grid justify-items-center gap-3 p-5 in-data-spot:justify-items-start in-data-spot:gap-6 in-data-spot:p-0">
      <div
        data-testid="avatar"
        className="grid size-16 place-items-center rounded-full bg-linear-to-br from-pink-300 to-indigo-400 text-2xl font-bold text-white in-data-spot:size-40 in-data-spot:text-6xl"
      >
        林
      </div>
      <h2 data-testid="who" className="font-semibold in-data-spot:text-3xl in-data-spot:font-bold">
        林
      </h2>
      {/* 和开关写在同一个 label 里的字算控件，点它不打开个人页 */}
      <label className="flex cursor-pointer items-center gap-2 text-sm">
        <Switch.Root
          data-testid="follow"
          checked={following}
          onCheckedChange={setFollowing}
          className="flex h-5 w-9 cursor-pointer rounded-full bg-zinc-300 p-0.5 data-[state=checked]:bg-primary"
        >
          {/* 圆点只换位置，引擎让它滑过去 */}
          <Switch.Thumb className="block size-4 rounded-full bg-white shadow-sm data-[state=checked]:ml-4" />
        </Switch.Root>
        关注
      </label>
    </div>
  )
}

export function PlainFace() {
  return (
    <div className="flex h-13 items-center justify-between gap-3 px-6">
      <h2>什么都没标的卡片</h2>
      <Star className="size-4 shrink-0" />
    </div>
  )
}

export function RtlFace() {
  // dir 写在内容自己身上：坐进整页以后就不在卡片的盒子里了
  return (
    <div dir="rtl" lang="ar" className="flex items-center gap-3 p-4 in-data-spot:gap-8 in-data-spot:p-0">
      <div data-testid="mark" className="size-10 shrink-0 rounded-md bg-amber-300 in-data-spot:size-28 in-data-spot:rounded-lg" />
      <h2 data-testid="line" className="in-data-spot:text-5xl in-data-spot:font-bold">
        موسيقى هادئة
      </h2>
    </div>
  )
}
