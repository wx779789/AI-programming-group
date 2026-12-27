import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import fs from 'node:fs'
const origin='http://127.0.0.1:8000'
const browser=await chromium.launch({channel:process.env.PW_CHANNEL||'chromium',args:['--enable-unsafe-swiftshader']})
const folder='.preview/ui'
fs.mkdirSync(folder,{recursive:true})
const page=await browser.newPage({viewport:{width:1440,height:900},recordVideo:{dir:folder,size:{width:1280,height:800}}})
const errors=[]
page.setDefaultTimeout(16000)
page.on('pageerror',e=>errors.push(e.message))
const data={username:'test_'+randomBytes(6).toString('hex'),password:randomBytes(22).toString('hex')}
const headers={'X-World-Request':'1',Origin:origin}
const request=page.request
const endpoint=origin+'/api/v1/me/resume'
const resume=async()=>await (await request.get(endpoint,{headers})).json()
const btn=name=>page.getByRole("button",{name,exact:true}).click()
const wait=n=>page.waitForTimeout(n)
const shot=async n=>{await wait(520);await page.screenshot({path:folder+'/'+n+'.jpg',quality:92});console.log(n)}
const click=async s=>page.locator(s).first().click()
const tool=async name=>page.locator('.studio-bar').getByRole('button',{name,exact:true}).click()
const field=(name,value)=>page.locator('.editor [data-field="'+name+'"] :is(input,textarea)').first().fill(value)
const video=page.video()
try{
 const r=await request.post(origin+'/api/v1/auth/register',{headers,data})
 assert.equal(r.status(),201)
 headers['X-CSRF-Token']=(await r.json()).csrf
 await request.patch(origin+'/api/v1/me',{headers,data:{version:1,nickname:'小鹿同学'}})
 await page.goto(origin+'/account.html')
 await page.locator('.account-toggle').waitFor()
 await wait(3200)
 await shot('room')
 await click('.studio-toggle')
 async function checkModes(name){
   const menu=page.locator('#app .topbar')
   await menu.locator('.modes button.active').waitFor()
   await shot(name)
   const sizes=await menu.evaluate(m=>{
     const rows=[...m.querySelectorAll('.modes button')]
     const box=m.getBoundingClientRect()
     return rows.map(b=>{
       const r=b.getBoundingClientRect()
       return r.left>=box.left&&r.right<=box.right&&b.scrollWidth<=b.clientWidth&&r.height>0?r.top:-1
     })
   })
   assert.equal(sizes.length,3)
   assert(sizes[0]>=0&&sizes[1]>sizes[0]&&sizes[2]>sizes[1])
 }
 await checkModes('menu')
 await click('[data-action=mode-first]');await wait(1000)
 await click('.studio-toggle');await checkModes('menu-first')
 await click('[data-action=mode-follow]');await wait(1050)
 await click('.studio-toggle')
 await page.keyboard.press('Escape')
 await click('.account-toggle')
 await shot('mine')
 await btn('账户与安全')
 await shot('account')
 await btn('登录设备');await shot('devices');await btn('返回我的账户')
 await btn('编辑昵称');await shot('nickname');await btn('编辑昵称')
 await click('.account-back')
 await wait(850)
 await page.mouse.move(715,393)
 await wait(550)
 await shot('hover')
 await page.mouse.click(715,393)
 await page.waitForSelector('body[data-world=focus]',{timeout:3500})
 await wait(2000);await shot('face')
 await click('#backHome');await page.waitForSelector('body[data-world=room]')
 await click('.account-toggle')
 await page.locator('.my-list').getByText('编辑个人主页').click()
 await page.locator('.studio-bar').waitFor()
 await wait(600);await shot('editor')
 await click('#intro h1')
 await field('title','MY PERSONAL\nSPACE.')
 await shot('title')
 await tool('撤销');await tool('重做')
 await btn('上一级')
 await btn('名言金句')
 await shot('quotes')
 await btn('上一级');await btn('成长经历')
 await click('.entry .row-content')
 await shot('experience')
 await btn('收起面板')
 await tool('内容')
 await btn('作品集')
 await shot('gallery')
 await click('.entry .row-content')
 await shot('project')
 await btn('上一级')
 await btn('新增作品')
 await field('name','温馨小屋 · 互动设计')
 await page.getByText('封面与截图',{exact:true}).click()
 await page.locator('.editor input[accept^=image]').first().setInputFiles('public/portfolio/steel.webp')
 await page.locator('.thumb img').first().waitFor()
 await shot('upload')
 await tool('外观')
 await page.locator('.editor select').first().selectOption('serif')
 await shot('appearance')
 await tool('预览')
 await shot('preview')
 await btn('返回编辑')
 await tool('保存')
 await page.locator('.resume-edit').waitFor()
 assert.equal((await resume()).content.projects[0].name,'温馨小屋 · 互动设计')
 await click('#chapters a[href="#contact"]')
 await page.locator('#descend').waitFor()
 await click('#descend')
 await page.waitForSelector('body[data-world=room]',{timeout:26000})
 await shot('returned')
 for(const [width,height] of [[1920,1080],[1366,768],[390,844]]){
   await page.setViewportSize({width,height})
   await page.locator('#toResume').waitFor()
   await shot('room-'+width)
   await click('.studio-toggle');await checkModes('menu-'+width);await page.keyboard.press('Escape')
   if(width===390){
     await click('.account-toggle');await btn('账户与安全');await shot('account-390');await click('.account-back');await wait(900)
   }
   await click('.account-toggle');await page.locator('.my-list').getByText('编辑个人主页').click()
   if(width===1920){
     await tool('设置');await btn('备份已保存的主页')
     await page.locator('.operations button').filter({hasText:'预览备份'}).first().click()
     await page.getByText(/已预览版本/).waitFor()
     await tool('撤销')
   }
   await tool('内容');await btn('首页文案')
   await shot('editor-'+width)
   if(width===390)break
   await btn('关闭编辑器')
   await page.goto(origin+'/account.html')
   await page.locator('.account-toggle').waitFor()
 }
 assert.deepEqual(errors,[])
}catch(e){console.log(errors);await shot('failure');throw e}
finally{
 await request.delete(origin+'/api/v1/me',{headers,data:{password:data.password}})
 await page.close()
 await video.saveAs(folder+'/studio.webm')
 await video.delete()
 await browser.close()
}
