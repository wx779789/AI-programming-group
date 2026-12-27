import assert from 'node:assert/strict'
import test from 'node:test'
import {readEntry, resumeLink} from '../src/entry.ts'

const root=new URL('https://example.org/小组/q版人物简历/')
const state={scene:'room-03',avatarId:'角色 A+B'}

test('进入简历再从作品或尾屏返回，同源场景的镜头参数与锚点保持不变',()=>{
  const source=new URL('../q版人物/index.html?zoom=112&style=蓝色#face',root)
  const link=new URL(resumeLink(root,source,state))
  assert.equal(link.pathname,new URL('index.html',root).pathname)
  for(const hash of ['#works/campus-map','#contact']){
    link.hash=hash
    const entry=readEntry(link)
    assert.equal(entry.simulated,false)
    const back=new URL(entry.back)
    assert.equal(back.pathname,source.pathname)
    assert.equal(back.hash,'#face')
    assert.deepEqual(Object.fromEntries(back.searchParams),{zoom:'112',style:'蓝色',...state})
  }
})

test('独立访问或无效返回地址不展示返回互动，模拟页与真实场景区分',()=>{
  assert.equal(readEntry(root),null)
  const link=new URL('index.html?from=avatar',root)
  assert.equal(readEntry(link).simulated,true)
  for(const target of ['//other.example/','./index.html#contact','./','https://name@example.org/room','data:text/plain,room']){
    link.searchParams.set('returnTo',target)
    assert.equal(readEntry(link),null)
  }
})
