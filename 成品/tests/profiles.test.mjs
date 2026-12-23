import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {defaults,members,schema,categoriesFor} from '../src/content.ts'

test('默认资料可往返 JSON，私有电话不进入公共默认值，空白成员没有其他人的数据',()=>{
  const owner=defaults(members[0])
  assert.deepEqual(schema.parse(JSON.parse(JSON.stringify(owner))),owner)
  assert.equal(owner.contacts[0].value,'')
  assert.equal(owner.experiences.length,6)
  assert.ok(owner.quotes.every(q=>q.source && q.reference.startsWith('https://')))
  for(const id of members.slice(1)){
    const p=defaults(id,'123')
    assert.equal(p.contacts[0].value,'')
    for(const key of ['name','experiences','projects','skills','quotes'])assert.equal(p[key].length,0)
  }
})
test('所有预设项目有可用 WebP 封面和至少两张实图，过滤隐藏项目后再选择精选',()=>{
  const {projects}=structuredClone(defaults(members[0]))
  for(const p of projects){
    assert.ok(p.shots.length>=2)
    for(const path of [p.image,...p.shots]){
      const bytes=readFileSync(new URL('../public/'+path,import.meta.url))
      assert.equal(bytes.toString('ascii',8,12),'WEBP')
    }
  }
  projects[0].visible=false
  projects[2].featured=true
  const [web]=categoriesFor(projects)
  assert.equal(web.projects[web.featured].id,projects[2].id)
  assert.ok(web.projects.every(p=>p.visible))
  assert.deepEqual(categoriesFor([]),[])
})
test('拒绝危险链接、远程跟踪图、重复编号、错误类型及越界的动画参数',()=>{
  const p=defaults(members[0])
  for(const patch of [
    {projects:[{...p.projects[0],url:'javascript:void(0)'}]},
    {photo:'https://example.org/tracker.png'},{quotes:[p.quotes[0],p.quotes[0]]},
    {contacts:null},{speed:0},{interval:-1},{profileId:'../abc'}
  ])assert.equal(schema.safeParse({...p,...patch}).success,false)
})
