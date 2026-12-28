import assert from 'node:assert/strict'
import test from 'node:test'
import { createServer } from 'vite'

test('沙发、杯子与电脑从坐姿延续至失重，折返沿原路径，站姿时全部离开镜头',async t=>{
  const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},optimizeDeps:{noDiscovery:true}})
  t.after(()=>server.close())
  const {poses,mixPose}=await server.ssrLoadModule('/src/character/poses.ts')
  const {seating,chairFit}=await server.ssrLoadModule('/src/character/seat.ts')
  const seat=seating(poses.seated)
  assert.deepEqual(seat,seating(poses.gallery))
  const local=seat.mug.clone().sub(seat.chair)
  const x=local.x*Math.cos(chairFit.yaw*Math.PI/180)-local.z*Math.sin(chairFit.yaw*Math.PI/180)
  assert(Math.abs(x+1.235)<1e-6)
  assert(Math.abs(local.y-.2-.43)<.01)
  assert(Math.abs(seat.laptop.y-seat.hips.y-chairFit.laptopY)<1e-6)
  for(const start of [poses.gallery,poses.present,poses.front]){
    let prev=seating(start)
    if(!start.seated){
      const bottom=start.camera.center[1]-start.camera.height/2
      assert(prev.mug.y+.4<bottom && prev.laptop.y+1.1<bottom && prev.chair.y+1.6<bottom)
    }
    for(let i=1;i<=120;i++){
      const at=seating(mixPose(start,poses.float,i/120))
      const back=seating(mixPose(poses.float,start,1-i/120))
      for(const key of ['chair','laptop','mug']){
        assert(at[key].distanceTo(prev[key])<.11)
        assert(at[key].distanceTo(back[key])<1e-6)
      }
      assert(at.mug.y>=prev.mug.y)
      prev=at
    }
    assert(prev.mug.y>2 && prev.chair.x<-1.5 && prev.laptop.x>1.5)
  }
})

test('画廊到尾屏先停下打字并向下观察再离座，手脚有先后，反向取样回到同一组落点',async t=>{
  const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},optimizeDeps:{noDiscovery:true}})
  t.after(()=>server.close())
  const {fallPose,poses}=await server.ssrLoadModule('/src/character/poses.ts')
  const {seating}=await server.ssrLoadModule('/src/character/seat.ts')
  const original=structuredClone([poses.gallery,poses.float])
  assert.equal(fallPose(0),poses.gallery)
  assert.equal(fallPose(1),poses.float)
  const reaction=fallPose(.18)
  assert.equal(reaction.typing,0)
  assert(reaction.face.gaze[1]<poses.gallery.face.gaze[1])
  assert(reaction.arms[0].wrist[1]>poses.gallery.arms[0].wrist[1])
  assert.deepEqual(reaction.legs,poses.gallery.legs)
  assert.deepEqual(seating(reaction,true),seating(poses.gallery))
  const frames=Array.from({length:121},(_,i)=>seating(fallPose(i/120),true))
  const mid=frames[60]
  assert(mid.chairFlight>mid.laptopFlight && mid.laptopFlight>mid.mugFlight)
  for(let i=119;i>=0;i--){
    const back=seating(fallPose(1-(120-i)/120),true)
    for(const name of ['chair','laptop','mug','hips']){
      assert(back[name].distanceTo(frames[i][name])<1e-6)
      assert(back[name].distanceTo(frames[i+1][name])<.08)
    }
    assert(frames[i].mug.y<=frames[i+1].mug.y)
  }
  assert.deepEqual([poses.gallery,poses.float],original)
})

test('预览纸卡时只抬头、改变表情，双手和道具保持原有落点',async t=>{
  const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,ws:false},optimizeDeps:{noDiscovery:true}})
  t.after(()=>server.close())
  const {folderPose,poses}=await server.ssrLoadModule('/src/character/poses.ts')
  const {seating}=await server.ssrLoadModule('/src/character/seat.ts')
  const start=poses.seated
  assert.equal(folderPose(0),start)
  for(const t of [.1,.25,.5,.75,1]){
    const pose=folderPose(t)
    assert.deepEqual(pose.arms,start.arms)
    assert.deepEqual(pose.legs,start.legs)
    assert.deepEqual(seating(pose),seating(start))
    assert(pose.face.gaze[0]<start.face.gaze[0])
    assert(pose.face.gaze[1]>start.face.gaze[1])
    assert(pose.head[0]<start.head[0])
  }
  assert.equal(folderPose(1).face.tongue,0)
})
