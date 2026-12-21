import * as T from 'three'
import {seating} from '../character/seat'
import {watchIntro} from '../character/gaze'
import {studio} from './main'
import {landing,performanceAt,ease,dir,cushion,scale,standing,surface,stride,type Landing} from './motion'
import {poses,mixPose,type Pose} from '../character/poses'
import type {Actor} from '../character/adapter'
import type {createProps} from '../character/props'
import type {Furniture} from './state/model'
const V=T.Vector3, mix=T.MathUtils.lerp
type State='room'|'focus'|'intro'|'resume'|'fall'
type Layout={x:number;y:number;size:number;extra:number}
export function cinema(renderer:T.WebGLRenderer,resume:T.Scene,world:T.Group,anchor:T.Group,actor:Actor,
 props:ReturnType<typeof createProps>,layout:()=>Layout[],elapsed:()=>number){
 const home=studio(renderer),{walker,camera,scene,room,ground,sun}=home
 const canvas=renderer.domElement,body=document.body
 const args=new URLSearchParams(location.search),debug=args.has('debug')
 const events=new AbortController(),signal=events.signal
 const skills=world.getObjectByName('skills')
 const resetSkills=()=>{skills?.position.setScalar(0);skills?.rotation.set(0,0,0)}
 const hud=document.createElement('div');hud.id='trip'
 hud.innerHTML=`<button id="meet">面对面 ↗</button><button id="bio">个人履历 ↗</button><button id="backHome">返回小屋</button><button id="skipFilm">跳过动画 ↘</button><button id="descend">继续下滑，回到我的世界 ↓</button>
 <div id="touchWalk"><button data-code="KeyA">←</button><button data-code="KeyW">↑</button><button data-code="KeyS">↓</button><button data-code="KeyD">→</button><button id="use">互动</button></div>
 <div id="scrub" ${debug?'':'hidden'}><button id="play">播放 / 暂停</button><button id="step">+1 帧</button><button id="replay">重播</button><button id="drop">下坠</button><button id="land">落座</button><button id="rise">起身</button><select id="speed"><option>1</option><option>0.5</option><option>0.25</option></select><input aria-label="时间轴" type="range" id="time" min="0" max="8" step=".001"><output></output></div>`
 body.append(hud)
 const el=(id:string)=>hud.querySelector<HTMLElement>('#'+id)!
 const slider=el('time') as HTMLInputElement
 let state:State='room',time=0,clock=0,phase=0,amp=0,focus=0,zoom=0,closing=false,freeze=false,rate=1
 let dest=landing(home),seat:Landing|undefined,bed:Furniture|undefined,amount=0
 let restYaw=0
 let lastWheel=0,armed=0,quality=Math.min(devicePixelRatio,1.5),slow=0
 let exitYaw=dest.yaw
 const axis=new V(0,1,0)
 let stopAt=8,clockAtFall=0,turnArc=0,back=1
 const shadows=innerWidth<=760?512:1024

 const backdrop=scene.background
 const ambient=scene.children.find(c=>c instanceof T.HemisphereLight) as T.HemisphereLight
 const rim=new T.DirectionalLight(0xcbd9ff,0)
 const bounce=new T.DirectionalLight(0xffddb3,0)
 scene.add(rim,bounce)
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
 }
 function reset(){
  cushion(home,dest,0)
  walker.x=dest.end.x*1000;walker.z=dest.end.z*1000
  walker.yaw=exitYaw;walker.pitch=0;amount=focus=zoom=amp=0;closing=false
  time=8;clock=clockAtFall+8;freeze=false;stopAt=8;change('room')
  history.replaceState(history.state,'',location.pathname+location.search)
 }
 function fall(t=0,paused=false,until=8){
  if(state!=='fall')clockAtFall=elapsed()
  if(home.interaction)home.interact()
  stopAt=until
  if(home.mode!=='follow')home.setMode('follow')
  if(seat)cushion(home,seat,0)
  seat=bed=undefined;amount=0
  dest=landing(home);exitYaw=dest.exit
  turnArc=exitYaw-dest.yaw+Math.PI
  if(turnArc>Math.PI)turnArc-=Math.PI*2
  time=T.MathUtils.clamp(t||0,0,8);freeze=paused;change('fall')
 }
 function meet(){
  if(state!=='room'||home.interaction||amount||home.mode!=='follow')return
  closing=false;change('focus')
 }
 el('meet').onclick=meet
 el('bio').onclick=()=>{zoom=0;window.scrollTo(0,0);document.querySelector<HTMLAnchorElement>('#chapters a')?.click();change('intro')}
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
 window.addEventListener('touchstart',e=>{touchY=e.touches[0].clientY;touchArmed=!!armed&&e.touches.length===1},{signal})
 window.addEventListener('touchend',e=>{if(touchArmed&&!active()&&armed&&performance.now()-armed>600&&touchY-e.changedTouches[0].clientY>70)fall()},{signal})
 window.addEventListener('keydown',e=>{
  if(state==='focus'&&e.key==='Escape')closing=true
  if(active()&&state!=='room'&&!hud.contains(e.target as Node)){e.stopImmediatePropagation();if(['PageUp','PageDown','ArrowDown','ArrowUp',' '].includes(e.key))e.preventDefault()}
  if(state==='resume'&&armed&&!e.repeat&&['ArrowDown','PageDown'].includes(e.key)&&performance.now()-armed>550){e.preventDefault();e.stopImmediatePropagation();fall()}
 },{signal,capture:true})
 let touch:{x:number;y:number}|undefined
 canvas.addEventListener('pointerdown',e=>{
  if(state!=='room'||home.mode==='edit')return
  if(e.pointerType==='touch'){e.stopImmediatePropagation();touch={x:e.clientX,y:e.clientY}}
  ray.setFromCamera(new T.Vector2(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight),camera)
  ray.far=15
  if(!document.pointerLockElement&&anchor.visible&&ray.intersectObject(actor.root,true).length){e.stopImmediatePropagation();meet()}
 },{signal,capture:true})
 canvas.addEventListener('pointermove',e=>{if(touch&&state==='room'){walker.look((e.clientX-touch.x)*2,(e.clientY-touch.y)*2);touch={x:e.clientX,y:e.clientY}}},{signal})
 window.addEventListener('pointerup',()=>touch=undefined,{signal})
 document.addEventListener('pointerlockchange',()=>{if(state!=='room'&&document.pointerLockElement)document.exitPointerLock()},{signal})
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
  camera.fov=360/Math.PI*Math.atan(h/(2*d));camera.updateProjectionMatrix()
 }
 function place(at:T.Vector3,yaw:number,p:Pose,t:number){
  world.position.copy(at);world.rotation.y=yaw;world.scale.setScalar(scale);anchor.position.set(0,0,0)
  actor.apply(p,{animated:true,timeSeconds:t,target:'front',progress:1})
  key.target.position.copy(at);key.position.copy(at).add(new V(2.45,2.4,2.1).applyAxisAngle(axis,yaw))
  rim.position.set(-3.5,1.4,-2.1).applyAxisAngle(axis,yaw)
  bounce.position.set(4.7,1.6,-3.1).applyAxisAngle(axis,yaw)
 }
 function blink(weight:number){
  const face=actor.root.getObjectByName('Portrait') as T.SkinnedMesh
  const blink=face.morphTargetDictionary!.blink
  const weights=face.morphTargetInfluences!
  weights[blink]=Math.max(weight,weights[blink])
 }
 function follow(pos:T.Vector3,yaw:number){
  frame(pos.clone().addScaledVector(axis,.36),yaw+Math.PI,.35-walker.pitch*.58,2.97,50)
 }
 function shot(){
  const t=time,{pos,pose,load}=performanceAt(t,dest)
  const yaw=dest.yaw,turn=ease(t,6.98,8)
  const direction=mix(yaw,exitYaw,turn)
  const view=yaw-.55*ease(t,1,3.6)+(turnArc+.55)*turn
  place(pos,direction,pose,clockAtFall+t)
  blink(Math.max(0,1-Math.abs(t-4.78)/.11))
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
   restYaw=walker.yaw
   if(current.type==='sit')seat=landing(home,current.furniture)
   else bed=current.furniture
  }
  amount=T.MathUtils.clamp(amount+(current?dt:-dt)/1.58,0,1)
  const before=walker.position()
  const moving=!current&&!amount&&walker.update(dt)
  const delta=walker.position().sub(before),distance=delta.length()
  if(moving)back=delta.dot(dir(walker.yaw))<0?-1:1
  amp=T.MathUtils.damp(amp,moving?1:0,14,dt);phase+=Math.min(.55,distance*6.3)
  const k=ease(amount,0,1)
  let pos=walker.position().addScaledVector(axis,standing+surface(home.store.data,before)-amp*(.056+.04*Math.sin(phase)**2))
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
   p.face.smile=.8-.56*k;p.face.jaw=.61-.6*k
   for(const [i,arm] of p.arms.entries())arm.wrist=[(i?1:-1)*(.86-.62*k),-.12+.78*k,.36+.18*k]
  }
  if(!amount){seat=bed=undefined}
  home.refreshNearby()
  if(home.mode==='first'&&!amount){
   camera.position.copy(walker.position(1490));camera.lookAt(camera.position.clone().add(walker.direction()));camera.fov=65;camera.updateProjectionMatrix()
  }else{
   follow(pos,walker.yaw)
   if(amount){
    const diff=yaw-walker.yaw-Math.PI+(bed?1.13:.58)
    frame(pos.clone().addScaledVector(axis,.36-.3*k),walker.yaw+Math.PI+k*Math.atan2(Math.sin(diff),Math.cos(diff)),.35+(bed?.51:.03)*k,3.18,50)
   }
   if(state==='focus'||state==='intro'){
    focus=T.MathUtils.clamp(focus+(closing?-1:1)*dt/.99,0,1)
    const a=ease(focus,0,1)
    frame(pos.clone().addScaledVector(axis,.36+.26*a),walker.yaw+Math.PI*(1-a),.35-.315*a,2.97-1.78*a,50-12*a)
    if(closing&&!focus)change('room')
    if(state==='intro'){zoom=Math.min(1,zoom+dt/1.12);match(0,1-ease(zoom,0,1),pos,yaw)}
   }
  }
  if(state==='focus'||state==='intro')p=mixPose(p,gaze.apply(p,dt),ease(focus,0,1)*(1-ease(zoom,0,.68)))
  place(pos,yaw,p,clock)
  if(bed&&amount)blink(ease(amount,.55,.9))
 }
 const opened=new Set<T.Object3D>()
 function cutaway(){
  for(const obj of opened)obj.visible=true
  opened.clear()
  room.ceiling.visible=home.mode==='first'&&!amount
  if(!room.root.visible||home.mode==='edit'||room.ceiling.visible)return
  if(state!=='room')room.root.updateMatrixWorld()
  const to=world.position.clone().addScaledVector(axis,.33).sub(camera.position)
  ray.far=to.length()-.18;ray.set(camera.position,to.normalize())
  // 遮挡检查只测试视线方向上的物件。相机贴近墙时保留人物，下一帧恢复遮挡物。
  for(const hit of ray.intersectObjects([room.architecture,room.furnishings],true)){
   let item=hit.object
   while(item.parent&&item.parent!==room.architecture&&item.parent!==room.furnishings)item=item.parent
   const id=item.userData.furnitureId
   if(id && (id===bed?.id||id===seat?.f?.id||(state==='fall'&&id===dest.f?.id)))continue
   opened.add(item);item.visible=false
  }
 }
 const runtime=Object.assign(home,{renderer,avatar:actor,fall,seek:(t:number)=>fall(t,true),getLanding:()=>dest})
 Object.assign(window,{roomStudio:runtime})
 walker.x=4500;walker.z=10400;walker.yaw=Math.PI/2
 if(walker.blocked(walker.x,walker.z)){walker.x=dest.end.x*1000;walker.z=dest.end.z*1000;walker.yaw=dest.exit}
 change('room')
 if(args.has('resume')||location.hash){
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
 if(args.has('fall')||debug)fall(Number(args.get('fall')||0),debug)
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
   if(zoom>=1&&state==='intro'){change('resume');return false}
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
   anchor.visible=home.mode!=='first'||amount>0
   if(state==='fall'&&!freeze){
    time=Math.min(stopAt,time+dt*rate)
    if(time===stopAt&&stopAt<8)freeze=true
   }
   for(const item of world.children)if(item!==anchor)item.visible=state==='fall'&&time<2.55
   if(state==='fall')shot()
   else if(home.mode==='edit'){
    if(seat)cushion(home,seat,0)
    seat=bed=undefined;amount=0;home.orbit.update();sun.shadow.needsUpdate=true
   }
   else explore(dt)
   el('meet').hidden=home.mode!=='follow'||amount>0
   const roomIn=state==='fall'?ease(time,1.2,2.25):1-ease(zoom,0,.75)
   room.root.visible=roomIn>0
   scene.background=null
   const fade=state==='fall'?ease(time,2.23,3.1):1-ease(zoom,0,.45)
   ground.visible=fade>0
   const mat=ground.material
   mat.transparent=true;mat.opacity=fade
   renderer.setClearColor(backdrop as T.Color,fade)
   const warm=ease(roomIn,0,1)
   ambient.intensity=mix(.94,1.89,warm)
   rim.intensity=mix(2.25,.14,warm);bounce.intensity=1.95*(1-warm)
   key.intensity=mix(3.34,1.55,warm);sun.intensity=1.8*warm
   if(roomIn<1||state==='fall'||amp>.01||amount>0) sun.shadow.needsUpdate=true
   room.root.position.y=-12*(1-roomIn)
   cutaway()
   renderer.render(scene,camera)
   canvas.dataset.pose=state;canvas.dataset.settled='true'
   return true
  },
  dispose(){events.abort();gaze.dispose();resume.add(world);home.dispose();Reflect.deleteProperty(window,"roomStudio");hud.remove();document.getElementById('app')?.remove()}
 }
}
