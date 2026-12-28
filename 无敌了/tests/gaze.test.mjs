import assert from 'node:assert/strict'
import test from 'node:test'
import {createServer} from 'vite'

const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},optimizeDeps:{noDiscovery:true}})
const {aimAt,createGazeMotion}=await server.ssrLoadModule('/src/character/gaze.ts')
test.after(()=>server.close())

const frame={ x:275, y:10, size:890 }
const aim=(x,y)=>aimAt(x,y,frame,1440,900)
const front={
  head:[0,0,0], waist:[0,0,0], arms:[{},{}],
  face:{gaze:[0,0],brow:[.48,.53],smile:.91,jaw:.61,pucker:0,puff:0,round:0,bite:0,tongueSide:0,tongueUp:0,tongue:0,skew:.16}
}
function sample(motion,target,steps,dt){
  let pose
  for(let i=0;i<steps;i++) pose=motion.apply(front,target,dt)
  return pose
}

test('四角混合侧视与俯仰，肩线不动，移回中线时恢复原姿势',()=>{
  const motion=createGazeMotion()
  for(const x of [0,1440]) for(const y of [0,900]){
    const pose=sample(motion,aim(x,y),60,1/60)
    assert.equal(pose.head[0],y===0?-12:16)
    assert.equal(pose.head[1],x===0?-24:24)
    assert.equal(pose.waist,front.waist)
    assert.equal(pose.arms,front.arms)
    assert.equal(Math.sign(pose.face.gaze[0]),x===0?-1:1)
    assert.equal(Math.sign(pose.face.gaze[1]),y===0?1:-1)
    assert.equal(pose.face.smile<0,y===900)
  }
  assert.equal(sample(motion,aim(720,450),60,1/60),front)
  assert.equal(motion.movingTo(aim(720,390)),false)
})

test('眼睛先于头部到位，30、60 和 120 Hz 下的响应一致',()=>{
  const target=aim(1440,390)
  const at=hz=>sample(createGazeMotion(),target,hz/10,1/hz)
  const early=at(60)
  assert(early.face.gaze[0]>.65)
  assert(early.head[1]>0 && early.head[1]<12)
  for(const hz of [30,120]){
    assert(Math.abs(at(hz).head[1]-early.head[1])<1e-6)
    assert(Math.abs(at(hz).face.gaze[0]-early.face.gaze[0])<1e-6)
  }
  const late=sample(createGazeMotion(),target,18,1/60)
  assert(late.head[1]>21.6 && late.head[1]<=24)
})

test('快速折返不会越界，重置后不带入上一章视线',()=>{
  const motion=createGazeMotion()
  let prev=0
  for(let i=0;i<120;i++){
    const pose=motion.apply(front,aim(i%10<5?0:1440,i%6<3?0:900),1/60)
    assert(Math.abs(pose.head[1]-prev)<5)
    assert(Math.abs(pose.head[1])<=24 && pose.head[0]>=-12 && pose.head[0]<=16)
    assert(pose.face.gaze.every(v=>Math.abs(v)<=1))
    prev=pose.head[1]
  }
  motion.reset()
  assert.equal(motion.apply(front,aim(720,390),1/60),front)
})

test('首屏向左嘟嘴、向右鼓气，斜视、快速折返与回正始终不吐舌',()=>{
  const motion=createGazeMotion()
  const tongueIn=face=>{
    assert.equal(face.tongue,0)
    assert.equal(face.tongueSide,0)
    assert.equal(face.tongueUp,0)
  }
  for(const x of [0,1440]){
    const {face}=sample(motion,aim(x,390),60,1/60)
    tongueIn(face)
    assert.equal(face.pucker,x===0?1:0)
    assert.equal(face.puff,x===1440?1:0)
    assert.equal(face.bite,0)
    assert.equal(face.jaw,0)
    assert(Math.sign(face.gaze[0])===Math.sign(x-720))
  }
  for(const [x,y] of [[0,390],[1440,390],[0,0],[1440,900],[0,900],[1440,0],[720,390]]){
    for(let i=0;i<35;i++){
      const {face}=motion.apply(front,aim(x,y),1/60)
      tongueIn(face)
      assert.equal(face.puff*face.pucker,0)
    }
  }
  const {face}=sample(motion,aim(720,390),60,1/60)
  assert.equal(face.pucker,0)
  assert.equal(face.puff,0)
  assert(face.smile>0)
})
