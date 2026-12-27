import { Tabs } from 'radix-ui'
import { useContext, useEffect, useState } from 'react'
import type { Comments, Feed, GoodsDetail, Notice, Sections } from './api'
import { Avatar, Follow, GOODS, HEADLINE, Photo, TRACKS, TrackCard, type GoodsId, type TrackId } from './cards'
import { drafts, useCached, useFresh } from './data'
import { LayerContext, M } from './motion'
import { TrackHead } from './pages'
import { cn } from './lib/utils'

export function TrackPage({ t }: { t: TrackId }) {
  const { active } = useContext(LayerContext)
  const notice = useFresh<Notice>(`/api/notice/${t}`, active)
  const { data, failed } = useCached<Sections>(`/api/tracks/${t}`)
  const [feel, setFeel] = useState(() => drafts.get(t) ?? '')
  const next = (Object.keys(TRACKS) as TrackId[]).filter(x => x !== t).slice(0, 2)

  return (
    <div className="p-12">
      {notice && (
        <M kind="grow">
          {/* 96px 高，连同下面的空当 */}
          <div className="h-24">
            <div data-testid={active ? 'notice' : undefined} className="flex h-24 items-center rounded-2xl bg-accent px-6">
              此刻有 {notice.listeners} 个人在听
            </div>
          </div>
        </M>
      )}
      <div className={cn(notice && 'pt-6')}>
        <TrackHead t={t} />
      </div>

      <M testid="sections" slot="mt-10 max-w-xl">
        <ul className="h-[196px]">
          {data?.sections.map(s => (
            <li key={s.name} className="appear flex h-[49px] items-center justify-between border-b border-border last:border-0">
              <span>{s.name}</span>
              <span className="text-muted-foreground tabular-nums">{s.at}</span>
            </li>
          ))}
          {!data && (failed ? <li>段落表没取到。</li> : [0, 1, 2, 3].map(i => (
            <li key={i} className="flex h-[49px] items-center"><span className="h-3 w-24 rounded bg-muted" /></li>
          )))}
        </ul>
      </M>

      <M slot="mt-6 max-w-xl">
        <input data-testid={active ? 'feel' : undefined} value={feel} placeholder="写一句听后感" aria-label="写一句听后感"
          onChange={e => { setFeel(e.target.value); drafts.set(t, e.target.value) }}
          className="h-10 w-full rounded-lg border border-border bg-card px-3 outline-primary" />
      </M>

      <M slot="mt-8 mb-2 w-fit"><h2 className="text-sm text-muted-foreground">接着听</h2></M>
      <div className="grid max-w-xl grid-cols-2 gap-3">
        {next.map(x => <TrackCard key={x} t={x} prefix="next" />)}
      </div>
    </div>
  )
}

export function GoodsPage({ g }: { g: GoodsId }) {
  const detail = useCached<GoodsDetail>(`/api/goods/${g}`)
  const large = useCached<string>(`/photos/${g}-large.png`, 'blob').data
  const [shown, setShown] = useState(false)
  return (
    <div className="grid grid-cols-[508fr_500fr] items-start gap-14 px-16 py-12">
      <M kind="box" id={`goods-${g}/photo`} testid={`photo-${g}`} slot="aspect-4/3" className="size-full overflow-hidden rounded-2xl">
        <Photo g={g} alt={GOODS[g].name} className="size-full object-cover" />
        {large && <img src={large} alt="" onLoad={() => setShown(true)}
          className={cn('absolute inset-0 size-full object-cover transition-opacity duration-(--t)', !shown && 'opacity-0')} />}
      </M>
      <div className="min-w-0 pt-2">
        <M kind="text" id={`goods-${g}/name`} testid={`name-${g}`} slot="w-fit" className="text-[32px] leading-tight font-bold">{GOODS[g].name}</M>
        <M kind="text" id={`goods-${g}/price`} testid={`price-${g}`} slot="mt-3 w-fit" className="text-2xl text-muted-foreground">{GOODS[g].price}</M>
        <M slot="mt-5">
          <p className="min-h-14 text-sm leading-7">
            {detail.data ? <span className="appear">{detail.data.description}</span>
              : detail.failed ? '说明没取到。'
              : <span className="block h-3 w-3/4 translate-y-2 rounded bg-muted" />}
          </p>
        </M>
      </div>
    </div>
  )
}

const CHUNK = 100

