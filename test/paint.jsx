import { createRoot } from 'react-dom/client'
import { Back, Door, grow, pages, rise, Spot, Stage, useStage } from 'kineko'

const key = location.search.slice(1)
const lab = window.lab = {}
function Read() { lab.stage = useStage(); return null }
const Face = () => key === 'cover' ?
  <button className="figure sleeve"><svg className="poster" viewBox="0 0 100 100"><rect width="100" height="100" fill="#f0d" /><text x="12" y="45" fontSize="18">字样</text></svg></button>
  : key === 'spin' ?
  <div className="figure tilt"><div className="wheel playing"><i /><div><b /></div></div><div className="needle" /></div>
  : key === 'tilt' ? <div className="figure tilt"><div className="wheel"><div /></div><div className="needle" /></div> : key==='caption' ? <div className="figure caption"><span className="frame"><svg className="area" viewBox="0 0 10 10"><rect width="10" height="10" fill="#f0d" /></svg></span>示例</div> : <div className={'figure ' + key}>
  <div className="frame">
    {key === 'line' || key === 'ink'
      ? <svg viewBox="0 0 100 100"><path d="M0 50H100" /></svg>
      : <div className="area"><div /></div>}
  </div>
</div>
const Home = () => <main className="list"><Door href="/view" className="tile" /></main>
const Page = () => <main className="detail"><Back>返回</Back><Spot className={key === 'outer' ? 'outside' : ''} /></main>
const site = pages({
  list: { path:'/', page:Home, why:'选一幅画', ways:{direct:{in:rise,back:null}} },
  view: { path:'/view', page:Page, card:Face, why:'看全图', ways:{list:grow,direct:{in:rise,back:'list'}} }
})
createRoot(document.getElementById('root')).render(<Stage pages={site}><Read /></Stage>)
