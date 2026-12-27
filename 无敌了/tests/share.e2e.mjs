import {chromium} from 'playwright'
import {randomBytes} from 'node:crypto'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
const origin='http://127.0.0.1:8000',api=origin+'/api/v1'
const browser=await chromium.launch({channel:process.env.PW_CHANNEL||'chromium',args:['--enable-unsafe-swiftshader']})
const page=await browser.newPage({viewport:{width:1360,height:840}})
const guest=await browser.newPage()
const data={username:'test_'+randomBytes(6).toString('hex'),password:randomBytes(22).toString('hex')}
const headers={Origin:origin,'X-World-Request':'1'}
const folder='.preview/share/'
mkdirSync(folder,{recursive:true})
const btn=name=>page.getByRole('button',{name,exact:true}).click()
const errors=[]
for(const p of [page,guest])p.on('pageerror',e=>errors.push(e.message))
try{
 const r=await page.request.post(api+'/auth/register',{data,headers})
 assert.equal(r.status(),201)
 headers['X-CSRF-Token']=(await r.json()).csrf
 await page.goto(origin+'/account.html')
 await btn('我的');await btn('账户与安全')
 await btn('隐私管理')
 await page.getByLabel('访问范围').selectOption('link')
 await page.getByLabel('参观小屋布局').check()
 await btn('访客视角预览')
 await page.locator('.visitor canvas').waitFor()
 await page.locator('.center-panel').evaluate(e=>e.scrollTop=0)
 await page.screenshot({path:folder+'privacy.jpg'})
 await btn('确认发布')
 const link=await page.locator('.center-panel a').getAttribute('href')
 await guest.goto(link)
 await guest.locator('.visitor canvas').waitFor()
 await guest.waitForTimeout(1200)
 await guest.screenshot({path:folder+'visit.jpg'})
 await btn('撤销分享并设为私密')
 await page.getByText('已撤销分享，主页完全私密').waitFor()
 await guest.reload()
 await guest.getByText('无法访问主页').waitFor()
 await page.locator('.center-panel nav').getByText('数据管理').click()
 await btn('导出个人数据')
 await btn('关闭 ×')
 await page.locator('.account-back').click();await btn('我的');await page.locator('.my-list').getByText('编辑个人主页').click()
 await page.locator('.studio-bar').waitFor()
 assert.deepEqual(errors,[])
 console.log('访客预览、分享、三维小屋、撤销、导出和编辑入口通过')
}finally{
 await page.request.delete(api+'/me',{headers,data:{password:data.password}})
 await browser.close()
}
