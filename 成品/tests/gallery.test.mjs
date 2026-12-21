import test from 'node:test'
import assert from 'node:assert/strict'
import {categories} from '../src/content.ts'
import {wrapIndex, detailHash, enterDetail, readDetail, readGallery} from '../src/gallery.ts'

const groups=categories.filter(g=>g.projects.length)

function fakeHistory(hash) {
  const entries=[{hash,state:null}]
  return {
    entries,
    get state(){return entries.at(-1).state},
    get hash(){return entries.at(-1).hash},
    replaceState(state,_,hash){entries[entries.length-1]={state,hash}},
    pushState(state,_,hash){entries.push({state,hash})},
    back(){entries.pop()},
  }
}

test('连续拖动循环取图，支持空分类和单个项目',()=>{
  assert.equal(wrapIndex(-5,3),1)
  assert.equal(wrapIndex(7,3),1)
  assert.equal(wrapIndex(-4,1),0)
  assert.equal(wrapIndex(4,0),0)
})

test('项目链接唯一，可还原所属分类和作品位置',()=>{
  groups.forEach((group,category)=>group.projects.forEach((project,index)=>{
    assert.ok(project.id.trim())
    assert.deepEqual(readDetail(groups,detailHash(project)),{category,index})
  }))
})

test('直接打开与刷新详情只产生一个返回点，翻件后仍能回到入口作品',()=>{
  const sample=[{projects:[{id:'叶/片'},{id:'map'}]}]
  const [first,second]=sample[0].projects
  const history=fakeHistory(detailHash(first))
  const read=()=>readGallery(sample,history.hash,history)
  const origin={category:0,index:0}
  assert.deepEqual(read(),{gallery:origin,detail:origin})
  assert.equal(history.entries.length,2)
  history.replaceState(history.state,'',detailHash(second))
  assert.deepEqual(read(),{gallery:origin,detail:{category:0,index:1}})
  assert.equal(history.entries.length,2)
  history.back()
  assert.equal(history.hash,'#works')
  assert.deepEqual(read(),{gallery:origin,detail:undefined})
})

test('保留画廊滚动偏移，无效详情链接回退到案例区',()=>{
  const h=fakeHistory('#portfolio')
  enterDetail(h,{id:'demo'},42)
  h.back()
  assert.deepEqual(h.state,{galleryId:'demo',galleryOffset:42})
  for(const hash of ['#works/%invalid','#works/unknown','#works/']){
    const history=fakeHistory(hash)
    assert.equal(readGallery([],hash,history).detail,undefined)
    assert.equal(history.hash,'#works')
    assert.equal(history.entries.length,1)
  }
})
