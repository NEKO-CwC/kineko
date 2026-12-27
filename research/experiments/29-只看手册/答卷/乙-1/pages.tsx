import { Star } from 'lucide-react'
import { ARABIC, Avatar, Card, Cover, Follow, GOODS, HEADLINE, Photo, TRACKS, TrackActions, TrackCard, type GoodsId, type TrackId } from './cards'
import { M } from './motion'

const trackIds = Object.keys(TRACKS) as TrackId[]
const goodsIds = Object.keys(GOODS) as GoodsId[]
const RTL_RADIUS: [number, number, number, number] = [24, 0, 24, 0]

export function Home() {
  return (
    <div className="grid grid-cols-2 gap-4 p-10 md:grid-cols-4">
      <div className="col-span-full mb-4 grid grid-cols-2 gap-4">
        {trackIds.map(t => <TrackCard key={t} t={t} prefix="track" />)}
      </div>

      {goodsIds.map(g => (
        <Card key={g} name={`goods-${g}`} to={`/goods/${g}`} testid={`goods-${g}`} label={GOODS[g].name} className="min-w-0">
          <M kind="box" id={`goods-${g}/photo`} testid={`photo-${g}`} slot="aspect-4/3" radius={0} className="pointer-events-none size-full">
            <Photo g={g} alt="" className="size-full rounded-t-2xl object-cover" />
          </M>
          <div className="p-4">
            <M kind="text" id={`goods-${g}/name`} testid={`name-${g}`} slot="w-fit" className="pointer-events-none text-sm leading-5 font-bold">{GOODS[g].name}</M>
            <M kind="text" id={`goods-${g}/price`} testid={`price-${g}`} slot="w-fit" className="pointer-events-none text-sm leading-6 text-muted-foreground">{GOODS[g].price}</M>
          </div>
        </Card>
      ))}

      <Card name="post" to="/posts/1" testid="post" label={HEADLINE} look="bg-transparent">
        <div className="px-2 py-2">
          <M kind="text" id="post/kicker" slot="w-fit" className="pointer-events-none text-xs tracking-widest text-primary">NOTES</M>
          <M kind="text" id="post/headline" testid="headline" cross className="pointer-events-none mt-1 font-serif text-lg leading-[1.4]">{HEADLINE}</M>
        </div>
      </Card>

      <Card name="person" to="/people/lin" testid="person" label="林">
        <div className="flex flex-col items-center gap-3 p-5">
          <Avatar />
          <M kind="text" id="person/who" testid="who" slot="w-fit" className="pointer-events-none leading-6 font-bold">林</M>
          <Follow />
        </div>
      </Card>

      <Card name="plain" to="/plain/1" testid="plain" label="什么都没标的卡片" radius={999} look="border-2 border-dashed border-border" className="self-start">
        <M>
          <div className="pointer-events-none flex h-14 items-center justify-between gap-2 px-6">
            什么都没标的卡片<Star className="size-4 shrink-0" />
          </div>
        </M>
      </Card>

      <Card name="rtl" to="/rtl/1" testid="rtl" label={ARABIC} radius={RTL_RADIUS} className="self-start">
        <div dir="rtl" className="flex items-center gap-3 p-4">
          <M kind="box" id="rtl/mark" testid="mark" slot="size-10 shrink-0" className="pointer-events-none size-full rounded-md bg-amber-300" />
          <M kind="text" rtl id="rtl/line" testid="line" slot="w-fit" className="pointer-events-none text-sm whitespace-nowrap">{ARABIC}</M>
        </div>
      </Card>
    </div>
  )
}

export function PlainPage() {
  return (
    <div className="p-12">
      <M><h1 className="text-4xl">没标名字的页面</h1></M>
      <M slot="mt-4"><p>这里只有一句话。</p></M>
    </div>
  )
}

export function RtlPage() {
  return (
    <div dir="rtl" className="flex items-center gap-8 p-12">
      <M kind="box" id="rtl/mark" testid="mark" slot="size-28 shrink-0" className="size-full rounded-2xl bg-amber-300" />
      <M kind="text" rtl id="rtl/line" testid="line" slot="w-fit" className="text-[40px] font-bold whitespace-nowrap">{ARABIC}</M>
    </div>
  )
}

export function Missing() {
  return (
    <div data-testid="missing" className="p-12">
      <M><h1 className="text-3xl font-bold">没有这一页</h1></M>
    </div>
  )
}

export function TrackHead({ t }: { t: TrackId }) {
  return (
    <div className="flex items-center gap-10">
      <Cover t={t} big />
      <div className="min-w-0 flex-1">
        <M kind="text" id={`track-${t}/title`} testid={`title-${t}`} slot="w-fit" className="text-5xl leading-tight font-bold">{TRACKS[t].title}</M>
        <M kind="text" id={`track-${t}/note`} testid={`note-${t}`} slot="w-fit" className="text-lg text-muted-foreground">{TRACKS[t].note}</M>
      </div>
      <TrackActions t={t} />
    </div>
  )
}
