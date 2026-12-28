import {Vector3 as V, MathUtils as M} from 'three'
import {poses,mixPose,type Pose,type Arm} from '../character/poses'
import {seatTopOf,sitPose} from './scene/interactions'
import {roomAt} from './editor/placement'
import type {Furniture,RoomData} from './state/model'
import type {studio} from './main'

export const scale=.325, standing=2.39*scale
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
export function landing(home:ReturnType<typeof studio>,requested?:Furniture){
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
   const seat=new V(x/1000,top/1000,z/1000).addScaledVector(axes,i*width).addScaledVector(dir(yaw),f.size.d*.0005-.207)
   let approach=dir(yaw)
   let end=seat.clone().addScaledVector(approach,.51);end.y=0
   const free=(p:V)=>!!roomAt(store.data,[p.x*1000,p.z*1000])&&!walker.blocked(p.x*1000,p.z*1000)
   // Chairs tucked against a table have no clear spot straight ahead. Approach from
   // the side or back instead so an explicit sit always lands on the actual seat.
   if(!free(end)&&requested){
    for(const a of [Math.PI/2,-Math.PI/2,Math.PI,Math.PI*.75,-Math.PI*.75]){
     const d=dir(yaw+a),alt=seat.clone().addScaledVector(d,.51);alt.y=0
     if(free(alt)){approach=d;end=alt;break}
    }
   }
   if(free(end)){
    const exit=[-1.55,1.55,0,-.75,.75].find(a=>[.14,.32,.56].every(d=>free(end.clone().addScaledVector(dir(yaw+a),d))))
    if(exit===undefined&&!requested)continue
    end.y=surface(store.data,end)
    return {seat,end,yaw,exit:yaw+(exit??0),f,index:f.type==='sofa'?i+1:0,approach}
   }
   if(requested){
    end.y=surface(store.data,end)
    return {seat,end,yaw,exit:yaw,f,index:f.type==='sofa'?i+1:0,approach}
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
function solveLeg(side:number,z:number,h:number,toe=0){
 const upper=Math.hypot(1.09,.034),lower=Math.hypot(1.06,.044)
 const length=M.clamp(Math.hypot(z,h),.04,upper+lower)
 const flex=Math.acos(M.clamp((length*length-upper*upper-lower*lower)/(2*upper*lower),-1,1))
 const angle=Math.atan2(z,h)+Math.atan2(lower*Math.sin(flex),upper+lower*Math.cos(flex))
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

export function performanceAt(t:number,l:Landing){
 const hit=t-3.8,rest=ease(t,4.3,5.34),stand=ease(t,5.64,6.9)
 const support=ease(t,5.18,5.95)*(1-ease(t,6,6.95))
 const impulse=(delay:number)=>{const u=Math.max(0,hit-delay);return Math.sin(14*u)*Math.exp(-5.3*u)}
 const load=Number(l.f?.type==='sofa'||l.f?.type==='armchair')*(.018*ease(hit,0,.1)+.052*impulse(0))*(1-ease(t,5.65,6.14))
 // 落座接触面随髋关节角度改变；起身前移时让大腿越过坐垫前沿。
 const depth=.081+.05*ease(t,4.66,5.35)-.03*impulse(0)+.013*ease(t,4.88,5.32)*(1-ease(t,5.35,5.7))
 const base=l.f?l.seat.y+depth-load:l.end.y+.47-.05*impulse(0)
 const lift=ease(t,5.94,6.85)
 const y=M.lerp(base,standing+l.end.y,lift)
 const forward=(l.f ? .51 : 0)*(.4*ease(t,4.94,5.86)+.6*stand)
 const pos=l.seat.clone().addScaledVector(l.approach??dir(l.yaw),forward)
 // 落点之前保留向下速度，避免到达坐垫之前就减速至静止。
 const fall=M.clamp((t-.53)/3.27,0,1)
 pos.y=y+15.4*(1-fall*fall*(2.68-1.68*fall))
 const seated=structuredClone(poses.front)
 seated.waist=[-9+12*rest+29*support+20*impulse(.035),0,0]
 seated.head=[-8+25*impulse(.09)+17*ease(t,4.2,4.7)-9*rest,15*Math.sin(rest*Math.PI*2),2*(1-stand)]
 seated.face={...poses.front.face,round:1-rest,smile:rest,jaw:.85-.24*rest,brow:[.92-.44*rest,.97-.44*rest]}
 for(let i=0;i<2;i++){
  const s=i?1:-1
  const z=((l.f ? .51 : 0)-forward+.022*(1-rest))/scale-.03
  const planted=ease(t,4.67,5.34)
  const h=(y-l.end.y)/scale-.241-(1-planted)*(l.f ? .57 : 0)
  const leg=solveLeg(s,z,h,10*(1-rest))
  leg[0]-=12*impulse(.07)
  seated.legs[i]=leg.map((v,j)=>M.lerp(v,poses.front.legs[i][j],ease(t,6.68,7)))
  seated.arms[i].wrist=[s*(.98-.55*rest+.63*(1-ease(t,3.55,4.6))),.26+.65*(1-rest)+.28*impulse(.13),.69+.18*rest]
  seated.arms[i].palm=[0,-1,.1]
  seated.arms[i].direction=[-s*.24,-.34,1]
 }
 const air=structuredClone(poses.float)
 air.root=[-14,-8,-13];air.waist=[-5,0,0];air.head=[24,0,3]
 air.face={...poses.up.face,gaze:[0,-.84],brow:[1,1],bite:ease(t,1.2,2.6)}
 air.legs=[[-34,-15,66,10],[-46,12,42,5]]
 air.arms.forEach((a:Arm,i)=>{a.wrist=[(i?1:-1)*1.54,2.28,.48]})
 const dive=mixPose(poses.float,air,ease(t,.22,1.75))
 dive.face=mixPose(poses.float,air,ease(t,.12,.68)).face
 dive.head=mixPose(poses.float,air,ease(t,.18,.92)).head
 const p=mixPose(dive,seated,ease(t,2.49,3.78))
 p.arms=mixPose(dive,seated,ease(t,2.85,3.94)).arms
 const out=mixPose(p,poses.front,ease(t,6.12,7.08))
 out.head=mixPose(p,poses.front,ease(t,6.6,7.16)).head
 out.waist[0]+=9*impulse(.018)
 out.head[0]+=12*impulse(.056)
 out.legs=p.legs
 return {pos,pose:out,load}
}
