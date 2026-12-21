import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { createServer } from 'vite'
import { Group } from 'three'

test('房间落点、接触、站起和编辑后的后备位置',async t=>{
 const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},optimizeDeps:{noDiscovery:true}})
 t.after(()=>vite.close())
 const {Walker}=await vite.ssrLoadModule('/src/room/scene/walker.ts')
 const {initial}=await vite.ssrLoadModule('/src/room/state/model.ts')
 const {landing,performanceAt,dir,standing,cushion}=await vite.ssrLoadModule('/src/room/motion.ts')
 const data=structuredClone(initial), walker=new Walker(data)
 const group=new Group(),pad=new Group()
 pad.name='seat0';group.add(pad)
 const home={store:{data},walker,room:{objects:new Map([['F18',group]])}}
 const l=landing(home)
 assert.equal(l.f.id,'F18')
 assert.equal(l.index,0)
 assert.ok(Math.abs(l.seat.y-.5525)<.0001)
 assert.equal(l.end.y,.02)
 const safe=point=>!walker.blocked(point.x*1000,point.z*1000)
 assert.ok(safe(l.end))
 for(let i=1;i<=5;i++)assert.ok(safe(l.end.clone().addScaledVector(dir(l.exit),i*.1)))
 let prev,peak=0
 for(let step=0;step<=480;step++){
  const {pos,load,pose}=performanceAt(step/60,l)
  if(prev)assert.ok(pos.distanceTo(prev)<.13)
  prev=pos
  peak=Math.max(peak,load)
  assert.ok(pose.legs.flat().every(Number.isFinite))
  cushion(home,l,load)
  assert.ok(Math.abs(pad.position.y+.08075*pad.scale.y+load-l.seat.y)<1e-5)
 }
 assert.ok(peak>=.03 && peak<=.06)
 assert.equal(pad.scale.y,1)
 assert.ok(prev.distanceTo(l.end.clone().setY(l.end.y+standing))<1e-5)
 data.furniture=[l.f]
 l.f.rotation=90;l.f.position=[3400,9200];l.f.size.h=800
 const moved=landing(home)
 assert.ok(moved.f && moved.seat.y===.52 && moved.end.x<moved.seat.x && safe(moved.end))
 data.furniture=initial.furniture.filter(f=>f.id!=='F18')
 const other=landing(home)
 assert.ok(other.f && other.f.id!=='F18' && safe(other.end))
 data.furniture=[]
 const fallback=landing(home)
 assert.ok(!fallback.f && safe(fallback.end))
 assert.ok(performanceAt(8,fallback).pos.distanceTo(fallback.end.clone().setY(standing))<1e-5)
})
