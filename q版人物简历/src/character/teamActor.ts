import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { armMotion, bindLeg, buildHand, driveBody } from './rig'
import { joint, oval, type Palette } from './materials'
import type { Actor } from './adapter'
import type { Arm, Face } from './poses'

// 只从打包目录读取固定资源。来源场景的 avatarId 是往返标识，不拼接到文件路径。
export async function loadModel(signal:AbortSignal){
  if(innerWidth<=760 || new URLSearchParams(location.search).get('model')==='placeholder')return null
  try {
    const response=await fetch(import.meta.env.BASE_URL+'models/f2516649.glb',{
      signal:AbortSignal.any([AbortSignal.timeout(15000),signal]),
    })
    if(!response.ok)throw Error('HTTP '+response.status)
    const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(await response.arrayBuffer(),'')
    if(!signal.aborted)return scene
    releaseModel(scene,true)
  } catch(error) {
    if(!signal.aborted)console.warn('角色资源加载失败，使用简历内置人偶。',error)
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

function animateFace(mesh:T.SkinnedMesh,head:T.Bone){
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
      spot.position.set(side*.225+.016+.033*x,.469+.013*y,.605-.004*x-.002*y)
      spot.scale.set(.012,.012*(1-blink),.008)
      spot.visible=blink<.76
    }
    weights[index.browR]=f.brow[0]-.48
    weights[index.browL]=f.brow[1]-.53
    weights[index.smile]=f.smile-.91
    weights[index.skew]=f.skew
    weights[index.close]=Math.min(1,Math.max(0,1-f.jaw/.61)+.22*f.bite)
    weights[index.round]=f.round
    weights[index.pucker]=f.pucker
    weights[index.puff]=f.puff
  }
}

function bindArm(upper:T.Bone,lower:T.Bone,hand:T.Bone,side:number,c:Palette){
  const forearm=hand.position.clone(), arm=lower.position.clone()
  const a=arm.length(), b=forearm.length()
  arm.normalize()
  forearm.normalize()
  const wrist=joint(hand,'Palm')
  wrist.scale.setScalar(1.16)
  oval(lower,c.skin,hand.position.toArray(),[.094,.116,.099])
  const fingers=buildHand(wrist,side,c)
  const lowerRotation=new T.Quaternion()
  return (pose:Arm,seconds:number,typing:number)=>{
    const {bend,forearm:direction,worldHand,beat}=armMotion(pose,seconds,typing,side,upper.position,a,b)
    upper.quaternion.setFromUnitVectors(arm,bend.normalize())
    lowerRotation.setFromUnitVectors(forearm,direction.normalize())
    lower.quaternion.copy(upper.quaternion).invert().multiply(lowerRotation)
    hand.quaternion.copy(lowerRotation).invert().multiply(worldHand)
    fingers(pose.curl,typing>.5 ? beat+4 : 0)
  }
}

export function teamActor(root:T.Group,c:Palette):Actor|null{
  try {
    const bone=(name:string)=>{
      const node=root.getObjectByName(name)
      if(!(node instanceof T.Bone))throw Error('Missing joint '+name)
      return node
    }
    const spine=bone('Spine'), neck=bone('Neck'), head=bone('Head')
    const portrait=root.getObjectByName('Portrait')
    if(!(portrait instanceof T.SkinnedMesh) || !(root.getObjectByName('Outfit') instanceof T.SkinnedMesh))throw Error('Missing avatar skin')
    const face=animateFace(portrait,head)
    root.traverse(node=>{
      if(node instanceof T.SkinnedMesh){
        node.frustumCulled=false
        node.castShadow=node.receiveShadow=true
      }
    })
    const limbs=['Right','Left'].map((side,i)=>({
      move:bindArm(bone(side+'UpperArm'),bone(side+'LowerArm'),bone(side+'Hand'),i===0?-1:1,c),
      leg:bindLeg(bone(side+'UpperLeg'),bone(side+'LowerLeg'),bone(side+'Foot'),i===0?-1:1),
    }))
    c.skin.color.set('#dd9479')
    return {
      root,
      apply(p,motion){
        const blink=driveBody(root,spine,neck,head,p,motion)
        face(p.face,blink)
        limbs.forEach(({move,leg},i)=>{
          move(p.arms[i],motion.timeSeconds,motion.animated?p.typing:0)
          leg(p.legs[i])
        })
      },
      dispose:()=>releaseModel(root),
    }
  } catch(error) {
    releaseModel(root,true)
    console.warn('角色骨骼不匹配，使用简历内置人偶。',error)
    return null
  }
}
