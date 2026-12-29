import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'vite'

test('楼板开合、重力下降、回跳和两端姿势连续',async t=>{
 const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},optimizeDeps:{noDiscovery:true}})
 t.after(()=>server.close())
 const {drop,duration,storey}=await server.ssrLoadModule('/src/room/portal.ts')
 for(const depth of [storey,storey+.035]){
  for(const back of [false,true]){
   const sample=t=>drop(t,back,0,depth)
   const first=sample(0),end=sample(duration)
   assert.equal(first.radius+end.radius,0)
   assert.ok(Math.abs(first.height+(back?depth:0))<1e-6)
   assert.ok(Math.abs(end.height+(back?0:depth))<1e-6)
   let prev=first,peak=-Infinity
   for(let i=1;i<=720;i++){
    const f=sample(i*duration/720)
    if(f.y<-.01 && f.y>-1.9)assert.ok(f.radius>.85)
    assert.ok(Math.abs(f.height-prev.height)<.045)
    assert.ok(f.p.legs.flat().every(Number.isFinite))
    if(!back)assert.ok(f.y<=prev.y)
    peak=Math.max(peak,f.y)
    prev=f
   }
   if(back)assert.ok(peak>.25 && peak<.9)
  }
 }
})
