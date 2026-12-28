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

test('必须先坐下才能吃饭，落座餐桌旁后可开饭',async t=>{
 const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},optimizeDeps:{noDiscovery:true}})
 t.after(()=>vite.close())
 const {initial}=await vite.ssrLoadModule('/src/room/state/model.ts')
 const {findInteraction,diningTableFor}=await vite.ssrLoadModule('/src/room/scene/interactions.ts')
 const {FurnitureRuntime}=await vite.ssrLoadModule('/src/room/scene/furnitureRuntime.ts')
 const data=structuredClone(initial)
 const table=data.furniture.find(f=>f.id==='F23')
 const chair=data.furniture.find(f=>f.id==='F24')
 assert.equal(diningTableFor(data,chair)?.id,'F23')
 // 站在餐桌旁时先引导落座，而不是直接开饭
 const near=findInteraction(data,table.position[0],table.position[1]-500)
 assert.equal(near.action,'sit')
 assert.equal(near.furniture.roomId,'dining')
 assert.equal(near.label,'坐下吃饭')
 let seated=false,notice=''
 const runtime=new FurnitureRuntime({objects:new Map()},()=>data,text=>notice=text,()=>seated)
 assert.equal(runtime.label({action:'eat',furniture:table,label:'吃饭'}),'先坐下才能吃饭')
 runtime.perform({action:'eat',furniture:table,label:'吃饭'})
 assert.equal(runtime.isBusy(),false)
 assert.equal(notice,'先坐下才能吃饭')
 seated=true
 assert.equal(runtime.label({action:'eat',furniture:table,label:'吃饭'}),'吃饭')
 runtime.perform({action:'eat',furniture:table,label:'吃饭'})
 assert.equal(runtime.isBusy(),true)
 assert.equal(runtime.busyLabel(),'正在吃饭…')
 runtime.cancelTimed()
 assert.equal(runtime.isBusy(),false)
})

test('饭菜跟随落座位置摆放，换座位后重新出现在新座位面前',async t=>{
 const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},optimizeDeps:{noDiscovery:true}})
 t.after(()=>vite.close())
 const {initial}=await vite.ssrLoadModule('/src/room/state/model.ts')
 const {FurnitureRuntime}=await vite.ssrLoadModule('/src/room/scene/furnitureRuntime.ts')
 const {Group,Vector3}=await import('three')
 const data=structuredClone(initial)
 const table=data.furniture.find(f=>f.id==='F23')
 let seat=data.furniture.find(f=>f.id==='F24')
 const runtime=new FurnitureRuntime({objects:new Map()},()=>data,()=>{},()=>true,()=>seat)
 const obj=new Group();obj.position.set(9.125,0,10.5)
 runtime.room.objects.set(table.id,obj)
 runtime.perform({action:'eat',furniture:table,label:'吃饭'})
 runtime.update(.016)
 const meal=obj.userData.meal
 assert.ok(meal.userData.dinerBowl instanceof Vector3)
 assert.equal(meal.userData.dinerSeatId,'F24')
 // 只摆一套餐位，且随角色朝向旋转
 const places=meal.children.filter(g=>g.type==='Group')
 assert.equal(places.length,1)
 assert.equal(places[0].getObjectByName('chopsticks').visible,false) // 筷子握在手里
 // 每张餐椅开饭时，饭菜都在该座位一侧、贴近角色，不会散落到对面
 for(const id of ['F24','F25','F26','F27']){
  seat=data.furniture.find(f=>f.id===id)
  runtime.update(.016)
  const m=obj.userData.meal
  assert.equal(m.userData.dinerSeatId,id)
  const bowl=m.userData.dinerBowl.clone()
  const sx=seat.position[0]/1000,sz=seat.position[1]/1000
  const cx=table.position[0]/1000,cz=table.position[1]/1000
  // 饭碗到座位的距离约半米，且明显比到桌心近
  const gap=Math.hypot(obj.position.x+bowl.x-sx,obj.position.z+bowl.z-sz)
  assert.ok(gap>.35&&gap<.75,`${id} 饭碗离座位 ${gap.toFixed(2)}m`)
  assert.ok(Math.hypot(bowl.x,bowl.z)<Math.hypot(sx-cx,sz-cz))
  // 所有菜品都围绕该餐位，不摆到桌子另一侧
  m.updateMatrixWorld(true)
  const p=new Vector3()
  for(const child of m.children[0].children){
   child.getWorldPosition(p)
   assert.ok(Math.hypot(p.x-(obj.position.x+bowl.x),p.z-(obj.position.z+bowl.z))<.55,`${id} 菜品离餐位过远`)
  }
 }
 // 夹菜动画读取的碗位与当前座位一致
 const world=runtime.mealBowlWorld(new Vector3())
 assert.ok(world && Math.abs(world.x-9.745)<.01 && Math.abs(world.z-10.775)<.01)
})

