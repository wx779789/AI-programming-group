import {audio} from '../audio/mixer'
import {soundWorld} from '../audio/world'
import {television} from './television'
import {carryPose,keyboardPose,tableware} from './dining'
import {diningTableFor} from './scene/interactions'
import {passage,relaxed,drop,storey,duration,vertical} from './portal'
import {evergreen} from './evergreen'
import './secret.css'
import * as T from 'three'
import {seating} from '../character/seat'
import {watchIntro} from '../character/gaze'
import type { lightPass } from '../character/lightPass'
import {arrivalAt,notice,orbitEnd} from './arrival'
import {studio} from './main'
import {strideLength} from '../character/gait'
import type {Playback} from '../character/native'
import {impactBlink,landing,performanceAt,ease,dir,cushion,scale,standing,surface,type Landing} from './motion'
import {poses,mixPose,type Pose} from '../character/poses'
import type {Actor} from '../character/adapter'
import type {AvatarPose} from './avatar/adapter'
import type {createProps} from '../character/props'
import type {Furniture} from './state/model'
import type {TakeableItem} from './scene/furniture'
import {installGestureInteract} from './gestureInteract'
import {createPhotoWall,facingPhotoWall,PhotoViewer} from './photoWall'
const V=T.Vector3, mix=T.MathUtils.lerp
const angleDiff=(from:number,to:number)=>Math.atan2(Math.sin(to-from),Math.cos(to-from))

/** Small world-scale prop shown in the character's hand after picking something up. */
function makeHeldMesh(item:Pick<TakeableItem,"shape"|"color">):T.Group{
 const g=new T.Group()
 const add=(geo:T.BufferGeometry,color:string,x=0,y=0,z=0,rx=0)=>{
  const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({color,roughness:.68}))
  mesh.position.set(x,y,z);mesh.rotation.x=rx;mesh.castShadow=true;mesh.receiveShadow=true
  g.add(mesh);return mesh
 }
 switch(item.shape){
  case 'can':
   add(new T.CylinderGeometry(.034,.034,.12,32),item.color,0,.06)
   for(const y of [.004,.122])add(new T.CylinderGeometry(.033,.033,.006,32),'#d9d9d9',0,y).material.metalness=.44
   add(new T.CylinderGeometry(.0344,.0344,.016,32),'#fff2db',0,.065,0,.23)
   add(new T.CylinderGeometry(.009,.009,.002,14),'#542e20',0,.126,-.016)
   break
  case 'bottle': add(new T.CylinderGeometry(.032,.036,.14,14),item.color,0,.07);add(new T.CylinderGeometry(.014,.018,.04,12),item.color,0,.16);break
  case 'carton': add(new T.BoxGeometry(.08,.14,.08),item.color,0,.07);add(new T.BoxGeometry(.082,.035,.082),'#5b8ab5',0,.11);break
  case 'meat': add(new T.BoxGeometry(.12,.06,.095),item.color,0,.03);add(new T.BoxGeometry(.122,.012,.096),'#eed7c6',0,.065);break
  case 'sausage': add(new T.CylinderGeometry(.02,.02,.12,12),item.color,0,.025,0,Math.PI/2);break
  case 'eggs': add(new T.BoxGeometry(.11,.035,.09),'#cbb389',0,.018);for(const x of [-.028,.028])add(new T.SphereGeometry(.02,8,6),'#f4e6cf',x,.045);break
  case 'carrot': add(new T.ConeGeometry(.02,.12,10),item.color,0,.02,0,Math.PI/2);break
  case 'leafy': add(new T.SphereGeometry(.05,10,8),item.color,0,.06).scale.set(.8,1.4,.6);break
  case 'tool': add(new T.CylinderGeometry(.007,.007,.18,8),'#8c5a34',0,.09);add(new T.SphereGeometry(.025,8,6),item.color,0,.19).scale.set(1,.55,.8);break
  case 'cup': add(new T.CylinderGeometry(.03,.025,.09,14),item.color,0,.045);break
  case 'key': add(new T.SphereGeometry(.022,10,8),item.color,0,.12);add(new T.BoxGeometry(.012,.06,.012),item.color,0,.08);break
  case 'umbrella': add(new T.CylinderGeometry(.006,.006,.20,8),'#8c5a34',0,.10);add(new T.ConeGeometry(.07,.07,12),item.color,0,.21);break
  case 'hat': add(new T.SphereGeometry(.055,10,8),item.color,0,.06).scale.set(1,.6,1);add(new T.CylinderGeometry(.075,.075,.008,12),item.color,0,.035);break
  case 'bag': add(new T.BoxGeometry(.11,.10,.05),item.color,0,.05);add(new T.TorusGeometry(.035,.006,8,16,Math.PI),'#4a3625',0,.115);break
  case 'scarf': add(new T.TorusGeometry(.045,.014,8,16),item.color,0,.07);break
  case 'shoe': add(new T.BoxGeometry(.12,.045,.06),item.color,0,.03);add(new T.BoxGeometry(.12,.012,.06),'#e9e4d8',0,.006);break
  default: add(new T.SphereGeometry(.04,12,10),item.color,0,.04);break
 }
 return g
}

