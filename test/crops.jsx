import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Back, Door, grow, pages, rise, Spot, Stage, useStage } from 'kineko'
const key = location.search.slice(1) || 'thumb'
const lab = window.lab = {}
function Read() { lab.stage = useStage(); return null }
const M = '#f0f'
const Art = () => <svg viewBox="0 0 100 100" preserveAspectRatio="none"><rect width="100" height="100" fill={M} /><circle cx="50" cy="50" r="12" fill="#ff0" /></svg>
function Price() {
  const [price, set] = useState('I')
  return <span className="price" ref={n => { if (n) n.update = set }}>{price}</span>
}
const IN = {
  price: <Price />,
  thumb: <img src="/img/magenta-600x400.svg" alt="" />,
  big: <img className="big" src="/img/magenta-600x400.svg" alt="" />,
  fixed: <div className="pic"><Art /></div>,
  art: <div className="pic"><Art /></div>,
  border: <div className="fill" />,
  cap: null, tilt: <div className="pic"><Art /></div>,
  words: <div className="fill"><p>写在框里的字，长一点看它换行</p><button>收藏</button></div>,
}
const Face = () => <div className={'face k-' + key}><i className="mark" />{key === 'cap' ? <div className="cap"><img className="ico" src="/img/magenta-400x400.svg" alt="" />示例</div> : <div className="crop">{IN[key]}</div>}<h2>家常豆腐</h2></div>
const Home = () => <main className="list"><Door href="/view" className="tile" /></main>
const Page = () => <main className="detail"><Back>返回</Back><Spot /></main>
const site = pages({
  list: { path: '/', page: Home, why: '选一道菜', ways: { direct: { in: rise, back: null } } },
  view: { path: '/view', page: Page, card: Face, why: '看做法', ways: { list: grow, direct: { in: rise, back: 'list' } } }
})
createRoot(document.getElementById('root')).render(<Stage pages={site}><Read /></Stage>)
