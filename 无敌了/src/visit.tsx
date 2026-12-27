import {createRoot} from 'react-dom/client'
import {Public} from './Public'
const page=location.pathname.split('/')[2]
const root=createRoot(document.getElementById('visit')!)
async function open(){
 try{
  const r=await fetch('/api/v1/pages/'+encodeURIComponent(page),{headers:{'X-Share':location.hash.slice(1)}})
  if(!r.ok)throw Error()
  root.render(<Public data={await r.json()} page={page}/>)
 }catch{root.render(<article className="visitor"><h1>无法访问主页</h1>分享已失效，或需要指定账户。<p><a href="/account.html" target="_blank" rel="noopener">登录后刷新本页 ↗</a></p></article>)}
}
void open()
window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
window.addEventListener('hashchange',()=>location.reload())
new BroadcastChannel('world-session').onmessage=()=>location.reload()
