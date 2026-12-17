import * as T from 'three'
import { createActor } from './adapter'
import { createProps } from './props'
import { joint, palette, rad } from './materials'
import { mixPose,poseForView,type PoseId,type View } from './poses'

type Frame = {x:number; y:number; size:number; blur:number; fade:number; extra:number}

function lighting(scene:T.Scene){
  scene.add(new T.HemisphereLight(0xfff5ed,0xfbc59b,1.17))
  const sun=new T.DirectionalLight(0xffefdf,2.74)
  sun.position.set(-4.7,6.8,4.4)
  sun.target.position.set(0,1,0)
  sun.castShadow=true
  sun.shadow.mapSize.set(1024,1024)
  Object.assign(sun.shadow.camera,{left:-3.5,right:3.5,top:3.5,bottom:-3.5,near:1,far:18})
  sun.shadow.normalBias=.012
  sun.shadow.bias=-.00028
  sun.shadow.radius=4
  sun.shadow.intensity=.78
  const rim=new T.DirectionalLight(0xffdfae,4.16)
  rim.position.set(2,1.8,-2.8)
  const fill=new T.DirectionalLight(0xd2e4ff,.71)
  fill.position.set(4,1,4)
  const bounce=new T.DirectionalLight(0xffd39e,.55)
  bounce.position.set(-2,-.65,3)
  scene.add(sun,sun.target,rim,fill,bounce)
  return sun
}

// 一个渲染器和一份角色实例，镜头位置、画布构图和姿势共享同一过渡进度。
export function mountStage(canvas:HTMLCanvasElement,slots:HTMLElement[],initial:PoseId,slot:number,viewpoint:View) {
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:true})
  if (!gl) throw new Error('WebGL 2 unavailable')
  const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true})
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  renderer.setClearColor(0,0)
  const scene=new T.Scene()
  const sun=lighting(scene)
  const camera=new T.OrthographicCamera(-1,1,1,-1,.1,42)
  const world=joint(scene,'stage')
  const c=palette()
  const actor=createActor(world,c)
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
        fade:el.closest('#intro') && innerWidth<=760 ? 1 : 0 }
    })
  }
  measure()
  let start=poseForView(initial,viewpoint),end=start,target=initial,progress=1,pose=start
  let frame=layout[slot],source=frame,goal=slot
  let elapsed=0,previous=performance.now(),request=0,paused=false,disposed=false,dirty=true
  let lastSize=0, lastDraw=0, resolution=0
  const resize=new ResizeObserver(()=>{
    measure()
    fitBuffer()
    source=layout[goal]
    dirty=true
    schedule()
  })
  slots.forEach(el=>resize.observe(el))
  const sizeRoot=canvas.parentElement!
  resize.observe(sizeRoot)
  // 只在视窗变化时分配绘图缓冲区。镜头运动使用合成层缩放。
  function fitBuffer(){
    const pixels = Math.max(...layout.map(r=>r.size)) * Math.min(devicePixelRatio,1.55)
    resolution=Math.max(1,Math.min(1450,Math.round(pixels)))
    if(resolution!==lastSize){
      renderer.setSize(resolution,resolution,false)
      lastSize=resolution
    }
  }
  fitBuffer()
  function draw(){
    const view=pose.camera
    const half=(view.height+frame.extra)/2
    camera.left=camera.bottom=-half
    camera.right=camera.top=half
    camera.position.setFromSphericalCoords(12,Math.PI/2-view.pitch*rad,view.yaw*rad)
    camera.lookAt(0,0,0)
    camera.position.add(new T.Vector3(...view.center))
    camera.position.y-=frame.extra/2
    camera.updateProjectionMatrix()
    const dynamic=!reduced.matches
    actor.apply(pose,{target,progress,timeSeconds:elapsed,animated:dynamic})
    props(pose,dynamic?elapsed:0)
    Object.assign(canvas.style,{
      width:resolution+'px',height:resolution+'px',transformOrigin:'0 0',
      transform:'translate3d('+frame.x+'px,'+frame.y+'px,0) scale('+frame.size/resolution+')',
      filter:frame.blur>.01?'blur('+frame.blur*resolution/frame.size+'px) brightness('+(1-frame.blur*.024)+')':'none',
      maskImage:frame.fade>.5?'linear-gradient(black 78%,transparent 99%)':'none',
    })
    renderer.render(scene,camera)
    canvas.dataset.pose=target
    canvas.dataset.settled=String(progress===1)
    sizeRoot.style.setProperty('--motion',String(progress))
    dirty=false
  }
  function render(now:number){
    request=0
    if (disposed || document.hidden) return
    const step=Math.min(.1,Math.max(0,(now-previous)/1000))
    previous=now
    if (!paused && !reduced.matches){
      elapsed+=step
      progress=Math.min(1,progress+step/(start.camera.height===end.camera.height ? .55 : .86))
    }
    if (reduced.matches) progress=1
    if (dirty || progress<1 || canvas.dataset.settled!=='true' || now-lastDraw>1000/30-1) {
      pose=mixPose(start,end,progress)
      const t=progress*progress*(3-2*progress)
      const blend=(key:keyof Frame)=>source[key]+(layout[goal][key]-source[key])*t
      frame={x:blend('x'),y:blend('y'),size:blend('size'),blur:blend('blur'),fade:blend('fade'),extra:blend('extra')}
      draw()
      lastDraw=now
    }
    if(!paused&&!reduced.matches)schedule()
  }
  function schedule(){
    if(!request&&!disposed)request=requestAnimationFrame(render)
  }
  function wake(){
    previous=performance.now()
    dirty=true
    schedule()
  }
  document.addEventListener('visibilitychange',wake)
  reduced.addEventListener('change',wake)
  // 首帧就让 GPU 准备好椅子和电脑的材质，避免它们首次出现时编译着色器。
  void renderer.compileAsync(scene,camera)
  render(previous)
  return {
    select(next:PoseId,index:number,view:View) {
      if(next===target && index===goal && view===viewpoint)return
      viewpoint=view
      end=poseForView(next,view)
      start=pose
      target=next
      source=frame
      goal=index
      progress=(reduced.matches||paused)?1:0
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
      document.removeEventListener('visibilitychange',wake)
      reduced.removeEventListener('change',wake)
      resize.disconnect()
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
      renderer.dispose()
    },
  }
}
