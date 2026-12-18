import assert from 'node:assert/strict'
import test from 'node:test'
import {createWaves,water} from '../src/character/waves.ts'

test('不同频率的输入沿同一路径等距采样，快速移动不留间隙',()=>{
  const sample=(interval)=>{
    const w=createWaves()
    for(let i=0;i<=90;i+=interval)w.disturb(30+2*i,44,false,i)
    assert.equal(w.sample(100),21)
    return w
  }
  const fast=sample(90), slow=sample(3)
  assert.deepEqual(fast.centers,slow.centers)
  assert.deepEqual(fast.shapes,slow.shapes)
  for(let i=1;i<21;i++){
    assert.equal(fast.centers[i*2]-fast.centers[i*2-2],water.spacing)
    assert.equal(fast.centers[i*2+1],44)
  }
})

test('单击仅在落点扭动，范围固定，强度衰减并独立消失',()=>{
  const w=createWaves()
  w.disturb(91,237,true,10)
  assert.equal(w.sample(10),1)
  const size=w.shapes[0],strength=w.shapes[1]
  assert.equal(w.sample(260),1)
  assert.deepEqual([...w.centers.subarray(0,2)],[91,237])
  assert.equal(w.shapes[0],size)
  assert(w.shapes[1]<strength && w.shapes[2]>1)
  assert.equal(w.sample(10+1000*water.clickLife),0)
  assert(!w.active)
})

test('停下后逐渐恢复，隔一段时间重新移动不会接上旧拖尾',()=>{
  const w=createWaves()
  w.disturb(125,70,false,0)
  w.disturb(127,71,false,25)
  assert.equal(w.sample(35),1)
  const strength=w.shapes[1]
  w.disturb(230,210,false,320)
  assert.equal(w.sample(320),2)
  assert(w.shapes[1]<strength)
  assert.equal(w.sample(320+water.life*1000),0)
})

test('快速折返时笔触数量有界，点击先消退不影响仍在移动的拖尾',()=>{
  const w=createWaves()
  for(let i=0;i<350;i++)w.disturb(25*i,0,false,i)
  assert.equal(w.sample(351),w.centers.length/2)
  w.clear()
  assert.equal(w.sample(360),0)
  w.disturb(55,70,true,370)
  w.disturb(82,70,false,400)
  assert.equal(w.sample(400),4)
  assert.equal(w.sample(940),3)
  assert.deepEqual([...w.centers.subarray(0,6)],[64,70,73,70,82,70])
  w.disturb(200,45,true,950)
  assert.equal(w.sample(950),4)
  assert.equal(w.sample(1400),1)
  assert.deepEqual([...w.centers.subarray(0,2)],[200,45])
})
