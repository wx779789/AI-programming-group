// 游客镜头与已登录用户共用同一条入场路径。只录游客，避免录入密码和恢复码。
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import fs from 'node:fs'
const dir='.preview/lobby'
fs.mkdirSync(dir,{recursive:true})
const browser=await chromium.launch({channel:process.env.PW_CHANNEL||'chromium',args:['--enable-unsafe-swiftshader']})
try{
  const viewport={width:1280,height:720}
  const context=await browser.newContext({viewport,recordVideo:{dir,size:viewport}})
  const page=await context.newPage()
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  const shot=name=>page.screenshot({path:dir+'/'+name+'.jpg',quality:92})
  const pose=()=>page.evaluate(()=>[roomStudio.avatar.root.uuid,roomStudio.camera.uuid,roomStudio.camera.position.toArray()])
  await page.goto('http://127.0.0.1:8000/account.html')
  await page.waitForSelector('body[data-live]')
  const initial=await pose()
  await page.waitForTimeout(1050)
  assert.notDeepEqual((await pose())[2],initial[2])
  await shot('welcome')
  await page.getByRole('button',{name:'游客体验 ↗'}).click()
  await page.waitForSelector('body[data-gate=entering]')
  await page.waitForSelector('body[data-shot=stand]')
  await shot('rising')
  await page.waitForSelector('body[data-world=room]:not([data-gate])')
  await page.waitForTimeout(900)
  await shot('walking')
  assert.equal(await page.locator('.summary h3').textContent(),'示例同学')
  await page.locator('#toResume').click()
  await page.waitForSelector('body[data-world=resume]')
  await page.waitForTimeout(850)
  await shot('resume')
  assert.deepEqual((await pose()).slice(0,2),initial.slice(0,2))
  assert.deepEqual(errors,[])
  const video=page.video()
  await context.close()
  await video.saveAs(dir+'/entry.webm')
  await video.delete()
  console.log('动态机位、游客入场、起身、漫游交接与个人履历角色一致性通过')
}finally{await browser.close()}
