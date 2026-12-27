import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { armMotion, bindLeg, driveBody } from './rig'
import { armSurface } from './teamHand'
import { skinRoughness, skinTone } from './teamSkin'
import { portraitColor } from './portraitSurface'
import { portraitMotion } from './portraitMotion'
import type { Actor } from './adapter'
import type { Arm } from './poses'

// 只从打包目录读取固定资源。来源场景的 avatarId 是往返标识，不拼接到文件路径。
export async function loadModel(signal:AbortSignal){

  try {
    const loadOne=async(name:string)=>{const r=await fetch(import.meta.env.BASE_URL+'models/'+name,{cache:'no-cache',signal:AbortSignal.any([AbortSignal.timeout(20000),signal])});if(!r.ok)throw Error('HTTP '+r.status);const g=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(await r.arrayBuffer(),'');g.scene.userData.animations=g.animations;return g.scene}
    const [qbanScene,origScene]=await Promise.all([loadOne('qban.glb'),loadOne('f2516649.glb')])
    const group=new T.Group();qbanScene.name='QbanRoot';origScene.name='OrigRoot';group.add(qbanScene,origScene)
    if(!signal.aborted)return group
    releaseModel(group,true);return null
    const response=await fetch(import.meta.env.BASE_URL+'models/qban.glb',{
      cache:'no-cache',
      signal:AbortSignal.any([AbortSignal.timeout(15000),signal]),
    })
    if(!response.ok)throw Error('HTTP '+response.status)
    const gltf=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(await response.arrayBuffer(),'');const scene=gltf.scene;scene.userData.animations=gltf.animations
    if(!signal.aborted)return scene
    releaseModel(scene,true)
  } catch(error) {
    if(!signal.aborted)console.warn('角色资源加载失败，停止显示并提示重试。',error)
  }
  return null
}

// 舞台统一释放材质和几何体。未挂载或损坏的加载结果在此直接释放。
function releaseModel(root:T.Group,detached=false){
  const skeletons = new Set<T.Skeleton>()
  root.traverse(node=>{
    if(!(node instanceof T.SkinnedMesh))return
    skeletons.add(node.skeleton)
    const image=node.material.map?.image
    image?.close?.()
    if(detached){
      node.geometry.dispose()
      node.material.map?.dispose()
      node.material.dispose()
    }
  })
  skeletons.forEach(s=>s.dispose())
}

