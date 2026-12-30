import { createRoot } from 'react-dom/client'
import { useLayoutEffect, useState } from 'react'
import { Back, Door, grow, pages, rise, Spot, Stage, useStage, useUrl } from 'kineko'

const lab = window.lab = {}
if (location.hash === '#extra') history.pushState(null,'',location.href)
const keep = location.hash === '#discard' ? 0 : 5
function Observe() {
  const stage = useStage()
  useLayoutEffect(() => { lab.stage = stage }, [stage])
  return null
}
function Home() {
  return <main id="list">
    {['1','2','1'].map((id, i) => <Door className={'entry e' + i} key={i} href={'/item?id=' + id}><b data-source={i}>{id}</b></Door>)}
    <a href="/search?tag=a">分类甲</a><a href="/search?tag=b">分类乙</a><a href="/search">全部</a>
  </main>
}
function Entry({ id }) {
  const url = useUrl(), [n, set] = useState(0)
  return <main className="entryPage"><Back>返回</Back><h1>{id ?? url.searchParams.get('id')}</h1>
    <Spot><b>{id}</b></Spot><input /><button onClick={() => set(n + 1)}>{n}</button>
    <a href="/item?id=2" id="next">下一件</a><a href="/">首页</a></main>
}
function Search() {
  const [tall, set] = useState(true)
  lab.height = set
  return <main><Back>返回</Back><input /><a href="/">首页</a><a href="#end">到末尾</a>
    <section style={{ height: tall ? 2800 : 850 }} /><div id="end">末尾</div>
    <div style={{height:350,overflow:'auto'}}><div style={{height:780}}>内层</div></div>
  </main>
}
const row = (path, page, why) => ({ path, page, why, ways: { '*': grow, direct: {in: rise, back: 'home'} } })
const site = lab.site = pages({
  home: { path:'/', page: Home, why: '挑一件', ways: {direct:{in:rise,back:null}} },
  search: row('/search', Search, '按分类找'),
  fallback: row('/item', Entry, '浏览商品'),
  ...(!location.search.includes('implicit') && { item: row('/item?id=:id', Entry, '看某件商品') })
})
createRoot(document.getElementById('root')).render(<Stage pages={site} keep={keep}><Observe /></Stage>)
