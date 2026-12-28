import {landing,performanceAt,impactBlink} from '../room/motion'
import {Walker} from '../room/scene/walker'
import {initial} from '../room/state/model'
import {expressions,blendExpression} from './expressions'
import {strideLength,footCycle} from './gait'
import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {asset,loadModel,nativeActor} from './native'
import {poses,fallPose,mixPose,type Pose} from './poses'
import {createProps} from './props'
import {palette} from './materials'
import {seating} from './seat'

export async function debugActor(){
 document.title='动作检查 · Qban V11'
 document.body.innerHTML=`<style>
 body{margin:0;background:#211f1c;color:#f8eddc}
 #desk{position:fixed;inset:0;display:grid;grid-template-columns:min(272px,36vw) 1fr;font:14px/1.6 system-ui}
 #desk aside{min-height:0;overflow-wrap:anywhere;padding:20px;overflow:auto;background:#181714} #desk small{display:block;letter-spacing:2px;color:#dbc393;margin:14px 0 8px}
 #desk button,#desk select{padding:9px 10px;margin:2px;background:#322f29;color:inherit;border:0;border-radius:7px;cursor:pointer}
 #desk button:hover,#desk [aria-pressed=true]{background:#e6c589;color:#241f18}
 #desk input{width:100%;accent-color:#e6c589} #desk output{display:block;white-space:pre-line;font-size:12px}
 #desk select{max-width:96%} #desk main{min-width:0;position:relative}#desk canvas{position:absolute;inset:0;width:100%;height:100%}
 </style><div id="desk"><aside><small>QBAN　 /　 V11</small><h2>动作检查</h2><button id="fallMode">失重 → 坠落 → 起身</button>
 <section id="dropPanel" hidden><small>01　/　动作时间轴 · 60 fps</small><div id="transport"></div>
 <div id="marks"></div><output id="clock"></output>
 <small>02　/　检查视角</small><div id="angles"></div>
 <button id="wire">线框</button><button id="skin">权重热图</button>
 <small>03　/　局部关节 · 点选模型查顶点</small>
 <select aria-label="关节" id="joint"></select><output id="info"></output><br><output id="pick"></output></section>
 <small>首页追视检查</small><div style="display:grid;grid-template-columns:1fr 1fr;gap:6px">
 <a style="color:#efd092" href="?guest&resume&tracking=eyes">仅眼球</a><a style="color:#efd092" href="?guest&resume&tracking=head">仅头颈</a><a style="color:#efd092" href="?guest&resume&tracking=both">眼球和头</a><a style="color:#efd092" href="?guest&resume&tracking=full">完整上身</a></div>
 <div id="clips">正在读取骨架…</div>
 <small>观察与表情</small><div id="views"><button id="full">全身</button><button id="face">面部</button><button id="rig">骨骼</button>
 <button id="side">侧面</button><button id="back">背面</button><button id="contact">足底与重心</button></div>
 <small>表情</small><select id="expression" aria-label="表情"></select><input type="range" min="0" max="1" step=".01" value="1" id="strength" aria-label="表情强度">
 <small>光照</small><button id="illumination">柔光 / 侧光</button><a style="color:#efd092" href="?animationDebug=1&source">原始比例</a>
 <div id="timeline"><small>拖动定位 · 播放倍率</small><input type="range" id="scrub" min="0" step="0.001" value="0">
 <button id="pause">暂停</button><button id="prev">−1 帧</button><button id="step">+1 帧</button><select id="rate"><option>1</option><option>0.5</option><option>0.25</option><option>0.1</option><option>1.5</option></select></div><hr><output></output></aside><main></main></div>`
 const get=(q:string)=>document.querySelector<HTMLElement>('#desk '+q)!
 const host=get('main'),gl=new T.WebGLRenderer({antialias:true})
 host.append(gl.domElement);gl.setPixelRatio(Math.min(devicePixelRatio,1.75))
 const scene=new T.Scene(),cam=new T.PerspectiveCamera(36,1,.01,100),orbit=new OrbitControls(cam,gl.domElement)
 gl.setClearColor(0x35332e)
 const light=new T.DirectionalLight(0xfff1dc,2.1);light.position.set(3,5,4)
 scene.add(light,new T.HemisphereLight(0xfff9f2,0xd4b9a9,1.55),new T.GridHelper(12,48,0x827562,0x48453e))
 const source=new URLSearchParams(location.search).has('source')
 const model=await loadModel(new AbortController().signal),actor=nativeActor(model,{original:source})
 const world=new T.Group(),props=new T.Group(),draw=createProps(props,palette())
 world.scale.setScalar(asset.unit);scene.add(world);world.add(actor.root,props)
 const markers=new T.Group()
 const dot=new T.SphereGeometry(.026,12,8)
 for(const c of [0x93ddb0,0x93ddb0,0xf9c081])markers.add(new T.Mesh(dot,new T.MeshBasicMaterial({color:c,depthTest:false})))
 const trail=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:0xe6c589,depthTest:false}))
 markers.add(trail)
 scene.add(markers);markers.visible=false
 get('#contact').onclick=()=>markers.visible=!markers.visible
 get('#illumination').onclick=()=>light.position.set(light.position.x>0?-4:3,light.position.x>0?2.1:5,3)
 const expression=get('#expression') as HTMLSelectElement
 expression.innerHTML='<option value="">跟随动作</option>'+Object.entries(expressions).map(([n,v])=>'<option value="'+n+'">'+v.label+'</option>').join('')
 const strength=get('#strength') as HTMLInputElement
 const skeleton=new T.SkeletonHelper(model);skeleton.visible=false;scene.add(skeleton)
 get('#rig').onclick=()=>skeleton.visible=!skeleton.visible
 function frame(y:number,z:number){orbit.target.set(0,y,0);cam.position.set(0,y,z);orbit.update()}
 get('#full').onclick=()=>frame(.96,3.58);get('#face').onclick=()=>frame(1.39,1.45);frame(.96,3.58)
 get('#side').onclick=()=>{cam.position.set(3.58,.96,0);orbit.target.set(0,.96,0);orbit.update()}
 get('#back').onclick=()=>frame(.96,-3.58)
 new ResizeObserver(()=>{cam.aspect=host.clientWidth/host.clientHeight;cam.updateProjectionMatrix();gl.setSize(host.clientWidth,host.clientHeight,false)}).observe(host)
 const scrub=get('#scrub') as HTMLInputElement
 let name='待机',duration=4,time=0,paused=false,serial=0
 const drop='坠落专项',dest=landing({store:{data:initial},walker:new Walker(initial)})
 const panel=get('#dropPanel'),joint=get('#joint') as HTMLSelectElement
 const mesh=actor.mesh,material=mesh.material as T.MeshStandardMaterial
 const heat=new T.MeshBasicMaterial({vertexColors:true})
 const joints=mesh.skeleton.bones,attrs=mesh.geometry.attributes
 joint.innerHTML=joints.map((b,i)=>'<option value="'+i+'">'+b.name.replace('mixamorig','')+'</option>').join('')
 joint.value=String(joints.findIndex(b=>b.name.endsWith('LeftLeg')))
 let summary=''
 function refresh(){
  const id=+joint.value,colors=new Float32Array(attrs.position.count*3)
  let max=0,count=0
  for(let i=0;i<attrs.position.count;i++){
   let w=0
   for(let j=0;j<4;j++)if(attrs.skinIndex.getComponent(i,j)===id)w+=attrs.skinWeight.getComponent(i,j)
   if(w>0)count++
   max=Math.max(max,w)
   colors[i*3]=w;colors[i*3+1]=.08+.7*Math.sin(w*Math.PI);colors[i*3+2]=.32*(1-w)
  }
  mesh.geometry.setAttribute('color',new T.BufferAttribute(colors,3))
  summary='影响 '+count+' 顶点 · 最大 '+max.toFixed(3)
 }
 joint.onchange=refresh;refresh()
 get('#wire').onclick=()=>{heat.wireframe=material.wireframe=!material.wireframe;get('#wire').setAttribute('aria-pressed',String(heat.wireframe))}
 get('#skin').onclick=()=>{mesh.material=mesh.material===heat?material:heat;get('#skin').setAttribute('aria-pressed',String(mesh.material===heat))}
 const ray=new T.Raycaster()
 gl.domElement.addEventListener('click',e=>{
  if(panel.hidden)return
  const rect=gl.domElement.getBoundingClientRect()
  ray.setFromCamera(new T.Vector2((e.clientX-rect.left)/rect.width*2-1,1-2*(e.clientY-rect.top)/rect.height),cam)
  mesh.computeBoundingSphere()
  const hit=ray.intersectObject(mesh,false)[0]
  if(!hit?.face)return
  const {a,b,c}=hit.face
  const distance=(i:number)=>mesh.getVertexPosition(i,new T.Vector3()).applyMatrix4(mesh.matrixWorld).distanceToSquared(hit.point)
  const i=[a,b,c].sort((u,v)=>distance(u)-distance(v))[0]
  get('#pick').textContent='顶点 '+i+'\n'+[0,1,2,3].map(j=>{
   const w=attrs.skinWeight.getComponent(i,j)
   return w?joints[attrs.skinIndex.getComponent(i,j)].name.slice(9)+' '+w.toFixed(4):''
  }).filter(Boolean).join(' · ')
 })
 const bind=actor.bones.map(b=>({q:b.quaternion.clone(),p:b.position.clone(),s:b.scale.clone()}))
 const extras=['绑定姿势','膝盖 0°','膝盖 25°','膝盖 90°','原片待机','原片走路','落地','坐下','沙发起身','摊手介绍','坐姿打字','失重漂浮']
 const list=get('#clips')
 list.innerHTML='<small>待机、走路与队友动作</small>'+model.animations.map(c=>'<button data-name="'+c.name+'">'+c.name+' '+c.duration.toFixed(2)+'</button>').join('')+'<small>骨骼补充与片段采样</small>'+['跑步',...extras].map(n=>'<button data-name="'+n+'">'+n+'</button>').join('')+'<br><a style="color:#efd092" href="/?guest&fall">坠落沙发 ↗</a>'
 const pause=(v:boolean)=>{paused=v;get('#pause').textContent=v?'播放':'暂停'}
 function select(n:string){
  panel.hidden=n!==drop
  get('#fallMode').setAttribute('aria-pressed',String(!panel.hidden))
  if(!panel.hidden){
   expression.value='';frame(.93,3.8)
   get('#transport').append(get('#timeline'));get('#angles').append(get('#views'))
  }else{
   get('#clips').nextElementSibling!.after(get('#views'))
   get('hr').before(get('#timeline'))
   if(mesh.material===heat)get('#skin').click()
   if(material.wireframe)get('#wire').click()
  }
  name=n;serial++;time=0;pause(false)
  duration=actor.clips.find(c=>c.name===n.replace(/^原片/,''))?.duration??(n==='落地'?.85:2)
  if(n===drop)duration=9
  if(!source&&(n==='走路'||n==='跑步'))duration=4*strideLength(Number(n==='跑步'))/(n==='跑步'?2.8:1.4)
  scrub.max=String(duration)
  list.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.name===name)))
 }
 list.onclick=e=>{const n=(e.target as HTMLElement).dataset.name;if(n)select(n)}
 get('#fallMode').onclick=()=>select(drop)
 for(let i=0;i<=10;i++){
  const b=document.createElement('button');b.textContent=i*10+'%'
  b.onclick=()=>{pause(true);time=duration*i/10}
  get('#marks').append(b)
 }
 select(new URLSearchParams(location.search).has('drop')?drop:name)
 get('#pause').onclick=()=>{if(time>=duration){time=0;serial++};pause(!paused)}
 get('#prev').onclick=()=>{pause(true);time=Math.max(0,time-1/60)}
 get('#step').onclick=()=>{pause(true);time=Math.min(duration,time+1/60)}
 scrub.oninput=()=>{pause(true);time=+scrub.value}
 let last=performance.now(),frames=0,stamp=last
 gl.setAnimationLoop(now=>{
  const dt=Math.min(.08,(now-last)/1000);last=now
  if(!paused)time+=dt*Number((get('#rate') as HTMLSelectElement).value)
  if(time>=duration&&!paused){
   if(['待机','走路','跑步','挥手跳舞','坐姿打字','失重漂浮','原片待机','原片走路'].includes(name))time%=duration
   else{time=duration;pause(true)}
  }
  scrub.value=String(time)
  const seated=name==='坐下'||name==='沙发起身'||name==='坐姿打字',land=name==='落地'
  const amount=T.MathUtils.smootherstep(time,0,1.65)
  let pose:Pose=poses.front
  if(seated)pose=mixPose(poses.front,poses.seated,name==='坐下'?amount:name==='沙发起身'?1-amount:1)
  if(name.startsWith('膝盖')){
   const knee=parseInt(name.slice(3))
   pose={...poses.front,legs:[[-knee,-4,knee,0],[-knee,4,knee,0]]}
  }
  if(name==='摊手介绍')pose=poses.present
  if(name==='失重漂浮')pose=poses.float
  const shot=name===drop&&time>=1?performanceAt(time-1,dest):null
  if(name===drop)pose=shot?.pose??fallPose(time)
  const support=seating(pose,true)
  world.position.y=(source?.56:asset.hip)+(name===drop?0:.12*pose.seated)
  props.visible=name!==drop&&(seated||!!pose.floating)
  if(props.visible)draw(pose,time,support,true)
  const gait=!source&&['待机','走路','跑步'].includes(name)&&!expression.value
  const run=Number(name==='跑步'),moving=Number(name!=='待机')
  const phase=time*(run?2.8:1.4)/strideLength(run)
  if(expression.value){const id=expression.value,w=+strength.value
   pose={...pose,head:[pose.head[0],pose.head[1],pose.head[2]+(expressions[id].tilt??0)*w],face:blendExpression(poses.front.face,id,w)}
  }
  const native=name!==drop&&(!extras.includes(name)||land||name.startsWith('原片'))&&!expression.value
  actor.apply(pose,{timeSeconds:time,target:'front',animated:true,instant:true,progress:1,playback:{clip:land?'跳跃':native?name.replace(/^原片/,''):'待机',gait:shot&&time>=8.45?{phase:0,amount:0,run:0}:gait?{phase,amount:moving,run}:undefined,time:land?1.31+time:time,blend:+native,restart:serial}})
  if(name==='绑定姿势'){
   actor.bones.forEach((b,i)=>{b.position.copy(bind[i].p);b.quaternion.copy(bind[i].q);b.scale.copy(bind[i].s)})
   actor.root.quaternion.identity()
  }
  if(name!==drop)actor.root.position.add(support.hips)
  else{
   if(shot)actor.blink(impactBlink(time-1))
   const b=joints[+joint.value],deg=b.rotation.toArray().slice(0,3).map(v=>(Number(v)*180/Math.PI).toFixed(1))
   get('#clock').textContent=time.toFixed(3)+' / 9 s · '+(100*time/9).toFixed(1)+'% · '+Math.round(time*60)+' 帧'
   get('#info').textContent='XYZ° '+deg.join('  ')+'\n缩放 '+b.scale.toArray().map(v=>v.toFixed(3)).join(' ')+'\n'+summary+
    '\n原片 0 · 程序 1 · 放松 '+pose.relax.toFixed(2)+'\n空中 '+pose.floating.toFixed(2)+' · 支撑 '+pose.brace.toFixed(2)+' · 其余 '+(1-pose.floating-pose.brace).toFixed(2)
  }
  if(markers.visible){
   for(const [i,side] of ['Right','Left'].entries()){
    const f=model.getObjectByName('mixamorig'+side+'ToeBase')!
    f.getWorldPosition(markers.children[i].position)
    markers.children[i].visible=!gait||footCycle(phase+i*.5,run).stance
   }
   model.getObjectByName('mixamorigHips')!.getWorldPosition(markers.children[2].position)
   if(gait){
    const points=Array.from({length:33},(_,i)=>new T.Vector3(-.46+i*.028,asset.hip-(.033+.051*run)*moving+moving*(.007+.022*run)*Math.cos(i*Math.PI/8),.26))
    trail.geometry.setFromPoints(points)
   }
   trail.visible=gait
  }
  orbit.update();gl.render(scene,cam);frames++
  if(now-stamp>300){
   get('hr + output').textContent=name+'　'+time.toFixed(2)+' s　'+Math.round(frames*1000/(now-stamp))+' FPS\n'+(native?Object.entries(actor.weights).filter(([,w])=>w>.001).map(([n,w])=>n+' '+w.toFixed(2)).join(' · '):'程序姿势 1.00')+'\n'+actor.bones.length+' 骨骼 · '+gl.info.render.triangles+' 三角面 · '+gl.info.render.calls+' 次绘制'
   stamp=now;frames=0
  }
 })
}
