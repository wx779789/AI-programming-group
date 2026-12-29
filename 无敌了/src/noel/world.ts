import {root,ui,active,renderer} from './scope'
import * as T from 'three'
import {mobile} from './device'
import {filaments} from './filaments'
import {limitFor,raster,printPhoto,savePNG,signature,UHD} from './uhd'
import {stardust} from './stardust'
import {duration,crown,smooth,glow,pop} from './score'
import {chime} from './music'
import {radius,down,pine,ribbons} from './pine'
import {winter,tau} from './winter'
import {ornaments} from './ornaments'
export type Mode='tree'|'galaxy'|'memory'|'wish'
export type Pic={url:string,title:string,source?:Blob,clip?:Blob}
export function world(select:(i:number)=>void){
 const view=root.querySelector<HTMLCanvasElement>('#world')!
 const region=root.querySelector<HTMLElement>('#stage')!,frames=root.querySelector<HTMLElement>('#frames')!
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-6,6,4,-4,.1,60)
 camera.position.z=20
 const group=new T.Group(),tree=new T.Group()
 group.rotation.x=.125;scene.add(group);group.add(tree)
 scene.add(new T.HemisphereLight(0xfff4d5,0x659188,1.22))
 const key=new T.DirectionalLight(0xffecbd,2.2);key.position.set(5,9,6);scene.add(key)
 const rim=new T.DirectionalLight(0xbaffff,1.5);rim.position.set(-3,4,-1);scene.add(rim)
 const lights=pine(tree),pieces=ornaments(tree,lights),air=winter(),dust=stardust(tree,group,lights)
 const streams=filaments(tree,group,lights)
 ribbons(tree,lights)
 let width=0,height=0,cx=0,cy=0,px=0,spread=1
 const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches
 let play=reduce?duration:0
 let intro=play<duration
 const introButton=root.querySelector<HTMLButtonElement>('#intro')!
 const headline=root.querySelector<HTMLElement>('#headline')!
 const curtain=root.querySelector<HTMLElement>('#curtain')!
 const progress=root.querySelector<HTMLElement>('#elapsed')!
 function announce(){
  ui.classList.toggle('opening',intro)
  const name=intro?'跳过开场':'重播开场'
  introButton.title=name;introButton.setAttribute('aria-label',name)
  introButton.querySelector('span')!.textContent=name
  if(!intro){
   headline.style.removeProperty('opacity')
   headline.style.removeProperty('filter')
   curtain.style.opacity='0'
  }
 }
 function finish(){if(intro){intro=false;play=duration;announce()}}
 announce()
 const limit=limitFor(renderer)
 let ultra=false,density=1,displayFrames=true
 // Work in CSS units, then allocate the exact same intrinsic dimensions for
 // the sky, antialiased WebGL pass, and snow. Never depend on OS scaling.
 function sizeScene(w:number,h:number,top:number,available:number,high:boolean){
  width=w;height=h;cx=w/2;cy=top+available*.5
  px=Math.min(available/6.98,width/6.55)
  spread=Math.max(.4,Math.min(1.7,width/(px*14)))
  const buffer=raster(w,h,limit,high)
  if(renderer.domElement.width!==buffer.width||renderer.domElement.height!==buffer.height)
   renderer.setSize(buffer.width,buffer.height,false)
  const gl=renderer.getContext()
  density=gl.drawingBufferHeight/h
  Object.assign(camera,{left:-cx/px,right:cx/px,top:cy/px,bottom:(cy-height)/px})
  camera.updateProjectionMatrix()
  air.paint(cy+px*3.09,px*7,width,height,gl.drawingBufferWidth,gl.drawingBufferHeight)
 }
 function resize(){
  if(!active)return
  const rect=region.getBoundingClientRect()
  sizeScene(Math.max(1,innerWidth),Math.max(1,innerHeight),rect.top,Math.max(1,rect.height),ultra)
  const gl=renderer.getContext()
  root.getElementById('resolution')!.textContent=gl.drawingBufferWidth+' × '+gl.drawingBufferHeight
  root.getElementById('qualityName')!.textContent=ultra?'4K':'HD'
 }
 let resizeTimer=0
 resize();addEventListener('resize',()=>{
  clearTimeout(resizeTimer);resizeTimer=window.setTimeout(resize,110)
 })
 function quality(high:boolean){
  ultra=high&&limit>=UHD;resize()
 }
 function framesVisible(show:boolean){if(!show)nearest(-2000,-2000);displayFrames=show;frames.hidden=!show}
 let mode:Mode='tree',goal=0,zoom=1,f=0,hush=0,angle=0,time=0,spin=0,drag=false,start=0,vel=0
 // Project the album frames to real screen buttons so the text and photos stay crisp.
 type Card={node:HTMLButtonElement,place:T.Vector3,x:number,y:number,shown:boolean,opacity:number,phase:number,ring:number,dist:number,face:number}
 const cards:Card[]=[]
 const anchors=[[.217,-.84],[.325,.93],[.452,-.93],[.506,.26],[.626,1.01],[.697,-.31],[.794,-.94],[.837,.71],[.907,.147]]
 let drift=0,highlighted=-1
 function album(list:Pic[]){
  frames.replaceChildren();cards.length=0;drift=0;highlighted=-1
  const n=list.length
  // Allocate more frames near the base where the circumference is larger.
  const rows=n<=16?4:n<=26?5:n<=37?6:7
  const tiers=Array.from({length:rows},(_,r)=>1+1.65*r/(rows-1))
  const weights=tiers.reduce((a,b)=>a+b,0)
  let passed=0
  const limits=tiers.map(v=>Math.round((passed+=v)*n/weights))
  const ringBounds=n<=12?[n]:n<=27?[Math.round(n*.39),n]:[Math.round(n*.2),Math.round(n*.53),n]
  list.forEach((pic,i)=>{
   const row=limits.findIndex(x=>i<x)
   const first=limits[row-1]??0
   const band=ringBounds.findIndex(x=>i<x)
   const begin=ringBounds[band-1]??0
   const phase=tau*(i-begin)/(ringBounds[band]-begin)+band*.76
   const dist=(ringBounds.length===1?[1]:ringBounds.length===2?[.59,1]:[.405,.715,1.025])[band]
   let u=.183+.73*row/(rows-1)
   let a=tau*(i-first+.37*(row%2)+.16)/(limits[row]-first)
   if(n<=9){
    const [depth,b]=anchors[n===1?3:Math.round(i*8/(n-1))]
    u=depth;a=Math.asin(b*.93)
   }
   const rd=radius(u)+.305
   const el=document.createElement('button'),img=new Image()
   el.className='snapshot';el.tabIndex=-1;el.title=pic.title;el.setAttribute('aria-label','查看照片 '+pic.title)
   el.style.cssText='opacity:0;pointer-events:none;width:160px;height:121px;padding:7.4px'
   img.src=pic.url;img.draggable=false;img.alt=pic.title;el.append(img)
   el.onpointerdown=e=>{if(e.isPrimary)el.setPointerCapture(e.pointerId)}
   el.onclick=e=>{if(!blockTap||e.detail===0||!mobile)select(i)}
   frames.append(el)
   cards.push({node:el,place:new T.Vector3(Math.sin(a)*rd,down(u),Math.cos(a)*rd),phase,ring:band,dist,x:0,y:0,shown:false,opacity:0,face:rd})
  })
 }
 const loc=new T.Vector3()
 function photos(t:number,print?:CanvasRenderingContext2D){
  if(!displayFrames)return
  const amount=cards.length
  const a=Math.min(1,f*1.1)
  const sc=group.scale.x
  for(let i=0;i<amount;i++){
   const card=cards[i],el=card.node
   loc.copy(card.place).applyMatrix4(tree.matrixWorld)
   const step=card.phase+t*(.052-.009*card.ring)+angle
   const rings=amount<=12?1:amount<=27?2:3
   const dist=card.dist
   const x0=loc.x*px,y0=-loc.y*px
   const x1=Math.sin(step)*Math.min(width*.382,px*7.35)*dist
   const y1=Math.cos(step)*px*2.81*dist+px*(rings===1 ? .19:.028)*Math.sin(step*3+.2*t)
   const x=cx+T.MathUtils.lerp(x0,x1,a)
   const y=cy+T.MathUtils.lerp(y0,y1,a)
   const facing=(loc.z-.125*card.place.y*sc)/Math.max(.08,card.face*sc)
   const treeOpacity=amount<=9?T.MathUtils.clamp((loc.z+.1)*4+.55,0,1):smooth((facing-.11)*3.85)
   // The back of the tree occludes frames only until they move into orbit.
   const visible=T.MathUtils.lerp(treeOpacity,1,smooth((a-.08)/.72))
   const show=(play-4.5-(2.64-card.place.y)*.239)/.61
   const op=visible*(1-hush)*smooth(show*1.8)
   if(!print){
    const shown=op>.45&&mode!=='memory'&&mode!=='wish'
    if(shown!==card.shown){
     el.style.pointerEvents=shown?'auto':'none';el.tabIndex=shown?0:-1;card.shown=shown
    }
    const opacity=op<.001?0:op*(mode==='memory'?.55:1)
    if(opacity!==card.opacity){card.opacity=opacity;el.style.opacity=String(opacity)}
    if(!opacity)continue
   }
   const rotation=(i%2?1:-1)*(.115+.048*Math.sin(i*3.24+1))+.022*Math.sin(t*.8+i)+.17*(1-smooth(show))
   const small=amount<=9 ? .744+(i%3)*.045+.027*Math.cos(3*i):(.77-.0061*amount)*(.76+.24*Math.max(0,facing))
   const loose=Math.min(rings===1?1.19:rings===2 ? .89:.721,width/px*(rings===1 ? .148:rings===2 ? .115:.081))
   const sz=px*T.MathUtils.lerp(small*sc,loose,a)
   if(print){
    printPhoto(print,el.querySelector('img')!,x,y,sz,rotation,op)
    continue
   }
   card.x=x;card.y=y
   el.style.transform='translate3d('+card.x+'px,'+card.y+'px,0) translate(-50%,-50%) rotate('+rotation+'rad) scale('+(sz/160*(.5+.5*pop(show)))+')'
  }
 }
 function nearest(x:number,y:number,highlight=false){
  if(!displayFrames)return -1
  let pick=-1,d=Infinity
  cards.forEach((card,i)=>{
   if(!card.shown)return
   const test=Math.hypot(x-card.x,y-card.y)
   if(test<d){d=test;pick=i}
  })
  const target=highlight&&d<px*1.5?pick:-1
  if(highlighted!==target){
   cards[highlighted]?.node.classList.remove('target')
   cards[target]?.node.classList.add('target')
   highlighted=target
  }
  return pick
 }
 let last=performance.now(),energy=0,poseTime=0
 function origin(i:number){
  const card=cards[i]
  return displayFrames&&card&&card.opacity>.02?card.node:null
 }
 function draw(print?:CanvasRenderingContext2D){
  const k=f*f*(3-2*f)
  lights.play.value=play;lights.t.value=time;lights.expand.value=f
  lights.px.value=px*density*group.scale.x
  lights.wide.value=spread*7;lights.dim.value=1-hush*.55
  lights.energy.value=energy
  dust(play);pieces(time,k,spread,play);streams(f)
  renderer.render(scene,camera)
  air.fall(time,.46*glow(play-crown-.057,.235),cy-2.95*px,px*5.4)
  if(print){
   print.drawImage(root.getElementById('sky') as HTMLCanvasElement,0,0,width,height)
   print.drawImage(view,0,0,width,height)
   photos(poseTime,print)
   print.drawImage(root.getElementById('snow') as HTMLCanvasElement,0,0,width,height)
   signature(print)
  }else photos(poseTime)
 }
 async function wallpaper(){
  if(limit<UHD)throw Error('4K is unavailable')
  await document.fonts.load('78px "Great Vibes"')
  if(displayFrames)await Promise.all(cards.map(({node})=>node.querySelector('img')!.decode().catch(()=>{})))
  const paper=document.createElement('canvas')
  paper.width=3840;paper.height=2160
  const print=paper.getContext('2d',{alpha:false})!
  print.scale(2,2);print.imageSmoothingQuality='high'
  // Draw a full-size, UI-free composition directly from the live geometry and
  // frame thumbnails. Use a canonical 16:9 framing, even on portrait displays.
  const state={f,hush,play,energy,scale:group.scale.x,turn:tree.rotation.y,offset:group.position.y}
  try{
   sizeScene(1920,1080,129,866,true)
   const gl=renderer.getContext()
   if(gl.drawingBufferWidth!==3840||gl.drawingBufferHeight!==2160)throw Error('GPU size limit')
   f=mode==='galaxy'?1:0;hush=0;play=duration;energy=0
   group.scale.setScalar(1-.105*f);group.position.y=.12*f
   tree.rotation.y=intro?0:state.turn
   draw(print)
  }finally{
   f=state.f;hush=state.hush;play=state.play;energy=state.energy
   tree.rotation.y=state.turn;group.scale.setScalar(state.scale);group.position.y=state.offset
   resize();draw();last=performance.now()
  }
  await savePNG(paper)
 }
 function replay(){
  if(intro){finish();return}
  zoom=1;f=0;hush=0;spin=0;goal=0;angle=0;drift=0;drag=false
  play=0;energy=0;intro=true;last=performance.now();announce()
 }
 function advance(dt:number){
  if(!intro)return
  const old=play;play=Math.min(duration,play+dt)
  for(const [at,note] of [[.71,64],[1.35,67],[2,71],[2.62,74],[3.23,76],[3.76,79],[4.24,84],[4.37,88],[4.51,91]])
   if(old<at&&play>=at)chime(note)
  progress.style.transform='scaleX('+(play/duration)+')'
  const titlePhase=smooth((play-3.94)/1.12)
  headline.style.opacity=String(titlePhase)
  headline.style.filter='blur('+((1-titlePhase)*9)+'px)'
  curtain.style.opacity=String((1-smooth((play-.38)/4.18))*.58)
  if(play===duration)finish()
 }
 addEventListener('visibilitychange',()=>{last=performance.now()})
 let frameId=0
 function tick(now:number){
  if(!active)return
  const dt=Math.max(0,Math.min(.1,(now-last)/1000));last=now;time+=dt*(reduce?.16:1)
  // Hold the current camera framing and album pose. Snow and light particles keep moving.
  if(mode==='memory'){
   draw();frameId=requestAnimationFrame(tick);return
  }
  poseTime+=dt*(reduce?.16:1)
  advance(dt)
  const motion=Math.min(1,Math.abs(goal-angle)*1.8+Math.abs((mode==='galaxy'?1:0)-f)*2.15)
  energy+=(motion-energy)*(1-Math.exp(-dt*(motion>energy?10:3.3)))
  const interp=1-Math.exp(-dt*(reduce?14:6.5))
  spin*=Math.exp(-dt*3);if(!drag)goal+=spin*dt
  angle+= (goal-angle)*(1-Math.exp(-dt*18))
  f+=((mode==='tree'||mode==='wish'?0:1)-f)*interp
  hush+=((mode==='wish'?1:0)-hush)*interp
  if(f<.0005&&mode==='tree')f=0
  const k=f*f*(3-2*f)
  const target=zoom*(1-.105*k-.13*hush)
  group.scale.setScalar(intro ? .903+.097*smooth(play/4.88) : T.MathUtils.lerp(group.scale.x,target,interp))
  if(cards.length>9&&!intro&&!drag&&!reduce&&mode==='tree'&&Math.abs(goal-angle)<.04)drift+=dt*.051
  tree.rotation.y=angle+drift+.102*Math.sin(poseTime*.33)-1.8*(1-smooth(play/4.95))
  group.position.y=Math.sin(poseTime*.78)*.021+.12*k
  draw()
  frameId=requestAnimationFrame(tick)
 }
 frameId=requestAnimationFrame(tick)
 // Keep two-finger zoom separate from dragging, including when a touch starts on a frame.
 const fingers=new Map<number,{x:number,y:number}>()
 let startSpan=0,oldZoom=1,blockTap=false
 const span=()=>{const [a,b]=[...fingers.values()];return Math.hypot(a.x-b.x,a.y-b.y)}
 ui.addEventListener('pointerdown',e=>{
  if(e.pointerType==='mouse'||mode==='memory'||mode==='wish')return
  if(e.target!==view&&!(e.target as Element)?.closest('.snapshot'))return
  if(fingers.size===0)blockTap=false
  fingers.set(e.pointerId,{x:e.clientX,y:e.clientY})
  if(fingers.size===2){
   finish();spin=0;vel=0;blockTap=true;drag=false;startSpan=Math.max(1,span());oldZoom=zoom
  }
 },true)
 ui.addEventListener('pointermove',e=>{
  if(!fingers.has(e.pointerId))return
  fingers.set(e.pointerId,{x:e.clientX,y:e.clientY})
  if(fingers.size===2&&startSpan>0)zoom=T.MathUtils.clamp(oldZoom*span()/startSpan,.67,1.26)
 },true)
 function up(e:PointerEvent){
  fingers.delete(e.pointerId)
  if(fingers.size<2)startSpan=0
 }
 ui.addEventListener('pointerup',up,true);ui.addEventListener('pointercancel',up,true)
 view.onpointerdown=e=>{if(fingers.size>1||mode==='memory'||mode==='wish')return;finish();drag=true;start=e.clientX;vel=0;view.setPointerCapture(e.pointerId)}

 view.onpointermove=e=>{if(!drag)return
  vel=(e.clientX-start)/Math.max(px,64);goal+=vel*.69;start=e.clientX
 }
 view.onlostpointercapture=()=>{drag=false;spin=T.MathUtils.clamp(vel*5,-1.2,1.2)}
 view.onwheel=e=>{finish();zoom=T.MathUtils.clamp(zoom*Math.exp(-e.deltaY*.001),.67,1.26)}
 return {resume(){cancelAnimationFrame(frameId);last=performance.now();resize();frameId=requestAnimationFrame(tick)},pause(){cancelAnimationFrame(frameId);fingers.clear();drag=false},quality,wallpaper,framesVisible,origin,isUltra:()=>ultra,hasUHD:limit>=UHD,album,nearest,replay,finish,opening:()=>intro,turn:(v:number)=>{if(mode==='memory')return;finish();goal+=v;angle+=v*.52},set:(m:Mode)=>{
  finish()
  const returning=mode==='memory'
  mode=m
  if(m==='memory'){
   goal=angle;spin=0;drag=false;nearest(-2000,-2000)
   return
  }
  if(returning&&m!=='wish')return
  zoom=1
  if(m==='tree'||m==='wish'){goal=Math.round(angle/tau)*tau;spin=0}
 },canvas:view}
}



