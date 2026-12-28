import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import test from 'node:test'
import {Texture,Vector3} from 'three'
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js'
import {createServer} from 'vite'

test('Qban V11 · 双腿独立、鞋底刚性、失重至交还控制的骨长与四元数连续',async t=>{
 const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},optimizeDeps:{noDiscovery:true}})
 t.after(()=>server.close())
 const load=name=>server.ssrLoadModule('/src/'+name+'.ts')
 const {nativeActor}=await load('character/native')
 const {poses,fallPose}=await load('character/poses')
 const {performanceAt,landing}=await load('room/motion')
 const {Walker}=await load('room/scene/walker')
 const {initial}=await load('room/state/model')
 const dest=landing({store:{data:initial},walker:new Walker(initial)})
 const saved=structuredClone(poses)
 const bytes=await readFile(new URL('../public/models/qban-v11.glb',import.meta.url))
 const loader=new GLTFLoader()
 loader.register(()=>({name:'test-map',loadTexture:async()=>new Texture()}))
 const {scene,animations}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')
 scene.animations=animations
 const actor=nativeActor(scene)
 const {mesh,bones}=actor,skin=mesh.skeleton
 const {skinWeight:w,skinIndex:ix,sculptRest:p}=mesh.geometry.attributes
 const rest=bones.map(b=>b.position.clone())
 actor.root.updateMatrixWorld(true)
 for(const [i,b] of skin.bones.entries()){
  const m=mesh.matrixWorld.clone().invert().multiply(b.matrixWorld).multiply(skin.boneInverses[i])
  assert(m.elements.every((v,k)=>Math.abs(v-Number(k%5===0))<1e-5))
 }
 for(let i=0;i<p.count;i++){
  if(p.getY(i)>.41)continue
  let side='',sum=0
  for(let j=0;j<4;j++){
   const weight=w.getComponent(i,j)
   if(!weight)continue
   sum+=weight
   const name=skin.bones[ix.getComponent(i,j)].name.slice(9)
   if(p.getY(i)<.12)assert(name.endsWith('Foot')&&weight===1)
   if(name==='Hips')continue
   assert(/^(Left|Right)(Foot|Leg|UpLeg)$/.test(name))
   assert(!side||side===name[0])
   side=name[0]
  }
  assert(Math.abs(sum-1)<1e-6)
 }
 let prev
 for(let i=0;i<=1080;i++){
  const time=i/120
  const pose=time<1?fallPose(time):performanceAt(time-1,dest).pose
  actor.apply(pose,{animated:true,timeSeconds:time,instant:true,target:'front',progress:1,
    playback:{clip:'待机',blend:0,gait:time>=8.45?{phase:0,amount:0,run:0}:undefined}})
  for(const [j,b] of bones.entries()){
   assert(b.scale.distanceTo(new Vector3(1,1,1))<1e-5)
   if(!b.name.endsWith('Hips'))assert(rest[j].distanceTo(b.position)<1e-5)
   if(prev)assert(prev[j].angleTo(b.quaternion)<.14,b.name+' @ '+time)
  }
  prev=bones.map(b=>b.quaternion.clone())
 }
 assert.deepEqual(poses,saved)

 // Verify the final world-space limbs, including the shoulder and pelvis turns.
 const z=name=>bones.find(b=>b.name==='mixamorig'+name).getWorldPosition(new Vector3()).z
 for(const run of [0,1])for(let i=0;i<120;i++){
  actor.apply(poses.front,{instant:true,timeSeconds:i/60,animated:true,playback:{clip:'待机',gait:{phase:i/120,amount:1,run}}})
  actor.root.updateMatrixWorld(true)
  const feet=z('RightFoot')-z('LeftFoot'),hands=z('RightHand')-z('LeftHand')
  if(Math.abs(feet)>.04)assert(feet*hands<0)
 }
 actor.dispose()
})