test('横移时先转向再迈步，站定后保持当前朝向',async t=>{
 const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},optimizeDeps:{noDiscovery:true}})
 t.after(()=>vite.close())
 const {Walker}=await vite.ssrLoadModule('/src/room/scene/walker.ts')
 const {initial}=await vite.ssrLoadModule('/src/room/state/model.ts')
 const walker=new Walker({walls:[],doors:[],windows:[],furniture:[]})
 walker.x=13500;walker.z=10812;walker.face(0)
 walker.key('KeyA',true)
 // 前几帧只转向不位移
 walker.update(.05)
 assert.equal(walker.x,13500)
 assert.equal(walker.z,10812)
 assert.ok(walker.facingYaw>.2 && walker.facingYaw<Math.PI/2)
 walker.update(.05)
 assert.equal(walker.x,13500)
 // 转到位后沿新朝向移动（向左）
 for(let i=0;i<6;i++)walker.update(.05)
 assert.ok(walker.facingYaw>Math.PI/2-.35)
 assert.ok(walker.x>13500 && Math.abs(walker.z-10812)<30)
 // 松键后保持停下时的朝向，不再转回镜头方向
 walker.key('KeyA',false)
 const heldYaw=walker.facingYaw
 for(let i=0;i<40;i++)walker.update(.05)
 assert.ok(Math.abs(walker.facingYaw-heldYaw)<1e-6)
 assert.ok(Math.abs(walker.facingYaw-walker.yaw)>.05)
 // 重新起步时从保留的朝向继续转身，不会瞬间跳回镜头方向
 walker.key('KeyD',true)
 assert.equal(walker.update(.05),false)
 assert.ok(Math.abs(walker.facingYaw-heldYaw)<.4)
 // 朝镜头方向前进无需转身延迟
 walker.key('KeyD',false)
 walker.face(0)
 const z=walker.z
 walker.key('KeyW',true)
 assert.equal(walker.update(.05),true)
 assert.ok(walker.z>z)
})

test('镜头俯仰与站位留白避免穿模',async t=>{
 const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},optimizeDeps:{noDiscovery:true}})
 t.after(()=>vite.close())
 const {Walker}=await vite.ssrLoadModule('/src/room/scene/walker.ts')
 const {initial}=await vite.ssrLoadModule('/src/room/state/model.ts')
 const data=structuredClone(initial)
 data.walls=data.walls.filter(w=>w.id==='north');data.doors=[];data.windows=[];data.furniture=[]
 const walker=new Walker(data)
 // 鼠标拖到极限也把机位留在天花板与地板之间
 walker.look(0,10000)
 assert.ok(Math.abs(walker.pitch+.78)<1e-6)
 walker.look(0,-10000)
 assert.ok(Math.abs(walker.pitch-.55)<1e-6)
 // 贴墙站位留足肩宽，手臂不会插进墙面
 assert.equal(walker.blocked(5000,280),true)
 assert.equal(walker.blocked(5000,600),false)
})

