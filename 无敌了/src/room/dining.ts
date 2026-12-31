import {audio} from '../audio/mixer'
import * as T from 'three'
import {mixPose,type Pose,type Vec} from '../character/poses'
import {ease,scale} from './motion'
const V=T.Vector3,up=new V(0,1,0),side=new V(1,0,0)
const contactOffset=new V(.068,.084,.049)
const xyz=(v:T.Vector3)=>v.toArray() as Vec

/** Palm +Z, fingers +Y, thumb +X, in the V11 hand bind frame. */
function grasp(p:Pose,center:T.Vector3,tilt:number,curl:number){
 const along=new V(0,0,1).applyAxisAngle(side,-tilt)
 const wrist=center.clone().addScaledVector(along,-contactOffset.y)
  .addScaledVector(side,-contactOffset.z).addScaledVector(along.clone().cross(side),-contactOffset.x)
 // Undo the presentation-pose wrist lift used by the common arm solver.
 wrist.y-=.075+.04*Math.min(1,Math.abs(wrist.x/scale))
 p.arms[0]={wrist:xyz(wrist.divideScalar(scale)),direction:xyz(along),palm:[1,0,0],
  elbowPole:[-.79,-1,-.32],point:0,curl}
}
export function carryPose(p:Pose,weight:number,source?:T.Vector3,time=2){
 const result=structuredClone(p)
 const center=new V(-.188,.294,.322)
 if(source&&time<1.24){
  center.lerp(source,1-ease(time,.68,1.24))
  center.y+=.035*Math.sin(Math.PI*ease(time,.68,1.24))
  result.waist[0]+=7*(1-ease(time,.62,1.24))
  result.head[0]+=8*(1-ease(time,.55,1.18))
 }
 grasp(result,center,0,.16+1.46*ease(time,.49,.7))
 return mixPose(p,result,weight)
}
export function tableware(scene:T.Scene,root:T.Object3D,can:T.Group){
 const hand=root.getObjectByName('mixamorigRightHand')!
 const grip=new V(),q=new T.Quaternion()
 const spoon=new T.Group(),silver=new T.MeshStandardMaterial({color:0xebe4d7,roughness:.29,metalness:.42})
 const handle=new T.Mesh(new T.CylinderGeometry(.006,.008,.172,14),silver)
 handle.position.y=.043
 const scoop=new T.Mesh(new T.SphereGeometry(.026,24,14),silver)
 scoop.scale.set(.85,1.28,.26);scoop.position.y=.138
 const rice=new T.Mesh(new T.SphereGeometry(.018,16,10),new T.MeshStandardMaterial({color:0xffefd3}))
 rice.scale.set(1,1.21,.64);rice.position.set(0,.138,.012)
 spoon.name='rice-spoon';can.name='table-cola'
 spoon.add(handle,scoop,rice)
 for(const group of [spoon,can]){
  group.visible=false;scene.add(group);group.traverse(o=>{o.layers.enable(3);if(o instanceof T.Mesh)o.castShadow=true})
 }
 const spoonDir=new V(),rest=new V(),sipAxis=new V(),worldSip=new V(),canRotation=new T.Quaternion()
 let drinking=false,attach=0,tilt=0,variation=0,lastTime=Infinity
 function pose(p:Pose,pos:T.Vector3,yaw:number,bowl:T.Vector3,t:number,drink:boolean,carried:boolean){
  if(t<lastTime)variation=Math.random()-.5
  lastTime=t
  drinking=drink
  const reach=ease(t,0,.8)*(1-ease(t,5.16,6))
  attach=(carried?1:ease(t,.65,.84))*(1-ease(t,5.08,5.28))
  const split=2.85+variation*.29,second=t>split,beat=second?(t-split)/(5.13-split):(t-.81)/(split-.81)
  const lift=drink?ease(t,1,2.54)*(1-ease(t,3.55,5)):ease(beat,.06,.43)*(1-ease(beat,.59,.97))
  tilt=drink?1.06*ease(t,2.07,2.98)*(1-ease(t,3.46,4.37)):0
  const target=structuredClone(p),local=bowl.clone().sub(pos).applyAxisAngle(up,-yaw)
  const swallow=drink?Math.sin(t*10)*ease(t,2.8,3)*(1-ease(t,3.4,3.7)):0
  target.waist=[drink?6-5*lift:10-5*lift,0,0]
  target.head=[(drink?16-23*lift+swallow:17-14*lift)+(second?1:0)+variation*3*(1-lift),-4*(1-lift),0]
  const chew=Math.sin(beat*37)*ease(beat,.58,.65)*(1-ease(beat,.93,1))
  target.face={...p.face,smile:.36+.39*ease(t,4.04,5.1),jaw:.16*lift,
    puff:drink?0:.10+.08*chew,gaze:[-.14*(1-lift),-.48+.44*lift],brow:[.52,.55]}
  const lip=new V(-.008,drink?.668+.014*tilt:.603,drink?.210-.015*tilt:.258)
  let center:T.Vector3
  if(drink){
   sipAxis.copy(up).applyAxisAngle(side,-tilt)
   center=local.clone().add(new V(-.163,-.007,-.055))
   rest.copy(center).applyAxisAngle(up,yaw).add(pos)
   center.lerp(lip.addScaledVector(sipAxis,-.064).add(new V(0,-.022,.024)),lift)
   worldSip.copy(sipAxis).applyAxisAngle(up,yaw)
   canRotation.setFromAxisAngle(up,yaw).multiply(new T.Quaternion().setFromAxisAngle(side,-tilt))
   center.z+=.088*Math.sin(Math.PI*lift)
  }else{
   const tip=local.clone().add(new V(-.027,.033,0))
   rest.copy(tip).add(new V(-.126,.05,-.025)).applyAxisAngle(up,yaw).add(pos)
   tip.lerp(lip,lift)
   tip.y+=.044*Math.sin(Math.PI*lift)
   spoonDir.set(.91,-.37+.54*lift,.18-.66*lift).normalize()
   center=tip.addScaledVector(spoonDir,-.138)
   spoonDir.applyAxisAngle(up,yaw)
   rice.visible=beat>.065&&beat<.53
   const support=local.clone().add(new V(.152,-.004,-.082))
   support.y-=.157
   target.arms[1]={wrist:xyz(support.divideScalar(scale)),elbowPole:[.85,-1,-.4],direction:[-.22,0,1],palm:[-1,-.15,0],curl:.47,point:0}
  }
  grasp(target,center,tilt,.17+attach*(drink?1.47:1.83))
  const result=mixPose(p,target,reach)
  if(carried&&t<.8)result.arms[0]=mixPose(carryPose(p,1),target,reach).arms[0]
  return result
 }
 function socket(){
  hand.getWorldQuaternion(q)
  return grip.copy(contactOffset).applyQuaternion(q).add(hand.getWorldPosition(new V()))
 }
 function sync(active:boolean,held:T.Group|null,seated=false){
  if(!active&&seated&&!held&&(can.visible||spoon.visible)){
   // End the action at its exact rest point even if a background tab skipped release.
   if(can.visible){can.position.copy(rest).addScaledVector(up,-.064);can.quaternion.identity()}
   if(spoon.visible){spoon.position.copy(rest);rice.visible=false}
   return
  }
  spoon.visible=active&&!drinking;can.visible=active&&drinking
  if(!active&&!held)return
  socket()
  if(held){
   held.position.copy(grip).addScaledVector(side.clone().applyQuaternion(q),-.064)
   held.quaternion.copy(q).multiply(new T.Quaternion().setFromAxisAngle(new V(0,0,1),-Math.PI/2))
  }
  if(!active)return
  if(drinking){
   can.position.copy(rest).lerp(grip,attach).addScaledVector(worldSip,-.064)
   // Tilt in the character frame, then turn the whole can with the character.
   can.quaternion.copy(canRotation)
  }else{
   spoon.position.copy(rest).lerp(grip,attach)
   const across=spoonDir.clone().cross(up).normalize()
   spoon.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(across,spoonDir,across.clone().cross(spoonDir)))
  }
 }
 function pick(mesh:T.Group,source:T.Vector3,time:number){
  const attach=ease(time,.58,.73)
  mesh.position.lerp(source,1-attach)
  mesh.quaternion.slerp(new T.Quaternion(),1-attach)
 }
 function dispose(){
  for(const group of [spoon,can]){
   scene.remove(group);group.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();o.material.dispose()}})
  }
 }
 return {pose,sync,pick,dispose}
}

