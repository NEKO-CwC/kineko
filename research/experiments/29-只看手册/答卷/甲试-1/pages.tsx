import { Suspense, use, useEffect, useState } from 'react'
import { Door, Panel, Spot } from 'kineko'
import { Star } from 'lucide-react'
import type { Comments, Feed, Notice, Sections } from './api'
import { goods, tracks, type Goods, type Track } from './data'
import { GoodsFace, PersonFace, PostFace, RtlFace, TrackFace } from './faces'
import { load, useStore } from './state'
import { cn } from './lib/utils'

const card = 'rounded-2xl border bg-card shadow-sm'
const page = 'min-h-full bg-background px-12 pt-12 pb-40'

// 圆盘在这一页的位置
const BigDisc = () => <Spot of="disc" className="fixed right-10 bottom-10 size-32" />
const SmallDisc = () => <Spot of="disc" className="fixed right-8 bottom-8 size-24" />

export function Home() {
  return (
    <main className="min-h-full bg-background px-10 pt-8 pb-40">
      <title>首页</title>
      <div className="grid grid-cols-2 gap-4">
        {tracks.map((track) => (
          <Door key={track.id} id={`track-${track.id}`} href={`/tracks/${track.id}`} data-testid={`track-${track.id}`} className={card}>
            <TrackFace track={track} />
          </Door>
        ))}
      </div>
      <div className="mt-8 grid grid-cols-2 gap-4 min-[900px]:grid-cols-4">
        {goods.map((item) => (
          <Door key={item.id} id={`goods-${item.id}`} href={`/goods/${item.id}`} data-testid={`goods-${item.id}`} className="min-w-0 rounded-xl border bg-card shadow-sm">
            <GoodsFace item={item} />
          </Door>
        ))}
        <Door id="post" href="/posts/1" data-testid="post">
          <PostFace />
        </Door>
        <Door id="person" href="/people/lin" data-testid="person" className={card}>
          <PersonFace />
        </Door>
        <Door id="plain" href="/plain/1" data-testid="plain" className="self-start rounded-full border-2 border-dashed bg-card">
          <div className="flex h-13 items-center justify-between gap-2 px-6">
            <h2>什么都没标的卡片</h2>
            <Star className="size-4 shrink-0" />
          </div>
        </Door>
        <Door id="rtl" href="/rtl/1" data-testid="rtl" className="self-start rounded-tl-3xl rounded-br-3xl border bg-card shadow-sm">
          <RtlFace />
        </Door>
      </div>
      <BigDisc />
    </main>
  )
}

// 每次打开这一页都重新取。新的到以前留着上一次的，返回时版面不跳。
function Listeners({ id }: { id: string }) {
  const [notice, setNotice] = useState<Notice>()
  useEffect(() => {
    const abort = new AbortController()
    fetch(`/api/notice/${id}`, { signal: abort.signal })
      .then((res) => (res.ok ? res.json() : undefined))
      .then(setNotice)
      .catch(() => {})
    return () => abort.abort()
  }, [id])
  if (!notice) return null
  return (
    <div data-testid="notice" role="status" className="mb-8 flex h-24 items-center rounded-2xl bg-accent px-6">
      此刻有 {notice.listeners} 个人在听
    </div>
  )
}

function SectionList({ id }: { id: string }) {
  const data = use(load<Sections>(`/api/tracks/${id}`))
  if (!data) return <p className="mt-10">段落表没取到。</p>
  return (
    <ul data-testid="sections" className="mt-10 max-w-xl divide-y">
      {data.sections.map((section) => (
        <li key={section.name} className="flex h-12 items-center justify-between">
          <span>{section.name}</span>
          <span className="text-muted-foreground tabular-nums">{section.at}</span>
        </li>
      ))}
    </ul>
  )
}

function Feeling({ id }: { id: string }) {
  const { drafts, setDraft } = useStore()
  return (
    <input
      data-testid="feel"
      aria-label="写一句听后感"
      placeholder="写一句听后感"
      value={drafts[id] ?? ''}
      onChange={(event) => setDraft(id, event.target.value)}
      className="mt-8 block h-11 w-full max-w-xl rounded-lg border bg-card px-4"
    />
  )
}

export function TrackPage({ track }: { track: Track }) {
  const next = tracks.filter((other) => other.id !== track.id).slice(0, 2)
  return (
    <main data-testid={`track-${track.id}-page`} className={page}>
      <title>{track.title}</title>
      <Listeners id={track.id} />
      <Spot of={`track-${track.id}`}>
        <TrackFace track={track} />
      </Spot>
      <Suspense fallback={null}>
        <SectionList id={track.id} />
      </Suspense>
      <Feeling id={track.id} />
      <h3 className="mt-10 mb-3 text-sm text-muted-foreground">接着听</h3>
      <div className="grid max-w-xl grid-cols-2 gap-3">
        {next.map((other) => (
          <Door key={other.id} id={`track-${other.id}`} href={`/tracks/${other.id}`} data-testid={`next-${other.id}`} className={cn(card, 'min-w-0')}>
            <TrackFace track={other} compact />
          </Door>
        ))}
      </div>
      <SmallDisc />
    </main>
  )
}

