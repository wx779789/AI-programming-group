import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { armMotion, bindLeg, driveBody } from './rig'
import { armSurface } from './teamHand'
import { skinRoughness, skinTone } from './teamSkin'
import { oval } from './materials'
import type { Actor } from './adapter'
import type { Arm, Face } from './poses'

// 只从打包目录读取固定资源。来源场景的 avatarId 是往返标识，不拼接到文件路径。
export async function loadModel(signal:AbortSignal){

  try {
    const response=await fetch(import.meta.env.BASE_URL+'models/f2516649.glb',{
      cache:'no-cache',
      signal:AbortSignal.any([AbortSignal.timeout(15000),signal]),
    })
    if(!response.ok)throw Error('HTTP '+response.status)
    const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(await response.arrayBuffer(),'')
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
function blendSkin(material:T.MeshStandardMaterial){
  material.onBeforeCompile=shader=>{
    shader.uniforms.skinTone={value:skinTone}
    shader.uniforms.skinRoughness={value:skinRoughness}
    shader.vertexShader='varying vec3 restPoint;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\nrestPoint = position;')
    shader.fragmentShader='varying vec3 restPoint; uniform vec3 skinTone; uniform float skinRoughness;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      float h = restPoint.y;
      float r = length(restPoint.xz - vec2(0.,.018));
      float neckMix = smoothstep(1.56,1.637,h) * (1.-smoothstep(1.691,1.855,h))
                    * (1.-smoothstep(.222,.266,r));
      diffuseColor.rgb = mix(diffuseColor.rgb,skinTone,neckMix);
    `).replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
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

function animateFace(mesh:T.SkinnedMesh,head:T.Bone,scale:number){
  const weights=mesh.morphTargetInfluences!
  const index=mesh.morphTargetDictionary!
  if(!weights || !index || ['blink','lookX','lookY','browR','browL','smile','skew','close','round','pucker','puff'].some(key=>index[key]===undefined))throw Error('Missing portrait morphs')
  const shine=new T.MeshBasicMaterial({color:0xfff7de})
  const highlights=[-1,1].map(side=>{
    const spot=oval(head,shine,[0,0,0],[.012,.012,.008])
    spot.castShadow=spot.receiveShadow=false
    return {spot,side}
  })
  return (f:Face,blink:number)=>{
    const x=f.gaze[0]*(1-blink)
    const y=f.gaze[1]*(1-blink)
    weights[index.blink]=blink
    weights[index.lookX]=x
    weights[index.lookY]=y
    for(const {spot,side} of highlights){
      spot.position.set(side*.225+.016+.033*x,.469+.013*y,.605-.004*x-.002*y).multiplyScalar(scale)
      spot.scale.set(.012,.012*(1-blink),.008).multiplyScalar(scale)
      spot.visible=blink<.76
    }
    weights[index.browR]=f.brow[0]-.48
    weights[index.browL]=f.brow[1]-.53
    // 原头像的静止表情已经是露齿笑。限制反向嘴角位移与咬合叠加，
    // 避免向下看、低头打字时上唇被拉平。
    weights[index.smile]=T.MathUtils.clamp(f.smile-.91-.28*f.pucker-.14*f.puff,-1.39,.25)
    weights[index.skew]=f.skew*.88
    weights[index.close]=T.MathUtils.clamp(1-f.jaw/.61+.06*f.bite,0,1)
    weights[index.round]=f.round
    weights[index.pucker]=f.pucker
    weights[index.puff]=f.puff
  }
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
    surface.pose(bend,direction,worldHand,pose.curl,beat+4,typing)
    upper.quaternion.setFromUnitVectors(arm,bend.normalize())
    lowerRotation.setFromUnitVectors(forearm,direction.normalize())
    lower.quaternion.copy(upper.quaternion).invert().multiply(lowerRotation)
    hand.quaternion.copy(lowerRotation).invert().multiply(worldHand)
  }
}

export function teamActor(root:T.Group):Actor|null{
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
    for(const {material} of [portrait,outfit]){
      if(material instanceof T.MeshStandardMaterial)blendSkin(material)
    }
    const face=animateFace(portrait,head,headScale)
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
      framing:height=>teamFraming(height,headScale,headBase),
      apply(p,motion){
        const blink=driveBody(root,spine,neck,head,p,motion)
        face(p.face,blink)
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
