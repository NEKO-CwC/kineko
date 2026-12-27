import { Door, Panel, Spot, useUrl } from 'kineko'
import { useState, type ReactNode } from 'react'
import type { Comments, Feed, Notice, Sections } from './api'
import { GOODS, TRACKS, useFetched, type Goods, type Track } from './data'
import { GoodsFace, PersonFace, PlainFace, PostFace, RtlFace, TrackFace } from './faces'
import { cn } from './lib/utils'

const CARD = 'border bg-card shadow-xs transition-colors hover:border-primary/40'
const PAGE = 'min-h-full bg-background p-12 pb-40'

/** 圆盘在这一页停的地方 */
function DiscSpot({ className = 'right-8 bottom-8 size-24' }: { className?: string }) {
  return <Spot of="disc" className={cn('fixed', className)} />
}

function TrackCard({ track, testid, compact }: { track: Track; testid: string; compact?: boolean }) {
  return (
    <Door id={`track-${track.id}`} href={`/tracks/${track.id}`} data-testid={testid} className={cn('rounded-2xl', CARD)}>
      <TrackFace track={track} compact={compact} />
    </Door>
  )
}

function Home() {
  return (
    <main className="min-h-full bg-background px-10 pt-8 pb-48">
      <div className="grid grid-cols-2 gap-4">
        {TRACKS.map((track) => (
          <TrackCard key={track.id} track={track} testid={`track-${track.id}`} />
        ))}
      </div>
      <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {GOODS.map((goods) => (
          <Door
            key={goods.id}
            id={`goods-${goods.id}`}
            href={`/goods/${goods.id}`}
            data-testid={`goods-${goods.id}`}
            className={cn('overflow-hidden rounded-xl', CARD)}
          >
            <GoodsFace goods={goods} />
          </Door>
        ))}
        <Door id="post" href="/posts/1" data-testid="post" className="bg-background">
          <PostFace />
        </Door>
        <Door id="person" href="/people/lin" data-testid="person" className={cn('rounded-2xl', CARD)}>
          <PersonFace />
        </Door>
        <Door id="plain" href="/plain/1" data-testid="plain" className="self-start rounded-full border-2 border-dashed bg-card">
          <PlainFace />
        </Door>
        <Door id="rtl" href="/rtl/1" data-testid="rtl" className={cn('self-start rounded-tl-3xl rounded-br-3xl', CARD)}>
          <RtlFace />
        </Door>
      </div>
      <DiscSpot className="right-10 bottom-10 size-32" />
    </main>
  )
}

/** 每次打开这一页都重新取。从这里点开“接着听”时这一页的 effect 不停，所以看网址。 */
function Listeners({ id }: { id: string }) {
  const shown = useUrl().pathname === `/tracks/${id}`
  const notice = useFetched<Notice>(`/api/notice/${id}`, { active: shown, fresh: true })
  if (!notice) return null
  return (
    <div data-testid="notice" className="mb-6 flex h-24 items-center rounded-2xl bg-accent px-6">
      此刻有 {notice.listeners} 个人在听
    </div>
  )
}