test('厨房水槽按 E 洗手：放水并进入洗手动作，洗完自动关水',async t=>{
 const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},optimizeDeps:{noDiscovery:true}})
 t.after(()=>vite.close())
 const {initial}=await vite.ssrLoadModule('/src/room/state/model.ts')
 const {findInteraction}=await vite.ssrLoadModule('/src/room/scene/interactions.ts')
 const {FurnitureRuntime}=await vite.ssrLoadModule('/src/room/scene/furnitureRuntime.ts')
 const {metres,radians}=await vite.ssrLoadModule('/src/room/state/units.ts')
 const data=structuredClone(initial)
 const counter=data.furniture.find(f=>f.id==='F15')
 assert.equal(counter.type,'counter')
 const near=findInteraction(data,counter.position[0],counter.position[1]+counter.size.d/2+300)
 assert.equal(near?.action,'faucet')
 let notice=''
 const obj=new Group()
 obj.position.set(metres(counter.position[0]),metres(counter.elevation),metres(counter.position[1]))
 obj.rotation.y=-radians(counter.rotation)
 const runtime=new FurnitureRuntime({objects:new Map([['F15',obj]])},()=>data,text=>notice=text)
 const cand={action:'faucet',furniture:counter,label:'洗手'}
 assert.equal(runtime.label(cand),'洗手')
 runtime.perform(cand)
 assert.equal(runtime.busyPose(),'wash')
 assert.equal(runtime.busyLabel(),'正在洗手…')
 assert.equal(runtime.state('F15').faucetOn,true)
 assert.equal(runtime.busyFurniture()?.id,'F15')
 // cinema 用这个水池几何给角色定位与转身、把双腕放进盆里。
 const basin=runtime.sinkBasin(runtime.busyFurniture())
 assert.ok(basin)
 assert.ok(Math.abs(basin.center.x-metres(counter.position[0]-counter.size.w*.14))<.001)
 assert.ok(Math.abs(basin.center.z-metres(counter.position[1]-counter.size.d*.16))<.001)
 assert.ok(Math.abs(basin.out.z-1)<.001)
 runtime.update(.016,performance.now()+4500)
 assert.equal(runtime.isBusy(),false)
 assert.equal(runtime.state('F15').faucetOn,false)
 assert.equal(notice,'洗好了')
 // 洗手途中关水龙头会一并中止动作
 runtime.perform(cand)
 assert.equal(runtime.label(cand),'关闭水龙头')
 runtime.perform(cand)
 assert.equal(runtime.isBusy(),false)
 assert.equal(runtime.state('F15').faucetOn,false)
})

test('洗手把人留在洗手台碰撞半径内时仍能走出来',async t=>{
 const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},optimizeDeps:{noDiscovery:true}})
 t.after(()=>vite.close())
 const {Walker}=await vite.ssrLoadModule('/src/room/scene/walker.ts')
 const {initial}=await vite.ssrLoadModule('/src/room/state/model.ts')
 const walker=new Walker(structuredClone(initial))
 // 水池正前方 440mm 的站位离洗手台只有 143mm，小于 290mm 肩宽半径
 walker.x=6599;walker.z=2744;walker.face(0)
 assert.equal(walker.blocked(walker.x,walker.z),true)
 walker.key('KeyA',true)
 for(let i=0;i<40;i++)walker.update(.05)
 assert.ok(walker.x>7000,'应能沿远离洗手台的方向脱困')
 assert.equal(walker.blocked(walker.x,walker.z),false)
})

