import {audio} from '../audio/mixer'
import { cinema } from '../room/cinema'
import type { FolderMode } from '../Folder'
import type { BiographyProgress } from '../biography'
import { chapterSeconds } from '../chapters'
import { biographyPose, createExitMotion, createPresentation } from './biographyPose'
import { watchIntro, type LookNotice } from './gaze'
import { lightPass } from './lightPass'
import { canUseWater, rippleField } from './ripple'
import {seating} from './seat'
import * as T from 'three'
import { loadModel } from './native'
import { createActor } from './adapter'
import { createProps } from './props'
import { joint, palette, rad } from './materials'
import { chapters,fallPose,folderPose,mixPose,poses,poseForView,type PoseId,type View } from './poses'

type Frame = {x:number; y:number; size:number; blur:number; fade:number; extra:number}

function lighting(scene:T.Scene){
  scene.add(new T.HemisphereLight(0xffeee0,0xfcd2bb,.84))
  const sun=new T.DirectionalLight(0xffebd9,3.34)
  sun.position.set(4.9,5.8,4.2)
  sun.target.position.set(0,1,0)
  sun.castShadow=true
  sun.shadow.mapSize.set(1024,1024)
  Object.assign(sun.shadow.camera,{left:-3.5,right:3.5,top:3.5,bottom:-3.5,near:1,far:18})
  sun.shadow.normalBias=.012
  sun.shadow.bias=-.00028
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.radius=3
  sun.shadow.intensity=.78
  const rim=new T.DirectionalLight(0xcbd9ff,2.25)
  rim.position.set(-3.5,1.4,-2.1)
  const fill=new T.DirectionalLight(0xffddb3,1.95)
  fill.position.set(4.7,1.6,-3.1)
  const bounce=new T.DirectionalLight(0xffead4,.46)
  bounce.position.set(-1,0,3.6)
  scene.add(sun,sun.target,rim,fill,bounce)
  return sun
}

// 先确认设备能画 3D，避免静态后备页下载整份 GLB。
export async function prepareStage(canvas:HTMLCanvasElement,signal:AbortSignal){
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:true})
  if(!gl)throw new Error('WebGL 2 unavailable')
  return {gl,model:await loadModel(signal)}
}

