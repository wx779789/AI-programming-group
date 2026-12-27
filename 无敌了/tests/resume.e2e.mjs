import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import fs from 'node:fs'
const origin='http://127.0.0.1:8000'
const browser=await chromium.launch({channel:process.env.PW_CHANNEL||'chromium',args:['--enable-unsafe-swiftshader']})
const folder='.preview/resume'
fs.mkdirSync(folder,{recursive:true})
const page=await browser.newPage({viewport:{width:1360,height:820}})
const errors=[]
page.setDefaultTimeout(30000)
page.on('pageerror',e=>errors.push(e.message))
const data={username:'test_'+randomBytes(6).toString('hex'),password:randomBytes(22).toString('hex')}
const headers={'X-World-Request':'1',Origin:origin}
const request=page.request
const endpoint=origin+'/api/v1/me/resume'
const resume=async()=>await (await request.get(endpoint,{headers})).json()
const btn=name=>page.getByRole('button',{name,exact:true}).click()
const editor=page.locator('.editor')
const field=(name,text)=>editor.locator('label').filter({hasText:new RegExp('^'+name)}).locator('input,textarea').first().fill(text)
async function detail(name){
 await btn('收起面板')
 await btn('内容')
 await btn(name)
}
async function enter(){
 await page.goto(origin+'/account.html')
 await page.locator('#toResume').click()
 await page.waitForSelector('body[data-world=resume]')
 await page.locator('.edit-trigger').click()
 await btn('内容')
 await btn('个人资料')
 await editor.waitFor()
}
try{
 const registration=await request.post(origin+'/api/v1/auth/register',{headers,data})
 assert.equal(registration.status(),201)
 headers['X-CSRF-Token']=(await registration.json()).csrf
 const guest=await browser.newContext()
 assert.equal((await guest.request.get(endpoint,{headers})).status(),401)
 await guest.close()
 await enter()
 await field('姓名','小鹿同学')
 await detail('首页文案')
 await field('首页自我介绍','用代码记录生活。')
 await detail('名言金句')
 await btn('新增名言')
 await field('名言','今天也要保持好奇。')
 await btn('设为默认名言')
 await detail('成长经历')
 await btn('新增经历')
 await field('经历标题','第一次建模')
 await detail('专业技能')
 await btn('新增技能')
 await field('技能名称','Blender')
 await detail('作品集')
 await btn('新增作品')
 await field('作品名称','森林小屋')
 await page.getByText('封面与截图',{exact:true}).click()
 await editor.locator('input[type=file][accept^="image"]').first().setInputFiles('public/portfolio/steel.webp')
 await editor.locator('img').first().waitFor()
 await page.screenshot({path:folder+'/editor.jpg'})
 await detail('联系方式')
 await btn('新增联系方式')
 await field('名称','博客')
 await field('内容','我的私人博客')
 const save=async()=>{
   const response=page.waitForResponse(r=>r.url()===endpoint&&r.request().method()==='PUT')
   await btn('保存')
   const r=await response
   console.log('save',r.status())
   return r.status()
 }
 assert.equal(await save(),200)
 const {content,revision}=await resume()
 assert.equal(content.quotes[0].text,'今天也要保持好奇。')
 assert.equal(content.experiences[0].title,'第一次建模')
 assert.equal(content.skills[0].name,'Blender')
 assert.equal(content.projects[0].name,'森林小屋')
 assert.match(content.projects[0].image,/^data:image/)
 assert.equal(content.contacts[0].visible,false)
 assert.equal(content.contacts[0].value,'我的私人博客')
 const second=await browser.newContext()
 const res=await second.request.post(origin+'/api/v1/auth/login',{headers,data})
 const h={...headers,'X-CSRF-Token':(await res.json()).csrf}
 const copy=await second.request.get(endpoint,{headers:h})
 assert.deepEqual((await copy.json()).content,content)
 await enter()
 assert.equal(await editor.getByLabel('姓名').inputValue(),'小鹿同学')
 await btn('预览')
 await page.waitForTimeout(750)
 await page.screenshot({path:folder+'/home.jpg'})
 await btn('返回编辑')
 await field('姓名','待保存草稿')
 const changed=await second.request.put(endpoint,{headers:h,data:{revision,content:{...content,name:'另一设备'}}})
 assert.equal(changed.status(),200)
 assert.equal(await save(),409)
 await page.getByText(/其他页面已保存/).waitFor()
 assert.equal(await editor.getByLabel('姓名').inputValue(),'待保存草稿')
 assert.equal((await resume()).content.name,'另一设备')
 const other=await browser.newContext()
 const b={...data,username:'alt_'+randomBytes(6).toString('hex')}
 const created=await other.request.post(origin+'/api/v1/auth/register',{headers,data:b})
 assert.equal(created.status(),201)
 const otherHeaders={...headers,'X-CSRF-Token':(await created.json()).csrf}
 try{
   assert.equal((await other.request.get(endpoint,{headers})).status(),403)
   const own=await other.request.get(endpoint+'?profileId=account',{headers:otherHeaders})
   assert.deepEqual(await own.json(),{revision:0,content:null})
 }finally{
   await other.request.delete(origin+'/api/v1/me',{headers:otherHeaders,data:{password:b.password}})
   await other.close()
 }
 assert.deepEqual(errors,[])
 console.log('履历保存、图片、重载、第二设备及冲突保护通过')
}catch(e){await page.screenshot({path:folder+"/failure.jpg"});throw e}finally{
 if(headers['X-CSRF-Token'])console.log('cleanup',(await request.delete(origin+'/api/v1/me',{headers,data:{password:data.password}})).status())
 await browser.close()
}
