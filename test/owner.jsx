// 写在谁里面就归谁：写在 Door 身上的底和边跟着卡片走；坐在 Spot 里的，谁盖着谁听那一页的 CSS
import { createRoot } from 'react-dom/client'
import { along, Back, Door, grow, pages, rise, Spot, Stage, useStage } from 'kineko'

const key = location.search.slice(1), lab = window.lab = {}
function Read() { lab.stage = useStage(); return null }
const Face = ({ id }) => <div className="face"><img src={`/img/black-160x90.svg?n=${id}`} alt="" /><h3>第 {id} 张</h3></div>
const Home = () => <main className="list">{Array.from({ length: 12 }, (_, i) => <Door key={i} href={`/view/${i}`} className="tile" />)}</main>
const Page = () => <main className="detail"><Back>返回</Back><Spot /><p>正文</p></main>
// 圆点坐着，旁边的一块压在它的位子上
const Seat = () => <main className={'seats ' + key}><Spot of="dot" className="seat" /><div className="wrap"><div className="lid">盖着的</div></div></main>
const site = pages({
  list: { path: '/', page: Home, why: '选一张', ways: { direct: { in: rise, back: null } } },
  view: { path: '/view/:id', page: Page, card: Face, why: '看一张', ways: { list: grow, direct: { in: rise, back: 'list' } } },
  // 圆点在这条路上带头，引擎把它当主视觉
  seat: { path: '/seat', page: Seat, why: '看谁盖着谁', ways: { list: along('dot'), direct: { in: rise, back: null } } }
}, { things: { dot: { why: '一直看得见', thing: () => <i className="dot" />, on: ['seat'] } } })
createRoot(document.getElementById('root')).render(<Stage pages={site}><Read /></Stage>)