function SectionTable({ id }: { id: string }) {
  const got = useFetched<Sections>(`/api/tracks/${id}`)
  if (!got) return null
  return (
    <table data-testid="sections" className="mt-10 w-full max-w-xl">
      <tbody>
        {got.sections.map((section) => (
          <tr key={section.name} className="h-12 border-b last:border-b-0">
            <td>{section.name}</td>
            <td className="text-right text-muted-foreground tabular-nums">{section.at}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function TrackPage({ track }: { track: Track }) {
  return (
    <main data-testid={`track-${track.id}-page`} className={PAGE}>
      <Listeners id={track.id} />
      <Spot of={`track-${track.id}`}>
        <TrackFace track={track} />
      </Spot>
      <SectionTable id={track.id} />
      <input
        data-testid="feel"
        aria-label="听后感"
        placeholder="写一句听后感"
        className="mt-8 block h-11 w-full max-w-xl rounded-lg border bg-card px-3"
      />
      <section className="mt-8 max-w-xl">
        <h3 className="mb-2 text-sm text-muted-foreground">接着听</h3>
        <div className="grid grid-cols-2 gap-3">
          {TRACKS.filter((other) => other.id !== track.id)
            .slice(0, 2)
            .map((other) => (
              <TrackCard key={other.id} track={other} testid={`next-${other.id}`} compact />
            ))}
        </div>
      </section>
      <DiscSpot />
    </main>
  )
}

function GoodsPage({ goods }: { goods: Goods }) {
  return (
    <main data-testid={`goods-${goods.id}-page`} className={cn(PAGE, 'px-16')}>
      <Spot of={`goods-${goods.id}`}>
        <GoodsFace goods={goods} />
      </Spot>
      <DiscSpot />
    </main>
  )
}

function CommentList() {
  const got = useFetched<Comments>('/api/posts/1/comments')
  return (
    <section data-testid="comments" className="mt-12">
      <ul>
        {got?.comments.map((comment) => (
          <li key={comment.id} className="border-t py-3 [contain-intrinsic-size:auto_77px] [content-visibility:auto]">
            <p className="text-sm text-muted-foreground">{comment.author}</p>
            <p>{comment.text}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}

const FILLER =
  '这里讲的是页面和地方的关系：点开一样东西，它还是原来那一样，只是离得近了。返回的时候，它回到刚才的位置，读的人不用重新找。'

function PostPage() {
  return (
    <main data-testid="post-page" className="min-h-full bg-white px-12 pt-14 pb-24">
      <Spot of="post">
        <PostFace />
      </Spot>
      <div className="mx-auto mt-10 max-w-2xl">
        {Array.from({ length: 8 }, (_, i) => (
          <p key={i} className="mb-4 leading-7">
            第 {i + 1} 段。{FILLER}
          </p>
        ))}
        <CommentList />
      </div>
    </main>
  )
}

function FeedList() {
  const got = useFetched<Feed>('/api/people/lin')
  return (
    <ul>
      {got?.feed.map((item) => (
        <li key={item.id} className="border-b py-3">
          <p>{item.text}</p>
          <p className="text-sm text-muted-foreground">{item.when}</p>
        </li>
      ))}
    </ul>
  )
}

const TABS = [
  { id: 'feed', name: '动态' },
  { id: 'saved', name: '收藏' },
] as const

function PersonPage() {
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('feed')
  return (
    <main data-testid="person-page" className={PAGE}>
      <Spot of="person">
        <PersonFace />
      </Spot>
      <div className="mt-10 border-b">
        <div className="grid w-max grid-cols-2 gap-x-4">
          {TABS.map(({ id, name }) => (
            <button
              key={id}
              type="button"
              aria-pressed={tab === id}
              data-testid={`tab-${id}`}
              onClick={() => setTab(id)}
              className="cursor-pointer pb-2"
            >
              {name}
            </button>
          ))}
          <i className={cn('h-0.5 bg-primary', tab === 'feed' ? 'col-start-1' : 'col-start-2')} />
        </div>
      </div>
      <Panel open={tab === 'feed'} from="left" className="pt-4">
        <FeedList />
      </Panel>
      <Panel open={tab === 'saved'} from="right" className="pt-4">
        <p>还没有收藏。</p>
      </Panel>
      <DiscSpot />
    </main>
  )
}

function PlainPage() {
  return (
    <main data-testid="plain-page" className={PAGE}>
      <h1 className="text-4xl font-medium">没标名字的页面</h1>
      <p className="mt-4">这里只有一句话。</p>
    </main>
  )
}

function RtlPage() {
  return (
    <main data-testid="rtl-page" className={PAGE}>
      <Spot of="rtl">
        <RtlFace />
      </Spot>
    </main>
  )
}

function Missing() {
  return (
    <main data-testid="missing" className={PAGE}>
      <h1 className="text-4xl font-medium">没有这一页</h1>
      <a href="/" className="mt-4 inline-block text-primary underline">
        回首页
      </a>
    </main>
  )
}

/** 写在组件外面，里面不用 Hook */
export function view({ pathname }: URL): ReactNode {
  if (pathname === '/') return <Home />
  if (pathname === '/posts/1') return <PostPage />
  if (pathname === '/people/lin') return <PersonPage />
  if (pathname === '/plain/1') return <PlainPage />
  if (pathname === '/rtl/1') return <RtlPage />
  const track = TRACKS.find((track) => pathname === `/tracks/${track.id}`)
  if (track) return <TrackPage key={track.id} track={track} />
  const goods = GOODS.find((goods) => pathname === `/goods/${goods.id}`)
  if (goods) return <GoodsPage key={goods.id} goods={goods} />
  return <Missing />
}