/** Local keyboard row, in metres. Reject chairs facing away or beyond reach. */
export function keyboardPose(p:Pose,pos:T.Vector3,yaw:number,desk:T.Object3D,top:number,depth:number,t:number,amount:number){
 const mid=desk.localToWorld(new V(0,top+.019,depth*.27)).sub(pos).applyAxisAngle(up,-yaw)
 if(mid.z<.32||mid.z>.56||Math.abs(mid.x)>.16||mid.y<.14||mid.y>.30)return p
 const forward=desk.getWorldDirection(new V()).applyAxisAngle(up,-yaw)
 if(forward.z>-.93)return p
 if(amount>.9&&Math.sin(t*13)<-.8)audio.play("keyboard","action",.52,0,1,.18)
 const working=structuredClone(p)
 working.head=[10+2*Math.sin(t*1.8),5,1];working.waist=[11,0,0]
 working.face.gaze=[-.1,-.23+.11*Math.sin(t*.91)]
 for(const [i,arm] of working.arms.entries()){
  const s=i?1:-1,beat=t*(i?11:13)+i*2
  const wrist=mid.clone().addScaledVector(new V(-forward.z,0,forward.x),s*.119+.012*Math.sin(t*2.4+i))
  wrist.addScaledVector(forward,.152)
  wrist.y+=.063+.009*Math.sin(beat)-.075-.04*Math.min(1,Math.abs(wrist.x/scale))
  arm.wrist=xyz(wrist.divideScalar(scale))
  arm.direction=[-s*.12,-.17,1];arm.palm=[0,-1,0];arm.curl=.47+.15*Math.cos(beat)
  arm.elbowPole=[s*.68,-1,-.16]
 }
 return mixPose(p,working,ease(amount,.71,1))
}