export function GoodsPage({ item }: { item: Goods }) {
  return (
    <main data-testid={`goods-${item.id}-page`} className={cn(page, 'px-16')}>
      <title>{item.name}</title>
      <Spot of={`goods-${item.id}`}>
        <GoodsFace item={item} />
      </Spot>
      <SmallDisc />
    </main>
  )
}

const paragraphs = [
  '点开一张卡片的时候，眼睛其实一直盯着它。它要是忽然没了，换成一整页陌生的东西，人就得花一点力气重新认路。',
  '让卡片自己长成那一页，这点力气就省下了。标题还是那个标题，只是大了一些，换了个地方，你一路看着它走过去。',
  '返回也是一样。它缩回原来的位置，周围的东西都没有动过，你上次看到哪里，现在还在哪里，不用从头找起。',
  '网页常常把“去另一页”做成“把这一页扔掉”。可是对读的人来说，上一页并没有消失，它还在脑子里占着一块地方。',
  '内容来得晚也不要紧。先把有的东西摆出来，后到的再把别的推开一点，推的时候让人看得见，就不会觉得被打断。',
  '最怕的是走到一半改了主意。手指已经按下返回，画面却还要把刚才那段路走完，仿佛在说：请等我表演结束。',
  '好的做法是从当时的位置掉头。不跳，不停，也不重来一遍，就像走在路上忽然想起什么，转身往回走那么自然。',
  '把一页当作一个地方，离开只是走开几步。回头看，灯还亮着，椅子没挪，写了一半的字还在纸上等着。',
]

function CommentList() {
  const data = use(load<Comments>('/api/posts/1/comments'))
  if (!data) return <p>评论没取到。</p>
  return (
    <ul>
      {data.comments.map((comment) => (
        <li key={comment.id} className="comment border-b py-3">
          <p className="text-sm text-muted-foreground">{comment.author}</p>
          <p>{comment.text}</p>
        </li>
      ))}
    </ul>
  )
}

export function PostPage() {
  return (
    <main data-testid="post-page" className="min-h-full bg-card px-12 pt-12 pb-24">
      <title>NOTES</title>
      <Spot of="post" className="mx-auto max-w-[46rem]">
        <PostFace />
      </Spot>
      <article className="mx-auto mt-10 grid max-w-2xl gap-4 leading-7">
        {paragraphs.map((text) => (
          <p key={text}>{text}</p>
        ))}
      </article>
      <section data-testid="comments" className="mx-auto mt-12 max-w-2xl">
        <h2 className="mb-2 text-lg font-semibold">评论</h2>
        <Suspense fallback={null}>
          <CommentList />
        </Suspense>
      </section>
    </main>
  )
}

function FeedList() {
  const data = use(load<Feed>('/api/people/lin'))
  if (!data) return <p>动态没取到。</p>
  return (
    <ul className="grid gap-4">
      {data.feed.map((entry) => (
        <li key={entry.id}>
          <p>{entry.text}</p>
          <p className="text-sm text-muted-foreground">{entry.when}</p>
        </li>
      ))}
    </ul>
  )
}

const tab = 'w-8 pb-3 whitespace-nowrap'

export function PersonPage() {
  const [shown, setShown] = useState<'feed' | 'saved'>('feed')
  return (
    <main data-testid="person-page" className={page}>
      <title>林</title>
      <Spot of="person">
        <PersonFace />
      </Spot>
      <div role="tablist" className="relative mt-10 flex gap-4 border-b">
        <button type="button" role="tab" data-testid="tab-feed" aria-selected={shown === 'feed'} onClick={() => setShown('feed')} className={tab}>
          动态
        </button>
        <button type="button" role="tab" data-testid="tab-saved" aria-selected={shown === 'saved'} onClick={() => setShown('saved')} className={tab}>
          收藏
        </button>
        <span className={cn('absolute -bottom-px left-0 h-0.5 w-8 bg-primary transition-transform duration-200', shown === 'saved' && 'translate-x-12')} />
      </div>
      <Panel open={shown === 'feed'} from="left" role="tabpanel" className="pt-6">
        <Suspense fallback={null}>
          <FeedList />
        </Suspense>
      </Panel>
      <Panel open={shown === 'saved'} from="right" role="tabpanel" className="pt-6">
        <p>还没有收藏。</p>
      </Panel>
      <SmallDisc />
    </main>
  )
}

export function PlainPage() {
  return (
    <main data-testid="plain-page" className={page}>
      <title>没标名字的页面</title>
      <h1 className="text-4xl">没标名字的页面</h1>
      <p className="mt-4">这里只有一句话。</p>
    </main>
  )
}

export function RtlPage() {
  return (
    <main data-testid="rtl-page" className={page}>
      <title>موسيقى هادئة</title>
      <Spot of="rtl">
        <RtlFace />
      </Spot>
    </main>
  )
}

export function Missing() {
  return (
    <main data-testid="missing" className={page}>
      <title>没有这一页</title>
      <h1 className="text-2xl">没有这一页</h1>
    </main>
  )
}
