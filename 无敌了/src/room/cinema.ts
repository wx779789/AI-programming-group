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
function makeHeldMesh(item:TakeableItem):T.Group{
 const g=new T.Group()
 const add=(geo:T.BufferGeometry,color:string,x=0,y=0,z=0,rx=0)=>{
  const mesh=new T.Mesh(geo,new T.MeshStandardMaterial({color,roughness:.68}))
  mesh.position.set(x,y,z);mesh.rotation.x=rx;mesh.castShadow=true;mesh.receiveShadow=true
  g.add(mesh);return mesh
 }
 switch(item.shape){
  case 'can': add(new T.CylinderGeometry(.035,.035,.12,14),item.color,0,.06);add(new T.CylinderGeometry(.032,.032,.008,14),'#d9d9d9',0,.124);break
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
// 一口饭的周期：从碗边抬起、送到嘴边停一下咀嚼，再放回碗边。
function biteLift(t:number){
 const u=((t*.52)%1+1)%1
 if(u<.50)return T.MathUtils.smootherstep(u,0,.50)
 if(u<.68)return 1
 return 1-T.MathUtils.smootherstep(u,.68,1)
}
function interactionPose(kind:AvatarPose,t:number,lift=biteLift(t)):Pose{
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
 }else if(kind==='eat'){
  // arms[0] 是角色右手（骨骼 RightHand）：手指顺着筷子方向，从夹菜到送饭到嘴边自然抬起。
  const chew=Math.max(0,Math.sin(t*13))
  p.waist=[6+2*lift,0,0];p.head=[8+4*(1-lift),3*Math.sin(t*1.1),0]
  p.arms[0]={wrist:[-.52+.32*lift,.62+.42*lift,.72-.06*lift],elbowPole:[-.88,-.42,-.42],
   direction:[.15+.05*lift,.85+.12*lift,.50-.74*lift],palm:[.30,-.86,.35],point:0,curl:.66}
  p.arms[1]={wrist:[.40,.40+.04*lift,.68],elbowPole:[.74,-.46,-.48],
   direction:[-.18,-.18,.96],palm:[-.25,-.92,.30],point:0,curl:.46}
  p.face={...p.face,smile:.52,jaw:Math.min(.72,.40*T.MathUtils.smootherstep(lift,.45,.92)+.24*chew*lift)}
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
 p.root[0]=-90;p.head=[9,12,4];p.legs=[[0,-4,0,0],[0,4,0,0]]
 p.face={...p.face,smile:.24,jaw:.01}
 for(const [i,arm] of p.arms.entries())arm.wrist=[(i?1:-1)*.24,.66,.54]
 return p
})()
/** 床沿点位：从当前站位沿床局部轴找到矩形边界，再退回一点，保证不穿过床体。 */
function sleepSpot(bed:Furniture,from:T.Vector3){
 const rot=bed.rotation*Math.PI/180
 const lie=new V(bed.position[0]/1000,.937+bed.elevation/1000,bed.position[1]/1000)
 const axisX=new V(Math.cos(rot),0,Math.sin(rot)),axisZ=dir(-rot)
 const dx=from.x-lie.x,dz=from.z-lie.z
 const lx=Math.cos(rot)*dx+Math.sin(rot)*dz,lz=-Math.sin(rot)*dx+Math.cos(rot)*dz
 const span=Math.hypot(lx,lz)||1
 const t=Math.min((bed.size.w/2000)/Math.max(Math.abs(lx),1e-6),(bed.size.d/2000)/Math.max(Math.abs(lz),1e-6))
 const outward=Math.min(t,1)+.10/span
 const edge=lie.clone().addScaledVector(axisX,lx*outward).addScaledVector(axisZ,lz*outward)
 return {lie,foot:axisZ,inside:axisX.clone().multiplyScalar(-lx/span).addScaledVector(axisZ,-lz/span),edge}
}
type State='room'|'focus'|'intro'|'resume'|'fall'
type Layout={x:number;y:number;size:number;extra:number}
export function cinema(renderer:T.WebGLRenderer,pass:ReturnType<typeof lightPass>,resume:T.Scene,world:T.Group,anchor:T.Group,actor:Actor,
 props:ReturnType<typeof createProps>,layout:()=>Layout[],elapsed:()=>number,onArrival:(clock:number)=>void){
 const home=studio(renderer),{walker,camera,scene,room,sun,garden,weatherScene,furnitureRuntime}=home
 const gardenMaterials=new Set<T.Material>()
 garden.root.traverse(item=>{
  if(item instanceof T.Mesh)for(const material of [item.material].flat())gardenMaterials.add(material)
 })
 let gardenFadeBase:{material:T.Material;transparent:boolean;opacity:number}[]|null=null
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
 // 互动页背景：样式图同款写实客厅图作背景层（全屏 cover 平面），人物站在地毯中心。
 // 背景图用 DOM 层 cover 铺满整个视口（含底部），画布透明叠在其上，开始按钮叠背景上。
 const focusBg=document.createElement('div')
 focusBg.style.cssText=`position:fixed;inset:0;z-index:4;display:none;background:url(${import.meta.env.BASE_URL}interact-bg.webp) center/cover no-repeat`
 body.append(focusBg)
 const focusBackdrop=(()=>{
  const g=new T.Group();g.visible=false
  // 脚下柔和椭圆阴影，贴合背景地毯透视
  const shTex=(()=>{const c=document.createElement('canvas');c.width=c.height=256
   const x=c.getContext('2d')!,gr=x.createRadialGradient(128,128,10,128,128,128)
   gr.addColorStop(0,'rgba(60,40,20,.45)');gr.addColorStop(.6,'rgba(60,40,20,.22)');gr.addColorStop(1,'rgba(60,40,20,0)')
   x.fillStyle=gr;x.fillRect(0,0,256,256);return new T.CanvasTexture(c)})()
  const blob=new T.Mesh(new T.PlaneGeometry(1.15,.5),new T.MeshBasicMaterial({map:shTex,transparent:true,depthWrite:false}))
  blob.rotation.x=-Math.PI/2;blob.position.set(0,.012,2.7);blob.name='blob';g.add(blob)
  const warm=new T.PointLight(0xffd9ae,10,10,1.6);warm.position.set(0,2.6,2.4);g.add(warm)
  scene.add(g);return g
 })()
 // 手势互动：focus 页上方提示条+下方开始按钮+右下预览，驱动 Q版原生 7 动作。
 let gestureClip='',gestureRestart=0,gestureUntil=0
 const gesture=installGestureInteract(clip=>{
  gestureClip=clip;gestureRestart++
  const dur:Record<string,number>={'跳跃':2167,'打招呼':5083,'兴奋':6542,'起身':6042}
  gestureUntil=dur[clip]?performance.now()+dur[clip]:Infinity // 一次性动作播完回静止；走路/挥手跳舞原地循环到下个手势，1指静止站立
 })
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
 function syncHeld(pos:T.Vector3,yaw:number,visible:boolean){
  const item=furnitureRuntime.held()
  if(!item||!visible){if(heldMesh)heldMesh.visible=false;heldId='';return}
  let mesh=heldMesh
  if(!mesh||heldId!==item.id){
   if(mesh){
    scene.remove(mesh)
    mesh.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();(o.material as T.Material).dispose()}})
   }
   mesh=makeHeldMesh(item);heldMesh=mesh;scene.add(mesh);heldId=item.id
  }
  mesh.visible=true
  const right=new V(Math.cos(yaw),0,-Math.sin(yaw))
  mesh.position.copy(pos).addScaledVector(right,.22).addScaledVector(dir(yaw),.40).addScaledVector(axis,-.12)
  mesh.rotation.set(0,yaw,0)
 }
 // 吃饭时角色右手握着的筷子与夹起的饭菜，随动画从碗边送到嘴边。
 const utensil=new T.Group();utensil.name='eating-chopsticks';scene.add(utensil)
