// 仅在本机演示环境检查角色实例、漫游、经历手势和返回小屋的连续流程。
import {chromium} from 'playwright'
import A from 'node:assert/strict'
import fs from 'node:fs'
const folder='.preview/world-qa'
fs.mkdirSync(folder,{recursive:true})
const b=await chromium.launch({channel:process.env.PW_CHANNEL||'chromium',args:['--enable-unsafe-swiftshader']})
try{
 const viewport={width:1280,height:720}
 const ctx=await b.newContext({viewport,recordVideo:{dir:folder,size:viewport}})
 const p=await ctx.newPage();p.setDefaultTimeout(7200)
 const errors=[]
 p.on('pageerror',e=>{errors.push(e.message);console.log('ERROR',e.message)})
 p.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.log('err',m.text().slice(0,350))}})
 const start=Date.now()
 const mark=k=>{console.log(k,(Date.now()-start)/1000)}
 const sleep=t=>p.waitForTimeout(t),shot=i=>p.screenshot({path:folder+'/'+i+'.jpg',quality:94})
 const state=()=>p.evaluate(()=>{const h=roomStudio,w=h.walker;return {mode:h.mode,w:document.body.dataset.world,lock:!!document.pointerLockElement,x:w.x,z:w.z,yaw:w.yaw,pitch:w.pitch,fov:h.camera.fov,id:h.avatar.root.uuid}})
 const mode=async name=>{await p.locator(".studio-toggle").click();await p.locator('[data-action=mode-'+name+']').click();await p.waitForFunction(fov=>roomStudio.camera.fov===fov,name==='first'?65:50);const a=await state();A.equal(a.mode,name);A(!a.lock);return a}
 async function walk(key){
  const before=await state()
  await p.mouse.click(170,367);await p.waitForFunction(()=>!!document.pointerLockElement)
  await sleep(260)
  await p.keyboard.down(key)
  // 先转身再迈步，等待实际移动，避免把转向时间当成走路时间。
  await p.waitForFunction(({x,z})=>Math.hypot(roomStudio.walker.x-x,roomStudio.walker.z-z)>250,before,{timeout:2500})
  await p.keyboard.press('Escape')
  await p.waitForFunction(()=>!document.pointerLockElement)
  await sleep(65)
  const a=await state()
  A(a.x!==before.x||a.z!==before.z)
  await p.mouse.move(710,181,{steps:4})
  await sleep(160)
  await p.keyboard.up(key)
  const c=await state()
  A.deepEqual(c,a);A.equal(a.mode,before.mode);A.equal(a.w,'room')
  return a
 }
 const pose=async name=>{await p.waitForSelector('canvas[data-pose='+name+'][data-settled=true]');await sleep(330)}
 try{
 await p.goto((process.env.PREVIEW_ORIGIN??'http://127.0.0.1:8000')+'/?guest')
 await p.waitForSelector('.actor-stage[data-mode=ready]',{timeout:30000})
 A.equal(await p.locator('.contact-line').count(),0)
 A.equal(await p.locator('.summary h3').textContent(),'示例同学')
 A.equal(await p.locator('.edit-trigger').count(),0)
 await sleep(550);mark('ready');const original=await state();await shot('room')
 await sleep(510)
 const a=await walk('w');mark('released')
 await sleep(420)
 const first=await mode('first');A.equal(first.fov,65);A.equal(first.x,a.x);A.equal(first.yaw,a.yaw)
 await shot('first');mark('first')
 await sleep(340)
 const f=await walk('s');await sleep(540)
 const third=await mode('follow');A.equal(third.x,f.x);A.equal(third.pitch,f.pitch);A.equal(third.fov,50)
 mark('third')
 await sleep(1080)
 mark('go');await p.locator('#toResume').click()
 await p.mouse.move(646,282,{steps:4})
 await p.waitForSelector('body[data-world=resume]',{state:'attached',timeout:15000})
 mark('arrived')
 await pose('front');await shot('front')
 await p.mouse.move(888,327,{steps:14});await sleep(660)
 await p.mouse.move(647,295,{steps:15});await sleep(765)
 mark('cover');await p.mouse.wheel(0,210);await pose('present')
 mark('bio');await shot('present')
 const area=await p.locator('.bio-copy').boundingBox()
 await p.mouse.move(area.x+area.width*.5,area.y+area.height*.73)
 await sleep(470)
 const record=()=>p.locator('.bio-entry[aria-hidden=false] h3').textContent()
 const before=await record()
 mark('slide');await p.mouse.wheel(0,230);await sleep(1310)
 A.notEqual(await record(),before)
 await sleep(250)
 await p.mouse.wheel(0,205);await sleep(1480)
 await p.locator('[aria-label=上一条经历]').click();await sleep(1390)
 await p.locator('[aria-label=下一条经历]').click();await sleep(1150)
 await p.mouse.move(66,367,{steps:8});await sleep(385)
 mark('folder');await p.mouse.wheel(0,220);await pose('seated')
 await p.locator('.folder').click();await sleep(860);await shot('folder')
 await p.locator('.category-card').first().click()
 await pose('gallery');await shot('gallery')
 await p.locator('.carousel .next').click();await sleep(850)
 mark('contact')
 await p.locator('#chapters a[href="#contact"]').click()
 await pose('float');await p.waitForSelector('body[data-tail]',{state:'attached'})
 await p.mouse.move(532,297);await sleep(1000)
 await p.mouse.wheel(0,290);await p.waitForSelector('body[data-world=fall]',{state:'attached'});mark('fall')
 for(const name of ['approach','settle','stand','handoff']){
 await p.waitForSelector('body[data-shot='+name+']',{state:'attached',timeout:15500})
 await sleep(155);await shot(name)
 }
 await p.waitForSelector('body[data-world=room]',{state:'attached',timeout:15000})
 mark('landed')
 const h=await state();A.equal(h.id,original.id);A.equal(h.mode,'follow')
 await sleep(640)
 await walk('w');mark('walked')
 await sleep(600)
 await p.mouse.click(643,323)
 await p.waitForSelector('body[data-world=focus]',{state:'attached'})
 await sleep(2050);await shot('meet')
 await p.click('[data-clip=更多]');await p.click('[data-clip=个人履历]');await p.waitForSelector('body[data-world=resume]',{state:'attached',timeout:16000})
 await pose('front');await sleep(800)
 mark('reentry');await shot('again')
 A.equal((await state()).id,original.id)
 A.equal(await p.evaluate(()=>scrollY),0)
 A.equal(errors.length,0)
 console.log('ALL OK')
 }catch(e){console.log(e.message.slice(0,550));console.log(await state().catch(()=>''));await shot('error');process.exitCode=1}
 finally{
 mark('end')
 await ctx.close()
 const path=await p.video().path();fs.renameSync(path,folder+'/flow.webm')
 }
} finally {await b.close()}
