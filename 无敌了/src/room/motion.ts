import {Vector3 as V, MathUtils as M} from 'three'
import {hipHeight,thighLength,shinLength} from '../character/proportions'
import {gaitPose} from '../character/gait'
import {poses,mixPose,type Pose,type Arm} from '../character/poses'
import {seatTopOf,sitPose} from './scene/interactions'
import {roomAt} from './editor/placement'
import type {Furniture,RoomData} from './state/model'
import type {studio} from './main'

export const scale=.325, standing=hipHeight
export const ease=(t:number,a:number,b:number)=>M.smootherstep(t,a,b)
export const dir=(yaw:number)=>new V(Math.sin(yaw),0,Math.cos(yaw))
// 米制空间，Walker 和存档使用毫米。地毯可通行，但鞋底接触它的上表面。
export function surface(plan:RoomData,p:V) {
 let floor=0
 for(const f of plan.furniture){
  if(f.type!=='rug')continue
  const dx=p.x*1000-f.position[0],dz=p.z*1000-f.position[1],a=f.rotation*Math.PI/180
  const edge=Math.min(f.size.w/2-Math.abs(dx*Math.cos(a)+dz*Math.sin(a)),
    f.size.d/2-Math.abs(-dx*Math.sin(a)+dz*Math.cos(a)))
  floor=Math.max(floor,(f.elevation+f.size.h)*.001*ease(edge,-70,70))
 }
 return floor
}
export function landing(home:{store:{data:RoomData},walker:Pick<ReturnType<typeof studio>['walker'],'position'|'blocked'|'yaw'|'x'|'z'>},requested?:Furniture){
 const {store,walker}=home
 const seats=requested?[requested]:[...store.data.furniture].sort((a,b)=>Number(b.id==='F18')-Number(a.id==='F18')||b.size.w-a.size.w)
 for(const f of seats){
  const top=seatTopOf(f)
  if(top===null || top>760 || top<250 || f.size.w<400 || f.size.d<320)continue
  const {yaw,x,z}=sitPose(f,top)
  const axes=dir(yaw+Math.PI/2)
  const width=(f.size.w-380)/3000
  const offsets=f.type==='sofa'?[-1,0,1]:[0]
  if(requested)offsets.sort((a,b)=>Math.abs(a*width-axes.dot(walker.position().sub(new V(x/1000,0,z/1000))))-Math.abs(b*width-axes.dot(walker.position().sub(new V(x/1000,0,z/1000)))))
  for(const i of offsets){
   const seat=new V(x/1000,top/1000,z/1000).addScaledVector(axes,i*width).addScaledVector(dir(yaw),f.size.d*.0005-.126)
   const end=seat.clone().addScaledVector(dir(yaw),.408);end.y=0
   const free=(p:V)=>!!roomAt(store.data,[p.x*1000,p.z*1000])&&!walker.blocked(p.x*1000,p.z*1000)
   // 靠桌椅正前方常没有站立空间。手动入座时改从靠近来路的一侧坐下。
   if(requested&&f.type==='chair'&&!free(end)){
    const side=axes.dot(walker.position().sub(seat))<0?-1:1
    for(const sign of [side,-side]){
     const heading=yaw+sign*Math.PI/2
     const edge=new V(x/1000,top/1000,z/1000).addScaledVector(dir(heading),f.size.w*.0005-.126)
     const aisle=edge.clone().addScaledVector(dir(heading),.408)
     aisle.y=surface(store.data,aisle)
     if(free(aisle))return {seat:edge,end:aisle,yaw:heading,exit:heading,f,index:0}
    }
   }
   if(free(end)){
    const exit=[-1.55,1.55,0,-.75,.75].find(a=>[.14,.32,.56].every(d=>free(end.clone().addScaledVector(dir(yaw+a),d))))
    if(exit===undefined&&!requested)continue
    end.y=surface(store.data,end)
    return {seat,end,yaw,exit:yaw+(exit??0),f,index:f.type==='sofa'?i+1:0}
   }
   if(requested&&!free(end)&&i===offsets.at(-1)){
    const near=walker.position()
    near.y=surface(store.data,near)
    return {seat,end:near,yaw,exit:walker.yaw,f,index:f.type==='sofa'?i+1:0}
   }
  }
 }
 const end=walker.position()
 if(walker.blocked(walker.x,walker.z)){
  for(let i=0;i<2000;i++){
   const p=new V(3.6+Math.cos(i*2.4)*.14*Math.sqrt(i),0,10+Math.sin(i*2.4)*.14*Math.sqrt(i))
   if(roomAt(store.data,[p.x*1000,p.z*1000])&&!walker.blocked(p.x*1000,p.z*1000)){end.copy(p);break}
  }
 }
 end.y=surface(store.data,end)
 return {seat:end.clone(),end,exit:walker.yaw,yaw:walker.yaw,f:undefined,index:0}
}
export type Landing=ReturnType<typeof landing>
export function cushion(home:ReturnType<typeof studio>,l:Landing,pressure:number){
 const f=l.f
 if(!f)return
 const group=home.room.objects.get(f.id)
 const pad=group?.getObjectByName('seat'+l.index)
 if(pad){
  const h=f.size.h*.00019
  pad.scale.y=1-Math.min(.52,pressure/h)
  pad.position.y=f.size.h*.000555-pressure/2
 }
 group?.children.forEach(p=>{
  if(p.name==='pillow'){
   p.userData.rest??=p.position.y
   p.position.y=p.userData.rest-pressure*(pad&&Math.abs(p.position.x-pad.position.x)<.41?.52:.08)
  }
 })
}
// 大腿和小腿的真实骨骼长度、脚踝的后移取自当前履历 GLB。
function solveLeg(side:number,z:number,h:number,toe=0,native=false){
 const upper=native?thighLength:Math.hypot(1.09,.034),lower=native?shinLength:Math.hypot(1.06,.044)
 const length=M.clamp(Math.hypot(z,h),.04,upper+lower)
 const flex=Math.acos(M.clamp((length*length-upper*upper-lower*lower)/(2*upper*lower),-1,1))
 const angle=Math.atan2(z,h)+Math.atan2(lower*Math.sin(flex),upper+lower*Math.cos(flex))
 if(native)return [-M.radToDeg(angle),side*5,M.radToDeg(flex)-5.3,M.radToDeg(angle-flex)+5.3+toe]
 const hip=-M.radToDeg(angle+Math.atan2(.034,1.09))
 const knee=M.radToDeg(flex+Math.atan2(.034,1.09)-Math.atan2(.044,1.06))
 return [hip,side*5,knee,-hip-knee+toe]
}
export function stride(phase:number,amp:number,back=1):Pose{
 const p=structuredClone(poses.front)
 p.waist=[amp*5,amp*5*Math.sin(phase)*back,amp*2*Math.cos(phase)]
 for(let i=0;i<2;i++){
  const s=i?1:-1,swing=s*Math.sin(phase)*back,lift=Math.max(0,s*Math.cos(phase))
  const leg=solveLeg(s,.75*swing-.03,1.98-.29*lift*lift+.123*lift,7*lift)
  p.legs[i]=leg.map((v,j)=>M.lerp(poses.front.legs[i][j],v,amp))
  p.arms[i].wrist[2]-=amp*.44*swing
  p.arms[i].wrist[1]+=amp*.11*swing*swing
 }
 return p
}