/** 2000 条全在页面里，但分批放进去，免得打开那一下卡住 */
function CommentList({ all }: { all: Comments['comments'] }) {
  const [n, setN] = useState(CHUNK)
  useEffect(() => {
    if (n >= all.length) return
    const id = setTimeout(() => setN(n + CHUNK), 16)
    return () => clearTimeout(id)
  }, [n, all.length])
  // 还没放进去的批次先占住高度，返回时才滚得回原处
  return Array.from({ length: Math.ceil(all.length / CHUNK) }, (_, i) =>
    i * CHUNK < n ? <Chunk key={i} items={all.slice(i * CHUNK, (i + 1) * CHUNK)} /> : <div key={i} className="h-[4500px]" />,
  )
}

function Chunk({ items }: { items: Comments['comments'] }) {
  return (
    <ul className="[contain-intrinsic-size:auto_4500px] [content-visibility:auto]">
      {items.map(c => (
        <li key={c.id} className="border-b border-border py-3 text-sm">
          <b className="mr-3">{c.author}</b>{c.text}
        </li>
      ))}
    </ul>
  )
}

export function PostPage() {
  const { data, failed } = useCached<Comments>('/api/posts/1/comments')
  return (
    <article className="px-12 py-12">
      <M kind="text" id="post/kicker" slot="mx-auto w-fit" className="text-sm tracking-widest text-primary">NOTES</M>
      <M kind="text" id="post/headline" testid="headline" cross slot="mx-auto mt-4 max-w-[46rem]" className="text-center font-serif text-5xl leading-[1.25] text-balance">{HEADLINE}</M>
      <M slot="mx-auto mt-10 max-w-2xl">
        {Array.from({ length: 8 }, (_, i) => (
          <p key={i} className="mb-4 leading-7">
            第 {i + 1} 段。一页要是一个地方，离开它的时候就该知道自己是从哪里走出来的。回去的路上，东西还摆在原处，读到一半的那一行也还在眼前。
          </p>
        ))}
      </M>
      <M testid="comments" slot="mx-auto mt-10 max-w-2xl">
        <h2 className="mb-2 font-bold">评论</h2>
        {data ? <CommentList all={data.comments} /> : <p className="text-muted-foreground">{failed ? '评论没取到。' : '评论马上到…'}</p>}
      </M>
    </article>
  )
}

export function PersonPage() {
  const { active } = useContext(LayerContext)
  const { data, failed } = useCached<Feed>('/api/people/lin')
  const [tab, setTab] = useState('feed')
  const trigger = 'h-11 cursor-pointer text-base'
  const panel = 'col-start-1 row-start-1 pt-6 transition-[translate,opacity,visibility] duration-(--t) ease-out'
  return (
    <div className="p-12">
      <div className="w-40"><Avatar big /></div>
      <M kind="text" id="person/who" testid="who" slot="mt-6 w-fit" className="text-[32px] leading-tight font-bold">林</M>
      <div className="mt-5 w-fit"><Follow big /></div>
      <M slot="mt-8">
        <Tabs.Root value={tab} onValueChange={setTab}>
          <Tabs.List className="relative flex gap-4 border-b border-border">
            <Tabs.Trigger value="feed" data-testid={active ? 'tab-feed' : undefined} className={cn(trigger, 'w-8')}>动态</Tabs.Trigger>
            <Tabs.Trigger value="saved" data-testid={active ? 'tab-saved' : undefined} className={cn(trigger, 'w-8')}>收藏</Tabs.Trigger>
            <span aria-hidden className={cn('absolute bottom-0 left-0 h-0.5 w-8 bg-primary transition-[translate] duration-(--t)', tab === 'saved' && 'translate-x-12')} />
          </Tabs.List>
          <div className="grid grid-cols-1 overflow-hidden">
            <Tabs.Content value="feed" forceMount inert={tab !== 'feed'} className={cn(panel, tab !== 'feed' && 'invisible -translate-x-full opacity-0')}>
              {data ? (
                <ul className="appear">
                  {data.feed.map(f => (
                    <li key={f.id} className="border-b border-border py-3">
                      <p>{f.text}</p>
                      <p className="text-sm text-muted-foreground">{f.when}</p>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-muted-foreground">{failed ? '动态没取到。' : '动态正在路上…'}</p>}
            </Tabs.Content>
            <Tabs.Content value="saved" forceMount inert={tab !== 'saved'} className={cn(panel, tab !== 'saved' && 'invisible translate-x-full opacity-0')}>
              还没有收藏。
            </Tabs.Content>
          </div>
        </Tabs.Root>
      </M>
    </div>
  )
}
