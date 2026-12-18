import assert from 'node:assert/strict'
import test from 'node:test'
import { chapterLayer, chapterStops, nextStop, offsetAt, pageAt, wheelStop } from '../src/chapters.ts'

const ranges=[0,900,2970,3870,4770].map(top=>({top,end:top===900?2070:top}))
test('履历三条经历不触发跨章，进出四段转场都能反向定位',()=>{
  for (const y of [900,1340,1485,2070]) assert.equal(pageAt(y,ranges),1)
  for(let i=0;i<=400;i++){
    const page=i/100
    assert(Math.abs(pageAt(offsetAt(page,ranges),ranges)-page)<1e-6)
  }
  assert.equal(pageAt(-24,ranges),0)
  assert.equal(pageAt(4820,ranges),4)
})

test('各章标题平滑交接，转场中段没有两屏同时消失的空档',()=>{
  for (const compact of [false,true]){
    for(let n=0;n<=100;n++){
      const t=n/100
      const a=chapterLayer(-t,compact), b=chapterLayer(1-t,compact)
      assert(a.alpha+b.alpha>.7)
      assert(a.shift<=0 && b.shift>=0)
    }
  }
})

test('滚轮逐页、逐条到达，正反向都能从中间位置落回完整页面',()=>{
  const stops=chapterStops(ranges,3)
  assert.deepEqual(stops.map(s=>s.y),[0,900,1485,2070,2970,3870,4770])
  for(const [i,stop] of stops.entries()){
    assert.equal(nextStop(stops,stop.y,1),stops[i+1])
    assert.equal(nextStop(stops,stop.y,-1),stops[i-1])
    assert.equal(pageAt(stop.y,ranges),stop.page)
    if(i){
      const mid=(stop.y+stops[i-1].y)/2
      assert.equal(nextStop(stops,mid,1),stop)
      assert.equal(nextStop(stops,mid,-1),stops[i-1])
    }
  }
  const fractional=chapterStops(ranges,5)
  assert.equal(nextStop(fractional,1193,-1).y,900)
  assert.equal(nextStop(fractional,1192,1).y,1485)
  for(const count of [0,1]){
    const stops=chapterStops([{top:0,end:90},{top:640,end:640},{top:1190,end:1280}],count)
    assert.deepEqual(stops.map(s=>s.y),[0,90,640,1190,1280])
  }
})

test('履历区内翻经历，首尾不穿透到其他章节，区外从任意条目直接切页',()=>{
  const stops=chapterStops(ranges,3)
  for(const [index,y] of [900,1485,2070].entries()){
    assert.equal(wheelStop(stops,y,1,true,index)?.y,[1485,2070,undefined][index])
    assert.equal(wheelStop(stops,y,-1,true,index)?.y,[undefined,900,1485][index])
    assert.equal(wheelStop(stops,y,1,false,index).page,2)
    assert.equal(wheelStop(stops,y,-1,false,index).page,0)
    assert.equal(wheelStop(stops,0,1,false,index).y,y)
    assert.equal(wheelStop(stops,2970,-1,false,index).y,y)
  }
  assert.equal(wheelStop(stops,1100,1,false,0).page,2)
  assert.equal(wheelStop(stops,1100,-1,false,0).page,0)
  assert.equal(wheelStop(stops,3870,1,false,1).page,4)
  assert.equal(wheelStop(stops,3870,-1,false,1).page,2)
})