export const impactBlink=(t:number)=>ease(t,3.67,3.81)*(1-ease(t,3.91,4.26))+.86*ease(t,4.51,4.60)*(1-ease(t,4.60,4.77))
export function performanceAt(t:number,l:Landing){
 const hit=t-3.8,rest=ease(t,4.3,5.34),stand=ease(t,5.64,6.9)
 const support=ease(t,5.18,5.95)*(1-ease(t,6,6.95))
 const impulse=(delay:number)=>{const u=Math.max(0,hit-delay);return Math.sin(14*u)*Math.exp(-5.3*u)}
 const load=Number(l.f?.type==='sofa'||l.f?.type==='armchair')*(.018*ease(hit,0,.1)+.052*impulse(0))*(1-ease(t,5.65,6.14))
 // 落座接触面随髋关节角度改变；起身前移时让大腿越过坐垫前沿。
 const depth=.086+.015*ease(t,4.66,5.35)-.03*impulse(0)+.013*ease(t,4.88,5.32)*(1-ease(t,5.35,5.7))
 const base=l.f?l.seat.y+depth-load:l.end.y+.47-.05*impulse(0)
 const lift=ease(t,5.94,6.85)
 const y=M.lerp(base,standing+l.end.y,lift)-.093*ease(t,5.43,5.98)*(1-ease(t,6.02,6.67))
 const forward=(l.f ? .408 : 0)*(.4*ease(t,4.94,5.86)+.6*stand)
 const pos=l.seat.clone().lerp(l.end,forward/.408)
 // 落点之前保留向下速度，避免到达坐垫之前就减速至静止。
 const fall=M.clamp((t-.53)/3.27,0,1)
 pos.y=y+15.4*(1-fall*fall*(2.68-1.68*fall))
 const seated=structuredClone(poses.front)
 seated.brace=1
 seated.waist=[-8+11*rest+26*support+13*impulse(.035),0,0]
 seated.head=[-8+25*impulse(.09)+17*ease(t,4.2,4.7)-9*rest,15*Math.sin(rest*Math.PI*2),2*(1-stand)]
 const recover=ease(t,3.76,4.52)
 seated.face={...poses.front.face,round:1-recover,smile:.05+.23*recover+.51*rest,jaw:.76*(1-recover)+.09*rest,
  wide:.73*(1-recover),brow:[.94-.38*rest,.97-.52*rest],gaze:[.24*Math.sin(rest*Math.PI*2),-.54*(1-rest)]}
 for(let i=0;i<2;i++){
  const s=i?1:-1
  const z=Math.max(0,(l.f ? .258+.145*ease(t,4.95,5.73) : 0)-forward)
  const planted=ease(t,4.82,5.85)
  // Approach extension tangentially. acos otherwise diverges near full reach.
  const span=thighLength+shinLength
  const reach=Math.sqrt(Math.max(.01,span*span-z*z))
  const target=y-l.end.y-.134
  const soft=target-reach+.016
  const h=M.lerp(.275,soft<=0?target:reach-.001-.015*Math.exp(-soft/.015),planted)
  const leg=solveLeg(s,z,h,5*(1-rest),true)
  leg[0]-=7*impulse(.07)
  seated.legs[i]=leg.map((v,j)=>M.lerp(v,poses.front.legs[i][j],ease(t,6.68,7)))
  seated.arms[i].wrist=[s*(.98-.55*rest+.63*(1-ease(t,3.55,4.6))),.26+.65*(1-rest)+.28*impulse(.13),.69+.18*rest]
  seated.arms[i].palm=[0,-1,.1]
  seated.arms[i].direction=[-s*.24,-.34,1]
 }
 const air=structuredClone(poses.float)
 const sway=Math.sin(3.4*(t-.5))
 air.root=[-11,-6+5*sway,-6+4*sway];air.waist=[-4,3*sway,2*sway];air.head=[22,-4*sway,3]
 air.face={...poses.up.face,gaze:[0,-.84],brow:[1.08,1.05],wide:.83,jaw:.92,round:1,smile:0,bite:0}
 air.legs=[[-30-5*sway,-10,56+6*sway,-10],[-44+4*sway,9,28-6*sway,9]]
 air.arms.forEach((a:Arm,i)=>{a.wrist=[(i?1:-1)*1.51,1.56+(i?-.15:.14)+.12*sway,.48]})
 const dive={...mixPose(poses.float,air,ease(t,.22,1.75))}
 dive.face=mixPose(poses.float,air,ease(t,.12,.68)).face
 dive.head=mixPose(poses.float,air,ease(t,.18,.92)).head
 const p=mixPose(dive,seated,ease(t,2.49,3.78))

 const blended=mixPose(p,poses.front,ease(t,6.12,7.08))
 const out:Pose={...blended,waist:[...blended.waist]}
 out.head=[...mixPose(p,poses.front,ease(t,6.6,7.16)).head]
 out.waist[0]+=5*impulse(.018)
 out.head[0]+=12*impulse(.056)
 out.legs=p.legs
 const relax=ease(t,6.92,7.45)
 const idle=gaitPose(poses.front,0,0,0,t).pose
 const pose=mixPose(out,idle,relax)
 pose.relax=relax
 return {pos,pose,load}
}