const chopMat=new T.MeshStandardMaterial({color:'#d9b382',roughness:.55})
const foodMat=new T.MeshStandardMaterial({color:'#f2e3c2',roughness:.82})
const stickGeo=new T.CylinderGeometry(.0055,.0038,1,8)
const stickA=new T.Mesh(stickGeo,chopMat),stickB=new T.Mesh(stickGeo,chopMat)
const foodBite=new T.Mesh(new T.SphereGeometry(.015,10,8),foodMat)
 utensil.add(stickA,stickB,foodBite);utensil.visible=false
 const handP=new V(),mouthP=new V(),bowlP=new V(),tipP=new V(),gripP=new V(),gripOffset=new V(-.05*scale,.01*scale,.22*scale),utensilDir=new V(),utensilUp=new V(0,1,0),handQuat=new T.Quaternion()
 function syncUtensil(visible:boolean,lift:number,yaw:number){
  if(!visible){utensil.visible=false;return}
  const hand=actor.root.getObjectByName('RightHand'),head=actor.root.getObjectByName('Head')
  const bowl=furnitureRuntime.mealBowlWorld(bowlP)
  if(!hand||!head||!bowl){utensil.visible=false;return}
  hand.getWorldPosition(handP);hand.getWorldQuaternion(handQuat);head.getWorldPosition(mouthP)
  mouthP.addScaledVector(dir(yaw),.12).addScaledVector(axis,-.035)
  bowlP.y+=.035
  tipP.copy(bowlP).lerp(mouthP,lift)
  // 筷子从虎口（拇指与食指之间）伸出，不插进掌心或手背。
  gripP.copy(gripOffset).applyQuaternion(handQuat).add(handP)
  utensilDir.copy(tipP).sub(gripP)
  const dist=utensilDir.length()
  if(dist<.05||dist>.42){utensil.visible=false;return}
  const len=T.MathUtils.clamp(dist,.12,.26)
  utensil.visible=true
  utensil.position.copy(gripP)
  utensil.quaternion.setFromUnitVectors(utensilUp,utensilDir.normalize())
  stickA.position.set(-.005,len/2,0);stickA.scale.set(1,len,1);stickA.rotation.z=.035
  stickB.position.set(.005,len/2,0);stickB.scale.set(1,len,1);stickB.rotation.z=-.035
  foodBite.position.set(0,len,0);foodBite.visible=lift>.08
 }
 const shadows=innerWidth<=760?512:768

 const backdrop=scene.background
 const ambient=scene.children.find(c=>c instanceof T.HemisphereLight) as T.HemisphereLight
 const rim=new T.DirectionalLight(0xcbd9ff,0)
 const bounce=new T.DirectionalLight(0xffddb3,0)
 const fill=new T.DirectionalLight(0xffead4,0)
 const sky=ambient.color.clone(),floor=ambient.groundColor.clone()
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
 home.orbit.addEventListener('change',()=>{sun.shadow.needsUpdate=true})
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
  gesture.setVisible(s==='focus');focusBg.style.display=s==='focus'?'block':'none';photoWall.visible=s!=='focus'
  if(s==='focus')gestureClip='' // 刚进入互动页直接静止站立，不播待机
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
  if(state!=='room'||home.mode==='edit')return
  if(home.interaction)home.interact()
  approachAngle=Math.PI;closing=false;zoom=elapsedIntro=held=0;focus=orbitEnd;arrival=arrivalAt(focus,0,1);change('focus') // 直接进互动页，不旋转镜头
 }

 function enterResume(){
  if(state!=='room'&&state!=='focus')return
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
 el('backHome').onclick=()=>{if(state==='focus'){focus=0;change('room')}else closing=true}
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
  if(body.dataset.studio||body.hasAttribute('data-gate')||document.querySelector('dialog[open]'))return
  if(state==='room'&&e.code==='KeyP'&&!e.repeat&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&!(e.target instanceof HTMLElement&&e.target.closest('input,textarea,select,[contenteditable]'))){
   e.preventDefault();e.stopImmediatePropagation();enterResume();return
  }
  if(state==='room'&&e.code==='Space'&&photoBtn.style.display!=='none'&&!photoViewer.open){e.preventDefault();e.stopImmediatePropagation();photoViewer.openViewer();return}
  if(state==='focus'&&e.key==='Escape')closing=true
  if(active()&&state!=='room'&&!hud.contains(e.target as Node)){e.stopImmediatePropagation();if(['PageUp','PageDown','ArrowDown','ArrowUp',' '].includes(e.key))e.preventDefault()}
  if(state==='resume'&&armed&&!e.repeat&&['ArrowDown','PageDown'].includes(e.key)&&performance.now()-armed>550){e.preventDefault();e.stopImmediatePropagation();fall()}
 },{signal,capture:true})
 let touch:{x:number;y:number}|undefined
 const tip=document.createElement('div')
 tip.id='hover-actor';tip.textContent='点击与我互动';tip.hidden=true
 document.getElementById('app')!.append(tip)
 let pressed:PointerEvent|undefined,hoverStrength=0,probe:PointerEvent|undefined
 function hit(e:PointerEvent){
  if(state!=='room'||home.mode!=='follow'||document.pointerLockElement||!anchor.visible||visibility<.95||body.dataset.gate)return false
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
  world.position.copy(at);world.rotation.y=yaw;world.scale.setScalar(scale);anchor.position.set(0,0,0)
  actor.apply(p,{animated:true,timeSeconds:t,target:'front',progress:1,playback})
  key.target.position.copy(at);key.position.copy(at).add(new V(2.45,2.4,2.1).applyAxisAngle(axis,yaw))
  fill.position.set(-1,0,3.6).applyAxisAngle(axis,yaw)
  rim.position.set(-3.5,1.4,-2.1).applyAxisAngle(axis,yaw)
  bounce.position.set(4.7,1.6,-3.1).applyAxisAngle(axis,yaw)
 }
 function blink(weight:number){
  actor.blink?.(weight)
 }
 function follow(pos:T.Vector3,yaw:number){
  frame(pos.clone().addScaledVector(axis,.36),yaw+Math.PI,.35-walker.pitch*.58,home.preferences.distance,50)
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
  amount=T.MathUtils.clamp(amount+(current?dt/(bed?2.35:1.58):-dt/(bed?2.35:1.58)),0,1)
  const before=walker.position()
  const moving=state==='room'&&!current&&!amount&&!furnitureRuntime.isBusy()&&walker.update(dt,home.preferences.speed)
  const distance=walker.position().distanceTo(before)
  // Advance by collision-resolved displacement. Turning in place must not cycle the feet.
  const stepping=moving&&!walker.jumping&&distance>1e-6
  amp=T.MathUtils.damp(amp,Number(stepping),14,dt)
  gaitRun=T.MathUtils.damp(gaitRun,Number(stepping&&walker.running),11,dt)
  if(stepping)phase=(phase+distance/strideLength(gaitRun))%1
  if(amp<.003)phase=0
  const k=ease(amount,0,1)
  let pos=walker.position().addScaledVector(axis,standing+surface(home.store.data,walker.position()))
  let p:Pose=poses.front,yaw=walker.facingYaw
  if(seat){
   const f=performanceAt(7.04-1.64*amount,seat)
   pos.lerp(f.pos,ease(amount,0,.63));p=f.pose;cushion(home,seat,f.load)
   yaw=restYaw+Math.atan2(Math.sin(seat.yaw-restYaw),Math.cos(seat.yaw-restYaw))*ease(amount,0,.58)
  }else if(bed){
   // 走到床沿 → 坐下 → 躺平，三段各自缓动，身体不会穿过床垫或一下子倒下。
   const {lie,foot,inside,edge}=sleepSpot(bed,walker.position())
   const a=-bed.rotation*Math.PI/180
   const s1=ease(amount,0,.30),s2=ease(amount,.30,.60),s3=ease(amount,.60,1)
   yaw=restYaw+angleDiff(restYaw,a)*ease(amount,0,.34)
   const stand=pos.clone()
   const atEdge=edge.clone();atEdge.y=stand.y
   const seated=atEdge.clone().addScaledVector(inside,.19);seated.y=.80
   const lying=lie.clone().addScaledVector(foot,-.10)
   pos.copy(stand).lerp(atEdge,s1).lerp(seated,s2).lerp(lying,s3)
   pos.y+=.055*Math.sin(Math.PI*ease(amount,.25,.98))
   p=mixPose(mixPose(p,sleepSit,s2),sleepLie,s3)
  }
  if(amount>=.995&&home.consumeAutoEat())sun.shadow.needsUpdate=true
  if(!amount){seat=bed=undefined}
  // Blend the character into a matching hand animation while washing, eating or reaching.
  const action:AvatarPose|null=furnitureRuntime.busyPose()!=='stand'?furnitureRuntime.busyPose():furnitureRuntime.gesturePose()
  if(action)lastAction=action
  actionBlend=T.MathUtils.damp(actionBlend,action?.92:0,10,dt)
  // 落座后仍可吃饭/放东西：只混合上半身，保留坐姿的腿部与坐垫接触。
  const seatedAction=!!seat&&(lastAction==='eat'||lastAction==='reach')
  let basin:ReturnType<typeof furnitureRuntime.sinkBasin>=null
  if(actionBlend>.01&&lastAction&&(!amount&&!seat&&!bed||seatedAction)){
   const lift=biteLift(clock)
   let target=interactionPose(lastAction,clock,lift)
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
  if(state==='room'&&home.mode!=='edit'&&!photoViewer.open){
   const d=walker.direction()
   photoBtn.style.display=facingPhotoWall(walker.x,walker.z,d.x,d.z)?'block':'none'
  }else photoBtn.style.display='none'
  // 两个视点共同读取 walker 的坐标和俯仰。切换反向时从上帧进度继续，不重置朝向。
  const inward=home.mode==='first'&&!amount&&state==='room'
  pov=T.MathUtils.clamp(pov+(inward?1:-1)*dt/.72,0,1)
  const u=T.MathUtils.smoothstep(pov,0,1)
  follow(pos.clone().addScaledVector(axis,walker.height*.58),walker.yaw)
  if(amount){
   const diff=yaw-walker.yaw-Math.PI+(bed?1.13:.58)
   const angle=state==='intro'?approachAngle:Math.PI+k*Math.atan2(Math.sin(diff),Math.cos(diff))
   frame(pos.clone().addScaledVector(axis,.36-.3*k),walker.yaw+angle,.35-walker.pitch*.58*(1-k)+(bed?.51:.03)*k,home.preferences.distance+.21*k,50)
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
  const gestureActive=state==='focus'&&!!gestureClip&&performance.now()<gestureUntil
  const playback:Playback|undefined=gestureActive?{clip:gestureClip,restart:gestureRestart}
   :state==='focus'?{clip:'静止'}
   :!roaming?undefined:walker.jumping?
   {clip,time:walker.sample,air:walker.height}:{clip,gait:{phase,amount:amp,run:gaitRun}}
  // 互动页背景跟随人物站位，始终在人物身后铺满画面；进出 focus 时与原房间交叉显隐。
  if(state==='focus'){
   const back=camera.position.clone().sub(pos);back.y=0;back.normalize()
   focusBackdrop.position.copy(pos).addScaledVector(back,-2.7);focusBackdrop.position.y=pos.y-.627
   focusBackdrop.lookAt(camera.position.x,focusBackdrop.position.y,camera.position.z)
   focusBackdrop.visible=true;photoWall.visible=false
   room.root.visible=false;garden.root.visible=false
  }else{focusBackdrop.visible=false;photoWall.visible=true;if(state==='room'){room.root.visible=true;garden.root.visible=true}}
  place(pos,yaw,p,clock,playback)
  syncHeld(pos,yaw,visibility>.2&&state!=='intro')
  syncUtensil(visibility>.2&&furnitureRuntime.busyPose()==='eat'&&!furnitureRuntime.held(),biteLift(clock),yaw)
  if(state==='intro')blink(arrival.blink)
  if(bed&&amount)blink(ease(amount,.55,.9))
 }
 const opened=new Set<T.Object3D>()
 const wardrobe=(id:unknown)=>typeof id==='string'&&home.store.data.furniture.some(f=>f.id===id&&f.type==='wardrobe')
 function cutaway(){
  for(const obj of opened)obj.visible=true
  opened.clear()
  // Wardrobes are large and often sit between the follow camera and the actor.
  // Never hide them through cutaway, and clear any stale hidden state on rebuilds.
  for(const f of home.store.data.furniture)if(f.type==='wardrobe'){
   const o=room.objects.get(f.id);if(o)o.visible=true
  }
  room.ceiling.visible=home.mode!=='edit'&&camera.position.y<2.61&&state!=='fall'
  if(!room.root.visible||home.mode==='edit'||pov===1)return
  if(state!=='room')room.root.updateMatrixWorld()
  const cp=camera.position
  // 相机停在柜体或桌体内部时先隐藏它，避免看到家具内侧的穿模画面。
  for(const f of home.store.data.furniture){
   if(f.wallMount)continue
   const a=f.rotation*Math.PI/180,dx=cp.x-f.position[0]/1000,dz=cp.z-f.position[1]/1000
   const lx=Math.cos(a)*dx+Math.sin(a)*dz,lz=-Math.sin(a)*dx+Math.cos(a)*dz
   if(Math.abs(lx)>=f.size.w/2000||Math.abs(lz)>=f.size.d/2000)continue
   if(cp.y<=f.elevation/1000||cp.y>=(f.elevation+f.size.h)/1000)continue
   const o=room.objects.get(f.id)
   if(o&&!wardrobe(f.id)){opened.add(o);o.visible=false}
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
    if(id && (id===bed?.id||id===seat?.f?.id||(state==='fall'&&id===dest.f?.id)||wardrobe(id)||
      home.store.data.furniture.some(f=>f.id===id&&f.type==='plant')))continue
    opened.add(item);item.visible=false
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
    if(key.shadow.mapSize.width>512){
     key.shadow.mapSize.set(512,512);key.shadow.map?.dispose();key.shadow.map=null
    }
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
   for(const item of world.children)if(item!==anchor)item.visible=state==='fall'&&time<2.55
   if(state!=='room'||home.mode==='edit')syncUtensil(false,0,0)
   if(state==='fall'){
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
   else explore(dt)
   if(state!=='room'&&state!=='focus')syncHeld(walker.position(),walker.yaw,false)
   const weatherVisible=state==='room'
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
   const roomIn=state==='focus'?0:state==='fall'?ease(time,1.2,2.25):1-dissolve
   room.root.visible=roomIn>0
   scene.background=null
   const fade=state==='focus'?0:state==='fall'?ease(time,2.23,3.1):1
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
   room.root.position.y=state==='fall'?-12*(1-roomIn):0
   cutaway()
   if(!prepared){
    pass.prepare(scene,camera)
    // 首次坠落会用小屋的灯组绘制履历道具，提前准备该灯组的材质程序。
    void renderer.compileAsync(scene,camera)
    prepared=true
   }
   if(hoverStrength>.01 || blur>0 || (visibility>0&&visibility<1)){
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
   if(heldMesh){scene.remove(heldMesh);heldMesh.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();(o.material as T.Material).dispose()}});heldMesh=null}
   body.removeAttribute('data-arrival');events.abort();gaze.dispose();gesture.dispose();photoBtn.remove();focusBg.remove();resume.add(world);home.dispose();Reflect.deleteProperty(window,"roomStudio");hud.remove();document.getElementById('app')?.remove()
  }
 }
}
