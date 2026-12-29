// Run against the local guest room. Mock the media clock only. No alternate movie.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const b=await chromium.launch({channel:process.env.PW_CHANNEL||'chromium',args:['--enable-unsafe-swiftshader']})
const p=await b.newPage({viewport:{width:1280,height:720},hasTouch:true})
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
p.setDefaultTimeout(17000)
try{
 await p.route('**/api/tv',route=>route.fulfill({json:{available:true}}))
 await p.addInitScript(()=>{
  const proto=HTMLVideoElement.prototype
  Object.defineProperties(proto,{
   src:{set(v){window.tvClock=this;this.clock=0;this.url=v;queueMicrotask(()=>this.dispatchEvent(new Event('loadedmetadata')))}},
   duration:{get(){return 160}},
   currentTime:{get(){return this.clock||0},set(n){this.clock=n}},
   paused:{get(){return !this.running}}
  })
  proto.play=async function(){this.running=true;this.dispatchEvent(new Event('play'))}
  proto.pause=function(){this.running=false;this.dispatchEvent(new Event('pause'))}
 })
 await p.goto((process.env.URL||'http://127.0.0.1:8000')+'/?guest')
 await p.waitForSelector('.actor-stage[data-mode=ready]')
 await p.evaluate(()=>{
  const h=roomStudio
  const d=structuredClone(h.store.data)
  const tv=d.furniture.find(f=>f.type==='portfolio-tv')
  tv.position[0]+=230;tv.rotation=7
  d.furniture.find(f=>f.type==='sofa').position[0]-=100
  h.restorePlan(d)
  h.walker.x=3150;h.walker.z=10960;h.walker.face(0)
 })
 const key=k=>p.keyboard.press(k)
 const phase=v=>p.waitForSelector('body[data-tv='+v+']')
 const clock=()=>p.evaluate(()=>[tvClock.url,tvClock.currentTime,tvClock.paused,tvClock.muted,+tvClock.volume.toFixed(2)])
 await key('e');await phase('ready')
 for(const [user,time] of [['A',0],['A',5],['B',0]]){
  await p.evaluate(u=>document.body.dataset.viewer=u,user)
  await p.locator('.tv-hints button').first().tap()
  await key('Space');await key('e');await phase('watch')
  assert.deepEqual((await clock()).slice(0,3),['/videos/tv.mp4',time,false])
  await key('Space');assert.equal((await clock())[2],true)
  await key('ArrowRight');await key('ArrowLeft');await key('ArrowRight')
  await key('ArrowUp');await key('m')
  assert.deepEqual(await clock(),['/videos/tv.mp4',time+5,true,true,.85])
  await key('m');await key('ArrowDown');await key('Space')
  await key('f');await p.waitForTimeout(1050)
  assert.deepEqual(await clock(),['/videos/tv.mp4',time+5,false,false,.8])
  await key('Escape');await p.waitForTimeout(1000);await phase('watch')
  await p.locator('[title="退出观影"]').tap();await phase('ready')
  assert.equal((await clock())[2],true)
  console.log('return to sofa',user,time)
  await p.setViewportSize({width:390,height:844})
 }
 await p.locator('.tv-hints button').last().tap()
 await p.waitForFunction(()=>!roomStudio.interaction)
 assert.deepEqual(errors,[])
}finally{await b.close()}
