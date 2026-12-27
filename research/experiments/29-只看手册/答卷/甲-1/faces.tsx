// 卡片里和整页里是同一个组件，两种样子用 in-data-spot: 区分。
import { useOpen } from 'kineko'
import { Car, Check, Heart, Moon, Share2, Star, Waves, Wind } from 'lucide-react'
import { use, useState } from 'react'
import type { GoodsDetail } from './api'
import { useFetched, type Goods, type Track } from './data'
import { cn } from './lib/utils'
import { Marks } from './state'

const ICONS = { a: Car, b: Moon, c: Waves, d: Wind }
const ICON_BUTTON = 'grid size-8 cursor-pointer place-items-center rounded-full transition-colors hover:bg-muted'

function Like({ id }: { id: string }) {
  const { on, toggle } = use(Marks)
  const liked = on.has(`like-${id}`)
  return (
    <button
      type="button"
      data-testid={`like-${id}`}
      aria-label="喜欢"
      aria-pressed={liked}
      onClick={() => toggle(`like-${id}`)}
      className={ICON_BUTTON}
    >
      <Heart className={cn('size-5', liked && 'fill-rose-500 text-rose-500')} />
    </button>
  )
}

function Share({ path }: { path: string }) {
  const [copied, setCopied] = useState(false)
  const share = () => {
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
    navigator.clipboard?.writeText(location.origin + path).catch(console.error)
  }
  return (
    <button type="button" aria-label={copied ? '链接已复制' : '分享'} onClick={share} className={ICON_BUTTON}>
      {copied ? <Check className="size-5" /> : <Share2 className="size-5" />}
    </button>
  )
}

export function TrackFace({ track, compact = false }: { track: Track; compact?: boolean }) {
  const Icon = ICONS[track.id]
  return (
    <div className={cn('flex items-center in-data-spot:gap-10 in-data-spot:p-0', compact ? 'gap-3 p-2' : 'gap-4 p-3')}>
      <div
        data-testid={`cover-${track.id}`}
        className={cn('grid size-12 shrink-0 place-items-center rounded-xl in-data-spot:size-36 in-data-spot:rounded-3xl', track.tone)}
      >
        <Icon className="size-6 in-data-spot:size-18" />
      </div>
      <div className="min-w-0 flex-1">
        <h2
          data-testid={`title-${track.id}`}
          className="truncate font-semibold in-data-spot:text-5xl in-data-spot:leading-tight in-data-spot:font-bold"
        >
          {track.name}
        </h2>
        <p data-testid={`note-${track.id}`} className="truncate text-sm text-muted-foreground in-data-spot:text-lg">
          {track.note}
        </p>
      </div>
      <div className="flex shrink-0">
        <Like id={track.id} />
        <Share path={`/tracks/${track.id}`} />
      </div>
    </div>
  )
}

function Description({ id }: { id: string }) {
  const detail = useFetched<GoodsDetail>(`/api/goods/${id}`)
  return detail ? <p className="mt-6 leading-7">{detail.description}</p> : null
}

export function GoodsFace({ goods }: { goods: Goods }) {
  const open = useOpen()
  return (
    <div className="grid content-start in-data-spot:grid-cols-2 in-data-spot:items-start in-data-spot:gap-14">
      <div data-testid={`photo-${goods.id}`} className="relative aspect-4/3 overflow-hidden in-data-spot:rounded-2xl">
        <img src={`/photos/${goods.id}.png`} alt="" className="absolute inset-0 size-full object-cover" />
        {open && <img src={`/photos/${goods.id}-large.png`} alt="" className="absolute inset-0 size-full object-cover" />}
      </div>
      <div className="p-4 in-data-spot:p-0">
        <h2 data-testid={`name-${goods.id}`} className="font-semibold in-data-spot:text-4xl in-data-spot:font-bold">
          {goods.name}
        </h2>
        <p data-testid={`price-${goods.id}`} className="mt-1 text-sm text-muted-foreground in-data-spot:mt-4 in-data-spot:text-2xl">
          {goods.price}
        </p>
        {open && <Description id={goods.id} />}
      </div>
    </div>
  )
}

export function PostFace() {
  return (
    <div className="p-2 in-data-spot:p-0 in-data-spot:text-center">
      <p className="text-xs tracking-widest text-primary in-data-spot:text-sm">NOTES</p>
      <h1
        data-testid="headline"
        className="mt-1 font-serif text-lg leading-snug in-data-spot:mx-auto in-data-spot:mt-4 in-data-spot:max-w-3xl in-data-spot:text-5xl in-data-spot:leading-tight"
      >
        When a page is a place, you never really leave the one you were on
      </h1>
    </div>
  )
}

export function PersonFace() {
  const { on, toggle } = use(Marks)
  const followed = on.has('follow-lin')
  return (
    <div className="flex flex-col items-center gap-4 p-5 in-data-spot:items-start in-data-spot:gap-6 in-data-spot:p-0">
      <div
        data-testid="avatar"
        className="grid size-16 place-items-center rounded-full bg-linear-to-br from-pink-300 to-indigo-400 text-2xl font-bold text-white in-data-spot:size-40 in-data-spot:text-6xl"
      >
        林
      </div>
      <h2 data-testid="who" className="font-semibold in-data-spot:text-3xl in-data-spot:font-bold">
        林
      </h2>
      <label className="flex cursor-pointer items-center gap-2 text-sm">
        <button
          type="button"
          role="switch"
          aria-checked={followed}
          data-testid="follow"
          onClick={() => toggle('follow-lin')}
          className={cn('flex h-5 w-9 cursor-pointer rounded-full p-0.5 transition-colors', followed ? 'bg-primary' : 'bg-zinc-300')}
        >
          <span className={cn('size-4 rounded-full bg-white shadow', followed && 'ml-auto')} />
        </button>
        关注
      </label>
    </div>
  )
}

export function PlainFace() {
  return (
    <div className="flex h-13 items-center justify-between gap-2 px-6">
      <span>什么都没标的卡片</span>
      <Star className="size-4 shrink-0" />
    </div>
  )
}

export function RtlFace() {
  return (
    <div dir="rtl" className="flex items-center gap-3 p-4 in-data-spot:gap-8 in-data-spot:p-0">
      <div data-testid="mark" className="size-10 shrink-0 rounded-md bg-amber-300 in-data-spot:size-28 in-data-spot:rounded-lg" />
      <p data-testid="line" lang="ar" className="in-data-spot:text-4xl in-data-spot:font-bold">
        موسيقى هادئة
      </p>
    </div>
  )
}
