import { memo, useState } from 'react'
import { Door, Panel, Spot, useUrl } from 'kineko'
import type { Comments, Feed, Notice, Sections } from './api'
import { goods, tracks, type Goods, type Track } from './data'
import { GoodsFace, PersonFace, PlainFace, PostFace, RtlFace, TrackFace } from './faces'
import { useLate } from './late'
import { cn } from './lib/utils'

const card = 'border bg-card shadow-sm transition-shadow hover:shadow-md'

/** 圆盘在这一页停在哪 */
function DiscSpot({ home }: { home?: boolean }) {
  return <Spot of="disc" className={cn('fixed', home ? 'right-10 bottom-10 size-32' : 'right-8 bottom-8 size-24')} />
}

function TrackCard({ track, testid, compact }: { track: Track; testid: string; compact?: boolean }) {
  return (
    <Door id={`track-${track.id}`} href={`/tracks/${track.id}`} data-testid={testid} className={cn(card, 'rounded-2xl')}>
      <TrackFace track={track} compact={compact} />
    </Door>
  )
}

export function Home() {
  return (
    <main className="min-h-full bg-background px-10 pt-8 pb-40">
      <div className="grid grid-cols-2 gap-4">
        {tracks.map((track) => (
          <TrackCard key={track.id} track={track} testid={`track-${track.id}`} />
        ))}
      </div>
      <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {goods.map((item) => (
          <Door key={item.id} id={`goods-${item.id}`} href={`/goods/${item.id}`} data-testid={`goods-${item.id}`} className={cn(card, 'overflow-hidden rounded-xl')}>
            <GoodsFace item={item} />
          </Door>
        ))}
        <Door id="post" href="/posts/1" data-testid="post" className="self-start rounded-xl bg-background">
          <PostFace />
        </Door>
        <Door id="person" href="/people/lin" data-testid="person" className={cn(card, 'rounded-2xl')}>
          <PersonFace />
        </Door>
        <Door id="plain" href="/plain/1" data-testid="plain" className="self-start rounded-full border-2 border-dashed bg-card transition-shadow hover:shadow-md">
          <PlainFace />
        </Door>
        <Door id="rtl" href="/rtl/1" data-testid="rtl" className={cn(card, 'self-start rounded-tl-3xl rounded-br-3xl')}>
          <RtlFace />
        </Door>
      </div>
      <DiscSpot home />
    </main>
  )
}

export function TrackPage({ track }: { track: Track }) {
  // “此刻”的人数：这一页每次到眼前都重新取。从“接着听”点走再返回时这一页的 effect 不重跑，所以看网址。
  const here = useUrl().pathname === `/tracks/${track.id}`
  const notice = useLate<Notice>(here ? `/api/notice/${track.id}` : null, false)
  const sections = useLate<Sections>(`/api/tracks/${track.id}`)
  const next = tracks.filter((other) => other.id !== track.id).slice(0, 2)
  return (
    <main data-testid={`track-${track.id}-page`} className="min-h-full bg-background p-12 pb-36">
      {notice && (
        <div data-testid="notice" role="status" className="mb-6 flex h-24 items-center rounded-2xl bg-accent px-6">
          此刻有 {notice.listeners} 个人在听
        </div>
      )}
      <Spot of={`track-${track.id}`}>
        <TrackFace track={track} />
      </Spot>
      <div className="mt-10 max-w-xl">
        {sections && (
          <ul data-testid="sections" className="mb-8 divide-y">
            {sections.sections.map((section) => (
              <li key={section.name} className="flex h-12.25 items-center justify-between">
                <span>{section.name}</span>
                <span className="text-muted-foreground tabular-nums">{section.at}</span>
              </li>
            ))}
          </ul>
        )}
        <input data-testid="feel" aria-label="写一句听后感" placeholder="写一句听后感" className="mb-8 w-full rounded-lg border bg-card px-3 py-2" />
        <h3 className="mb-2 text-sm text-muted-foreground">接着听</h3>
        <div className="grid grid-cols-2 gap-3">
          {next.map((other) => (
            <TrackCard key={other.id} track={other} testid={`next-${other.id}`} compact />
          ))}
        </div>
      </div>
      <DiscSpot />
    </main>
  )
}

export function GoodsPage({ item }: { item: Goods }) {
  return (
    <main data-testid={`goods-${item.id}-page`} className="min-h-full bg-background px-16 pt-12 pb-36">
      <Spot of={`goods-${item.id}`}>
        <GoodsFace item={item} />
      </Spot>
      <DiscSpot />
    </main>
  )
}