test('玄关柜可开门、逐件拿取并放回原处',async t=>{
 const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},optimizeDeps:{noDiscovery:true}})
 t.after(()=>vite.close())
 const {initial}=await vite.ssrLoadModule('/src/room/state/model.ts')
 const {findInteraction}=await vite.ssrLoadModule('/src/room/scene/interactions.ts')
 const {FurnitureRuntime}=await vite.ssrLoadModule('/src/room/scene/furnitureRuntime.ts')
 const data=structuredClone(initial)
 const obj=new Group()
 const names=['钥匙','棒球帽','围巾','运动鞋','雨伞','手提包']
 obj.userData.items=names.map((name,i)=>{
  const g=new Group();g.name='item:'+i;obj.add(g)
  return {id:g.name,name,category:'misc',color:'#c9a227',shape:'key',object:g}
 })
 obj.userData.doors=[0,1,2].map(()=>{const d=new Group();d.userData.openSign=-1;obj.add(d);return d})
 const cand=findInteraction(data,13900,9438)
 assert.equal(cand.action,'cabinet')
 assert.equal(cand.furniture.id,'F28')
 let notice=''
 const runtime=new FurnitureRuntime({objects:new Map([['F28',obj]])},()=>data,text=>notice=text)
 assert.equal(runtime.label(cand),'打开玄关柜')
 runtime.perform(cand)
 assert.equal(runtime.state('F28').doorOpen,true)
 assert.equal(notice,'玄关柜已打开，按 E 拿取物品')
 for(let i=0;i<40;i++)runtime.update(.05)
 assert.ok(obj.userData.doors.every(d=>Math.abs(d.rotation.y+1.12)<.001))
 // 一次只能拿一件：放回原处后库存与可见性恢复
 assert.equal(runtime.label(cand),'拿取钥匙')
 assert.equal(names.length,6)
 runtime.perform(cand)
 assert.equal(runtime.held()?.name,'钥匙')
 assert.equal(obj.userData.items[0].object.visible,false)
 assert.equal(runtime.label(cand),'放回钥匙')
 runtime.perform(cand)
 assert.equal(runtime.held(),null)
 assert.equal(obj.userData.items[0].object.visible,true)
 assert.equal(notice,'把钥匙放回了玄关柜')
 // 把物品放到别处后可以继续拿下一件
 runtime.perform(cand)
 runtime.perform({action:'wardrobe',furniture:data.furniture.find(f=>f.type==='wardrobe'),label:'打开衣柜'})
 assert.equal(runtime.held(),null)
 runtime.perform(cand)
 assert.equal(runtime.held()?.name,'棒球帽')
 assert.equal(runtime.label(cand),'放回棒球帽')
})

test('户外草地长椅可坐下休息，室内判定不受影响',async t=>{
 const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},optimizeDeps:{noDiscovery:true}})
 t.after(()=>vite.close())
 const {initial}=await vite.ssrLoadModule('/src/room/state/model.ts')
 const {findInteraction,gardenBench,seatTopOf,sitPose}=await vite.ssrLoadModule('/src/room/scene/interactions.ts')
 const {landing}=await vite.ssrLoadModule('/src/room/motion.ts')
 const {Walker}=await vite.ssrLoadModule('/src/room/scene/walker.ts')
 const data=structuredClone(initial)
 const bench=gardenBench()
 assert.equal(seatTopOf(bench),430)
 assert.ok(Math.abs(sitPose(bench,430).yaw-.18)<.01)
 const near=findInteraction(data,4400,15700)
 assert.equal(near.action,'sit')
 assert.equal(near.furniture.id,'GARDEN-BENCH')
 assert.equal(near.label,'坐下休息')
 assert.equal(near.seatTop,430)
 assert.equal(findInteraction(data,4400,18000),null)
 // 室内仍按原有规则给出交互
 assert.equal(findInteraction(data,13900,9438).action,'cabinet')
 const walker=new Walker(data)
 walker.setBounds({minX:-5000,maxX:20000,minZ:-5000,maxZ:17500})
 walker.setObstacles([{x:4400,z:14600,r:720}])
 walker.x=4400;walker.z=15700
 const l=landing({store:{data},walker,room:{objects:new Map()}},bench)
 assert.equal(l.f?.id,'GARDEN-BENCH')
 assert.ok(Math.abs(l.seat.y-.43)<.001)
 assert.ok(Math.abs(l.yaw-.18)<.01)
})
