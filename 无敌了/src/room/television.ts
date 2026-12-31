import {audio} from '../audio/mixer'
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {type Pose,mixPose} from '../character/poses'
import {ease,dir} from './motion'
import {tvPlayer} from './tvPlayer'
import type {studio} from './main'

const V=T.Vector3,up=new V(0,1,0),mix=T.MathUtils.lerp
function handset(){
 const group=new T.Group()
 const shell=new T.Mesh(new RoundedBoxGeometry(.022,.167,.048,4,.009),new T.MeshStandardMaterial({color:'#373536',roughness:.48}))
 group.add(shell)
 for(const [y,r,color] of [[.039,.007,0xc35b42],[.009,.015,0x69696a],[.009,.009,0x222222],[-.012,.005,0xd2c8aa],[-.036,.005,0xd2c8aa]]){
  const button=new T.Mesh(new T.CylinderGeometry(r,r,.003,24),new T.MeshStandardMaterial({color}))
  button.rotation.z=Math.PI/2;button.position.set(r===.009?.014:.011,y,0);group.add(button)
 }
 group.name='tv-remote';group.visible=false
 return group
}
type Phase='idle'|'opening'|'watch'|'closing'
export function television(home:ReturnType<typeof studio>,root:T.Group,signal:AbortSignal){
 const {scene,room,camera,walker}=home,body=document.body
 const player=tvPlayer(signal,start,close)
 const hand=root.getObjectByName('mixamorigRightHand')!,thumb=root.getObjectByName('mixamorigRightHandThumb2')!
 const remote=handset(),light=new T.PointLight(0xffdaaf,0,5,1.45)
 const film=new T.Mesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({toneMapped:false,transparent:true,depthWrite:false}))
 const backing=new T.Mesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({color:0x020205,transparent:true,depthWrite:false}))
 backing.renderOrder=1;film.renderOrder=2
 backing.visible=film.visible=false
 scene.add(remote,light,backing,film)
 const center=new V(),normal=new V(),rot=new T.Quaternion(),grip=new V(),rest=new V()
 let phase:Phase='idle',age=0,zoom=0,ready=false,power=0,press=0,attach=0,width=0
 let led:T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>|undefined
 function start(){
  if(phase!=='idle'||!ready||body.dataset.gate||document.querySelector('dialog[open]'))return
  walker.clear();if(document.pointerLockElement)document.exitPointerLock()
  phase='opening';age=0;body.dataset.tv='opening';player.open()
 }
 function close(){
  if(phase==='idle'||phase==='closing')return
  player.unzoom();phase='closing';body.dataset.tv='closing'
 }
 function reset(){
  if(phase!=='idle')player.stop()
  age=power=zoom=0;phase='idle'
  led?.material.color.setHex(0xca5739)
  light.intensity=0;backing.visible=film.visible=false
  delete body.dataset.tv
 }
 function key(e:KeyboardEvent){
  if(document.querySelector('.sound-sheet[open]'))return false
  if(phase==='idle'){
   if(e.code==='Space'&&home.interaction?.furniture.type==='sofa'&&!ready){
    e.preventDefault();e.stopImmediatePropagation();return true
   }
   if(!ready||e.code!=='Space'||body.dataset.gate||document.querySelector('dialog[open]')||e.target instanceof HTMLInputElement)return false
   if(!e.repeat)start()
  }else if(phase==='watch'||e.code==='Escape')player.keydown(e)
  e.preventDefault();e.stopImmediatePropagation();return true
 }
 function update(p:Pose,pos:T.Vector3,yaw:number,amount:number,seated:boolean,dt:number,t:number){
  const tv=amount>0&&home.store.data.furniture.find(f=>f.type==='portfolio-tv')
  const obj=tv&&room.objects.get(tv.id)
  const screen=obj&&obj.getObjectByName('portfolio-display') as T.Mesh<T.PlaneGeometry>|undefined
  const wasReady=ready
  ready=false;remote.visible=false;attach=press=0
  if(!screen||!obj||body.dataset.gate||document.querySelector('dialog[open]')){if(body.dataset.tv)reset();return p}
  screen.getWorldPosition(center);screen.getWorldQuaternion(rot);normal.set(0,0,1).applyQuaternion(rot)
  width=screen.geometry.parameters.width
  const front=dir(yaw),side=dir(yaw+Math.PI/2),toward=center.clone().sub(pos).setY(0)
  if(toward.dot(normal)>-.85||front.dot(toward.normalize())<.35){if(body.dataset.tv)reset();return p}
  led=obj.getObjectByName('tv-led') as typeof led
  ready=seated&&amount>=.999
  if(ready&&!wasReady)player.prepare()
  if(!ready&&phase!=='idle')reset()
  if(phase==='opening'){
   age=Math.min(2.95,age+dt)
   if(age>=2.95){phase='watch';player.wake()}
  }else if(phase==='closing'&&!zoom){
   age=Math.max(0,age-dt)
   if(!age){reset();player.prepare()}
  }
  if(phase!=='idle'||ready){
   const name=phase==='idle'?'ready':phase
   if(body.dataset.tv!==name)body.dataset.tv=name
  }
  else delete body.dataset.tv
  const z=T.MathUtils.clamp(zoom+(player.zoom?1:-1)*dt/.78,0,1)
  zoom=z
  const wide=ease(z,0,1)
  const lean=ease(age,.02,.49)*(1-ease(age,.58,1.12))
  const reach=ease(age,.11,.6)*(1-ease(age,1.82,2.39))
  attach=ease(age,.41,.61)*(1-ease(age,1.69,1.95))
  const lift=ease(age,.59,1.18)*(1-ease(age,1.33,1.92))
  press=ease(age,1.02,1.15)*(1-ease(age,1.2,1.34))
  if(phase!=='idle')audio.tvAt(center.x,center.z)
  const crossed=(at:number)=>phase==='opening'?age>=at&&age-dt<at:phase==='closing'&&age<=at&&age+dt>at
  if(crossed(.66)||crossed(2.05))audio.play('pickup','action',.5)
  if(crossed(1.12)){audio.play('switch');audio.ui(phase==='opening'?'success':'expand')}
  power=ease(age,1.12,1.68)
  const seatWeight=ease(amount,.58,1)
  const target=structuredClone(p)
  const angle=Math.atan2(side.dot(toward),front.dot(toward))
  // The landing brace uses fixed rotations. Return both arms to wrist IK.
  target.brace=target.relax=0
  target.waist=[-5+lean*16+.6*Math.sin(t*1.6),angle*12-lean*8,0]
  target.head=[3+lean*19+.6*Math.sin(t*.9),angle*39-lean*24,lean*3]
  target.face.gaze=[angle*.33-lean*.44,-.08-lean*.54]
  target.face.smile=.34+.13*power
  target.arms.forEach((a,i)=>{
   a.wrist=[i?.52:-.87,i?-.04:-.14,i?.53:.1];a.direction=[i?-.2:.06,i?-.32:-.84,1];a.palm=[0,-1,0];a.curl=.34
  })
  target.arms[0].palm=[.87,-.4,0]
  const hold=structuredClone(target)
  hold.arms[0]={wrist:[mix(-.68,-.57,lift),mix(.005,.52,lift),mix(.19,1.07,lift)],
   direction:[.13+angle*lift,.08*lift,1],palm:[.12+.88*lift,-1+lift,0],elbowPole:[-.8,-1,-.32],point:0,curl:.12+1.55*attach}
  rest.copy(pos).addScaledVector(side,-.144).addScaledVector(front,.155);rest.y+=.058
  remote.visible=amount>.75
  if(phase!=='idle'){
   const {map,aspect,color}=player.update(power,phase==='closing',wide,dt)
   const h=width*9/16,w=Math.min(width,h*aspect)
   for(const layer of [backing,film]){
    layer.visible=age>.03
    layer.quaternion.copy(rot);layer.position.copy(center).addScaledVector(normal,layer===film?.003:.002)
   }
   backing.scale.set(width,h,1);film.scale.set(w,w/aspect,1)
   backing.material.opacity=ease(age,1.06,1.35)
   if(film.material.map!==map){film.material.map=map;film.material.needsUpdate=true}
   film.material.opacity=power
   if(led)led.material.color.setHex(power>.03?0xfdecc9:0xca5739)
   light.color.lerp(color,1-Math.exp(-dt*3.8))
   light.position.copy(center).addScaledVector(normal,.52)
   light.intensity=power*1.65
   // Shoulder clearance before crossing the eye plane. The final view is
   // parallel to the screen, even when the TV or sofa has been rotated.
   const start=camera.position.clone()
   const shoulder=pos.clone().addScaledVector(side,-.53).addScaledVector(front,-.43)
   shoulder.y+=.72
   const eye=pos.clone().addScaledVector(front,.56);eye.y+=.62
   const d=Math.max(.88,Math.min(2.4,eye.sub(center).dot(normal)))
   const end=center.clone().addScaledVector(normal,d+.003)
   const path=new T.CatmullRomCurve3([start,shoulder,pos.clone().addScaledVector(side,-.43).addScaledVector(front,.26).addScaledVector(up,.64),end])
   const travel=ease(age,.12,2.95)
   path.getPoint(travel,camera.position)
   const finalD=d*(1-.48*wide)
   camera.position.addScaledVector(normal,finalD-d)
   const look=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(camera.position,center,up))
   camera.quaternion.slerp(look,ease(age,.12,2.6))
   const viewHeight=Math.max(h,width/camera.aspect)/.865
   const fit=mix(viewHeight,Math.max(w/aspect,w/camera.aspect),wide)
   camera.fov=mix(camera.fov,360/Math.PI*Math.atan(fit/(2*finalD)),ease(age,1.13,2.95))
   camera.updateProjectionMatrix()
  }
  return mixPose(p,mixPose(target,hold,reach),seatWeight)
 }
 function sync(yaw:number){
  if(!remote.visible)return
  const q=hand.getWorldQuaternion(new T.Quaternion())
  grip.set(.068,.082,.047).applyQuaternion(q).add(hand.getWorldPosition(new V()))
  remote.position.copy(rest).lerp(grip,attach)
  remote.quaternion.setFromAxisAngle(up,yaw).multiply(new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(up,new V(0,0,1),new V(1,0,0)))).slerp(q,attach)
  if(attach){
   hand.getObjectByName('mixamorigRightHandThumb1')!.quaternion.premultiply(new T.Quaternion().setFromEuler(new T.Euler(.12*attach,-.83*attach,.28*attach)))
   // Bring the pad toward the top key without stretching the finger chain.
   const button=new V(.024-.011*press,.039,0).applyQuaternion(q).add(grip)
   for(const joint of [thumb.parent!,thumb]){
    const local=joint.worldToLocal(button.clone()).normalize()
    const base=joint.children[0].position.clone().normalize()
    const turn=new T.Quaternion().setFromUnitVectors(base,local)
    joint.quaternion.multiply(new T.Quaternion().slerp(turn,attach*Math.min(.86,.94/Math.max(.01,turn.angleTo(new T.Quaternion())))))
   }
  }
 }
 return {key,update,sync,cancel(){if(body.dataset.tv)reset();ready=remote.visible=false},get power(){return power},dispose(){
  reset();player.dispose()
  for(const o of [film,backing,remote,light]){
   scene.remove(o);o.traverse(m=>{if(m instanceof T.Mesh){m.geometry.dispose();m.material.dispose()}})
  }
 }}
}