const CommentList = memo(function CommentList({ comments }: Comments) {
  return (
    <ul className="divide-y">
      {comments.map((comment) => (
        <li key={comment.id} className="py-3 [contain-intrinsic-size:auto_77px] [content-visibility:auto]">
          <p className="text-sm text-muted-foreground">{comment.author}</p>
          <p className="mt-1">{comment.text}</p>
        </li>
      ))}
    </ul>
  )
})

const paragraphs = [
  '把页面当成一个地方，离开它就不等于把它丢掉。你走进下一间屋子，身后那一间还在原处，桌上的东西没有动过，翻到一半的书也还翻在那一页。',
  '很多网页不是这样。点一下，眼前的一切忽然换掉，新的东西凭空出现。人要花一点时间重新认路，虽然很短，一天下来却要花上很多次。',
  '动画在这里不是装饰。它回答的是一个很朴素的问题：刚才那张卡片去哪了？如果它就在眼前长大，人不用想就知道自己在哪里。',
  '返回也是一样。收回原处比凭空消失更让人安心，因为你亲眼看见它回到了那一格，下次想找它，还是去同一个地方。',
  '难的不是让东西动起来，而是动到一半的时候改主意。手指比画面快，人常常在动画走完以前就点了别处，画面得从当时的样子接着走。',
  '内容晚到也是常事。数据在路上，图片在路上，版面不该因此突然跳一下。先到的先摆好，后到的把别人轻轻推开，读的人不会丢了行。',
  '说到底，这些都是在照顾人的方位感。屏幕是平的，可是人记东西靠的是位置：左上角那一张，往下翻两屏那一段，右下角那个圆。',
  '所以下一次做页面的时候，不妨先问一句：从这里走到那里，什么应该留下，什么应该跟着走，什么可以放心地让它淡掉。',
]

export function PostPage() {
  const comments = useLate<Comments>('/api/posts/1/comments')
  return (
    <main data-testid="post-page" className="min-h-full bg-card p-12">
      <Spot of="post" className="mx-auto max-w-3xl">
        <PostFace />
      </Spot>
      <div className="mx-auto mt-10 max-w-2xl">
        <div className="space-y-4 leading-7">
          {paragraphs.map((text, i) => (
            <p key={i}>
              第 {i + 1} 段。{text}
            </p>
          ))}
        </div>
        <section data-testid="comments" className="mt-12">
          <h3 className="font-semibold">评论</h3>
          {comments && <CommentList comments={comments.comments} />}
        </section>
      </div>
    </main>
  )
}

const tabs = [
  ['feed', '动态'],
  ['saved', '收藏'],
] as const

export function PersonPage() {
  const [tab, setTab] = useState<'feed' | 'saved'>('feed')
  const feed = useLate<Feed>('/api/people/lin')
  return (
    <main data-testid="person-page" className="min-h-full bg-background p-12 pb-36">
      <Spot of="person">
        <PersonFace />
      </Spot>
      <div className="mt-10 border-b">
        <div className="grid w-max grid-cols-2 gap-x-4">
          {tabs.map(([id, name]) => (
            <button key={id} type="button" data-testid={`tab-${id}`} aria-pressed={tab === id} className="cursor-pointer pb-2" onClick={() => setTab(id)}>
              {name}
            </button>
          ))}
          <i className={cn('row-start-2 h-0.5 bg-primary', tab === 'saved' ? 'col-start-2' : 'col-start-1')} />
        </div>
      </div>
      <Panel open={tab === 'feed'} from="left" className="pt-6">
        {feed && (
          <ul className="space-y-4">
            {feed.feed.map((post) => (
              <li key={post.id}>
                <p>{post.text}</p>
                <p className="text-sm text-muted-foreground">{post.when}</p>
              </li>
            ))}
          </ul>
        )}
      </Panel>
      <Panel open={tab === 'saved'} from="right" className="pt-6">
        <p>还没有收藏。</p>
      </Panel>
      <DiscSpot />
    </main>
  )
}

export function PlainPage() {
  return (
    <main data-testid="plain-page" className="min-h-full bg-background p-12">
      <h1 className="text-4xl font-medium">没标名字的页面</h1>
      <p className="mt-4">这里只有一句话。</p>
    </main>
  )
}

export function RtlPage() {
  return (
    <main data-testid="rtl-page" className="min-h-full bg-background p-12">
      <Spot of="rtl">
        <RtlFace />
      </Spot>
    </main>
  )
}

export function Missing() {
  return (
    <main data-testid="missing" className="min-h-full bg-background p-12">
      <h1 className="text-2xl">没有这一页</h1>
    </main>
  )
}
