import {createRoot} from 'react-dom/client'
import {useState,StrictMode} from 'react'
import * as K from 'kineko'
const {Stage,Spot,Door,Back,Follow,grow,rise,pages,useStage}=K
const q=new URLSearchParams(location.search)
const lab=window.lab={ticks:0,events:0,calls:0,off:0,renders:0,ready:0,value:1}
const input={
  read(){lab.calls++;return lab.value},
  wake(f){lab.events++;lab.fire=f;return ()=>{lab.off++;lab.fire=null}}
}
const second={read:()=>lab.newValue,wake(f){lab.next=f;return ()=>lab.next=null}}
lab.newValue=1
function Read(){ lab.stage=useStage();return null }
function Card({name='直接打开'}){
  const value=K.useSpotData()
  return <b className="label" data-name={name}>{value?.title??'列表'}</b>
}
function Tracker(){
  const [enabled,set]=useState(true),[swapped,swap]=useState(false)
  lab.swap=swap
  lab.enable=set
  lab.renders++
  const y=K.usePageScroll()
  return <>{enabled&&<Follow id="probe" value={q.has('scroll') ? y??0 : swapped?second:input} as={v=>q.has('scroll')?{x:v/10}:{scaleX:v,scaleY:1/v}}><i/></Follow>}</>
}
function List(){
  return <main>
    <Spot of="token" className="left"/>
    <Door className="a" href="/view"><Card name="甲"/></Door>
    <Door className="b" href="/view"><Card name="乙"/></Door>
    <a href="/costly" id="cold">慢页</a><a href="/free">普通页</a>
    {q.has('busy')&&<Follow value={()=>++lab.ticks} as={v=>({rotate:v%360})}><b/></Follow>}
    {(q.has('wake')||q.has('scroll'))&&<Tracker/>}
  </main>
}
function Detail(){
  const [title,set]=useState('详情'),[shown,toggle]=useState(true)
  lab.set=set;lab.toggle=toggle
  return <main><Back>返回</Back><Spot of="token" className="right"/>{shown&&<Spot data={{title}} className="seat"/>}</main>
}
function Costly(){lab.ready++;return <main>内容<Back>返回</Back></main>}
const site=pages({
  list:{path:'/',why:'看列表',page:List,ways:{direct:{in:rise,back:null}}},
  view:{path:'/view',why:'看详情',page:Detail,card:Card,ways:{list:grow,direct:{in:rise,back:'list'}}},
  costly:{path:'/costly',why:'按需加载',ahead:false,page:Costly,ways:{list:rise,direct:{in:rise,back:'list'}}},
  free:{path:'/free',why:'自动准备',page:()=> <main>普通<Back>返回</Back></main>,ways:{list:rise,direct:{in:rise,back:'list'}}}
},{things:{token:{why:'保持位置标记',thing:()=> <div id="token"/>,arc:q.has('bounce')?{height:95,bounce:24}:q.has('arc')?95:0,on:['list','view']}}})
const app=<Stage pages={site}><Read/></Stage>
createRoot(document.getElementById('root')).render(q.has('strict')?<StrictMode>{app}</StrictMode>:app)
