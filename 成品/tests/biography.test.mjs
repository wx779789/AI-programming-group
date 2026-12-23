import assert from 'node:assert/strict'
import test from 'node:test'
import { createServer } from 'vite'
import { progressAt } from '../src/biography.ts'

test('封面、每段经历与跨章跳转共享滚动位置，空经历不会除零',()=>{
  const at=y=>progressAt(y,900,1170,3)
  assert.deepEqual(at(-80),{cover:0,entry:0})
  assert.deepEqual(at(405),{cover:.45,entry:0})
  assert.deepEqual(at(900),{cover:1,entry:0})
  assert.deepEqual(at(1485),{cover:1,entry:1})
  assert.deepEqual(at(4200),{cover:1,entry:2})
  for (const count of [0,1]) assert.deepEqual(progressAt(1500,900,0,count),{cover:1,entry:0})
})

async function setup(t){
  const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},optimizeDeps:{noDiscovery:true}})
  t.after(()=>server.close())
  const {poses}=await server.ssrLoadModule('/src/character/poses.ts')
  const motion=await server.ssrLoadModule('/src/character/biographyPose.ts')
  return {poses,...motion}
}

test('离开时四向追视自然回正，镜头、转身和摊手全程同步，最后看向文字',async t=>{
  const {poses,biographyPose,createExitMotion}=await setup(t)
  for(const initial of [poses.left,poses.right,poses.up,poses.down]){
    const exit=createExitMotion()
    const sample=cover=>biographyPose({cover,entry:0},exit(cover,initial),false)
    const early=sample(.1)
    assert(early.pullback>0)
    assert(Math.abs(early.pose.head[1])<=Math.abs(initial.head[1]))
    for(const t of [.2,.35,.5,.65,.8]){
      const {pose,pullback}=sample(t)
      assert.equal(pullback,t*t*(3-2*t))
      assert.equal(pose.root[1],poses.present.root[1]*pullback)
      const start=poses.front.arms[0].wrist[0], end=poses.present.arms[0].wrist[0]
      assert.equal(pose.arms[0].wrist[0],start+(end-start)*pullback)
    }
    const bow=sample(.45)
    assert(bow.pullback>.4 && bow.pullback<.5)
    assert(bow.pose.head[0]>10 && bow.pose.face.gaze[1]<0)
    const turn=sample(.8)
    assert(turn.pullback>.8 && turn.pullback<1)
    assert(turn.pose.root[1]<0)
    const hand=turn.pose.arms[0].wrist[0]
    assert(hand<poses.front.arms[0].wrist[0] && hand>poses.present.arms[0].wrist[0])
    const finish=sample(1)
    assert.deepEqual(finish.pose.arms,poses.present.arms)
    assert(finish.pose.face.gaze[0]<-.4)
    assert.deepEqual(sample(.8),turn)
    assert.deepEqual(sample(.45),bow)
    assert.equal(sample(.08).pose.head[1],0)
    assert.deepEqual(sample(0).pose,poses.front)
    assert.deepEqual(sample(1),finish)
  }
  const mobile=biographyPose({cover:1,entry:2},poses.front,true)
  assert(mobile.pose.face.gaze[1]>0)
})

test('回正尚未结束时反向慢滚，转角持续收敛，刷新率不影响结果',async t=>{
  const {poses,createExitMotion}=await setup(t)
  for(const ticks of [1,10,120]){
    const exit=createExitMotion()
    let pose=exit(.18,poses.right)
    assert.equal(pose.head[1],poses.right.head[1]*.5)
    for(let i=1;i<=ticks;i++){
      const next=exit(.18-.09*i/ticks,pose)
      assert(next.head[1]<=pose.head[1])
      pose=next
    }
    assert(Math.abs(pose.head[1]-3.75)<1e-7)
    assert.equal(exit(0,pose),poses.front)
  }
})

test('向下翻时先注视再伸食指上拉，反向翻页下拉，离开经历区不影响打字', async t=>{
  const {createPresentation,poses}=await setup(t)
  const p=poses.present
  const original=structuredClone(p)
  for(const direction of [1,-1]){
    const perform=createPresentation()
    perform(p,1,1,0)
    const frame=i=>perform(p,1+direction,1,i/60)
    const eye=frame(1)
    assert(eye.face.gaze[0]<p.face.gaze[0])
    assert.equal(eye.head[1],p.head[1])
    assert.equal(eye.arms[0].wrist[0],p.arms[0].wrist[0])
    const frames=Array.from({length:96},(_,i)=>frame(i+2))
    assert(frames[11].head[1]<p.head[1]-6)
    const y=i=>frames[i].arms[0].wrist[1]
    assert((y(47)-y(22))*direction>.28)
    assert(frames[22].arms[0].point>.9 && frames[46].arms[0].point>.9)
    assert.equal(frames[46].arms[1].point,0)
    assert(frames[95].arms[0].point<.01)
    assert(Math.abs(y(95)-p.arms[0].wrist[1])<.04)
    assert.deepEqual(frames[40].arms[1],p.arms[1])
    assert.deepEqual(p,original)
    assert.equal(perform(poses.seated,2,2,2),poses.seated)
  }
})