// 一个渲染器和一份角色实例，镜头位置、画布构图和姿势共享同一过渡进度。
export function mountStage(canvas:HTMLCanvasElement,slots:HTMLElement[],initial:PoseId,slot:number,viewpoint:View,{gl,model}:Awaited<ReturnType<typeof prepareStage>>,onLook?:LookNotice,biography?:BiographyProgress) {
  const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true})
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  renderer.setClearColor(0,0)
  const pass=lightPass(renderer)
  const scene=new T.Scene()
  const sun=lighting(scene)
  const camera=new T.OrthographicCamera(-1,1,1,-1,.1,42)
  const world=joint(scene,'stage')
  const c=palette()
  const anchor=joint(world,'pelvis-anchor')
  const actor=createActor(anchor,model)
  canvas.dataset.model=model.userData.avatarId
  const props=createProps(world,c)
  const reduced=matchMedia('(prefers-reduced-motion: reduce)')
  let layout:Frame[]=[]
  function measure() {
    layout=slots.map(el=>{
      const b=el.getBoundingClientRect()
      const container=el.parentElement!.getBoundingClientRect()
      // 坐姿在窄屏完全进入视窗时，向下扩展镜头，保留鞋底和椅脚。
      const top=b.top-container.top
      const room=(container.height-top)/b.width
      return { x:b.left,y:top,size:b.width,
        extra:el.closest('#portfolio') ? .86*T.MathUtils.smoothstep(room,.8,1) : 0,
        blur:el.closest('#works') ? (innerWidth<=760?5:8) : 0,
        fade:el.closest('#intro') && getComputedStyle(el).maskImage!=='none' ? 1 : 0 }
    })
  }
  measure()
  let start=poseForView(initial,viewpoint),end=start,target=initial,progress=1,pose=start
  let frame=layout[slot],source=frame,goal=slot
  let elapsed=0,previous=performance.now(),request=0,paused=false,disposed=false,dirty=true
  let lastDraw=0, resolution=0
  const water=onLook && canUseWater() ? rippleField(renderer) : undefined
  const exitMotion=createExitMotion()
  let onCover=true, lastPage=-1
  let folder:FolderMode='closed', glance=0, retreat=0
  const introduce=createPresentation()
  const film=biography?cinema(renderer,pass,scene,world,anchor,actor,props,()=>layout,()=>elapsed,clock=>{
    // 小屋期间不会推进履历的跨章插值。交棒时不能再从失重姿势向封面插值一遍。
    elapsed=clock;progress=1;goal=0;target='front'
    start=end=pose=poses.front
    source=frame=layout[0]
    gaze?.resume()
    lastDraw=performance.now()
  }):null
  const canLook=()=>!film?.busy() && target==='front' && !biography?.cover && scrollY<=0 && progress===1 && !paused && !reduced.matches
  const gaze=onLook && watchIntro(()=>layout[0],canLook,onLook,water?.waves)
  const resize=new ResizeObserver(()=>{
    measure()
    water?.waves.clear()
    fitBuffer()
    source=layout[goal]
    dirty=true
    schedule()
  })
  slots.forEach(el=>resize.observe(el))
  const sizeRoot=canvas.parentElement!
  resize.observe(sizeRoot)
  // 视窗变化时重算人物的方形缓冲区，章节间的镜头运动仍使用合成层缩放。
  let width=1,height=1
  function fitBuffer(){
    const pixels = Math.max(...layout.map(r=>r.size)) * Math.min(devicePixelRatio,1.55)
    resolution=Math.max(1,Math.min(1450,Math.round(pixels)))
    width=sizeRoot.clientWidth
    height=sizeRoot.clientHeight
  }
  fitBuffer()
  function draw(now:number){
    const view=pose.camera
    const framing=actor.framing?.(view.height)
    const half=((framing?.height??view.height)+frame.extra)/2
    // 镜头拉远时方形画布底边可能落在窗口内。向下补足视野，屏幕上的比例和锚点不变。
    const full=!!water && canLook()
    const pad=full || !biography ? 0 : Math.max(0,Math.min(frame.size*.6,height-frame.y-frame.size))*(1-frame.fade)
    // 尾屏给漂浮物留出左右空间。正交视野随画布等比扩展，人物不缩小。
    const wide=!!biography && width>760
    const margin=wide ? .17*frame.size*pose.floating : 0
    const drawSize=frame.size+pad+2*margin
    const extra=half*(pad+2*margin)/Math.max(1,frame.size)
    const above=half*2*margin/Math.max(1,frame.size)
    camera.left=-half-extra
    camera.right=half+extra
    camera.top=half+above
    camera.bottom=-half-2*extra+above
    camera.position.setFromSphericalCoords(12,Math.PI/2-view.pitch*rad,view.yaw*rad)
    camera.lookAt(0,0,0)
    camera.position.add(new T.Vector3(...view.center))
    const support=seating(pose,wide)
    anchor.position.copy(support.hips)
    camera.position.add(support.camera)
    camera.position.y-=frame.extra/2+(framing?.drop??0)
    camera.updateProjectionMatrix()
    const dynamic=!reduced.matches
    const timeline=dynamic && goal<=1 && progress===1 ? biography : undefined
    let touch:[number,number,number]|undefined
    if(timeline && pose.arms[0].point>.001){
      const box=document.querySelector('.bio-copy')?.getBoundingClientRect()
      if(box){
        camera.updateMatrixWorld()
        const x=box.right-12,y=box.top+Math.min(box.height*.62,145)-height*.055*pose.swipe
        const tip=new T.Vector3(2*(x-frame.x+pad/2+margin)/drawSize-1,1-2*(y-frame.y+margin)/drawSize,0)
        const depth=new T.Vector3(0,0,.23).add(anchor.position).project(camera).z
        tip.z=depth
        tip.unproject(camera).sub(anchor.position)
        touch=tip.applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(...pose.root.map(v=>v*rad) as [number,number,number],'YXZ')).invert()).toArray()
      }
    }
    actor.apply(pose,{target,progress,touch,timeSeconds:elapsed,animated:dynamic,biography:timeline})
    props(pose,dynamic?elapsed:0,support,wide)
    // 首屏需要覆盖墙面，人物的离屏深度与颜色始终保持原来的方形取景。
    const scale=Math.min(devicePixelRatio,1.8,2560/width,1800/height)
    const w=full?Math.round(width*scale):resolution, h=full?Math.round(height*scale):resolution
    if(canvas.width!==w || canvas.height!==h)renderer.setSize(w,h,false)
    Object.assign(canvas.style,{
      width:(full?width:resolution)+'px',height:(full?height:resolution)+'px',transformOrigin:'0 0',
      transform:full?'none':'translate3d('+(frame.x-pad/2-margin)+'px,'+(frame.y-margin)+'px,0) scale('+drawSize/resolution+')',
      filter:frame.blur>.01?'blur('+frame.blur*resolution/drawSize+'px) brightness('+(1-frame.blur*.024)+')':'none',
      maskImage:!full && frame.fade>0
        ? 'linear-gradient(black '+(100-22*Math.min(1,frame.fade*4))+'%,transparent 100%)' : 'none',
    })
    const wet=full && water.waves.active && water.draw(camera,now,width,height)
    const bounds=full?frame:{x:0,y:0,size:resolution,fade:0}
    pass.draw(scene,camera,resolution,bounds,full?width:resolution,full?height:resolution,wet?water:undefined)
    canvas.dataset.ripple=wet?'active':full?'idle':'off'
    if(pose.typing>.5&&Math.sin(elapsed*13)<-.8)audio.play("keyboard","action",.5,0,1,.2)
    canvas.dataset.pose=target
    canvas.dataset.settled=String(progress===1 && Number.isInteger(biography?.page ?? goal))
    sizeRoot.style.setProperty('--motion',String(progress))
    dirty=false
  }
  function blendFrame(a:Frame,b:Frame,t:number){
    if(t===0)return a
    if(t===1)return b
    const blend=(key:keyof Frame)=>a[key]+(b[key]-a[key])*t
    return {x:blend('x'),y:blend('y'),size:blend('size'),blur:blend('blur'),fade:blend('fade'),extra:blend('extra')}
  }
  // 先确定目录这一端的构图，再与相邻章节混合。进入画廊时不会重新经过打字近景。
  function directoryFrame(compact:boolean){
    const size=Math.min(width*(compact ? .74 : .37),height*(compact ? .46 : .61))
    const back={x:width-size*.82,y:height-size*.94,size,blur:compact?3.5:4.5,fade:0,extra:0}
    return blendFrame(layout[2],back,T.MathUtils.smoothstep(retreat,0,1))
  }
  function render(now:number){
    request=0
    if (disposed || document.hidden) return
    const step=Math.min(.1,Math.max(0,(now-previous)/1000))
    previous=now
    if(film?.draw(step)){dirty=true;schedule();return}
    if (!paused && !reduced.matches){
      elapsed+=step
      progress=Math.min(1,progress+step/(start.camera.height===end.camera.height ? .55 : chapterSeconds))
    }
    if (reduced.matches) progress=1
    // 点击卡片后继续向画廊退远。只有在目录原地关合时才回到打字近景。
    const page=biography?.page ?? goal
    const advance=(value:number,open:boolean,seconds:number)=>
      reduced.matches ? Number(open) : T.MathUtils.clamp(value+(open?1:-1)*step/seconds,0,1)
    const toGallery=page>2 && page<3
    const nextGlance=toGallery ? glance : advance(glance,folder!=='closed',.32)
    const nextRetreat=toGallery ? retreat : advance(retreat,folder==='open',.54)
    if(glance!==nextGlance || retreat!==nextRetreat)dirty=true
    glance=nextGlance
    retreat=nextRetreat
    // 追视和回正期间紧跟显示刷新，停稳后降低待机帧率。
    const tracking=gaze?.moving || water?.waves.active
    if (biography?.page!==undefined && lastPage!==biography.page) dirty=true
    if (dirty || progress<1 || canvas.dataset.settled!=='true' || tracking || now-lastDraw>1000/30-1) {
      let destination=end, framing=layout[goal]
      if (biography && Math.abs(page-goal)>1 && !reduced.matches) {
        // 跨章点击时等待 React 指定新目标，保留上一帧作为过渡起点。
        schedule()
        return
      }
      lastPage=page
      const compact=width<=760 && width<=height*1.2
      if (biography && page<=1 && !reduced.matches) {
        const {cover}=biography
        // 读取最后一个追视姿势后再清空惯性，回到顶部时从正面重新追视。
        const returning=exitMotion(cover,progress===1 ? pose : poses.front)
        if (cover>0 && onCover) gaze?.reset()
        onCover=cover===0
        const sample=biographyPose(biography,returning,compact)
        destination=sample.pose
        framing=blendFrame(layout[0],layout[1],sample.pullback)
      } else {
        onCover=false
        exitMotion(1,poses.front)
        if (biography && page>1 && !reduced.matches) {
          const from=Math.floor(page), to=Math.ceil(page), t=page-from
          const at=(index:number)=>{
            if(index===1)return biographyPose(biography,poses.front,compact).pose
            if(index===2 && glance)return folderPose(glance)
            return poses[chapters[index]]
          }
          const frameAt=(index:number)=>index===2 && retreat ? directoryFrame(compact) : layout[index]
          const falling=width>760 && from===3 && to===4
          destination=falling ? fallPose(t) : mixPose(at(from),at(to),t)
          framing=blendFrame(frameAt(from),frameAt(to),t*t*(3-2*t))
          if(falling)framing={...framing,blur:layout[3].blur*(1-T.MathUtils.smoothstep(t,0,.18))}
        } else if(biography && goal===2 && reduced.matches){
          destination=folderPose(glance)
          framing=directoryFrame(compact)
        }
      }
      pose=mixPose(start,destination,progress)
      if(biography && !reduced.matches) pose=introduce(pose,biography.swipe?.target??biography.entry,page,elapsed,biography.swipe?.seconds,progress)
      if (gaze && canLook()) pose=gaze.apply(pose,T.MathUtils.clamp((now-lastDraw)/1000,0,.04))
      frame=blendFrame(source,framing,progress*progress*(3-2*progress))
      draw(now)
      lastDraw=now
    }
    if(film || (!paused&&!reduced.matches))schedule()
  }
  function schedule(){
    if(!request&&!disposed)request=requestAnimationFrame(render)
  }
  function wake(){
    if (!canLook()) gaze?.reset()
    previous=performance.now()
    dirty=true
    schedule()
  }
  function scroll(){
    // 每个滚动帧都取样，静止后恢复待机帧率。
    if (!reduced.matches) dirty=true
  }
  if(biography) window.addEventListener('scroll',scroll,{passive:true})
  document.addEventListener('visibilitychange',wake)
  reduced.addEventListener('change',wake)
  // 首帧就让 GPU 准备好椅子和电脑的材质，避免它们首次出现时编译着色器。
  void renderer.compileAsync(scene,camera)
  render(previous)
  return {
    setFolder(mode:FolderMode){
      if(folder===mode)return
      folder=mode
      dirty=true
      schedule()
    },
    select(next:PoseId,index:number,view:View) {
      if(next===target && index===goal && view===viewpoint)return
      viewpoint=view
      end=poseForView(next,view)
      start=pose
      target=next
      source=frame
      // 相邻章节直接使用滚动进度。跨章直达从当前姿势做一次平滑过渡。
      const scrub=biography && Math.abs(index-goal)<=1
      goal=index
      progress=(reduced.matches||paused||scrub)?1:0
      canvas.dataset.settled='false'
      wake()
    },
    pause(stop:boolean){
      paused=stop
      wake()
    },
    destroy(){
      disposed=true
      cancelAnimationFrame(request)
      window.removeEventListener('scroll',scroll)
      document.removeEventListener('visibilitychange',wake)
      reduced.removeEventListener('change',wake)
      gaze?.dispose()
      resize.disconnect()
      film?.dispose()
      actor.dispose?.()
      sun.shadow.dispose()
      const materials=new Set<T.Material>(Object.values(c))
      scene.traverse(o=>{
        if(o instanceof T.Mesh) {
          o.geometry.dispose()
          if(o instanceof T.InstancedMesh)o.dispose()
          materials.add(o.material)
        }
      })
      materials.forEach(mat=>{
        if ('map' in mat && mat.map instanceof T.Texture)mat.map.dispose()
        mat.dispose()
      })
      water?.dispose()
      pass.dispose()
      renderer.dispose()
    },
  }
}