/** Hands-on poses for the room interactions (washing, eating, reaching). */
function interactionPose(kind:AvatarPose,t:number):Pose{
 const p=structuredClone(poses.front)
 if(kind==='wash'){
  const beat=Math.sin(t*11),rub=Math.sin(t*19)
  p.waist=[13,4*Math.sin(t*5.5),0];p.head=[15,3*Math.sin(t*1.3),0]
  p.face={...p.face,smile:.35,jaw:.12,brow:[.55,.55]}
  for(let i=0;i<2;i++){
   const s=i?1:-1
   p.arms[i]={
    wrist:[s*(.22+.075*beat),.28+.085*rub*(i?1:-1),.92+.03*Math.cos(t*11)],
    elbowPole:[s*.62,-.48,-.55],
    direction:[-s*.34,-.28,.9],
    palm:[s*.22,-.8,.55],
    point:0,curl:.28,
   }
  }
 }else if(kind==='reach'){
  p.waist=[6,0,0];p.head=[4,0,0]
  p.arms[1]={wrist:[.45,.36,1.08],elbowPole:[.72,-.45,-.5],
   direction:[-.18,-.24,1],palm:[-.1,-.85,.5],point:.35,curl:.18}
 }
 return p
}
const washTarget=new V(),washLocal=new V(),washSpineOffset=new V(0,.078,0),washXAxis=new V(1,0,0),washYAxis=new V(0,1,0)
/** 世界坐标 -> 腰部骨架坐标系的手腕目标（含 0.325 缩放与腰部俯仰）。 */
function wristInPose(world:T.Vector3,pos:T.Vector3,yaw:number,pitchDeg:number):[number,number,number]{
 washLocal.copy(world).sub(pos).applyAxisAngle(washYAxis,-yaw).divideScalar(scale).sub(washSpineOffset).applyAxisAngle(washXAxis,-pitchDeg*Math.PI/180)
 return [washLocal.x,washLocal.y,washLocal.z]
}
/** 把洗手双腕锚定到水池实际世界坐标，避免手伸进柜门或够不到水盆。 */
function washPose(p:Pose,pos:T.Vector3,yaw:number,basin:{center:T.Vector3;out:T.Vector3;tangent:T.Vector3},t:number){
 for(let i=0;i<2;i++){
  // side 与 interactionPose 一致（右手=-1）；basin.tangent 恒对应角色局部 -x，
  // 因此右手取 +tangent、左手取 -tangent，双臂才不会在胸前交叉。
  const side=i?1:-1,s=-side,rub=Math.sin(t*19)*side
  washTarget.copy(basin.center).addScaledVector(basin.out,.055).addScaledVector(basin.tangent,s*.095).addScaledVector(washYAxis,.012+.014*rub)
  p.arms[i]={...p.arms[i],wrist:wristInPose(washTarget,pos,yaw,p.waist[0]),
   direction:[-side*.22,-.45,.86],palm:[side*.2,-.9,.32],curl:.32}
 }
 return p
}
/** 上床的三个关键姿势：站、坐床沿、躺平，供分段插值，避免「站着平移同时倒下」。 */
const sleepSit:Pose=(()=>{
 const p=structuredClone(poses.front)
 p.waist=[9,0,0];p.head=[7,0,0]
 p.legs=[[-86,-5,84,-4],[-86,5,84,-4]]
 for(const [i,arm] of p.arms.entries()){
  arm.wrist=[(i?1:-1)*.70,.30,.60];arm.elbowPole=[(i?1:-1)*.9,-.7,-.7]
  arm.direction=[0,-.75,.6];arm.curl=.24
 }
 p.face={...p.face,smile:.42,jaw:.02,brow:[.62,.62]}
 return p
})()
const sleepLie:Pose=(()=>{
 const p=structuredClone(poses.front)
 p.root[0]=-90
 p.face={...p.face,smile:.24,jaw:.01}
 Object.assign(p.arms[0],{wrist:[-.37,.19,.568],direction:[.98,.14,-.08],palm:[0,.08,-1],elbowPole:[-1,-.5,-.76],curl:.29})
 Object.assign(p.arms[1],{wrist:[.84,-.23,-.32],direction:[-.11,-1,.05],palm:[-.24,0,-1],elbowPole:[1,-.55,-.32],curl:.22})
 p.head=[-5,9,2];p.legs=[[0,-4,2,10],[-3,6,5,13]]
 return p
})()
// All bed targets use the same local frame as the mattress and pillows.
function sleepSpot(bed:Furniture,from:T.Vector3){
 const a=-bed.rotation*Math.PI/180,x=dir(a+Math.PI/2),z=dir(a)
 const center=new V(bed.position[0]/1000,bed.elevation/1000,bed.position[1]/1000)
 const side=from.clone().sub(center).dot(x)<0?-1:1
 const edge=center.clone().addScaledVector(x,side*(bed.size.w*.0005+.16))
 const seated=center.clone().addScaledVector(x,side*(bed.size.w*.0005-.12))
 seated.y+=.91
 const lie=center.clone().addScaledVector(x,side*bed.size.w*.00024).addScaledVector(z,.67-bed.size.d*.00032)
 lie.y+=.946
 return {edge,seated,lie,a,side}
}
type State='portal'|'gold'|'memory'|'room'|'focus'|'intro'|'resume'|'fall'
type Layout={x:number;y:number;size:number;extra:number}
export function cinema(renderer:T.WebGLRenderer,pass:ReturnType<typeof lightPass>,resume:T.Scene,world:T.Group,anchor:T.Group,actor:Actor,
 props:ReturnType<typeof createProps>,layout:()=>Layout[],elapsed:()=>number,onArrival:(clock:number)=>void){
 const home=studio(renderer),{walker,camera,scene,room,sun,garden,weatherScene,furnitureRuntime}=home
 const gardenMaterials=new Set<T.Material>()
 garden.root.traverse(item=>{
  if(item instanceof T.Mesh)for(const material of [item.material].flat())gardenMaterials.add(material)
 })
 let gardenFadeBase:{material:T.Material;transparent:boolean;opacity:number}[]|null=null
 const sounds=soundWorld(home)
 function fadeGarden(amount:number){
  if(amount>=1){
   if(gardenFadeBase){for(const b of gardenFadeBase){b.material.transparent=b.transparent;b.material.opacity=b.opacity}gardenFadeBase=null}
   return
  }
  if(!gardenFadeBase)gardenFadeBase=[...gardenMaterials].map(material=>({material,transparent:material.transparent,opacity:material.opacity}))
  for(const b of gardenFadeBase){b.material.transparent=true;b.material.opacity=b.opacity*amount}
 }
 const canvas=renderer.domElement,body=document.body
 const args=new URLSearchParams(location.search),debug=args.has('debug')
 const events=new AbortController(),signal=events.signal
 const skills=world.getObjectByName('skills')
 const resetSkills=()=>{skills?.position.setScalar(0);skills?.rotation.set(0,0,0)}
 document.querySelectorAll('#trip').forEach(el=>el.remove())
 const hud=document.createElement('div');hud.id='trip'
 hud.innerHTML=`<button id="toResume">个人履历 <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 19 19 5M6 5h13v13"/></svg></button><button id="backHome">返回小屋</button><button id="skipFilm">跳过动画 ↘</button><button id="descend">继续下滑，回到我的世界 ↓</button>
 <div id="touchWalk"><button data-code="KeyA">←</button><button data-code="KeyW">↑</button><button data-code="KeyS">↓</button><button data-code="KeyD">→</button><button id="use">互动</button></div>
 <div id="scrub" ${debug?'':'hidden'}><button id="play">播放 / 暂停</button><button id="step">+1 帧</button><button id="replay">重播</button><button id="drop">下坠</button><button id="land">落座</button><button id="rise">起身</button><select id="speed"><option>1</option><option>0.5</option><option>0.25</option></select><input aria-label="时间轴" type="range" id="time" min="0" max="8" step=".001"><output></output></div>`
 body.append(hud)
 // 沙发上方挂画（圣诞灯照片墙）：面对墙显示按空格看图，只切图。
 const photoWall=createPhotoWall();scene.add(photoWall)
 const photoViewer=new PhotoViewer()
 const photoBtn=document.createElement('button')
 photoBtn.textContent='🎄 按空格看图'
 photoBtn.style.cssText='position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:65;padding:12px 26px;border:0;border-radius:999px;background:#ffd185;color:#272218;font-size:16px;font-weight:700;cursor:pointer;display:none;box-shadow:0 8px 24px rgba(0,0,0,.35)'
 photoBtn.onclick=()=>photoViewer.openViewer()
 body.append(photoBtn)
 renderer.localClippingEnabled=true
 const portal=passage(scene,[room.root,garden.root,photoWall]),pine=evergreen(garden)
 const enterTree=document.createElement('button'),veil=document.createElement('div')
 enterTree.id='enter-tree';enterTree.hidden=true;enterTree.innerHTML='<kbd>Space</kbd> 进入圣诞回忆'
 veil.id='passage-light';body.append(enterTree,veil)
 let crossing=0,reverse=false,queuedResume=false,stageYaw=0,downstairs=0
 let memoryTime=0,returning=false,loading=false,travel=0
 let album:typeof import('../noel/main')|undefined
 let scope:typeof import('../noel/scope')|undefined
 const nearTree=()=>state==='room'&&home.mode!=='edit'&&!home.interaction&&!body.dataset.gate&&!walker.jumping&&walker.position().distanceTo(pine.tree.position)<2.03
 function enterMemory(){
  if(!nearTree()||photoViewer.open)return
  memoryTime=0;returning=false;change('gold')
  void import('../noel/scope').then(s=>scope=s)
 }
 enterTree.onclick=enterMemory
 function leaveMemory(){
  if(state!=='memory')return
  returning=true;memoryTime=2.16;change('gold')
 }
 async function openMemory(){
  loading=true
  try{
   scope??=await import('../noel/scope')
   if(signal.aborted)return
   scope.attach(renderer,leaveMemory)
   if(!album)album=await import('../noel/main')
   else album.resumeTree()
   if(signal.aborted){album.suspend();scope.detach();return}
   change('memory')
   veil.style.opacity='0'
  }catch(err){
   console.error(err);scope?.detach();returning=true;memoryTime=1.6
   home.ui.message('相册未能加载，请重试')
  }finally{loading=false}
 }
 const step=new V()
 let holeRadius=.9
 function planOpening(){
  const {x,z}=walker
  step.set(0,0,0)
  let best=walker.clearance(x,z,2380)
  // If necessary take a small, collision-tested step during the turn.
  for(let r=90;best<650&&r<=540;r+=90){
   for(let j=0;j<16;j++){
    const dx=Math.cos(j*Math.PI/8)*r,dz=Math.sin(j*Math.PI/8)*r
    const free=walker.clearance(x+dx,z+dz,2380)
    if(free<=best||walker.blocked(x+dx*.5,z+dz*.5))continue
    best=free;step.set(dx*.001,0,dz*.001)
   }
  }
  holeRadius=T.MathUtils.clamp(best*.001-.024,.46,.91)
 }
 function startPass(back:boolean){
  if(state!==(back?'focus':'room'))return
  if(!back){stageYaw=walker.yaw+Math.PI;planOpening()}
  body.dataset.passage=back?'up':'down'
  portal.bind()
  crossing=0;reverse=back;focus=0;closing=false
  change('portal')
 }
 let sitOffset=0,gestureClip='',gestureRestart=0,started=0,lastPose=poses.front
 const gesture=installGestureInteract(clip=>{
  if(state!=='focus')return
  gestureClip=clip;gestureRestart++;started=clock
 })
 function perform(dt:number){
  const origin=walker.position()
  const trip=state==='portal'
  if(trip)crossing=Math.min(duration,crossing+dt)
  const t=trip?crossing:duration,back=trip&&reverse
  const shift=back?1-ease(t,2.31,duration):ease(t,0,.39)
  origin.addScaledVector(step,shift)
  origin.y=surface(home.store.data,origin)
  const depth=storey+origin.y
  if(trip)sounds.cue("pass",back?"up":"down",t)
  const falling=drop(t,back,clock,depth)
  downstairs=ease(-falling.y,.12,depth-.5)
  const finish=back?ease(t,2.16,duration):1-ease(t,0,.48)
  const travelYaw=stageYaw+angleDiff(stageYaw,walker.facingYaw)*finish
  const pos=origin.clone().addScaledVector(axis,standing)
  portal.update(origin,stageYaw,clock,falling.radius*holeRadius/.91,falling.cut)
  portal.studio.shade.material.opacity=.8*(1-ease(falling.y+depth,.04,.75))
  const lower=back?1-ease(t,.5,1.45):ease(t,1.03,2.24)
  const pull=back?ease(t,.05,.6)*(1-ease(t,1.77,2.79)):ease(t,0,.51)*(1-ease(t,1.13,2.23))
  const look=back?ease(t,.03,.48)*(1-ease(t,.57,1.26)):1.03*ease(t,1.79,2.24)*(1-ease(t,2.43,2.93))
  const near=treeFocus(pos,walker.yaw)*(1-lower)
  const zoom=home.preferences.distance+1.08*near
  const dist=mix(zoom,3.46,lower)+.44*pull+.72*look
  const eyeLevel=back?ease(t,.49,.9)*(1-ease(t,1.24,1.95)):ease(t,.87,1.42)*(1-ease(t,1.7,2.03))
  const pitch=mix(mix(.35-walker.pitch*.58-.21*near,.092,lower),.025,eyeLevel)-.27*look
  const yaw=stageYaw+.022*Math.sin(clock*.52)*lower
  const delay=back?.038:.049
  // A short symmetric shutter around a delayed sample softens take-off and impact.
  let track=0
  for(let i=-4;i<=4;i++)track+=vertical(t-delay+i*.025,back,depth)*(5-Math.abs(i))/25
  const recoil=back?2:1.8
  const inertia=.069*ease(t,recoil-.04,recoil+.12)*(1-ease(t,recoil+.12,recoil+.42))
  const target=pos.clone().addScaledVector(axis,.36-.09*lower+.55*near+track-.28*(falling.y-falling.height)-inertia+.61*look)
  camera.position.copy(target).addScaledVector(dir(yaw),dist*Math.cos(pitch));camera.position.y+=dist*Math.sin(pitch)
  camera.position.y=Math.min(camera.position.y,2.49)
  camera.lookAt(target);camera.fov=50;camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()
  pos.y+=falling.height
  let pose=trip?falling.p:relaxed(clock),cmd:Playback|undefined
  let seatWeight=0,sit=0
  if(trip){
   if(reverse)pose=mixPose(lastPose,pose,ease(t,0,.44))
   blink(falling.blink)
   body.dataset.transit=t.toFixed(2)
  }else{
   const age=clock-started,name=gestureClip
   sounds.cue("show",name,age)
   const duration:Record<string,number>={走路:4,跑步:4,跳跃:1.68,挥手跳舞:6,打招呼:5.1,兴奋:6.55,起身:6.05,坐下:4.5}
   const length=duration[name]??0
   const w=ease(age,0,.32)*(1-ease(age,length-.39,length))
   if(age>length)gestureClip=''
   body.dataset.act=gestureClip
   if(name==='走路'||name==='跑步'){
    const run=Number(name==='跑步')
    sounds.gait(true,age*(run?2.38:1.94)%1,run,true)
    cmd={clip:name,gait:{phase:age*(run?2.38:1.94)%1,amount:w,run}}
   }else if(name==='坐下'){
    const u=ease(age,0,.96)*(1-ease(age,3.25,4.46))
    pose=mixPose(pose,{...poses.seated,arms:poses.front.arms,typing:0},u)
    seatWeight=ease(age,0,.68)*(1-ease(age,3.56,4.46))
    sit=u
   }else if(length){
    cmd={clip:name,blend:w,restart:gestureRestart,once:name!=='挥手跳舞'}
    pose.face={...pose.face,smile:.61+.38*w,wide:name==='跳跃'?w*.7:-w*.18,blush:w*.38,brow:[.49+w*.38,.53+w*.21]}
   }
   lastPose=pose
  }
  sitOffset=T.MathUtils.damp(sitOffset,sit,14,dt)
  pos.y-=.25*sitOffset
  const stool=portal.studio.stool
  stool.position.y=T.MathUtils.damp(stool.position.y,-.55*(1-seatWeight),16,dt)
  stool.visible=stool.position.y>-.49
  cmd??={clip:'待机',blend:0}
  cmd.performance=trip?'portal':gestureClip||'idle'
  place(pos,travelYaw,pose,clock,cmd)
  if(trip)blink(falling.blink)
  return !trip
 }
 const el=(id:string)=>hud.querySelector<HTMLElement>('#'+id)!
 const slider=el('time') as HTMLInputElement
 let state:State='room',time=0,clock=0,phase=0,gaitRun=0,amp=0,focus=0,zoom=0,closing=false,freeze=false,rate=1
 let dest=landing(home),seat:Landing|undefined,bed:Furniture|undefined,amount=0
 let approachAngle=Math.PI
 let elapsedIntro=0,held=0,arrival=arrivalAt(0,0,0)
 let prepared=false
 let restYaw=0,pov=0,visibility=1
 let viewBlend:{position:T.Vector3;quaternion:T.Quaternion;fov:number;time:number}|null=null
 let lockTipShown=false
 const eyeRotation=new T.Quaternion(),viewMatrix=new T.Matrix4()
 let lastWheel=0,armed=0,quality=Math.min(devicePixelRatio,1.5),slow=0
 let exitYaw=dest.yaw
 const axis=new V(0,1,0)
 let stopAt=8,clockAtFall=0,turnArc=0
 let actionBlend=0,lastAction:AvatarPose|null=null
 let heldMesh:T.Group|null=null,heldId=''
 function syncHeld(visible:boolean){
  const item=furnitureRuntime.held()
  if(!item||!visible){if(heldMesh)heldMesh.visible=false;if(!item)heldId='';return}
  let mesh=heldMesh
  if(!mesh||heldId!==item.id){
   if(mesh){
    scene.remove(mesh)
    mesh.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();(o.material as T.Material).dispose()}})
   }
   mesh=makeHeldMesh(item);heldMesh=mesh;mesh.traverse(o=>o.layers.enable(3));scene.add(mesh);heldId=item.id
  }
  mesh.visible=true
 }
 const pad=room.footShadow()
 const tv=television(home,actor.root,signal)
 const service=tableware(scene,actor.root,makeHeldMesh({shape:'can',color:'#bd3323'}))
 const bowlPoint=new V()
 let holdWeight=0
 const shadows=innerWidth<=760?768:1024

 const backdrop=scene.background
 const ambient=scene.children.find(c=>c instanceof T.HemisphereLight) as T.HemisphereLight
 const rim=new T.DirectionalLight(0xcbd9ff,0)
 const bounce=new T.DirectionalLight(0xffddb3,0)
 const fill=new T.DirectionalLight(0xffead4,0)
 const sky=ambient.color.clone(),floor=ambient.groundColor.clone()
 const lowerSky=new T.Color(0xbfd7ff)
 const softSky=new T.Color(0xffeee0),softFloor=new T.Color(0xfcd2bb)
 const daylight=new T.Color(0xffefdf),studioKey=new T.Color(0xffebd9)
 scene.add(rim,bounce,fill)
 const key=new T.DirectionalLight(0xffefdf,1.55)
 key.castShadow=true;key.shadow.mapSize.set(shadows,shadows)
 Object.assign(key.shadow.camera,{left:-1.7,right:1.7,bottom:-1.7,top:1.7,near:.1,far:12})
 key.shadow.camera.updateProjectionMatrix();key.shadow.normalBias=.006;key.shadow.bias=-.0003;key.shadow.radius=3
 scene.add(key,key.target)

 // Sun shadow is cached by studio(); only the small actor-following key shadow
 // is redrawn every frame while walking.
 key.shadow.camera.layers.set(3)
 actor.root.traverse(o=>o.layers.enable(3))
 const keyOffset=new V(2.45,2.4,2.1),lightRight=axis.clone().cross(keyOffset).normalize()
 const lightUp=keyOffset.clone().cross(lightRight).normalize()
 const texel=3.4/shadows
 canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault();home.ui.message('画面暂时繁忙，正在恢复…')
 },{signal})
 canvas.addEventListener('webglcontextrestored',()=>{
  sun.shadow.needsUpdate=true;renderer.shadowMap.needsUpdate=true
 },{signal})
 const ray=new T.Raycaster()
 const gaze=watchIntro(()=>({x:0,y:innerHeight*.414-innerWidth*.428,size:innerWidth}),()=>state==='focus',()=>{})
 const active=()=>state!=='resume'
 function change(s:State){
  if(state==='room'&&s!=='room'&&seat?.f?.type==='chair')cushion(home,seat,0)
  if(s!=='portal')delete body.dataset.passage
  sounds.change(s,s==="gold"?returning:reverse)
  state=s;body.dataset.world=s;home.enable(s==='room')
  body.toggleAttribute('data-tail',false)
  if(s!=='intro'){
   body.removeAttribute('data-arrival')
   for(const name of ['title','copy','note','nav'])body.style.removeProperty('--in-'+name)
  }
  camera.near=.05
  if(s!=='fall') delete body.dataset.shot
  sun.shadow.needsUpdate=true
  document.getElementById('app')!.inert=s!=='room'
  for(const node of document.querySelectorAll<HTMLElement>('#root > :not(.actor-stage)'))node.inert=s!=='resume'
  resetSkills()
  if(s==='resume'){
   gaze.reset();for(const item of world.children)item.visible=true
   renderer.setClearColor(0,0);resume.add(world);world.position.set(0,0,0);world.rotation.set(0,0,0);world.scale.setScalar(1);world.visible=true
   anchor.visible=true;anchor.position.set(0,0,0)
   canvas.style.cssText='';renderer.toneMapping=T.NoToneMapping
   armed=0;lastWheel=performance.now()
  }else{scene.add(world);home.resize()}
  if(s!=='room')home.ui.setInteractPrompt(null)
  const departing=s==='portal'&&reverse
  gesture.setVisible(s==='focus'||departing)
  if(departing)gesture.stop()
  portal.reset();delete body.dataset.transit;enterTree.hidden=true;photoWall.visible=s!=='focus'
  if(s!=='focus')delete body.dataset.act
  if(s!=='focus'){gestureClip='';photoBtn.style.display='none'}
 }
 function reset(){
  cushion(home,dest,0)
  walker.x=dest.end.x*1000;walker.z=dest.end.z*1000
  walker.face(exitYaw);walker.pitch=0;amount=focus=zoom=amp=phase=gaitRun=0;closing=false
  elapsedIntro=held=0;time=8;clock=clockAtFall+8;freeze=false;stopAt=8;change('room')
  if(savedView){home.restoreView(savedView);savedView=undefined}
  history.replaceState(history.state,'',location.pathname+location.search)
 }
 function fall(t=0,paused=false,until=8){
  if(state!=='fall')clockAtFall=elapsed()
  if(home.interaction)home.interact()
  stopAt=until
  if(home.mode!=='follow')home.setMode('follow')
  pov=0
  if(seat)cushion(home,seat,0)
  seat=bed=undefined;amount=0
  dest=landing(home);exitYaw=dest.exit
  turnArc=exitYaw-dest.yaw+Math.PI
  if(turnArc>Math.PI)turnArc-=Math.PI*2
  time=T.MathUtils.clamp(t||0,0,8);freeze=paused;change('fall')
 }
 function meet(){
  if(state!=='room'||home.mode!=='follow'||walker.jumping)return
  audio.ui('expand')
  if(home.interaction)home.interact()
  startPass(false)
 }

 function enterResume(){
  if(state==='focus'){queuedResume=true;startPass(true);return}
  if(state!=='room')return
  if(home.mode==='edit'){
   viewBlend={position:camera.position.clone(),quaternion:camera.quaternion.clone(),fov:camera.fov,time:0}
   home.setMode('follow')
   focus=0;zoom=elapsedIntro=held=0
  }
  // 坐姿镜头本来就在沙发前侧。保留实际方位，起身后直接沿短弧靠近，避免再绕到背后。
  approachAngle=Math.PI
  const standingFromSeat=state==='room'&&amount>.01&&!pov
  if(home.interaction)home.interact()
  if(standingFromSeat){
   if(seat?.f&&amount>.64){
    walker.x=seat.end.x*1000;walker.z=seat.end.z*1000
    walker.face(restYaw=seat.yaw)
   }
   const offset=camera.position.clone().sub(world.position)
   const diff=Math.atan2(offset.x,offset.z)-walker.yaw
   approachAngle=Math.atan2(Math.sin(diff),Math.cos(diff))
  }
  held=focus/orbitEnd
  closing=false;zoom=elapsedIntro=0
  arrival=arrivalAt(focus,0,held)
  window.scrollTo({top:0,behavior:'instant'})
  document.querySelector<HTMLAnchorElement>('#chapters a')?.click()
  change('intro')
 }
 el('toResume').onclick=enterResume
 el('backHome').onclick=()=>{startPass(true)}
 el('skipFilm').onclick=reset
 el('descend').onclick=()=>fall()
 el('use').onclick=()=>home.interact()
 el('play').onclick=()=>{if(state!=='fall'||time>=8)fall();else {if(time>=stopAt)stopAt=8;freeze=!freeze}}
 el('step').onclick=()=>fall(Math.min(8,time+1/60),true)
 el('replay').onclick=()=>fall()
 el('drop').onclick=()=>fall(0,false,3.8)
 el('land').onclick=()=>fall(3.25,false,5.31)
 el('rise').onclick=()=>fall(5.24,false,7.01)
 slider.oninput=()=>fall(+slider.value,true)
 el('speed').onchange=e=>rate=+(e.target as HTMLSelectElement).value
 for(const button of hud.querySelectorAll<HTMLElement>('[data-code]')){
  button.onpointerdown=e=>{button.setPointerCapture(e.pointerId);walker.key(button.dataset.code!,true)}
  button.onlostpointercapture=()=>walker.key(button.dataset.code!,false)
 }
 let touchY=0,touchArmed=false,intent=0,fresh=false
 window.addEventListener('wheel',e=>{
  if(state==='memory')return
  if(body.dataset.studio||body.hasAttribute('data-gate')||document.querySelector('dialog[open]'))return
  const now=performance.now(),gap=now-lastWheel;lastWheel=now
  if(state==='room')return
  if(active()){e.preventDefault();e.stopImmediatePropagation();return}
  if(gap>250){intent=0;fresh=!!armed && now-armed>540}
  if(e.deltaY<=0 || Math.abs(e.deltaX)>=e.deltaY || e.ctrlKey || e.metaKey)fresh=false
  if(fresh)intent+=e.deltaY*(e.deltaMode===0?1:16)
  if(armed && fresh && intent>=9){
   e.preventDefault();e.stopImmediatePropagation();fall()
  }
 },{capture:true,passive:false,signal})
 window.addEventListener('touchstart',e=>{touchY=e.touches[0].clientY;touchArmed=!body.dataset.studio&&!document.querySelector("dialog[open]")&&!!armed&&e.touches.length===1},{signal})
 window.addEventListener('touchend',e=>{if(touchArmed&&!active()&&armed&&performance.now()-armed>600&&touchY-e.changedTouches[0].clientY>70)fall()},{signal})
 window.addEventListener('keydown',e=>{
  if(tv.key(e))return
  if(state==='memory'){if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();leaveMemory()}return}
  if(e.code==='Space'&&nearTree()&&!photoViewer.open&&!document.querySelector('dialog[open]')&&!(e.target instanceof Element&&e.target.closest('input,textarea,select,[contenteditable]'))){
   e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)enterMemory();return
  }
  if(body.dataset.studio||body.hasAttribute('data-gate')||document.querySelector('dialog[open]'))return
  if(state==='room'&&e.code==='KeyP'&&!e.repeat&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&!(e.target instanceof HTMLElement&&e.target.closest('input,textarea,select,[contenteditable]'))){
   e.preventDefault();e.stopImmediatePropagation();enterResume();return
  }
  if(state==='room'&&e.code==='Space'&&photoBtn.style.display!=='none'&&!photoViewer.open){e.preventDefault();e.stopImmediatePropagation();photoViewer.openViewer();return}
  if(state==='focus'&&e.key==='Escape')startPass(true)
  if(active()&&state!=='room'&&!hud.contains(e.target as Node)){e.stopImmediatePropagation();if(['PageUp','PageDown','ArrowDown','ArrowUp',' '].includes(e.key))e.preventDefault()}
  if(state==='resume'&&armed&&!e.repeat&&['ArrowDown','PageDown'].includes(e.key)&&performance.now()-armed>550){e.preventDefault();e.stopImmediatePropagation();fall()}
 },{signal,capture:true})
 let touch:{x:number;y:number}|undefined
 const tip=document.createElement('div')
 tip.id='hover-actor';tip.textContent='点击与我互动';tip.hidden=true
 document.getElementById('app')!.append(tip)
 let pressed:PointerEvent|undefined,hoverStrength=0,probe:PointerEvent|undefined
 function hit(e:PointerEvent){
  if(body.dataset.tv||state!=='room'||home.mode!=='follow'||document.pointerLockElement||!anchor.visible||visibility<.95||body.dataset.gate)return false
  const box=canvas.getBoundingClientRect()
  ray.setFromCamera(new T.Vector2(2*(e.clientX-box.left)/box.width-1,1-2*(e.clientY-box.top)/box.height),camera)
  ray.far=15
  const actorHit=ray.intersectObject(actor.root,true).find(h=>{
   for(let o:T.Object3D|null=h.object;o;o=o.parent)if(!o.visible)return false
   return true
  })
  return !!actorHit && (ray.intersectObjects([room.furnishings,room.architecture],true)[0]?.distance??Infinity)>actorHit.distance
 }
 function hover(e?:PointerEvent){
  tip.hidden=!e;canvas.style.cursor=e?'pointer':''
  if(e){tip.style.left=Math.min(innerWidth-155,e.clientX)+'px';tip.style.top=Math.min(innerHeight-65,e.clientY)+'px'}
 }
 canvas.addEventListener('pointerdown',e=>{
  if(state!=='room'||home.mode==='edit'||e.button!==0)return
  if(hit(e)){pressed=e;e.stopImmediatePropagation();canvas.setPointerCapture(e.pointerId)}
  if(e.pointerType==='touch'){e.stopImmediatePropagation();touch={x:e.clientX,y:e.clientY}}
 },{signal,capture:true})
 canvas.addEventListener('pointermove',e=>{
  if(pressed&&Math.hypot(pressed.clientX-e.clientX,pressed.clientY-e.clientY)>6)pressed=undefined
  if(touch&&state==='room'){walker.look((e.clientX-touch.x)*2,(e.clientY-touch.y)*2);touch={x:e.clientX,y:e.clientY}}
  if(!e.buttons&&e.pointerType==='mouse')probe=e
 },{signal})
 canvas.addEventListener('pointerleave',()=>{probe=undefined;hover()},{signal})
 window.addEventListener('pointercancel',()=>{pressed=touch=undefined;hover()},{signal})
 window.addEventListener('pointerup',e=>{
  if(pressed?.pointerId===e.pointerId&&hit(e)){hover();meet()}
  pressed=touch=undefined
 },{signal})
 document.addEventListener('pointerlockchange',()=>{
  if(state!=='room'&&document.pointerLockElement)document.exitPointerLock()
  if(state==='room'&&document.pointerLockElement&&!lockTipShown){lockTipShown=true;home.ui.message('鼠标已锁定：按 Esc 释放鼠标，或按 P 进入个人履历')}
 },{signal})
 const aim=new V()
 const cameraRay=new T.Raycaster(),cameraOffset=new V(),cameraDir=new V()
 /** 跟随镜头不穿墙、不钻地板或天花板：沿视线把机位收到最近的实体之前。 */
 function avoidCamera(){
  if(state!=='room'||home.mode==='edit'||pov>.5||!room.root.visible)return
  cameraOffset.copy(camera.position).sub(aim)
  const len=cameraOffset.length()
  if(len<.001)return
  cameraDir.copy(cameraOffset).divideScalar(len)
  cameraRay.set(aim,cameraDir);cameraRay.far=len
  const hit=cameraRay.intersectObjects([room.wallsForCamera,room.furnishings],true)[0]
  // 太近的遮挡直接交给 cutaway 隐藏，否则把机位拉到人物脸上反而更难看。
  let d=len
  if(hit&&hit.distance-.14>=1.9)d=Math.min(len,hit.distance-.14)
  // 俯视到极限时相机仍在房间内，天花板不会被从外侧看穿。
  const rise=cameraDir.y*d,top=2.36-aim.y
  if(rise>top&&rise>0)d=Math.max(1.25,d*top/rise)
  camera.position.copy(aim).addScaledVector(cameraDir,d)
 }
 function frame(position:T.Vector3,yaw:number,pitch:number,distance:number,fov:number,exact=false){
  // 仅近景需要给横向肩宽留余量，漫游镜头不能退到房间外。exact 用于手势页精确构图。
  const narrow=exact?0:Math.max(0,Math.min(.58,innerHeight/innerWidth*.76-1))
  distance*=1+narrow*(1-ease(distance,1.19,2.96))
  aim.copy(position)
  camera.fov=fov;camera.aspect=innerWidth/innerHeight
  camera.position.copy(aim).addScaledVector(dir(yaw),distance*Math.cos(pitch))
  camera.position.y+=distance*Math.sin(pitch)
  avoidCamera()
  camera.lookAt(aim);camera.updateProjectionMatrix()
 }
 function match(index:number,blend:number,at:T.Vector3,yaw:number){
  const f=layout()[index],p=index?poses.float:poses.front
  if(!f?.size || blend===1)return
  const framing=actor.framing!(p.camera.height)
  const size=(framing.height+f.extra)*scale/f.size
  const center=at.clone().addScaledVector(axis,(p.camera.center[1]-framing.drop-f.extra/2)*scale)
  const angle=p.camera.pitch*Math.PI/180
  center.add(new V((innerWidth/2-f.x-f.size/2)*size,(f.y+f.size/2-innerHeight/2)*size,0).applyAxisAngle(new V(1,0,0),-angle).applyAxisAngle(axis,yaw))
  const d=1/mix(1/62,1/camera.position.distanceTo(aim),blend)
  const h=mix(innerHeight*size,2*camera.position.distanceTo(aim)*Math.tan(camera.fov*Math.PI/360),blend)
  const v=camera.position.clone().sub(aim).normalize()
  const normal=dir(yaw).multiplyScalar(Math.cos(angle)).addScaledVector(axis,Math.sin(angle)).lerp(v,blend).normalize()
  center.lerp(aim,blend);camera.position.copy(center).addScaledVector(normal,d);camera.lookAt(center)
  if(index===0)camera.near=Math.max(.05,d-2)
  camera.fov=360/Math.PI*Math.atan(h/(2*d));camera.updateProjectionMatrix()
 }
 function place(at:T.Vector3,yaw:number,p:Pose,t:number,playback?:Playback){
  pad.visible=state==='room'&&home.mode!=='edit'&&!bed&&!seat&&walker.height<.02&&pov<.6
  if(pad.visible){
   pad.position.set(at.x,at.y-standing+.003,at.z)
   pad.rotation.set(-Math.PI/2,yaw,0,'YXZ')
  }
  world.position.copy(at);world.rotation.y=yaw;world.scale.setScalar(scale);anchor.position.set(0,0,0)
  actor.apply(p,{animated:true,timeSeconds:t,target:'front',progress:1,playback})
  // Only the studio portrait rig moves with its stage. Snap in light space.
  const target=key.target.position.copy(at)
  for(const basis of [lightRight,lightUp]){
   const n=at.dot(basis)
   target.addScaledVector(basis,Math.round(n/texel)*texel-n)
  }
  const turn=state==='portal'?stageYaw*downstairs:state==='room'||state==='gold'?0:yaw
  key.position.copy(keyOffset).applyAxisAngle(axis,turn).add(target)
  fill.position.set(-1,0,3.6).applyAxisAngle(axis,turn)
  rim.position.set(-3.5,1.4,-2.1).applyAxisAngle(axis,turn)
  bounce.position.set(4.7,1.6,-3.1).applyAxisAngle(axis,turn)
 }
 function blink(weight:number){
  actor.blink?.(weight)
 }
 function treeFocus(pos:T.Vector3,yaw:number){
  const offset=pine.tree.position.clone().sub(pos)
  offset.y=0
  return (1-ease(offset.length(),2.1,4.3))*ease(offset.normalize().dot(dir(yaw)),.52,.96)
 }
 function follow(pos:T.Vector3,yaw:number){
  const near=treeFocus(pos,yaw)
  frame(pos.clone().addScaledVector(axis,.36+.55*near),yaw+Math.PI,.35-walker.pitch*.58-.21*near,home.preferences.distance+1.08*near,50)
 }
 // 登录镜头借用落座后的同一条时间轴。镜头偏移每帧从绝对机位计算，避免累计漂移。
 const lobby=!!document.getElementById('account')
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 let waiting=lobby,push=0
 function lobbyShot(dt:number){
  const entering=body.dataset.gate==='entering'
  if(entering)push=Math.min(1,push+dt/1.22)
  const k=ease(push,0,1)
  const mobile=innerWidth<=780
  const arc=reduced.matches?0:.12*Math.sin(clock*.28)*(1-k)
  camera.position.sub(aim).applyAxisAngle(axis,arc).multiplyScalar(1+(mobile?.34:.12)*(1-k)).add(aim)
  camera.lookAt(aim)
  camera.setViewOffset(innerWidth,innerHeight,innerWidth*(mobile?-.115:.165)*(1-k),innerHeight*(mobile?.201:.036)*(1-k),innerWidth,innerHeight)
  if(push===1||entering&&reduced.matches){
   camera.clearViewOffset()
   waiting=false;freeze=false
   if(reduced.matches)time=8
  }
 }
 function shot(){
  const t=time,{pos,pose,load}=performanceAt(t,dest)
  const yaw=dest.yaw,turn=ease(t,6.98,8)
  const direction=mix(yaw,exitYaw,turn)
  const view=yaw-.55*ease(t,1,3.6)+(turnArc+.55)*turn
  if(waiting){
   clockAtFall=clock-t
   pose.head[1]+=3*Math.sin(clock*.85)*(1-push)
  }
  place(pos,direction,pose,clockAtFall+t,t>=7.45?{clip:"待机",gait:{phase:0,amount:0,run:0}}:undefined)
  if(!waiting)blink(impactBlink(t))
  cushion(home,dest,load)
  const pull=ease(t,.56,2.35),near=ease(t,2.25,3.88)
  const height=.22+.008*near+.132*turn-.73*Math.sin(Math.PI*near)-1.28*pull*(1-near)-.17*ease(t,.24,.62)+.17*ease(t,.62,1.2)
  frame(pos.clone().addScaledVector(axis,height),view,.07+.92*pull-.8*near+.16*turn+.29*Math.sin(turn*Math.PI),
    3.7+7.6*pull-8.1*near-.23*turn,34+19*pull-7*near+4*turn)
  match(4,ease(t,.12,1.35),pos,yaw)
  if(t<2.55){
   resetSkills()
   const wide=innerWidth>760
   props(poses.float,clockAtFall+t,seating(poses.float,wide),wide)
   let i=0
   for(const item of world.children)if(item!==anchor){
    const k=Math.max(0,t-.38-.09*i)
    item.position.y+=k*k*(9+i*2);item.position.z-=k*i;item.rotation.z+=k*(i%2?1:-1);i++
   }
  }
  body.dataset.shot=['prepare','fall','enter','approach','land','settle','stand','handoff'][[.6,2,3.2,3.8,4.6,5.4,7].filter(v=>v<=t).length]??'handoff'
  slider.value=String(t);hud.querySelector('output')!.textContent=t.toFixed(2)+' s'
 }
 function explore(dt:number){
  const current=home.mode==='edit'?null:home.interaction
  if(current&&!amount){
   restYaw=walker.facingYaw
   if(current.type==='sit')seat=landing(home,current.furniture)
   else bed=current.furniture
  }
  amount=T.MathUtils.clamp(amount+(current?dt/(bed?3.05:1.58):-dt/(bed?3.05:1.58)),0,1)
  const before=walker.position()
  const moving=state==='room'&&!current&&!amount&&!furnitureRuntime.isBusy()&&walker.update(dt,home.preferences.speed)
  const distance=walker.position().distanceTo(before)
  // Advance by collision-resolved displacement. Turning in place must not cycle the feet.
  const stepping=moving&&!walker.jumping&&distance>1e-6
  amp=T.MathUtils.damp(amp,Number(stepping),14,dt)
  gaitRun=T.MathUtils.damp(gaitRun,Number(stepping&&walker.running),11,dt)
  if(stepping)phase=(phase+distance/strideLength(gaitRun))%1
  if(amp<.003)phase=0
  if(state==='room'){
   sounds.gait(stepping,phase,gaitRun)
   sounds.rest(current?(bed?'bed':seat?.f?.type==='chair'?'chair':'sofa'):'',amount)
  }
  const k=ease(amount,0,1)
  let pos=walker.position().addScaledVector(axis,standing+surface(home.store.data,walker.position()))
  let p:Pose=poses.front,yaw=walker.facingYaw
  if(seat){
   if(seat.f?.type==='chair'){
    cushion(home,seat,ease(amount,0,.35))
    const settle=ease(amount,.24,.96)
    const hips=seat.seat.clone().addScaledVector(axis,.098)
    const chair=structuredClone(sleepSit)
    const bend=T.MathUtils.clamp(Math.acos(T.MathUtils.clamp((hips.y-seat.f.elevation/1000-.343)/.295,-1,1))*180/Math.PI,24,83)
    chair.legs=[[-bend,-4,bend+3,-3],[-bend-2,4,bend+5,-3]]
    chair.waist[0]=5
    chair.arms.forEach((arm,i)=>{
     arm.wrist=[i?.58:-.58,.16,.40];arm.palm=[0,-1,0];arm.direction=[i?-.26:.26,-.34,1]
    })
    const forward=dir(seat.yaw),lateral=dir(seat.yaw+Math.PI/2)
    const side=Math.sign(pos.clone().sub(hips).dot(lateral))||1
    const beside=hips.clone().addScaledVector(lateral,side*(seat.f.size.w*.0005+.23))
    beside.y=pos.y
    if(pos.clone().sub(hips).dot(forward)<.04){
     // Round the chair back before shifting the hips across the seat.
     const rear=beside.clone().addScaledVector(forward,-seat.f.size.d*.0005-.38)
     if(pos.clone().sub(hips).dot(forward)<-.3)pos.lerp(rear,ease(amount,0,.21))
     pos.lerp(beside,ease(amount,.17,.41))
    }
    pos.lerp(hips,ease(amount,.32,.91))
    pos.y+=.034*Math.sin(Math.PI*settle)
    p=mixPose(poses.front,chair,settle)
   }else{
    const f=performanceAt(7.04-1.64*amount,seat)
    pos.lerp(f.pos,ease(amount,0,.63));p=f.pose
    // The manual sit settles deeper into the pad than the cinematic bounce.
    const soft=seat.f?.type==='sofa'||seat.f?.type==='armchair'
    const settle=soft?ease(amount,.68,1):0
    pos.addScaledVector(dir(seat.yaw),(seat.f?.type==='sofa'?-.169:-.067)*settle)
    pos.y-=.048*settle
    cushion(home,seat,f.load+.048*settle)
   }
   yaw=restYaw+Math.atan2(Math.sin(seat.yaw-restYaw),Math.cos(seat.yaw-restYaw))*ease(amount,0,.58)
  }else if(bed){
   const {edge,seated,lie,a,side}=sleepSpot(bed,walker.position())
   const turn=a+side*Math.PI/2,approach=ease(amount,0,.26),sit=ease(amount,.25,.48)
   const pivot=ease(amount,.51,.81),recline=ease(amount,.56,.93)
   yaw=restYaw+angleDiff(restYaw,turn)*approach-side*Math.PI/2*pivot
   edge.y=pos.y
   pos.lerp(edge,approach).lerp(seated,sit).lerp(lie,pivot)
   const lying=structuredClone(sleepLie)
   const breath=Math.sin(clock*1.43)
   lying.waist[0]=-1.2+.55*breath
   lying.arms[0].wrist[2]+=.014*breath
   if(!current)lying.head[0]+=9*Math.sin(recline*Math.PI)
   // mixPose reuses the endpoint on an exact 0/1. Never write the next
   // frame's leg correction into sleepSit, lying or poses.front.
   p={...mixPose(mixPose(p,sleepSit,sit),lying,recline)}
   const legs=ease(amount,.43,.66)
   if(!current){
    const stretch=Math.sin(Math.PI*ease(amount,.68,.98))
    p.arms=p.arms.map((arm,i)=>({...arm,wrist:[mix(arm.wrist[0],i?.98:-.94,stretch),mix(arm.wrist[1],i?.27:.76,stretch),mix(arm.wrist[2],i?-.25:.53,stretch)]})) as Pose['arms']
   }
   p.legs=p.legs.map((leg,i)=>[
    leg[0]-17*Math.sin(legs*Math.PI),leg[1],
    mix(leg[2],lying.legs[i][2],legs),leg[3]
   ]) as Pose['legs']
  }
  if(seat?.f?.type==='chair'&&amount>.71&&!furnitureRuntime.held()){
   for(const desk of home.store.data.furniture){
    if(desk.type!=='desk')continue
    const obj=room.objects.get(desk.id)
    if(obj)p=keyboardPose(p,pos,yaw,obj,desk.size.h/1000,desk.size.d/1000,clock,amount)
   }
  }
  if(amount>=.995&&home.consumeAutoEat())sun.shadow.needsUpdate=true
  if(!amount){seat=bed=undefined}
  // Blend the character into a matching hand animation while washing, eating or reaching.
  const action:AvatarPose|null=furnitureRuntime.held()&&!furnitureRuntime.isBusy()?null:furnitureRuntime.busyPose()!=='stand'?furnitureRuntime.busyPose():furnitureRuntime.gesturePose()
  if(action)lastAction=action
  actionBlend=T.MathUtils.damp(actionBlend,action?.92:0,10,dt)
  // 落座后仍可吃饭/放东西：只混合上半身，保留坐姿的腿部与坐垫接触。
  const seatedAction=!!seat&&lastAction==='reach'
  let basin:ReturnType<typeof furnitureRuntime.sinkBasin>=null
  if(actionBlend>.01&&lastAction&&lastAction!=='eat'&&(!amount&&!seat&&!bed||seatedAction)){
   let target=interactionPose(lastAction,clock)
   if(lastAction==='wash'){
    basin=furnitureRuntime.sinkBasin(furnitureRuntime.busyFurniture()??furnitureRuntime.gestureFurniture())
    if(basin){
     // 只调整渲染用站位与朝向：walker 的真实坐标始终留在合法位置，
     // 洗完手不会卡在洗手台的碰撞半径里动不了。actionBlend 负责平滑回位。
     const stand=new V(basin.center.x+basin.out.x*.44,pos.y,basin.center.z+basin.out.z*.44)
     const faceSink=Math.atan2(basin.center.x-stand.x,basin.center.z-stand.z)
     pos.lerp(stand,actionBlend)
     yaw=walker.facingYaw+angleDiff(walker.facingYaw,faceSink)*actionBlend
     washPose(target,pos,yaw,basin,clock)
    }
   }
   if(seatedAction)target={...target,legs:p.legs,root:p.root,seated:p.seated,typing:p.typing,floating:p.floating,camera:p.camera}
   p=mixPose(p,target,actionBlend)
  }
  if(state==='room')home.refreshNearby()
  if(state==='room'&&home.mode!=='edit'&&!amount&&!photoViewer.open){
   const d=walker.direction()
   photoBtn.style.display=facingPhotoWall(walker.x,walker.z,d.x,d.z)?'block':'none'
  }else photoBtn.style.display='none'
  // 两个视点共同读取 walker 的坐标和俯仰。切换反向时从上帧进度继续，不重置朝向。
  const inward=home.mode==='first'&&!amount&&state==='room'
  pov=T.MathUtils.clamp(pov+(inward?1:-1)*dt/.72,0,1)
  const u=T.MathUtils.smoothstep(pov,0,1)
  follow(pos.clone().addScaledVector(axis,walker.height*.58),walker.yaw)
  if(amount){
   const sofa=state==='room'&&seat?.f?.type==='sofa'&&home.store.data.furniture.some(f=>f.type==='portfolio-tv')
   // Reserve the space occupied by tall plants beside the end cushion.
   const tight=sofa&&home.store.data.furniture.some(f=>{
    if(f.type!=='plant')return false
    const delta=new V(f.position[0]/1000,0,f.position[1]/1000).sub(seat!.seat)
    return delta.dot(dir(seat!.yaw+Math.PI/2))<0&&delta.length()<2.32
   })
   const diff=(sofa?seat!.yaw+Math.PI+(tight?.79:1.02):yaw+(bed?1.13:.58))-walker.yaw-Math.PI
   const angle=state==='intro'?approachAngle:Math.PI+k*Math.atan2(Math.sin(diff),Math.cos(diff))
   const table=seat?.f?diningTableFor(home.store.data,seat.f):null
   const dining=table?ease(amount,.65,1):0
   const target=pos.clone().addScaledVector(axis,.36-.3*k)
   if(sofa)target.addScaledVector(dir(seat!.yaw),.68*k).addScaledVector(axis,.23*k)
   if(dining)target.addScaledVector(dir(seat!.yaw),.25*dining).addScaledVector(axis,.18*dining)
   const viewYaw=walker.yaw+angle
   const side=table&&seat?seat.yaw+Math.PI*.30:viewYaw
   frame(target,viewYaw+angleDiff(viewYaw,side)*dining,
    mix(.35-walker.pitch*.58*(1-k)+(bed?.51:.03)*k,.53,dining),
    sofa?mix(home.preferences.distance,tight?1.89:2.23,k):home.preferences.distance+.21*k+.18*dining,sofa?50+(tight?17:14)*k:50)
  }
  if(u){
   const eye=walker.position(1490+walker.height*1000)
   eyeRotation.setFromRotationMatrix(viewMatrix.lookAt(eye,eye.clone().add(walker.direction()),axis))
   camera.position.lerp(eye,u)
   camera.position.y+=.08*Math.sin(Math.PI*u)
   camera.quaternion.slerp(eyeRotation,u)
   camera.fov=mix(camera.fov,65,u)
   camera.updateProjectionMatrix()
  }
  visibility=1-ease(u,.54,.83)
  anchor.visible=visibility>0
  // 坐下或睡觉时先把既有动作完整播放到站稳。视点还在肩后移动时，先沿同一轨迹拉开。
  if(!amount && (state==='focus'||state==='intro')){
   if(!pov || (state==='intro'&&pov<.28)){
    focus=T.MathUtils.clamp(focus+(closing?-dt:dt),0,orbitEnd)
    if(state==='intro')elapsedIntro+=dt
   }
   arrival=arrivalAt(focus,elapsedIntro,held)
   const a=arrival.arc
   if(!pov){
    const curve=Math.sin(a*Math.PI)
    if(state==='focus'){
     // 手势互动页：人物居中全身，高度占画面高度 1/2，脚底对齐背景图地毯中心。
     // 人物全高 H≈1.62m，fov=50°，可见高度=2H=2*d*tan(fov/2) => d=H/tan(fov/2)≈3.48m。
     // 背景图 16:9 cover 铺满，地毯中心在图高约 85% 处；按视口宽高比算它落在画面几分之几，
     // 再把瞄准点上移 (地毯位置-0.75)*2H，使脚底（原在画面 75%）正好落在地毯中心，阴影随脚在地毯上。
     const H=1.62,fov=50,base=H/Math.tan(fov*Math.PI/360)
     const imgH=Math.max(innerHeight,innerWidth*9/16),carpetY=Math.min(.86,.5+(.85-.5)*imgH/innerHeight)
     frame(pos.clone().addScaledVector(axis,.183+(carpetY-.75)*2*H),yaw,0,base,fov,true)
    }else{
     frame(pos.clone().addScaledVector(axis,.36+.325*a),walker.yaw+approachAngle*(1-a)+angleDiff(walker.yaw,yaw)*a,
       (.35-walker.pitch*.58)*(1-a)+.034*a+.052*curve,mix(home.preferences.distance,1.5,a)-.17*curve,50-8*a)
    }
   }
   if(state==='intro'){
    zoom=arrival.lens
    if(zoom>0)match(0,1-zoom,pos,yaw)
    if(arrival.copy>0){
     body.dataset.arrival=''
     const enter=(name:string,t:number)=>body.style.setProperty('--in-'+name,String(ease(arrival.copy,t,t+.47)))
     enter('title',0);enter('copy',.12);enter('note',.26);enter('nav',.47)
    }
   }
   p=notice(p,gaze.apply(p,dt),arrival,state==='intro'?1-ease(elapsedIntro,0,.69):1,approachAngle)
   if(closing&&!focus)change('room')
  }
  if(viewBlend&&state==='intro'){
   viewBlend.time+=dt
   const k=ease(viewBlend.time,0,.92)
   camera.position.lerp(viewBlend.position,1-k)
   camera.quaternion.slerp(viewBlend.quaternion,1-k)
   camera.fov=mix(viewBlend.fov,camera.fov,k)
   camera.updateProjectionMatrix()
   if(k>=1)viewBlend=null
  }
  // Furniture and cinematic poses own the limbs until room control returns.
  const roaming=state==='room'&&!amount&&!current&&!action&&actionBlend<=.01
  const clip=walker.jumping?'跳跃':stepping?(walker.running?'跑步':'走路'):'待机'
  if(state==='room')body.dataset.motion=roaming?clip:current?.type??action??'互动'

  const playback:Playback|undefined=!roaming?undefined:walker.jumping?
   {clip,time:walker.sample,air:walker.height}:{clip,gait:{phase,amount:amp,run:gaitRun}}
  const bowl=seat&&state==='room'&&furnitureRuntime.mealBowlWorld(bowlPoint)
  const heldItem=furnitureRuntime.held(),mealTime=furnitureRuntime.mealTime()
  if(state==='room')sounds.cue('meal',bowl?(furnitureRuntime.drinking()?'drink':'eat'):furnitureRuntime.busyPose()==='wash'?'wash':'',bowl?mealTime:mealTime-2)
  const carrying=!!heldItem&&!bowl&&state==='room'&&!bed
  holdWeight=T.MathUtils.damp(holdWeight,Number(carrying),11,dt)
  const pickup=furnitureRuntime.pickupTime()
  const source=carrying&&pickup<1.24?heldItem.object.getWorldPosition(new V()):undefined
  if(source){
   const look=Math.atan2(source.x-pos.x,source.z-pos.z)+.29
   yaw+=angleDiff(yaw,look)*ease(pickup,0,.41)*(1-ease(pickup,.79,1.24))
  }
  if(bowl)p=service.pose(p,pos,yaw,bowl,mealTime,furnitureRuntime.drinking(),!!heldItem)
  else if(holdWeight>.002)p=carryPose(p,source?ease(pickup,0,.56):holdWeight,source?.clone().sub(pos).applyAxisAngle(axis,-yaw).addScaledVector(axis,.064),pickup)
  p=tv.update(p,pos,yaw,state==='room'&&seat?.f?.type==='sofa'&&!heldItem?amount:0,!!current,dt,clock)
  place(pos,yaw,p,clock,bowl?{clip:'待机',performance:'dine',blend:0}:carrying&&playback?.gait?{...playback,carry:true}:playback)
  tv.sync(yaw)
  syncHeld(visibility>.2&&carrying)
  service.sync(!!bowl&&visibility>.2,heldMesh?.visible?heldMesh:null,!!seat&&amount>.99&&visibility>.2)
  if(source&&heldMesh)service.pick(heldMesh,source,pickup)
  if(bowl)blink(ease(mealTime,3.14,3.24)*(1-ease(mealTime,3.27,3.46)))
  if(state==='intro')blink(arrival.blink)
  if(bed&&amount)blink(ease(amount,.82,.97))
 }
 const opened=new Set<T.Object3D>()
 // Camera cutaways must never remove a caster from the cached sun pass.
 function cut(root:T.Object3D){
  root.traverse(o=>{if(o.layers.isEnabled(0)){opened.add(o);o.layers.disable(0)}})
 }
 const wardrobe=(id:unknown)=>typeof id==='string'&&home.store.data.furniture.some(f=>f.id===id&&f.type==='wardrobe')
 function cutaway(){
  for(const obj of opened)obj.layers.enable(0)
  opened.clear()
  // A third-person camera can end up inside the tree beside the porch.
  if(home.mode==='follow'&&(state==='room'||state==='gold'||state==='portal')){
   const eye=world.position.clone().addScaledVector(axis,.5)
   const ray=new T.Line3(eye,camera.position)
   const hit=new V()
   for(const tree of garden.root.children){
    const radius=tree.userData.canopyRadius
    if(!radius)continue
    const center=tree.position.clone().addScaledVector(axis,radius*1.46)
    ray.closestPointToPoint(center,true,hit)
    if(hit.distanceTo(center)<radius+.25){cut(tree)}
   }
  }
  // Wardrobes are large and often sit between the follow camera and the actor.
  // Never hide them through cutaway, and clear any stale hidden state on rebuilds.
  for(const f of home.store.data.furniture)if(f.type==='wardrobe'){
   const o=room.objects.get(f.id);if(o)o.visible=true
  }
  room.ceiling.visible=home.mode!=='edit'&&camera.position.y<2.61&&state!=='fall'
  if(!room.root.visible||home.mode==='edit'||pov===1)return
  if(state!=='room')room.root.updateMatrixWorld()
  const cp=camera.position
  const usedTable=seat?.f?diningTableFor(home.store.data,seat.f)?.id:undefined
  // 相机停在柜体或桌体内部时先隐藏它，避免看到家具内侧的穿模画面。
  for(const f of home.store.data.furniture){
   if(f.wallMount||f.id===usedTable)continue
   const a=f.rotation*Math.PI/180,dx=cp.x-f.position[0]/1000,dz=cp.z-f.position[1]/1000
   const lx=Math.cos(a)*dx+Math.sin(a)*dz,lz=-Math.sin(a)*dx+Math.cos(a)*dz
   if(Math.abs(lx)>=f.size.w/2000||Math.abs(lz)>=f.size.d/2000)continue
   if(cp.y<=f.elevation/1000||cp.y>=(f.elevation+f.size.h)/1000)continue
   const o=room.objects.get(f.id)
   if(o&&!wardrobe(f.id)){cut(o)}
  }
  const side=new V(Math.cos(world.rotation.y),0,-Math.sin(world.rotation.y))
  const anchors=[world.position.clone().addScaledVector(axis,.33),
   world.position.clone().addScaledVector(axis,.68),
   world.position.clone().addScaledVector(axis,.33).addScaledVector(side,.19),
   world.position.clone().addScaledVector(axis,.33).addScaledVector(side,-.19)]
  // 主视线检查墙与家具；头肩位置的辅助射线只处理家具，避免整面墙被误隐藏。
  for(const [i,anchor] of anchors.entries()){
   const to=anchor.clone().sub(cp)
   ray.far=to.length()-.18;ray.set(cp,to.normalize())
   for(const hit of ray.intersectObjects(i?[room.furnishings]:[room.architecture,room.furnishings],true)){
    let item=hit.object
    while(item.parent&&item.parent!==room.architecture&&item.parent!==room.furnishings)item=item.parent
    const id=item.userData.furnitureId
    if(id && (id===usedTable||id===bed?.id||id===seat?.f?.id||(state==='fall'&&id===dest.f?.id)||wardrobe(id)||
      home.store.data.furniture.some(f=>f.id===id&&f.type==='plant')))continue
    cut(item)
   }
  }
 }
 // 已有存档从上次站位开始，登录镜头围绕同一人物转到跟随视角。
 let savedView:Parameters<typeof home.restoreView>[0]|undefined
 const runtime=Object.assign(home,{loadRoom(data:Parameters<typeof home.restorePlan>[0],v:typeof savedView){
  home.restorePlan(data)
  if(waiting){
   savedView=v
   if(v){home.restoreView({...v,mode:'follow'});dest=landing(home)}
   else fall(5.18,true)
  }else if(v)home.restoreView(v)
 },renderer,avatar:actor,fall,seek:(t:number)=>fall(t,true),getLanding:()=>dest})
 Object.assign(window,{roomStudio:runtime})
 walker.x=4500;walker.z=10400;walker.face(Math.PI/2)
 if(walker.blocked(walker.x,walker.z)){walker.x=dest.end.x*1000;walker.z=dest.end.z*1000;walker.face(dest.exit)}
 change('room')
 if(lobby)fall(5.18,true)
 else if(args.has('resume')||location.hash){
  change('resume')
  // 深链接可能绕过小屋首帧。预编译并在不可见的小缓冲区上传纹理、创建阴影图。
  const buffer=new T.WebGLRenderTarget(8,8)
  const offscreen=()=>{
   if(signal.aborted||state!=='resume'){buffer.dispose();return}
   const target=renderer.getRenderTarget()
   try{
    frame(dest.end.clone().addScaledVector(axis,1),dest.yaw,.45,4,58)
    room.ceiling.visible=false
    renderer.setRenderTarget(buffer);renderer.render(scene,camera)
   }finally{renderer.setRenderTarget(target);buffer.dispose()}
  }
  void renderer.compileAsync(scene,camera).then(offscreen,()=>buffer.dispose())
 }
 if(!lobby&&(args.has('fall')||debug))fall(Number(args.get('fall')||0),debug)
 return {
  busy:active,
  draw(dt:number){
   sounds.update(state,nearTree())
   if(state==='memory'||loading)return true
   if(state==='portal'&&crossing>=duration){
    change(reverse?'room':'focus')
    if(queuedResume){queuedResume=false;enterResume()}
   }
   if(state==='gold'){
    memoryTime+=returning?-dt:dt
    travel=ease(memoryTime,0,1.64)
    veil.style.opacity=String(ease(memoryTime,1,1.65))
    if(returning&&scope?.active){
     if(memoryTime>1.69)return true
     album?.suspend();scope.detach()
    }
    if(!returning&&memoryTime>=1.66){void openMemory();return true}
    if(returning&&memoryTime<=0){change('room');travel=0}
   }
   if(state==='resume'){
    const ready=canvas.dataset.pose==='float'&&canvas.dataset.settled==='true'
    if(!ready){armed=0;fresh=false}
    else if(!armed)armed=performance.now()
    body.toggleAttribute('data-tail',ready)
    return false
   }
   if(state==='intro'&&arrival.complete){change('resume');onArrival(clock);return false}
   if(state==='fall'&&time>=8&&!freeze)reset()
   clock+=dt
   if(dt>.035)slow++;else slow=Math.max(0,slow-1)
   if(slow>10){
    quality=Math.max(.72,quality*.85);slow=0

   }
   const w=Math.round(innerWidth*quality),h=Math.round(innerHeight*quality)
   if(canvas.width!==w||canvas.height!==h){renderer.setSize(w,h,false);home.resize()}
   if(canvas.style.width!=='100%')canvas.style.cssText='width:100%;height:100%;transform:none;touch-action:none'
   world.visible=home.mode!=='edit'
   visibility=1;anchor.visible=true
   if(state==='fall'&&!freeze){
    time=Math.min(stopAt,time+dt*rate)
    if(time===stopAt&&stopAt<8)freeze=true
   }
   if(state==='fall'&&!freeze){
    sounds.cue('fall','fall',time)
    if(time>=2.6)audio.setScene('home')
   }
   for(const item of world.children)if(item!==anchor)item.visible=state==='fall'&&time<2.55
   if(state!=='room'||home.mode==='edit'){pad.visible=false;service.sync(false,null)}
   let inside=false
   if(state==='portal'||state==='focus')inside=perform(dt)
   else if(state==='fall'){
    if(waiting&&savedView){
     const pos=walker.position().addScaledVector(axis,standing+surface(home.store.data,walker.position()))
     const k=ease(push,0,1)
     place(pos,walker.yaw,poses.front,clock)
     frame(pos.clone().addScaledVector(axis,.36),walker.yaw+Math.PI*k,
       mix(.08,.35-walker.pitch*.58,k),mix(2.6,home.preferences.distance,k),mix(45,50,k))
     lobbyShot(dt)
     if(!waiting)time=8
    }else{shot();if(waiting)lobbyShot(dt)}
   }
   else if(home.mode==='edit'){
    if(seat)cushion(home,seat,0)
    pov=0;seat=bed=undefined;amount=0;home.orbit.update()
   }
   else {
    explore(dt)
    if(state==='gold'){
     const tree=pine.tree.position.clone().addScaledVector(axis,1.42)
     const from=walker.position().sub(pine.tree.position).normalize()
     const end=tree.clone().addScaledVector(from,.48)
     camera.position.lerp(end,travel)
     const q=camera.quaternion.clone()
     camera.lookAt(tree);camera.quaternion.slerp(q,1-travel)
    }
   }
   enterTree.hidden=!nearTree()
   if(state==='room'||state==='gold')pine.update(clock,walker.position(),travel)
   photoWall.visible=!inside&&state!=='fall'
   if(state!=='room'||home.mode==='edit')tv.cancel()
   if(state!=='room'&&state!=='focus')syncHeld(false)
   const weatherVisible=!inside&&state!=='intro'&&state!=='fall'
   if(weatherVisible) weatherScene.update(dt)
   else if(scene.fog instanceof T.Fog){scene.fog.near=1e7;scene.fog.far=2e7}
   weatherScene.setVisible(weatherVisible)
   if(furnitureRuntime.update(dt))sun.shadow.needsUpdate=true

  if(probe){hover(hit(probe)?probe:undefined);probe=undefined}
  if(!tip.hidden&&(state!=='room'||home.mode!=='follow'||document.pointerLockElement||body.dataset.gate))hover()
  hoverStrength=mix(hoverStrength,tip.hidden?0:1,1-Math.exp(-dt*18))
  el('toResume').hidden=false
   const entering=state==='intro'
   const dissolve=entering?arrival.reveal:0
   const blur=entering?Math.max(arrival.blur,arrival.focus*.48):0
   const roomIn=inside?0:state==='fall'?ease(time,1.2,2.25):1-dissolve
   room.root.visible=roomIn>0
   scene.background=null
   const fade=inside?0:state==='fall'?ease(time,2.23,3.1):1
   garden.root.visible=fade>0
   fadeGarden(state==='fall'?fade:1)
   renderer.setClearColor(backdrop as T.Color,fade)
   const warm=ease(roomIn,0,1)
   if(weatherVisible){
    // The weather scene owns the hemisphere and sun light while we are in the room.
    rim.intensity=.14;bounce.intensity=0
    key.intensity=1.55;key.color.copy(daylight);key.shadow.intensity=1
    fill.intensity=0
   }else{
    // Fade from the current weather light instead of the old fixed room light.
    const roomLight=weatherScene.lighting
    sky.copy(roomLight.hemiSky);floor.copy(roomLight.hemiGround)
    ambient.color.copy(sky).lerp(softSky,dissolve);ambient.groundColor.copy(floor).lerp(softFloor,dissolve)
    ambient.intensity=mix(.94-.1*dissolve,roomLight.hemi,warm)
    rim.intensity=mix(2.25,.14,warm);bounce.intensity=1.95*(1-warm)
    key.intensity=mix(3.34,1.55,warm);sun.intensity=roomLight.sun*warm
    key.color.copy(daylight).lerp(studioKey,dissolve);key.shadow.intensity=1-.22*dissolve
    fill.intensity=.46*dissolve
   }
   if(roomIn<1||state==='fall') sun.shadow.needsUpdate=true
   if(weatherVisible){
    const light=home.preferences.brightness
    const currentLight=weatherScene.lighting
    ambient.intensity=currentLight.hemi*light
    sun.intensity=currentLight.sun*light
    key.intensity*=light
   }
   if(tv.power){
    ambient.intensity*=1-.46*tv.power
    sun.intensity*=1-.62*tv.power
    key.intensity*=1-.42*tv.power
   }
   room.root.position.y=state==='fall'?-12*(1-roomIn):0
   if(inside||state==='portal'){
    if(inside)renderer.setClearColor(0x132038,1)
    const w=downstairs
    ambient.color.lerp(lowerSky,w)
    ambient.intensity=mix(ambient.intensity,1.05,w);rim.intensity=mix(rim.intensity,1.3,w)
    key.intensity=mix(key.intensity,2.05,w);key.color.lerp(studioKey,w)
    bounce.intensity=mix(bounce.intensity,.63,w);sun.intensity*=1-w
    if(!inside){
     const travelDepth=standing-world.position.y
     key.shadow.intensity=1-.88*ease(travelDepth,0,.75)*(1-ease(travelDepth,2.91,3.55))
     if(w>.999&&(reverse?crossing<.1:crossing>2.62)){
      room.root.visible=garden.root.visible=photoWall.visible=false
      weatherScene.setVisible(false)
      key.shadow.intensity=1
     }
    }

   }
   if(sun.shadow.needsUpdate){
    for(const group of [room.root,garden.root,photoWall])group.traverse(o=>o.layers.enable(2))
   }
   cutaway()
   if(!prepared){
    pass.prepare(scene,camera)
    // 首次坠落会用小屋的灯组绘制履历道具，提前准备该灯组的材质程序。
    void renderer.compileAsync(scene,camera)
    void renderer.compileAsync(portal.studio.root,camera,scene)
    prepared=true
   }
   if(state==='portal'){
    renderer.render(scene,camera)
   }else if(hoverStrength>.01 || blur>0 || (visibility>0&&visibility<1)){
    // 景深开始时固定背景机位，避免匹配正交投影时远移的摄影机穿墙。
    if(blur===0 || dissolve<.01){
     world.visible=false
     pass.captureRoom(scene,camera)
     world.visible=true
    }
   garden.root.visible=room.root.visible=false
   weatherScene.setVisible(false)
    renderer.setClearColor(0,0)
    pass.portrait(scene,camera,scale,camera.position.distanceTo(world.position.clone().addScaledVector(axis,.7)),visibility,roomIn,blur,hoverStrength)
   }else renderer.render(scene,camera)
   if(waiting&&!body.hasAttribute('data-live')){
    body.dataset.live=''
    window.dispatchEvent(new Event('room-ready'))
   }
   if(state==='room'&&body.dataset.gate==='entering'){
    delete body.dataset.gate
    window.dispatchEvent(new Event('room-entered'))
   }
   canvas.dataset.pose=state;canvas.dataset.settled='true'
   return true
  },
  dispose(){
   audio.clear();audio.sleepMode(false);audio.environment(false,0,false,0,0,0,false);audio.setScene("home")
   pad.geometry.dispose();service.dispose();tv.dispose()
   if(heldMesh){scene.remove(heldMesh);heldMesh.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();(o.material as T.Material).dispose()}});heldMesh=null}
   body.removeAttribute('data-arrival');events.abort();gaze.dispose();gesture.dispose();photoBtn.remove();enterTree.remove();veil.remove();if(scope?.active){album?.suspend();scope.detach()}resume.add(world);home.dispose();Reflect.deleteProperty(window,"roomStudio");hud.remove();document.getElementById('app')?.remove()
  }
 }
}
