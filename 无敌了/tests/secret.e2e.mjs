import {chromium} from 'playwright'
import fs from 'node:fs'
const b=await chromium.launch({channel:process.env.PW_CHANNEL||'chromium',args:['--enable-unsafe-swiftshader']})
const viewport={width:1200,height:740},dir='.preview/secret/'
fs.mkdirSync(dir,{recursive:true})
const p=await b.newPage({viewport,recordVideo:{dir,size:viewport}})
p.on('pageerror',e=>{process.exitCode=1;console.error(e.stack)});p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,440))})
const time=Date.now();const sleep=t=>p.waitForTimeout(t),shot=async n=>{console.log(n,Date.now()-time,await p.evaluate(()=>[document.body.dataset.world,document.body.dataset.transit]));await p.screenshot({path:dir+n+'.jpg',quality:91})}
p.setDefaultTimeout(10000)
const state=s=>p.waitForFunction(s=>document.body.dataset.world===s,s)
try{
await p.goto((process.env.PREVIEW_ORIGIN||'http://127.0.0.1:8000')+'/?guest')
await p.waitForSelector('.actor-stage[data-mode=ready]')
await sleep(900);await shot('start')
if(!process.env.TREE){
await p.mouse.click(600,350);await state('portal')
await sleep(990);await shot('hole');await sleep(720);await shot('tunnel');await sleep(750);await shot('land')
await state('focus');await sleep(580);await shot('inside')
for(const n of ['打招呼','跳跃','挥手跳舞','兴奋','跑步','走路','坐下','起身','静止']){
 if(['跑步','走路','坐下','起身','静止'].includes(n))await p.click('[data-clip=更多]')
 await p.click('[data-clip='+n+']');await sleep(n==='坐下'?1480:960);await shot(n)
}
await p.click('#backHome');await state('room');await sleep(530);await shot('back')
}
// Place the test character just inside the front door, then walk outside with W and D.
await p.evaluate(()=>{let w=roomStudio.walker;w.x=13500;w.z=11300;w.face(0)})
await sleep(340);await shot('door')
for(let [key,goal] of [['w',15200],['d',12700]]){
 await p.keyboard.down(key)
 await p.waitForFunction(([key,goal])=>key==='w'?roomStudio.walker.z>=goal:roomStudio.walker.x<=goal,[key,goal],{timeout:5000})
 await p.keyboard.up(key)
 console.log(await p.evaluate(()=>[roomStudio.walker.x,roomStudio.walker.z]))
}
await p.evaluate(()=>roomStudio.walker.face(-Math.PI/2))
await sleep(600);await shot('tree')
for(let j=0;j<2;j++){
 if(j)await p.click('#enter-tree');else await p.keyboard.press('Space');await state('memory');await sleep(7100)
 await shot('magic'+j);await p.click('[data-mode=memory]');await sleep(1100);await p.keyboard.press('ArrowRight');await sleep(970);await shot('photo'+j)
 if(j)await p.click('#leaveNoel');else await p.keyboard.press('Escape')
 await state('room');await sleep(460);await shot('return'+j)
}
await p.keyboard.down('s');await sleep(1350);await p.keyboard.up('s');await p.keyboard.press('Space');await sleep(420);await shot('restored');if(!await p.evaluate(()=>roomStudio.walker.jumping))throw Error('未恢复跳跃')
}catch(e){process.exitCode=1;console.error(e.message);await shot('error')}finally{await p.context().close();fs.renameSync(await p.video().path(),dir+'full.webm');await b.close()}
