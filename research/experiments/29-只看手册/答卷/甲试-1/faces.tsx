// 卡片里和整页里的同一个组件。两种样子用 in-data-spot: 区分。
import { Suspense, use, useState } from 'react'
import { useOpen } from 'kineko'
import { Check, Heart, Share2 } from 'lucide-react'
import type { GoodsDetail } from './api'
import type { Goods, Track } from './data'
import { load, useStore } from './state'
import { cn } from './lib/utils'

const iconButton = 'grid size-8 place-items-center rounded-full hover:bg-muted active:scale-90'

function Like({ id }: { id: string }) {
  const { liked, toggleLike } = useStore()
  const on = !!liked[id]
  return (
    <button type="button" data-testid={`like-${id}`} aria-label="喜欢" aria-pressed={on} onClick={() => toggleLike(id)} className={iconButton}>
      <Heart className={cn('size-5', on && 'fill-rose-500 text-rose-500')} />
    </button>
  )
}

function Share({ path }: { path: string }) {
  const [copied, setCopied] = useState(false)
  const share = () => {
    navigator.clipboard?.writeText(new URL(path, location.origin).href).then(
      () => {
        setCopied(true)
        setTimeout(() => setCopied(false), 1500)
      },
      () => {},
    )
  }
  return (
    <button type="button" aria-label="分享" onClick={share} className={iconButton}>
      {copied ? <Check className="size-5" /> : <Share2 className="size-5" />}
    </button>
  )
}

export function TrackFace({ track, compact }: { track: Track; compact?: boolean }) {
  const { id, title, note, Icon, color } = track
  return (
    <div className={cn('flex items-center gap-4 in-data-spot:gap-10 in-data-spot:p-0', compact ? 'p-2' : 'p-3')}>
      <div data-testid={`cover-${id}`} className={cn('grid size-12 shrink-0 place-items-center rounded-xl in-data-spot:size-36 in-data-spot:rounded-3xl', color)}>
        <Icon className="size-6 in-data-spot:size-18" />
      </div>
      <div className="min-w-0 flex-1">
        <h2 data-testid={`title-${id}`} className="truncate text-base leading-5 font-semibold in-data-spot:text-5xl in-data-spot:leading-tight">
          {title}
        </h2>
        <p data-testid={`note-${id}`} className="truncate text-sm text-muted-foreground in-data-spot:text-lg">
          {note}
        </p>
      </div>
      <div className="flex shrink-0">
        <Like id={id} />
        <Share path={`/tracks/${id}`} />
      </div>
    </div>
  )
}

function Description({ id }: { id: string }) {
  const detail = use(load<GoodsDetail>(`/api/goods/${id}`))
  return <p className="mt-6 text-base leading-7">{detail ? detail.description : '说明没取到。'}</p>
}

export function GoodsFace({ item }: { item: Goods }) {
  const open = useOpen()
  const { id, name, price } = item
  return (
    <div className="flex flex-col in-data-spot:grid in-data-spot:grid-cols-2 in-data-spot:items-start in-data-spot:gap-14">
      <div data-testid={`photo-${id}`} className="relative aspect-4/3 w-full overflow-hidden rounded-t-[11px] in-data-spot:rounded-2xl">
        <img src={`/photos/${id}.png`} alt="" className="absolute inset-0 size-full object-cover" />
        {open && <img src={`/photos/${id}-large.png`} alt="" className="absolute inset-0 size-full object-cover" />}
      </div>
      <div className="min-w-0 p-4 in-data-spot:p-0">
        <h2 data-testid={`name-${id}`} className="truncate text-sm leading-5 font-semibold in-data-spot:text-4xl in-data-spot:leading-tight in-data-spot:whitespace-normal">
          {name}
        </h2>
        <p data-testid={`price-${id}`} className="mt-1 text-sm text-muted-foreground in-data-spot:mt-4 in-data-spot:text-2xl">
          {price}
        </p>
        {open && (
          <Suspense fallback={null}>
            <Description id={id} />
          </Suspense>
        )}
      </div>
    </div>
  )
}

export function PostFace() {
  return (
    <div className="p-2 in-data-spot:p-0 in-data-spot:text-center">
      <p className="text-xs tracking-widest text-primary in-data-spot:text-sm">NOTES</p>
      <h1 data-testid="headline" className="mt-1 font-serif text-lg leading-snug in-data-spot:mt-5 in-data-spot:text-5xl in-data-spot:leading-tight">
        When a page is a place, you never really leave the one you were on
      </h1>
    </div>
  )
}

export function PersonFace() {
  const { followed, toggleFollow } = useStore()
  return (
    <div className="flex flex-col items-center gap-3 p-5 in-data-spot:items-start in-data-spot:gap-6 in-data-spot:p-0">
      <div data-testid="avatar" className="grid size-16 place-items-center rounded-full bg-linear-to-br from-pink-300 to-indigo-400 text-2xl font-bold text-white in-data-spot:size-40 in-data-spot:text-6xl">
        林
      </div>
      <h2 data-testid="who" className="font-semibold in-data-spot:text-3xl">
        林
      </h2>
      <button type="button" role="switch" aria-checked={followed} data-testid="follow" onClick={toggleFollow} className="group flex items-center gap-2 text-sm">
        <span className="flex h-5 w-9 rounded-full bg-zinc-300 p-0.5 transition-colors group-aria-checked:bg-primary">
          <span className="size-4 rounded-full bg-white shadow transition-transform group-aria-checked:translate-x-4" />
        </span>
        关注
      </button>
    </div>
  )
}

export function RtlFace() {
  return (
    <div dir="rtl" className="flex items-center gap-3 p-4 in-data-spot:gap-7 in-data-spot:p-0">
      <div data-testid="mark" className="size-10 shrink-0 rounded-md bg-yellow-300 in-data-spot:size-28 in-data-spot:rounded-lg" />
      <h2 data-testid="line" lang="ar" className="text-base in-data-spot:text-4xl in-data-spot:font-bold">
        موسيقى هادئة
      </h2>
    </div>
  )
}
