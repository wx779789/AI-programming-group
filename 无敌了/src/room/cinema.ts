import * as T from 'three'
import {seating} from '../character/seat'
import {watchIntro} from '../character/gaze'
import type { lightPass } from '../character/lightPass'
import {arrivalAt,notice,orbitEnd} from './arrival'
import {studio} from './main'
import {impactBlink,landing,performanceAt,ease,dir,cushion,scale,standing,surface,stride,type Landing} from './motion'
import {poses,type Pose} from '../character/poses'
import {strideLength} from '../character/gait'
import type {Playback} from '../character/native'
import type {Actor} from '../character/adapter'
import type {createProps} from '../character/props'
import type {Furniture} from './state/model'
const V=T.Vector3, mix=T.MathUtils.lerp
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
 <div id="touchWalk"><button data-code="KeyA">←</button><button data-code="KeyW">↑</button><button data-code="KeyS">↓</button><button data-code="KeyD">→</button><button data-code="Space">跳</button><button id="use">互动</button></div>
 <div id="scrub" ${debug?'':'hidden'}><button id="play">播放 / 暂停</button><button id="step">+1 帧</button><button id="replay">重播</button><button id="drop">下坠</button><button id="land">落座</button><button id="rise">起身</button><select id="speed"><option>1</option><option>0.5</option><option>0.25</option></select><input aria-label="时间轴" type="range" id="time" min="0" max="8" step=".001"><output></output></div>`
 body.append(hud)
 const el=(id:string)=>hud.querySelector<HTMLElement>('#'+id)!
 const slider=el('time') as HTMLInputElement
 let state:State='room',time=0,clock=0,phase=0,amp=0,focus=0,zoom=0,closing=false,freeze=false,rate=1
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
 let facing=walker.yaw,runZoom=0,gaitPhase=0,gaitRun=0,gesture='',sequence=0,expires=0
 let turnStart=0,turnFrom=0
 const panel=document.createElement('dialog')
 panel.className='action-picker'
 panel.innerHTML='<strong>人物动作</strong><button aria-label="关闭">×</button>'+['打招呼','挥手跳舞','兴奋','待机','起身'].map((name,i)=>'<button data-clip="'+name+'">'+['☀','♫','✦','◌','↑'][i]+'　'+name+'</button>').join('')
 body.append(panel)
 signal.addEventListener('abort',()=>panel.remove())
 const picker=()=>{
  if(body.dataset.gate||state!=='room'||amount||home.mode==='edit'||walker.jumping||document.querySelector('dialog[open]'))return
  document.exitPointerLock?.();walker.clear();panel.showModal()
 }
 panel.onclick=e=>{
  const button=(e.target as HTMLElement).closest('button')
  if(!button)return
  panel.close()
  if(button.dataset.clip){
   gesture=button.dataset.clip;sequence++
   if(home.mode==='first')home.setMode('follow')
   turnStart=clock;turnFrom=facing
   expires=clock+.68+({'打招呼':5.08,'挥手跳舞':3.5,'兴奋':6.54,'起身':6.04}[gesture]??0)
  }
 }
 window.addEventListener('avatar-actions',picker,{signal})
 window.addEventListener('keydown',e=>{
  if(e.code==='KeyQ'&&!e.repeat&&!(e.target as Element)?.closest?.('input,textarea,[contenteditable]'))picker()
  if(panel.open&&['KeyW','KeyA','KeyS','KeyD','Space'].includes(e.code))panel.close()
 },{signal,capture:true})
 const axis=new V(0,1,0)
 let stopAt=8,clockAtFall=0,turnArc=0,back=1
 const shadows=innerWidth<=760?512:1024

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

 sun.shadow.autoUpdate=false;sun.shadow.needsUpdate=true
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
 }
 function reset(){
  cushion(home,dest,0)
  walker.x=dest.end.x*1000;walker.z=dest.end.z*1000
  facing=walker.yaw=exitYaw;walker.pitch=0;amount=focus=zoom=amp=0;closing=false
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
  if(walker.jumping||state!=='room'||home.mode==='edit')return
  if(home.interaction)home.interact()
  approachAngle=Math.PI;closing=false;zoom=elapsedIntro=held=0;change('focus')
 }

 function enterResume(){
  if(walker.jumping||state!=='room'&&state!=='focus')return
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
    walker.yaw=restYaw=seat.yaw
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
 el('backHome').onclick=()=>{closing=true}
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
  if(state==='focus'&&e.key==='Escape')closing=true
  if(active()&&state!=='room'&&!hud.contains(e.target as Node)){e.stopImmediatePropagation();if(['PageUp','PageDown','ArrowDown','ArrowUp',' '].includes(e.key))e.preventDefault()}
  if(state==='resume'&&armed&&!e.repeat&&['ArrowDown','PageDown'].includes(e.key)&&performance.now()-armed>550){e.preventDefault();e.stopImmediatePropagation();fall()}
 },{signal,capture:true})
 let touch:{x:number;y:number}|undefined
 const tip=document.createElement('div')
 tip.id='hover-actor';tip.textContent='点击与我互动';tip.hidden=true
 document.getElementById('app')!.append(tip)
 let pressed:PointerEvent|undefined,hoverStrength=0,probe:PointerEvent|undefined
 const targets=Object.entries({Head:.29,HeadTop_End:.205,Spine2:.235,Spine:.205,Hips:.2,LeftLeg:.115,RightLeg:.115,LeftForeArm:.1,RightForeArm:.1})
  .map(([name,r])=>[actor.root.getObjectByName('mixamorig'+name)!,r] as const)
 function hit(e:PointerEvent){
  if(walker.jumping||state!=='room'||home.mode!=='follow'||document.pointerLockElement||!anchor.visible||visibility<.95||body.dataset.gate)return false
  const box=canvas.getBoundingClientRect()
  ray.setFromCamera(new T.Vector2(2*(e.clientX-box.left)/box.width-1,1-2*(e.clientY-box.top)/box.height),camera)
  ray.far=15
  // 按骨骼命中，避免每次移鼠标都重新蒙皮并扫描 26 万个三角面。
  const point=new V(),sphere=new T.Sphere()
  let distance=Infinity
  for(const [joint,r] of targets){
   joint.getWorldPosition(sphere.center);sphere.radius=r
   if(ray.ray.intersectSphere(sphere,point))distance=Math.min(distance,point.distanceTo(camera.position))
  }
  if(!Number.isFinite(distance))return false
  ray.far=distance
  return !ray.intersectObjects([room.furnishings,room.architecture],true).some(h=>{
   for(let o:T.Object3D|null=h.object;o;o=o.parent)if(!o.visible)return false
   return true
  })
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
 function frame(position:T.Vector3,yaw:number,pitch:number,distance:number,fov:number){
  // 仅近景需要给横向肩宽留余量，漫游镜头不能退到房间外。
  const narrow=Math.max(0,Math.min(.58,innerHeight/innerWidth*.76-1))
  distance*=1+narrow*(1-ease(distance,1.19,2.96))
  aim.copy(position)
  camera.fov=fov;camera.aspect=innerWidth/innerHeight
  camera.position.copy(aim).addScaledVector(dir(yaw),distance*Math.cos(pitch))
  camera.position.y+=distance*Math.sin(pitch)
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
  frame(pos.clone().addScaledVector(axis,.36),yaw+Math.PI,.35-walker.pitch*.58,home.preferences.distance+.37*runZoom,50)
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
  place(pos,direction,pose,clockAtFall+t,t>=7.45?{clip:'待机',gait:{phase:0,amount:0,run:0}}:{clip:'待机',blend:0})
  if(!waiting)blink(impactBlink(t))
  cushion(home,dest,load)
  const pull=ease(t,.56,2.35),near=ease(t,2.25,3.88)
  const height=.22+.008*near+.292*turn-.73*Math.sin(Math.PI*near)-1.28*pull*(1-near)-.17*ease(t,.24,.62)+.17*ease(t,.62,1.2)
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
   restYaw=walker.yaw
   if(current.type==='sit')seat=landing(home,current.furniture)
   else bed=current.furniture
  }
  amount=T.MathUtils.clamp(amount+(current?dt:-dt)/1.58,0,1)
  const before=walker.position()
   const moving=!current&&!amount&&!furnitureRuntime.isBusy()&&walker.update(dt,home.preferences.speed)
  const delta=walker.position().sub(before),distance=delta.length()
  if(moving)back=delta.dot(dir(walker.yaw))<0?-1:1
  amp=T.MathUtils.damp(amp,moving?1:0,14,dt);phase+=Math.min(.55,distance*6.3)
  gaitRun=T.MathUtils.damp(gaitRun,Number(walker.running&&moving),11,dt)
  if(moving&&!walker.jumping)gaitPhase=(gaitPhase+distance/strideLength(gaitRun))%1
  if(amp<.003)gaitPhase=0
  const k=ease(amount,0,1)
  let pos=walker.position().addScaledVector(axis,standing+walker.floorOffset+surface(home.store.data,walker.position()))
  let p=stride(phase,amp,back),yaw=walker.yaw
  if(seat){
   const f=performanceAt(7.04-1.64*amount,seat)
   pos.lerp(f.pos,ease(amount,0,.63));p=f.pose;cushion(home,seat,f.load)
   yaw=restYaw+Math.atan2(Math.sin(seat.yaw-restYaw),Math.cos(seat.yaw-restYaw))*ease(amount,0,.58)
  }else if(bed){
   const a=-bed.rotation*Math.PI/180
   yaw=restYaw+Math.atan2(Math.sin(a-restYaw),Math.cos(a-restYaw))*k
   pos.lerp(new V(bed.position[0]/1000,.937+bed.elevation/1000,bed.position[1]/1000),k)
   pos.y+=.2*Math.sin(k*Math.PI)
   p.root[0]=-90*k;p.head=[9*k,12*k,4*k];p.legs=[[0,-4,0,0],[0,4,0,0]]
   p.face.smile=.72-.48*k;p.face.jaw=.01*k
   for(const [i,arm] of p.arms.entries())arm.wrist=[(i?1:-1)*(.86-.31*k),-.12+.20*k,.36+.04*k]
  }
  if(!amount){seat=bed=undefined}
  if(state==='room')home.refreshNearby()
  // 两个视点共同读取 walker 的坐标和俯仰。切换反向时从上帧进度继续，不重置朝向。
  const inward=home.mode==='first'&&!amount&&state==='room'
  pov=T.MathUtils.clamp(pov+(inward?1:-1)*dt/.72,0,1)
  const u=T.MathUtils.smoothstep(pov,0,1)
  runZoom=T.MathUtils.damp(runZoom,moving&&walker.running?1:0,6,dt)
  follow(pos.clone().addScaledVector(axis,.16+walker.height*.58),walker.yaw)
  if(amount){
   const diff=yaw-walker.yaw-Math.PI+(bed?1.13:.58)
   const angle=state==='intro'?approachAngle:Math.PI+k*Math.atan2(Math.sin(diff),Math.cos(diff))
   frame(pos.clone().addScaledVector(axis,.36-.3*k),walker.yaw+angle,.35-walker.pitch*.58*(1-k)+(bed?.51:.03)*k,home.preferences.distance+.21*k,50)
  }
  if(u){
   const eye=walker.position(1360+(walker.floorOffset+walker.height)*1000)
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
    frame(pos.clone().addScaledVector(axis,.36+.325*a),walker.yaw+approachAngle*(1-a),
      (.35-walker.pitch*.58)*(1-a)+.034*a+.052*curve,mix(home.preferences.distance,1.5,a)-.17*curve,50-8*a)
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
  if(moving||amount||walker.jumping||state!=='room'||clock>=expires)gesture=''
  const heading=moving?walker.facingYaw:walker.jumping?facing:yaw
  const preparing=gesture&&clock-turnStart<.68
  if(gesture){
   const angle=Math.atan2(camera.position.x-pos.x,camera.position.z-pos.z)-turnFrom
   facing=turnFrom+Math.atan2(Math.sin(angle),Math.cos(angle))*ease(clock-turnStart,0,.65)
  }else facing+=Math.atan2(Math.sin(heading-facing),Math.cos(heading-facing))*(1-Math.exp(-dt*14))
  const playback:Playback=walker.jumping?{clip:'跳跃',time:walker.sample,air:walker.height}:
   moving?{clip:walker.running?'跑步':'走路',rate:T.MathUtils.clamp(walker.speed/(walker.running?2.6:.81),.55,2.25)}:
   {clip:preparing?'待机':gesture||'待机',restart:gesture?sequence:0}
  if(preparing){
   const step=(clock-turnStart)/.68
   playback.gait={phase:2*step,amount:.21*Math.sin(Math.PI*step),run:0}
  }else if(state==='room'&&!gesture&&!amount&&!walker.jumping)playback.gait={phase:gaitPhase,amount:amp,run:gaitRun}
  playback.blend=state==='room'?1-ease(amount,0,.23):0
  body.dataset.motion=amount?(bed?'睡觉':'坐下'):playback.clip
  place(pos,amount?yaw:facing,p,clock,playback)
  if(state==='intro')blink(arrival.blink)
  if(bed&&amount)blink(ease(amount,.55,.9))
 }
 const opened=new Set<T.Object3D>()
 function cutaway(){
  for(const obj of opened)obj.visible=true
  opened.clear()
  room.ceiling.visible=home.mode!=='edit'&&camera.position.y<2.61&&state!=='fall'
  if(!room.root.visible||home.mode==='edit'||pov===1)return
  if(state!=='room')room.root.updateMatrixWorld()
  const heights=state==='fall'?[.33,-.17,-.50]:[.33]
  // Sample the silhouette at several heights during the room reveal.
  for(const height of heights){
   const direction=world.position.clone().addScaledVector(axis,height).sub(camera.position)
   ray.far=direction.length()-.10
   ray.set(camera.position,direction.normalize())
   for(const hit of ray.intersectObjects([room.architecture,room.furnishings],true)){
    let item=hit.object
    while(item.parent&&item.parent!==room.architecture&&item.parent!==room.furnishings)item=item.parent
    const id=item.userData.furnitureId
    if(id&&(id===bed?.id||id===seat?.f?.id||(state==='fall'&&id===dest.f?.id)))continue
    opened.add(item)
    item.visible=false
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
 walker.x=4500;walker.z=10400;walker.yaw=Math.PI/2
 if(walker.blocked(walker.x,walker.z)){walker.x=dest.end.x*1000;walker.z=dest.end.z*1000;walker.yaw=dest.exit}
 facing=walker.yaw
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
   if(slow>24){
    quality=Math.max(.8,quality*.85);slow=0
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
   if(state==='fall'){
    if(waiting&&savedView){
     const pos=walker.position().addScaledVector(axis,standing+walker.floorOffset+surface(home.store.data,walker.position()))
     const k=ease(push,0,1)
     place(pos,walker.yaw,stride(0,0,1),clock)
     frame(pos.clone().addScaledVector(axis,.36),walker.yaw+Math.PI*k,
       mix(.08,.35-walker.pitch*.58,k),mix(2.6,home.preferences.distance,k),mix(45,50,k))
     lobbyShot(dt)
     if(!waiting)time=8
    }else{shot();if(waiting)lobbyShot(dt)}
   }
   else if(home.mode==='edit'){
    if(seat)cushion(home,seat,0)
    pov=0;seat=bed=undefined;amount=0;home.orbit.update();sun.shadow.needsUpdate=true
   }
   else explore(dt)
   const weatherVisible=state==='room'||state==='focus'
   if(weatherVisible) weatherScene.update(dt)
   else if(scene.fog instanceof T.Fog){scene.fog.near=1e7;scene.fog.far=2e7}
   weatherScene.setVisible(weatherVisible)
   if(furnitureRuntime.update(dt)||furnitureRuntime.isBusy())renderer.shadowMap.needsUpdate=true

  if(probe){hover(hit(probe)?probe:undefined);probe=undefined}
  if(!tip.hidden&&(state!=='room'||home.mode!=='follow'||document.pointerLockElement||body.dataset.gate))hover()
  hoverStrength=mix(hoverStrength,tip.hidden?0:1,1-Math.exp(-dt*18))
  el('toResume').hidden=false
   const entering=state==='intro'
   const dissolve=entering?arrival.reveal:0
   const blur=entering?Math.max(arrival.blur,arrival.focus*.48):state==='focus'?arrival.focus*.48:0
   const roomIn=state==='fall'?ease(time,1.2,2.25):1-dissolve
   room.root.visible=roomIn>0
   scene.background=null
   const fade=state==='fall'?ease(time,2.23,3.1):1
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
   if(gesture||walker.jumping||roomIn<1||state==='fall'||amp>.01||amount>0) sun.shadow.needsUpdate=true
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
  dispose(){body.removeAttribute('data-arrival');events.abort();gaze.dispose();resume.add(world);home.dispose();Reflect.deleteProperty(window,"roomStudio");hud.remove();document.getElementById('app')?.remove()}
 }
}
