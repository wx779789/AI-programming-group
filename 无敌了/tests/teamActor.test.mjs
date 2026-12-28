import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Matrix4, Texture, Vector3 } from 'three'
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
  const arms=['LeftArmSurface','RightArmSurface'].map(name=>scene.getObjectByName(name))
  const {skinTone,skinRoughness}=await server.ssrLoadModule('/src/character/teamSkin.ts')
  const {chairFit}=await server.ssrLoadModule('/src/character/seat.ts')
  const actor=teamActor(scene)
  assert.ok(actor)
  t.after(()=>actor.dispose())
  const get=name=>scene.getObjectByName(name)
  const move=(pose,timeSeconds=0)=>{
    actor.apply(pose,{animated:true,timeSeconds,progress:1,target:'front'})
    scene.updateMatrixWorld(true)
  }
  const seated={...poses.poses.seated,waist:[-3,0,-3],
    face:{...poses.poses.seated.face,smile:.44,jaw:.34,bite:.62,tongue:1,tongueSide:1,tongueUp:1,skew:.9},
    arms:poses.poses.seated.arms.map((arm,i)=>({...arm,elbowPole:[(i?1:-1)*.71,-.48,-.72]})),
  }
  return {...poses,poses:{...poses.poses,seated},get,move,actor,arms,skinTone,skinRoughness,chairFit}
}

test('发布模型在五章共用同一套关节，站姿脚底、眼线与相机对齐',async t=>{
  const {get,move,poses,actor,arms}=await loadRig(t)
  move(poses.front)
  const face=get('Portrait'),body=get('Outfit'),sleeves=get('Sleeves')
  assert.equal(body.skeleton.bones.length,16)
  for(const part of [face,sleeves,...arms]){
    assert.deepEqual(part.skeleton.bones.map(b=>b.uuid),body.skeleton.bones.map(b=>b.uuid))
  }
  assert(Math.abs(body.geometry.boundingBox.min.y+2.39)<.005)
  const shoulders=get('LeftUpperArm').position.x-get('RightUpperArm').position.x
  const width=face.geometry.boundingBox.getSize(new Vector3()).x
  assert(width<shoulders && width>shoulders*.58)
  const camera=poses.front.camera
  const {height,drop}=actor.framing(camera.height)
  // 用水平追视位移最大的眼部顶点实测眼线，避免按旧头部尺寸推算。
  const look=face.geometry.morphAttributes.position[face.morphTargetDictionary.lookX]
  let peak=0,total=0,count=0
  const pt=new Vector3()
  for(let i=0;i<look.count;i++)peak=Math.max(peak,look.getX(i))
  for(let i=0;i<look.count;i++){
    if(look.getX(i)<peak*.97)continue
    total+=face.localToWorld(face.getVertexPosition(i,pt)).y
    count++
  }
  assert(peak>0 && count>0)
  assert(Math.abs(.5-(total/count-camera.center[1]+drop)/height-.428)<.01)
  for(const mesh of [face,body,sleeves,...arms]){
    const weights=mesh.geometry.getAttribute('skinWeight')
    const joints=mesh.geometry.getAttribute('skinIndex')
    for(let i=0;i<weights.count;i++){
      const sum=weights.getX(i)+weights.getY(i)+weights.getZ(i)+weights.getW(i)
      assert(Math.abs(1-sum)<.001)
      assert(Math.max(joints.getX(i),joints.getY(i),joints.getZ(i),joints.getW(i))<16)
    }
  }
})

