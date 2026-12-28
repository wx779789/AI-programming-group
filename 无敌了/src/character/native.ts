import * as T from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {hipHeight,refit} from './proportions'
import {gaitPose,opposition} from './gait'
import {nativeFace} from './nativeFace'
import {armMotion} from './rig'
import type {Actor} from './adapter'
import {poses,type Vec} from './poses'

export const motions={idle:'待机',walk:'走路',run:'跑步',jump:'跳跃',dance:'挥手跳舞',wave:'打招呼',excited:'兴奋',rise:'起身'} as const
export const asset={motions,id:'qban-v11',aliases:['demo','f2516649'],file:'models/qban-v11.glb',unit:.325,hip:hipHeight}
// 存档与个人资料仍用原 ID。白名单映射只影响渲染，不从 URL 加载任意模型。
const avatars=new Map([asset.id,...asset.aliases].map(id=>[id,asset]))
export function avatarFor(id:string){return avatars.get(id)??asset}
export async function loadModel(signal:AbortSignal,avatarId=new URLSearchParams(location.search).get('avatarId')??'f2516649'){
 const config=avatarFor(avatarId)
 const res=await fetch(import.meta.env.BASE_URL+config.file,{signal})
 if(!res.ok)throw Error('人物加载失败 '+res.status)
 const {scene,animations}=await new GLTFLoader().parseAsync(await res.arrayBuffer(),'')
 scene.userData.avatarId=config.id
 scene.animations=animations
 return scene
}
const V=T.Vector3,Q=T.Quaternion,rad=Math.PI/180
const rotation=([x,y,z]:Vec)=>new Q().setFromEuler(new T.Euler(x*rad,y*rad,z*rad,'YXZ'))
const sides=['Right','Left']
const once=new Set(['跳跃','打招呼','兴奋','起身'])
export type Playback={clip:string;rate?:number;time?:number;once?:boolean;air?:number;blend?:number;restart?:number;gait?:{phase:number;amount:number;run:number}}
export function nativeActor(model:T.Group,{original=false}={}){
 const lockedEyes=typeof location!=='undefined'&&new URLSearchParams(location.search).get('tracking')==='eyes'
 const root=new T.Group(),pivot=new T.Group()
 root.add(pivot);pivot.add(model)
 model.updateMatrixWorld(true)
 const bones:T.Bone[]=[],rest=new Map<T.Bone,T.Quaternion>()
 let mesh!:T.SkinnedMesh
 model.traverse(o=>{
  if(o instanceof T.Bone){bones.push(o);rest.set(o,o.quaternion.clone())}
  if(o instanceof T.SkinnedMesh){mesh=o;o.frustumCulled=false;o.castShadow=true;o.receiveShadow=true}
 })
 const byName=new Map(bones.map(b=>[b.name,b]))
 const bone=(name:string)=>byName.get('mixamorig'+name)!
 for(const key of ['Hips','Head','Spine2','RightHand','LeftHand','LeftFoot','RightFoot']){
  if(!byName.has('mixamorig'+key))throw Error('缺少关节 '+key)
 }
 for(const name of Object.values(motions)){
  if(name!==motions.run&&!model.animations.some(c=>c.name===name))throw Error('缺少原始动作 '+name)
 }
 // 每只鞋沿鞋底取少量采样点。无需每帧扫描 19 万顶点。
 const sole=new Map<string,number>(),pos=mesh.geometry.attributes.position
 for(let i=0;i<pos.count;i++){
  if(pos.getY(i)>.035)continue
  const key=Math.round(pos.getX(i)*20)+','+Math.round(pos.getZ(i)*22)
  const old=sole.get(key)
  if(old===undefined||pos.getY(old)>pos.getY(i))sole.set(key,i)
 }
 const pt=new V()
 function ground(){
  model.updateMatrixWorld(true)
  let min=.2
  for(const i of sole.values())min=Math.min(min,mesh.applyBoneTransform(i,pt.fromBufferAttribute(pos,i)).y)
  return T.MathUtils.clamp(-min,-.105,.075)
 }
 if(!original)refit(mesh,bones,model.animations)
 pivot.scale.setScalar(1/asset.unit)
 if(!original){
  const material=mesh.material as T.MeshPhysicalMaterial
  material.roughness=Math.max(.64,material.roughness)
  material.metalness=0
  material.specularIntensity=Math.min(.47,material.specularIntensity??1)
 }
 const face=nativeFace(mesh.material as T.MeshStandardMaterial,original)
 const hip=bone('Hips')
 model.position.copy(hip.position).negate()
 const restHip=hip.position.clone()
 const base=bones.map(b=>b.quaternion.clone()),origin=hip.position.clone()
 // 独立跑步周期，腾空、收腿、前倾和屈肘均由本骨架的局部轴驱动。
 const times=Array.from({length:33},(_,i)=>i*.68/32)
 const tracks:T.KeyframeTrack[]=[]
 function track(name:string,angles:(phase:number)=>Vec){
  const b=bone(name)
  tracks.push(new T.QuaternionKeyframeTrack(b.name+'.quaternion',times,times.flatMap((_,i)=>rest.get(b)!.clone().multiply(rotation(angles(i*Math.PI/16))).toArray())))
 }
 track('Spine',t=>[13,7*Math.cos(t),0])
 track('Head',()=>[-9,0,0])
 sides.forEach((s,i)=>{
  const d=i?1:-1
  track(s+'UpLeg',t=>[22-d*49*Math.cos(t),0,-d*5])
  track(s+'Leg',t=>[-20-83*Math.max(0,-d*Math.sin(t)),0,0])
  track(s+'Foot',t=>[8+17*d*Math.sin(t),0,0])
  const arm=bone(s+'Arm'),fore=bone(s+'ForeArm')
  for(const b of [arm,fore]){
   const values=times.flatMap((_,j)=>{
    const angle=d*Math.cos(j*Math.PI/16)*.76
    const upper=new Q().setFromUnitVectors(new V(0,1,0),new V(.16*d,-Math.cos(angle),Math.sin(angle)).normalize())
    const lower=new Q().setFromUnitVectors(new V(0,1,0),new V(-d*.14,Math.sin(angle),Math.cos(angle)).normalize())
    return (b===arm?bone(s+'Shoulder').getWorldQuaternion(new Q()).invert().multiply(upper):upper.invert().multiply(lower)).toArray()
   })
   tracks.push(new T.QuaternionKeyframeTrack(b.name+'.quaternion',times,values))
  }
 })
 tracks.push(new T.VectorKeyframeTrack(hip.name+'.position',times,times.flatMap((_,i)=>[0,.55+.038*Math.cos(i*Math.PI/8),.06])))
 const clips=[...model.animations,new T.AnimationClip('跑步',.68,tracks)]
 const mixer=new T.AnimationMixer(model)
 const actions=Object.fromEntries(clips.map(c=>[c.name,mixer.clipAction(c)]))
 let active='',serial=0,last=-1,mix=0
 const weights:Record<string,number>={}
 function play(cmd:Playback,dt:number){
  if(cmd.clip==='静止'){
   // 互动页静止站立：完全不播待机 clip，无摇摆/滑动；姿势在 apply 里摆成自然站姿。
   for(const [name,a] of Object.entries(actions)){if(a.isScheduled())a.stop();weights[name]=0}
   weights['静止']=1;active='静止';serial=cmd.restart??0;return
  }
  const next=actions[cmd.clip]
  if(!next)throw Error(cmd.clip)
  if(active!==cmd.clip||serial!==(cmd.restart??0)){
   const prev=actions[active],loop=!(cmd.once??once.has(cmd.clip))
   const phase=prev&&['走路','跑步'].includes(active)&&['走路','跑步'].includes(cmd.clip)?prev.time/prev.getClip().duration:0
   next.reset().setLoop(loop?T.LoopRepeat:T.LoopOnce,loop?Infinity:1)
   next.clampWhenFinished=!loop;next.time=phase*next.getClip().duration;next.play()
   if(!prev)weights[cmd.clip]=1
   active=cmd.clip;serial=cmd.restart??0
  }
  const fade=1-Math.exp(-dt*17)
  let remainder=1
  for(const [name,a] of Object.entries(actions)){
   if(a===next)continue
   let w=(weights[name]??0)*(1-fade)
   if(w<.001){if(a.isScheduled())a.stop();w=0}
   remainder-=w;weights[name]=w;a.setEffectiveWeight(w)
  }
  weights[active]=remainder;next.setEffectiveWeight(remainder)
  next.paused=cmd.time!=null;next.timeScale=cmd.rate??1
  if(cmd.time!=null)next.time=cmd.time
  mixer.update(dt)
 }
 // 先恢复上次 Mixer 的纯采样值，避免程序姿势反向写入下一帧。
 // Blend from the actual displayed arm pose on control changes, not from
 // the mixer idle clip (which may never have been visible).
 const arms=bones.filter(b=>/Shoulder|Arm|Hand/.test(b.name))
 const previous=arms.map(b=>b.quaternion.clone())
 let wasGait=false,handoff=0
 let stillFrom:T.Quaternion[]|null=null,stillHipFrom:T.Vector3|null=null,stillBlend=1
 function blendArms(dt:number){
  if(handoff<=0)return
  handoff=Math.max(0,handoff-dt)
  const w=T.MathUtils.smoothstep(handoff,0,.21)
  arms.forEach((b,i)=>b.quaternion.slerp(previous[i],w))
 }
 const apply:Actor['apply']=((incoming,m)=>{
  const t=m.timeSeconds,dt=last<0?0:T.MathUtils.clamp(t-last,0,.08)
  if(!m.instant&&wasGait!==!!(m.playback?.gait&&!original))arms.forEach((b,i)=>previous[i].copy(b.quaternion))
  const cmd=m.playback??{clip:'待机',blend:0}
  const still=cmd.clip==='静止'&&!cmd.gait
  if(!m.instant&&last>=0&&active!==''&&still!==(active==='静止')){
   stillFrom=bones.map(b=>b.quaternion.clone());stillHipFrom=hip.position.clone();stillBlend=0
  }
  bones.forEach((b,i)=>b.quaternion.copy(base[i]));hip.position.copy(origin)
  const gait=cmd.gait&&!original?gaitPose(incoming,cmd.gait.phase,cmd.gait.amount,cmd.gait.run,t):null
  const p=gait?.pose??incoming
  if(m.instant)handoff=0
  else if(last>=0&&!!gait!==wasGait)handoff=.21
  wasGait=!!gait
  const thinking=m.animated?p.typing*T.MathUtils.smoothstep(Math.sin(t*.71),.79,.98):0
  const typing=p.typing*(1-.91*thinking)
  play(gait?{clip:motions.idle,time:0}:cmd,m.instant ? .08 : dt)
  // 打招呼手臂略缩短：前臂/手骨等比收 10%/5%，挥手手位更靠近腰部高度，不穿模、脸不变形；其余动作恢复 1。
  for(const sd of sides){
   const k=active===motions.wave&&!gait?1:0
   bone(sd+'ForeArm').scale.setScalar(1-.10*k)
   bone(sd+'Hand').scale.setScalar(1-.05*k)
  }
  if(still){
   // 自然站姿：全身回绑定姿势，手臂贴身体两侧自然下垂、肘微弯、手掌朝内，
   // 上臂略外开留间隙，手掌不进大腿/身体不穿模。无呼吸摇摆、无滑动，完全静止。
   bones.forEach(b=>b.quaternion.copy(rest.get(b)!));hip.position.copy(restHip)
   model.updateMatrixWorld(true)
   sides.forEach((sd,i)=>{
    const d=i?1:-1
    const upper=new Q().setFromUnitVectors(new V(0,1,0),new V(.14*d,-1,.02).normalize())
    const lower=new Q().setFromUnitVectors(new V(0,1,0),new V(.10*d,-1,.15).normalize())
    bone(sd+'Arm').quaternion.copy(bone(sd+'Shoulder').getWorldQuaternion(new Q()).invert().multiply(upper))
    bone(sd+'ForeArm').quaternion.copy(upper.clone().invert().multiply(lower))
   })
  }
  bones.forEach((b,i)=>base[i].copy(b.quaternion));origin.copy(hip.position)
  if(stillFrom&&stillHipFrom&&stillBlend<1){
   stillBlend=Math.min(1,stillBlend+(m.instant?.35:dt)/.35)
   const w=T.MathUtils.smoothstep(stillBlend,0,1)
   bones.forEach((b,i)=>{const target=b.quaternion.clone();b.quaternion.copy(stillFrom![i]).slerp(target,w)})
   hip.position.copy(stillHipFrom).lerp(origin,w)
   if(stillBlend>=1){stillFrom=null;stillHipFrom=null}
  }
  // 最小手臂修正（像真人标准）：原始待机手臂略外张、掌心向下偏僵硬，
  // 仅待机时向自然下垂方向收 35%，肘微弯、手掌朝内；其余动作与原始曲线不动。
  if(active===motions.idle&&!gait&&(cmd.blend??1)>.5){
   sides.forEach((sd,i)=>{
    const d=i?1:-1
    const upper=new Q().setFromUnitVectors(new V(0,1,0),new V(.13*d,-1,.02).normalize())
    const lower=new Q().setFromUnitVectors(new V(0,1,0),new V(.09*d,-1,.16).normalize())
    bone(sd+'Arm').quaternion.slerp(bone(sd+'Shoulder').getWorldQuaternion(new Q()).invert().multiply(upper),.35)
    bone(sd+'ForeArm').quaternion.slerp(upper.clone().invert().multiply(lower),.35)
   })
  }
  const target=gait?0:cmd.blend??1
  mix=last<0||m.instant?target:T.MathUtils.damp(mix,target,19,dt)
  last=t
  const k=1-mix,breath=m.animated?Math.sin(t*2):0
  if(cmd.air!=null&&cmd.time!=null){
   const lift=T.MathUtils.smoothstep(cmd.time,.56,.76)*(1-T.MathUtils.smoothstep(cmd.time,1.27,1.45))
   hip.position.y=T.MathUtils.lerp(hip.position.y,restHip.y+cmd.air,lift)
  }
  root.quaternion.identity().slerp(rotation(p.root),k)
  root.position.set(0,.06*p.floating*Math.sin(t*1.5)*k,0)
  const airReaction=cmd.air!=null?T.MathUtils.smoothstep(cmd.air,0,.17):0
  const keyboardFace=thinking?{...p.face,smile:p.face.smile+thinking*.26,gaze:[p.face.gaze[0],p.face.gaze[1]+thinking*.54] as [number,number]}:p.face
  const facePose=airReaction?{...p.face,jaw:.66*airReaction,round:.38*airReaction,wide:.68*airReaction,brow:[.89,.91] as [number,number]}:keyboardFace
  face.update(facePose,gait||cmd.air!=null?1:k,m.animated?t:0)
  if(!m.instant&&mix>.01&&cmd.air==null){
   const force=1-(weights[motions.run]??0)
   const correction=ground()
   root.position.y+=mix*Math.max(correction,correction*force)/asset.unit
  }
  if(k<.0001)return blendArms(dt)
  hip.position.lerp(new V(0,gait?.pelvis??restHip.y+.002*breath,.06),k)
  for(const b of bones)b.quaternion.slerp(rest.get(b)!,k)
  const offset=(name:string,v:Vec,w=1)=>bone(name).quaternion.multiply(new Q().slerp(rotation(v),k*w))
  const brace=p.brace??0,flight=p.floating,control=Math.min(1,flight+brace)
  const settle=brace/Math.max(.00001,flight+brace)
  offset('Spine',p.waist,.58-.16*control);offset('Spine1',p.waist,.42-.07*control)
  offset('Spine2',p.waist,.23*control)
  const [chest,lumbar,pitchFollow]=p.follow
  offset('Spine',[-pitchFollow,2.8*lumbar,0])
  offset('Spine1',[-pitchFollow*1.5,3*chest,-chest*.6])
  offset('Spine2',[-pitchFollow,3.6*chest,-chest*.8])
  offset('Neck',p.head,.32);offset('Head',p.head,.68)
  offset('Head',[-4*thinking,0,lockedEyes?0:.42*breath+2*thinking])
  const stride=gait&&cmd.gait?opposition(cmd.gait.phase,cmd.gait.run)*cmd.gait.amount:0
  if(gait)offset('Hips',[0,-2.4*stride,0])
  for(const [i,s] of sides.entries()){
   const [pitch,roll,knee,ankle]=p.legs[i]
   const limit=(v:number,min:number,max:number)=>T.MathUtils.lerp(v,T.MathUtils.clamp(v,min,max),control)
   offset(s+'UpLeg',[-limit(pitch,-102,22),0,limit(roll,-18,18)])
   offset(s+'Leg',[-limit(knee,0,108),0,0]);offset(s+'Foot',[-limit(ankle,-26,27),0,0])
   const a=p.arms[i],d=i?1:-1
   // During release solve the keyboard endpoint in its own palm frame,
   // then blend rotations. Interpolating the IK pole first flips the wrist.
   const release=p.release>0||flight>0&&p.seated>0
   const reference=release?poses.gallery.arms[i]:a
   const upper=bone(s+'Arm'),lower=bone(s+'ForeArm'),hand=bone(s+'Hand')
   const shoulder=bone(s+'Shoulder')
   offset(s+'Shoulder',[0,0,d*chest*1.8])
   if(gait)offset(s+'Shoulder',[3,0,d*stride*2])
   // The clavicle's local Y runs outwards. Elevate it in chest space.
   const lift=T.MathUtils.clamp((a.wrist[1]-1.2)*26,-9,14)
   shoulder.quaternion.premultiply(rotation([0,0,d*(10+lift*.37)*flight*k]))
   const parent=new Q(),start=new V()
   for(const b of [bone('Spine'),bone('Spine1'),bone('Spine2'),shoulder,upper]){
    start.add(b.position.clone().applyQuaternion(parent))
    if(b!==upper)parent.multiply(b.quaternion)
   }
   const wrist=new V(...reference.wrist).multiplyScalar(asset.unit)
   wrist.y+=(.075+.04*Math.min(1,Math.abs(a.wrist[0])))*(1-p.typing)
   if(i===1)wrist.y-=.086*T.MathUtils.smoothstep(-a.direction[0],.45,.74)
   wrist.lerp(new V(d*.155,.166,.213),release?1:p.typing)
   if(!i&&m.touch&&a.point){
    const along=new V(...a.direction).normalize()
    const across=along.clone().cross(new V(...a.palm)).normalize()
    const goal=new V(...m.touch).multiplyScalar(asset.unit).addScaledVector(along,-.17).addScaledVector(across,-.145)
    wrist.lerp(goal,a.point)
   }
   const {bend,forearm,beat}=armMotion({...reference,wrist:wrist.toArray()},t,typing,d,start,lower.position.length(),hand.position.length(),.004,.006)
   const aim=(v:T.Vector3)=>{
    // 保留绑定姿势上臂的滚转方向，避免手臂垂落时旋转到反平行奇点。
    const y=v.normalize(),x=new V(0,.21*d,-d)
    x.addScaledVector(y,-x.dot(y)).normalize()
    return new Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,x.clone().cross(y)))
   }
   const u=aim(bend),l=aim(forearm)
   const y=new V(...reference.direction).normalize(),x=y.clone().cross(new V(...reference.palm)).normalize()
   const h=new Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,x.clone().cross(y)))
   // Twist around the forearm axis while preserving the IK wrist location.
   const handAxis=new V(1,0,0).applyQuaternion(h)
   const foreAxis=forearm.clone().normalize()
   handAxis.addScaledVector(foreAxis,-handAxis.dot(foreAxis)).normalize()
   const currentAxis=new V(1,0,0).applyQuaternion(l)
   const twist=Math.atan2(foreAxis.dot(currentAxis.clone().cross(handAxis)),currentAxis.dot(handAxis))
   l.premultiply(new Q().setFromAxisAngle(foreAxis,twist*.58))
   if(gait||p.relax)h.slerp(l.clone().multiply(rotation([7,0,d*5])),gait?1:p.relax)
   const targets=[parent.invert().multiply(u),u.clone().invert().multiply(l),l.invert().multiply(h)]
   if(gait||p.relax>0){
    const run=gait&&cmd.gait?cmd.gait.run*cmd.gait.amount:0
    const swing=-d*stride
    const angle=(-5-21*run+(18+24*run)*swing)*rad
    const axis=new V(.21*d,-Math.cos(angle),Math.sin(angle)).normalize()
    const lateral=new V(0,0,-d).applyAxisAngle(new V(1,0,0),-angle)
    const armWorld=new Q().setFromRotationMatrix(new T.Matrix4().makeBasis(lateral,axis,lateral.clone().cross(axis)))
    const weight=gait?1:p.relax
    targets[0].slerp(bone(s+'Shoulder').quaternion.clone().invert().multiply(armWorld),weight)
    targets[1].slerp(rotation([0,0,d*(14+72*run+4*swing)]),weight)
    targets[2].slerp(rotation([3,d*3,d*2]),weight)
   }
   if(control>0){
    // Bounded FK in the bind frame. No wrist IK pole or atan2 roll
    // discontinuity when a hand crosses the shoulder plane.
    const reach=T.MathUtils.clamp((Math.abs(a.wrist[0])-.43)/1.18,0,1)
    const interpolate=(v:number,w:number)=>T.MathUtils.lerp(v,w,settle)
    const local=[
     rotation([interpolate(-lift,74-32*reach),d*interpolate(-24,-3),d*interpolate(7,15)]),
     rotation([interpolate(-10,0),d*interpolate(-21,-3),d*interpolate(27,23-6*reach)]),
     rotation([interpolate(-4,6),d*interpolate(-8,4),d*interpolate(4,-6)])
    ]
    ;[upper,lower,hand].forEach((b,j)=>targets[j].slerp(rest.get(b)!.clone().multiply(local[j]),control))
    for(const [j,f] of ['Index','Middle','Ring','Pinky'].entries())
     offset(s+'Hand'+f+'1',[0,0,d*(1.5-j)*5],flight)
    offset(s+'HandThumb1',[5,0,d*11],flight)
   }
   ;[upper,lower,hand].forEach((b,j)=>b.quaternion.copy(base[bones.indexOf(b)]).slerp(targets[j],k))
   if(gait&&cmd.gait){
    offset(s+'HandThumb1',[12*cmd.gait.run*cmd.gait.amount,0,d*8*cmd.gait.run*cmd.gait.amount])
   }
   for(const [j,f] of ['Index','Middle','Ring','Pinky'].entries()){
    const curl=a.curl*32+(gait?cmd.gait!.run*cmd.gait!.amount*22:0)+(j?59:-20)*a.point+typing*(9+9*Math.sin(beat+j*1.7))
    for(let n=1;n<=3;n++)offset(s+'Hand'+f+n,[Math.max(0,curl)*(n===2?1:.62),0,0])
   }
  }
  blendArms(dt)
 })
 return {root,apply,blink:face.blink,framing:(height:number)=>({height,drop:.035}),clips,weights,mesh,mixer,bones,
  get active(){return active},dispose(){mixer.stopAllAction();mixer.uncacheRoot(model);mesh.skeleton.dispose();((mesh.material as T.MeshStandardMaterial).map?.image as ImageBitmap)?.close?.()}}
}