// 两张原图里自带的阴影方向不同。沿绑定姿势的皮肤区渐变到同一底色，
// 保留 Three 的灯光和阴影，转头时过渡区域也跟着皮肤走。
function blendSkin(material:T.MeshStandardMaterial,relax?:{value:number}){
  const portrait=!!relax
  material.customProgramCacheKey=()=>portrait?'portrait-skin':'collar-skin'
  material.onBeforeCompile=shader=>{
    shader.uniforms.skinTone={value:skinTone}
    shader.uniforms.skinRoughness={value:skinRoughness}
    shader.vertexShader='varying vec3 restPoint;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nrestPoint = position;')
    if(relax){
      shader.uniforms.relaxLips=relax
      shader.vertexShader='varying vec3 facialPoint;\n'+shader.vertexShader.replace('#include <morphtarget_vertex>',
        '#include <morphtarget_vertex>\nfacialPoint=transformed;')
      shader.fragmentShader='varying vec3 facialPoint;uniform float relaxLips;\n'+shader.fragmentShader
    }
    shader.fragmentShader='varying vec3 restPoint; uniform vec3 skinTone; uniform float skinRoughness;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      ${portrait?portraitColor:''}
      float h = restPoint.y;
      float r = length(restPoint.xz - vec2(0.,.018));
      float neckMix = smoothstep(1.56,1.637,h) * (1.-smoothstep(1.691,1.855,h))
                    * (1.-smoothstep(.222,.266,r));
      diffuseColor.rgb = mix(diffuseColor.rgb,skinTone,neckMix);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      ${portrait?'roughnessFactor=mix(roughnessFactor,skinRoughness+.035*(1.-warmth)-.025*mouth,skin);':''}
      roughnessFactor = mix(roughnessFactor,skinRoughness,neckMix);
    `)
  }
}

export function teamFraming(viewHeight:number,headScale:number,headBase:number){
  const change=1-headScale
  const close=1-T.MathUtils.smoothstep(viewHeight,3.02,4.04)
  const zoom=change*close*2.12
  const drop=change*T.MathUtils.lerp(.49,2.438-headBase,close)-.072*zoom
  return {height:viewHeight-zoom,drop}
}

function bindArm(upper:T.Bone,lower:T.Bone,hand:T.Bone,side:number,skin:T.Object3D|undefined){
  if(!(skin instanceof T.SkinnedMesh))throw Error('Missing arm surface')
  const forearm=hand.position.clone(), arm=lower.position.clone()
  const a=arm.length(), b=forearm.length()
  arm.normalize()
  forearm.normalize()
  // 实时曲面以腕骨为原点，顶点已包含肘腕修正，不再叠加一次线性蒙皮。
  const surface=armSurface(side,skin.geometry)
  const palm=new T.Mesh(surface.geometry,skin.material)
  palm.name='Palm'
  palm.castShadow=palm.receiveShadow=true
  palm.frustumCulled=false
  for(const {finger} of surface.digits)palm.add(finger)
  skin.removeFromParent()
  hand.add(palm)
  const lowerRotation=new T.Quaternion()
  const forward=new T.Vector3(),axis=new T.Vector3(),correction=new T.Quaternion()
  let lastPose:Arm|undefined
  return (pose:Arm,seconds:number,typing:number)=>{
    if(lastPose===pose && !typing)return
    lastPose=typing?undefined:pose
    // 手指加长后略抬掌根，收小腕骨上下摆幅，敲击主要由手指完成。
    const lift=side<0 ? .0295 : .026
    const {bend,forearm:direction,worldHand,beat}=armMotion(pose,seconds,typing,side,upper.position,a,b,lift,.012)
    // 直接跳章时手掌和前臂插值速度不同。只修正过大的折腕角度，不改变掌心旋转。
    forward.set(0,0,1).applyQuaternion(worldHand)
    const excess=forward.angleTo(direction)-Math.PI/3
    if(excess>0){
      axis.crossVectors(forward,direction).normalize()
      worldHand.premultiply(correction.setFromAxisAngle(axis,excess))
    }
    surface.pose(bend,direction,worldHand,pose.curl,beat+4,typing,pose.point)
    upper.quaternion.setFromUnitVectors(arm,bend.normalize())
    lowerRotation.setFromUnitVectors(forearm,direction.normalize())
    lower.quaternion.copy(upper.quaternion).invert().multiply(lowerRotation)
    hand.quaternion.copy(lowerRotation).invert().multiply(worldHand)
  }
}

const QBAN_CLIPS:Record<string,string>={front:'待机',up:'待机',down:'待机',left:'打招呼',right:'打招呼',present:'打招呼',seated:'待机',gallery:'挥手跳舞',float:'兴奋'}
export function qbanActor(root:T.Group):Actor|null{
  const clips=(root.userData.animations??[]) as T.AnimationClip[]
  let hasHips=false;root.traverse(n=>{if(n.name.includes('Hips'))hasHips=true});if(!clips.length||!hasHips)return null
  root.traverse(node=>{if(node instanceof T.SkinnedMesh){node.frustumCulled=false;node.castShadow=node.receiveShadow=true;
    const mats=Array.isArray(node.material)?node.material:[node.material];
    for(const mat of mats){const m=mat as T.MeshStandardMaterial;if(m.map){m.map.colorSpace=T.SRGBColorSpace;m.color.set('#ffffff');m.roughness=.85;m.metalness=0;m.needsUpdate=true}}}})
  const bbox=new T.Box3().setFromObject(root);const h=bbox.max.y-bbox.min.y;
  if(h>0)root.scale.multiplyScalar(1.70/h);root.position.y-=bbox.min.y*root.scale.y
  const mixer=new T.AnimationMixer(root)
  const actions=new Map(clips.map(c=>[c.name,mixer.clipAction(c)]))
  let current:T.AnimationAction|undefined,currentName='',lastTime=0,gestureUntil=0
  const play=(name:string)=>{
    if(name===currentName)return
    const next=actions.get(name);if(!next)return
    next.enabled=true;next.reset();next.setLoop(T.LoopRepeat,Infinity);next.play()
    if(current&&current!==next)next.crossFadeFrom(current,.28,true)
    current=next;currentName=name
  }
  play('待机')
  const onGesture=(e:Event)=>{const name=(e as CustomEvent<string>).detail;if(actions.has(name)){gestureUntil=performance.now()+6000;currentName='';play(name);window.dispatchEvent(new CustomEvent('qban-action-name',{detail:name}))}}
  window.addEventListener('qban-gesture-action',onGesture)
  const lastPos=new T.Vector3();let hasPos=false,walkUntil=0
  return {
    root,
    apply(_pose,motion){
      const dt=Math.min(.05,Math.max(0,motion.timeSeconds-lastTime));lastTime=motion.timeSeconds
      const pos=new T.Vector3();root.getWorldPosition(pos)
      if(hasPos&&pos.distanceTo(lastPos)>.004)walkUntil=performance.now()+350
      lastPos.copy(pos);hasPos=true
      if(performance.now()<gestureUntil){/* 手势动作优先 */}
      else if(performance.now()<walkUntil)play('走路')
      else play(QBAN_CLIPS[motion.target]??'待机')
      mixer.update(dt||1/60)
    },
    dispose:()=>{window.removeEventListener('qban-gesture-action',onGesture);mixer.stopAllAction();releaseModel(root)},
  }
}

export function teamActor(root:T.Group):Actor|null{
  const qbanRoot=root.getObjectByName('QbanRoot') as T.Group|undefined
  const origRoot=root.getObjectByName('OrigRoot') as T.Group|undefined
  if(qbanRoot&&origRoot){
    const qban=qbanActor(qbanRoot);const orig=teamActor(origRoot)
    if(qban&&orig){
      return {root,blink:orig.blink,framing:orig.framing,dispose:orig.dispose,
        apply(pose,motion){
          const inRoom=document.body.dataset.world==='room'||document.body.dataset.world==='fall'
          qbanRoot.visible=inRoom;origRoot.visible=!inRoom
          if(inRoom)qban.apply(pose,motion);else orig.apply(pose,motion)
        }}
    }
  }
  const qban=qbanActor(root);if(qban)return qban
  try {
    const bone=(name:string)=>{
      const node=root.getObjectByName(name)
      if(!(node instanceof T.Bone))throw Error('Missing joint '+name)
      return node
    }
    const spine=bone('Spine'), neck=bone('Neck'), head=bone('Head')
    const portrait=root.getObjectByName('Portrait')
    const outfit=root.getObjectByName('Outfit')
    if(!(portrait instanceof T.SkinnedMesh) || !(outfit instanceof T.SkinnedMesh))throw Error('Missing avatar skin')
    const {headScale=1,headBase=1.69}=portrait.userData
    const face=portraitMotion(portrait,head)
    for(const {material} of [portrait,outfit]){
      if(material instanceof T.MeshStandardMaterial)blendSkin(material,material===portrait.material?face.relax:undefined)
    }
    root.traverse(node=>{
      if(node instanceof T.SkinnedMesh){
        node.frustumCulled=false
        node.castShadow=node.receiveShadow=true
      }
    })
    const limbs=['Right','Left'].map((side,i)=>({
      move:bindArm(bone(side+'UpperArm'),bone(side+'LowerArm'),bone(side+'Hand'),i===0?-1:1,root.getObjectByName(side+'ArmSurface')),
      leg:bindLeg(bone(side+'UpperLeg'),bone(side+'LowerLeg'),bone(side+'Foot'),i===0?-1:1),
    }))
    return {
      root,
      blink:face.blink,
      framing:height=>teamFraming(height,headScale,headBase),
      apply(p,motion){
        driveBody(root,spine,neck,head,p,motion)
        face.move(p.face,motion.timeSeconds,motion.animated)
        limbs.forEach(({move,leg},i)=>{
          move(p.arms[i],motion.animated?motion.timeSeconds:0,p.typing)
          leg(p.legs[i])
        })
      },
      dispose:()=>releaseModel(root),
    }
  } catch(error) {
    releaseModel(root,true)
    console.warn('角色骨骼不匹配，停止显示并提示重试。',error)
    return null
  }
}