test('颈部两侧接边在追视、坐姿、失重过渡中保持一致',async t=>{
  const {get,move,poses,fallPose}=await loadRig(t)
  const face=get('Portrait'),body=get('Outfit')
  function seam(mesh){
    const {position,normal}=mesh.geometry.attributes
    const ring=new Map()
    const v=new Vector3()
    for(let i=0;i<position.count;i++){
      if(Math.abs(position.getY(i)-1.65625)>1e-6)continue
      const key=[position.getX(i),position.getZ(i)].join(',')
      ring.set(key,{i,normal:v.fromBufferAttribute(normal,i).toArray()})
    }
    assert.equal(ring.size,96)
    return ring
  }
  const top=seam(face),bottom=seam(body)
  for(const [key,point] of top)assert.deepEqual(point.normal,bottom.get(key).normal)
  const a=new Vector3(),b=new Vector3()
  for(const pose of [...Object.values(poses),fallPose(.25),fallPose(.5),fallPose(.75)]){
    move(pose)
    for(const [key,point] of top){
      face.getVertexPosition(point.i,a)
      body.getVertexPosition(bottom.get(key).i,b)
      assert(a.distanceTo(b)<1e-6)
    }
  }
})

test('追视回正、低头、摊手、左右表情和坐姿打字驱动实际角色',async t=>{
  const {get,move,poses}=await loadRig(t)
  const face=get('Portrait')
  const weight=key=>face.morphTargetInfluences[face.morphTargetDictionary[key]]
  move(poses.left)
  assert(get('Head').rotation.y<0 && weight('lookX')<0 && weight('pucker')===1)
  assert(weight('close')===1 && weight('puff')===0)
  move(poses.right)
  assert(get('Head').rotation.y>0 && weight('lookX')>0 && weight('puff')===1)
  assert(weight('close')===1 && weight('pucker')===0)
  move(poses.front)
  assert.equal(get('Head').rotation.y,0)
  assert.equal(weight('lookX'),0)
  assert.equal(weight('puff'),0)
  assert.equal(weight('close'),1)
  assert.equal(weight('softSmile'),1)
  move(poses.up)
  assert(weight('lookY')>0 && weight('round')===1 && weight('close')===0)
  move(poses.down)
  assert(get('Neck').rotation.x>0 && weight('lookY')<0)
  assert(weight('close')>0 && weight('close')<1 && weight('round')===0)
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

test('两臂保留肤色和指长，弯肘、翻腕和回到摊手姿势时没有塌陷或残留变形',async t=>{
  const {get,move,poses,fallPose,mixPose,skinTone,skinRoughness}=await loadRig(t)
  const palms=['LeftHand','RightHand'].map(name=>get(name).getObjectByName('Palm'))
  move(poses.present)
  const rest=palms.map(p=>p.geometry.attributes.position.array.slice())
  for(const palm of palms){
    const {color,position}=palm.geometry.attributes
    assert.equal(palm.material.roughness,skinRoughness)
    assert.equal(palm.material.roughness,get('Portrait').material.roughness)
    assert.equal(palm.children.length,5)
    let extent=0,baseCount=0
    for(let i=0;i<position.count;i++){
      extent=Math.max(extent,position.getZ(i))
      if(Math.abs(color.getX(i)-skinTone.r)+Math.abs(color.getY(i)-skinTone.g)+Math.abs(color.getZ(i)-skinTone.b)<1e-5)baseCount++
    }
    assert(extent>.40 && extent<.47)
    assert(baseCount>500)
  }
  const p=new Vector3(),q=new Vector3()
  for(const pose of [poses.front,poses.present,mixPose(poses.present,poses.seated,.5),poses.seated,fallPose(.5),poses.float]){
    move(pose)
    for(const palm of palms){
      const {position,normal}=palm.geometry.attributes
      // 肘部到手腕每圈 40 个点，取相对两点，检查弯曲后直径不突变。
      for(let row=7;row<=35;row++){
        const i=row*40
        const width=p.fromBufferAttribute(position,i).distanceTo(q.fromBufferAttribute(position,i+20))
        assert(width>.17 && width<.27)
      }
      for(let i=0;i<normal.count;i+=7)assert(Math.abs(p.fromBufferAttribute(normal,i).length()-1)<1e-4)
    }
  }
  move(poses.present)
  palms.forEach((p,i)=>assert.deepEqual(p.geometry.attributes.position.array,rest[i]))
})

test('坐姿连续打字时两只手都能触及键盘，指尖不沉入键盘',async t=>{
  const {get,move,actor,poses,chairFit}=await loadRig(t)
  const p=new Vector3(),m=new Matrix4()
  const hands=['LeftHand','RightHand'].map(name=>get(name).getObjectByName('Palm'))
  const gap=[Infinity,Infinity]
  for(let frame=0;frame<60;frame++){
    move(poses.seated,frame*.05)
    hands.forEach((hand,side)=>{
      const {position}=hand.geometry.attributes
      m.copy(actor.root.matrixWorld).invert().multiply(hand.matrixWorld)
      for(let i=0;i<position.count;i++){
        p.fromBufferAttribute(position,i).applyMatrix4(m)
        if(Math.abs(p.x)>.73 || Math.abs(p.z-chairFit.laptopZ-.09)>.287)continue
        gap[side]=Math.min(gap[side],p.y-chairFit.laptopY-.058)
      }
    })
  }
  gap.forEach(distance=>assert(distance>-.003 && distance<.006))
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

test('两眼刚性转向同一注视点，眨眼只闭合眼睑，不压扁眼球',async t=>{
  const {get,move,poses,actor}=await loadRig(t)
  const eyes=['RightEye','LeftEye'].map(get)
  const forward=new Vector3(0,0,1)
  for(const p of [poses.front,poses.left,poses.right,poses.up,poses.down]){
    move(p)
    const rays=eyes.map(eye=>{
      assert.equal(eye.parent,get('Head'))
      assert.equal(eye.geometry.type,'SphereGeometry')
      assert(eye.geometry.parameters.heightSegments>=64)
      assert.deepEqual(eye.scale.toArray(),[1,1,1])
      const axis=forward.clone().applyQuaternion(eye.quaternion)
      return eye.position.clone().addScaledVector(axis,(4.8-eye.position.z)/axis.z)
    })
    assert(rays[0].distanceTo(rays[1])<1e-6)
  }
  const lids=get('LeftEyeLids').geometry.attributes.position
  const open=lids.getY(32)-lids.getY(96)
  const orientation=eyes[1].quaternion.clone()
  assert(open>.045)
  actor.blink(1)
  assert(Math.abs(lids.getY(32)-lids.getY(96))<1e-6)
  assert.deepEqual(eyes[1].scale.toArray(),[1,1,1])
  assert(orientation.equals(eyes[1].quaternion))
  actor.blink(0)
  assert.equal(lids.getY(32)-lids.getY(96),open)
})

test('从打字返回首屏收回舌尖，闭唇修正不会残留到露齿微笑',async t=>{
  const {get,move,poses}=await loadRig(t)
  const mesh=get('Portrait')
  const contact=()=>mesh.morphTargetInfluences[mesh.morphTargetDictionary.lipContact]
  move(poses.seated)
  assert(get('Tongue').visible)
  move(poses.left)
  assert(!get('Tongue').visible)
  assert.equal(contact(),1)
  move(poses.front)
  assert.equal(contact(),1)
  assert.equal(mesh.morphTargetInfluences[mesh.morphTargetDictionary.softSmile],1)
  move({...poses.front,face:{...poses.front.face,smile:1,jaw:.7}})
  assert.equal(contact(),0)
  assert.equal(mesh.morphTargetInfluences[mesh.morphTargetDictionary.softSmile],0)
})

test('滑动经历时介绍手只伸直食指，收手后恢复原本的五指姿势',async t=>{
  const {get,move,poses}=await loadRig(t)
  const angles=side=>['finger0','finger1','finger2','finger3','thumb']
    .map(name=>get(side+'Hand').getObjectByName(name).rotation.x)
  move(poses.present)
  const open=angles('Right'), hip=angles('Left')
  const pointing=structuredClone(poses.present)
  pointing.arms[0].point=1
  move(pointing)
  const [index,...rest]=angles('Right')
  assert(Math.abs(index)<.05)
  assert(rest.slice(0,3).every(angle=>angle<-.6))
  assert.deepEqual(angles('Left'),hip)
  move(poses.present)
  assert.deepEqual(angles('Right'),open)
})
