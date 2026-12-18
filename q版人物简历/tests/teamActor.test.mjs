import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { MeshStandardMaterial, Texture, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { createServer } from 'vite'

// 在 Node 中用占位纹理跳过 JPEG 解码，骨骼、权重和形态键均取自发布的 GLB。
async function loadRig(t){
  const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},optimizeDeps:{noDiscovery:true}})
  t.after(()=>server.close())
  const {teamActor}=await server.ssrLoadModule('/src/character/teamActor.ts')
  const poses=await server.ssrLoadModule('/src/character/poses.ts')
  const file=await readFile(new URL('../public/models/f2516649.glb',import.meta.url))
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  loader.register(()=>({name:'test-textures',loadTexture:async()=>new Texture()}))
  const {scene}=await loader.parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),'')
  const actor=teamActor(scene,{skin:new MeshStandardMaterial()})
  assert.ok(actor)
  t.after(()=>actor.dispose())
  const get=name=>scene.getObjectByName(name)
  const move=(pose,timeSeconds=0)=>{
    actor.apply(pose,{animated:true,timeSeconds,progress:1,target:'front'})
    scene.updateMatrixWorld(true)
  }
  return {...poses,get,move}
}

test('发布模型在五章共用同一套关节，站姿脚底、眼线与相机对齐',async t=>{
  const {get,move,poses}=await loadRig(t)
  move(poses.front)
  const face=get('Portrait'),body=get('Outfit')
  assert.equal(body.skeleton.bones.length,16)
  assert.deepEqual(face.skeleton.bones.map(b=>b.uuid),body.skeleton.bones.map(b=>b.uuid))
  assert(Math.abs(body.geometry.boundingBox.min.y+2.39)<.005)
  const camera=poses.front.camera
  const eyeY=get('Head').getWorldPosition(new Vector3()).y+.448
  assert(Math.abs(.5-(eyeY-camera.center[1])/camera.height-.428)<.01)
  for(const mesh of [face,body]){
    const weights=mesh.geometry.getAttribute('skinWeight')
    const joints=mesh.geometry.getAttribute('skinIndex')
    for(let i=0;i<weights.count;i++){
      const sum=weights.getX(i)+weights.getY(i)+weights.getZ(i)+weights.getW(i)
      assert(Math.abs(1-sum)<.001)
      assert(Math.max(joints.getX(i),joints.getY(i),joints.getZ(i),joints.getW(i))<16)
    }
  }
})

test('追视回正、低头、摊手、左右表情和坐姿打字驱动实际角色',async t=>{
  const {get,move,poses}=await loadRig(t)
  const face=get('Portrait')
  const weight=key=>face.morphTargetInfluences[face.morphTargetDictionary[key]]
  move(poses.left)
  assert(get('Head').rotation.y<0 && weight('lookX')<0 && weight('pucker')===1)
  move(poses.right)
  assert(get('Head').rotation.y>0 && weight('lookX')>0 && weight('puff')===1)
  move(poses.front)
  assert.equal(get('Head').rotation.y,0)
  assert.equal(weight('lookX'),0)
  assert.equal(weight('puff'),0)
  move(poses.down)
  assert(get('Neck').rotation.x>0 && weight('lookY')<0)
  move(poses.present)
  assert(get('RightHand').getWorldPosition(new Vector3()).x < -1.9)
  move(poses.seated)
  const finger=get('RightHand').getObjectByName('finger0')
  const wrist=get('RightHand').getWorldPosition(new Vector3())
  const angle=finger.rotation.x
  move(poses.seated,.1)
  assert(wrist.distanceTo(get('RightHand').getWorldPosition(new Vector3()))>.005)
  assert.notEqual(finger.rotation.x,angle)
  assert(get('RightUpperLeg').rotation.x < -1.5)
})

test('从画廊离座失重再逆向滚回，关节没有残留位移',async t=>{
  const {get,move,fallPose}=await loadRig(t)
  const sample=i=>{
    move(fallPose(i/50))
    return ['Head','LeftFoot','RightFoot','LeftHand','RightHand'].flatMap(name=>get(name).matrixWorld.toArray())
  }
  const frames=Array.from({length:51},(_,i)=>sample(i))
  assert.notDeepEqual(frames[0],frames.at(-1))
  for(let i=50;i>=0;i--){
    assert(frames[i].every(Number.isFinite))
    assert.deepEqual(sample(i),frames[i])
  }
})
