import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createServer} from 'vite'
import {Texture} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'

async function modules(t){
 const vite=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},optimizeDeps:{noDiscovery:true}})
 t.after(()=>vite.close())
 return path=>vite.ssrLoadModule('/src/'+path+'.ts')
}
test('V11 保留原片、切换权重和单实例骨架',async t=>{
 const load=await modules(t)
 const {nativeActor,avatarFor}=await load('character/native')
 const {poses}=await load('character/poses')
 assert.equal(avatarFor('f2516649'),avatarFor('qban-v11'))
 const data=await readFile(new URL('../public/'+avatarFor('demo').file,import.meta.url))
 const loader=new GLTFLoader()
 loader.register(()=>({name:'test-textures',loadTexture:async()=>new Texture()}))
 const {scene,animations}=await loader.parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')
 scene.animations=animations
 const avatar=nativeActor(scene)
 t.after(()=>avatar.dispose())
 assert.equal(animations.length,7)
 assert.equal(avatar.bones.length,65)
 assert.ok(animations.every(c=>c.tracks.length===195))
 const id=avatar.mesh.uuid
 let now=0
 const sample=(clip,pose=poses.front,blend=1)=>{
  avatar.apply(pose,{target:'front',timeSeconds:now,progress:1,animated:true,playback:{clip,blend}})
  now+=1/60
  assert.ok(Math.abs(Object.values(avatar.weights).reduce((a,b)=>a+b,0)-1)<.0001)
  assert.equal(id,avatar.mesh.uuid)
  for(const b of avatar.bones)assert.ok(Math.abs(b.quaternion.length()-1)<.001)
 }
 for(const c of avatar.clips){
  for(let i=0;i<50;i++)sample(c.name)
  assert.ok(avatar.weights[c.name]>.99)
 }
 for(const p of Object.values(poses))for(let i=0;i<12;i++)sample('待机',p,0)
})
test('移动速度、斜向归一、跳跃防连按、门楣和家具阻挡',async t=>{
 const {Walker}=await (await modules(t))('room/scene/walker')
 const data={furniture:[],doors:[],windows:[],walls:[]}
 const w=new Walker(data)
 w.x=w.z=w.yaw=0
 const tick=n=>{for(let i=0;i<n;i++)w.update(1/60)}
 w.key('KeyW',true);tick(65)
 assert.ok(Math.abs(w.speed-1.4)<.01)
 w.key('KeyD',true);w.key('ShiftLeft',true);tick(65)
 assert.ok(Math.abs(w.speed-2.8)<.01)
 w.clear();w.x=w.z=0
 w.key('Space',true);tick(33)
 assert.ok(w.height>.52&&w.height<.54)
 w.key('Space',false);w.key('Space',true);tick(42)
 assert.equal(w.jumping,false);assert.equal(w.height,0)
 w.clear()
 data.furniture.push({position:[0,0],size:{w:800,d:800,h:100},rotation:0,elevation:1920})
 w.key('Space',true);tick(35);assert.ok(w.height<=.201)
 tick(50);w.clear()
 data.furniture[0].position=[0,1000];data.furniture[0].elevation=0;data.furniture[0].size.h=640
 w.key('KeyW',true);w.key('ShiftLeft',true);w.key('Space',true)
 for(let i=0;i<22;i++)w.update(.14)
 assert.ok(w.z<=340)
})

test('行走支撑段跟随距离，跑步每步有腾空，待机不移动落脚点',async t=>{
 const load=await modules(t)
 const {footCycle,strideLength,gaitPose}=await load('character/gait')
 const {poses}=await load('character/poses')
 for(const run of [0,1]){
  const start=footCycle(.08,run),end=footCycle(.32,run)
  assert.ok(start.stance&&end.stance)
  assert.ok(Math.abs(end.forward-start.forward+.24*strideLength(run))<1e-9)
  assert.equal(start.lift,0);assert.equal(end.lift,0)
 }
 assert.ok(!footCycle(.466,1).stance&&!footCycle(.966,1).stance)
 const standing=gaitPose(poses.front,0,0,0,0)
 const later=gaitPose(poses.front,.51,0,0,10)
 assert.deepEqual(standing.pose.legs,later.pose.legs)
 assert.equal(standing.pelvis,later.pelvis)
})
