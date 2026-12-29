// Use temporary accounts in one isolated browser profile. Never import a user's photographs.
import {chromium} from 'playwright'
import {randomBytes} from 'node:crypto'
import assert from 'node:assert/strict'
const origin='http://127.0.0.1:8000',api=origin+'/api/v1'
const browser=await chromium.launch({channel:process.env.PW_CHANNEL||'chromium',args:['--enable-unsafe-swiftshader']})
const p=await browser.newPage({viewport:{width:1200,height:740}})
const issues=[]
p.on('pageerror',e=>issues.push(e.message))
const headers={Origin:origin,'X-World-Request':'1'}
const users=[]
async function enter(){
 console.log('open');await p.goto(origin+'/account.html')
 await p.waitForSelector('.portrait-chip')
 await p.waitForFunction(()=>window.roomStudio && document.body.dataset.world==='room')
 await p.evaluate(()=>{const {walker,scene}=roomStudio
  const t=scene.getObjectByName('Christmas').position
  walker.x=t.x*1000+1710;walker.z=t.z*1000;walker.face(-Math.PI/2)
 })
 console.log('near');await p.waitForSelector('#enter-tree')
 await p.keyboard.press('Space')
 await p.waitForSelector('#noel #album:enabled')
 console.log('album');return p.locator('#noel #count').textContent()
}
try{
 assert.equal((await p.request.get(api+'/me/local-album')).status(),401)
 for(let i=0;i<2;i++){
  const data={username:'winter_'+randomBytes(5).toString('hex'),password:randomBytes(22).toString('hex')}
  const res=await p.request.post(api+'/auth/register',{headers,data})
  assert.equal(res.status(),201)
  const csrf=(await res.json()).csrf
  users.push({data,csrf,cookies:await p.context().cookies()})
  assert.equal(await enter(),'50')
  if(!i){
   const buffer=await p.screenshot({type:'jpeg',clip:{x:10,y:10,width:50,height:50}})
   await p.locator('#noel #files').setInputFiles({name:'qa.jpg',mimeType:'image/jpeg',buffer})
   await p.waitForFunction(()=>document.querySelector('#noel').shadowRoot.querySelector('#count').textContent==='1')
   await p.waitForTimeout(900)
  }
  await p.goto('about:blank')
  await p.context().clearCookies()
 }
 await p.context().addCookies(users[0].cookies)
 assert.equal(await enter(),'1')
 assert.deepEqual(issues,[])
 console.log('相册隔离通过，甲导入 1 张，乙只见 50 张示例，甲重新打开仍为 1 张')
}finally{
 await p.goto('about:blank')
 for(const u of users){
  await p.context().clearCookies();await p.context().addCookies(u.cookies)
  const res=await p.request.delete(api+'/me',{headers:{...headers,'X-CSRF-Token':u.csrf},data:{password:u.data.password}})
  console.log('cleanup',res.status())
 }
 await browser.close()
}
