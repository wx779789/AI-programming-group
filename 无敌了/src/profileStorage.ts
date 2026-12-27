import {get,set,del} from 'idb-keyval'
import {defaults,members,schema,type Profile} from './content'

// 开发端仅写入本浏览器。发布构建既不读取私有资料，也不提供写入接口。
const guest=(location.pathname.endsWith('/account.html') || new URLSearchParams(location.search).has('guest'))
export const local=!guest && import.meta.env.DEV && ['localhost','127.0.0.1','[::1]'].includes(location.hostname)
export function original(id:string){
  const profile=defaults(id,local ? import.meta.env.VITE_PRIVATE_RESUME_PHONE||'' : '')
  if(!guest)return profile
  // 游客只看内置示例，不展示维护者的身份、出生年份和教育信息。
  const experiences=profile.experiences.map((entry,i)=>{
    if(i===0)return {...entry,date:'START',description:'一次好奇，让我打开了代码编辑器。'}
    if(i===3)return {...entry,description:'学习软件工程，开始用代码解决实际问题。'}
    return entry
  })
  return {...profile,name:'示例同学',birth:'',school:'',contacts:[],experiences}
}
const key=(id:string)=>'resume:v1:'+id
export function initialId(){
  if(guest)return members[0]
  const query=new URLSearchParams(location.search)
  const id=query.get('profileId')||query.get('avatarId')
  if(id && /^[\w-]{1,80}$/.test(id))return id
  try{return (local&&localStorage.getItem('resume:member'))||members[0]}catch{return members[0]}
}
export interface ProfileRepository{
  load(id:string):Promise<Profile>
  save(p:Profile):Promise<void>
  backup(p:Profile):Promise<void>
  restore(id:string):Promise<Profile>
}
export function check(data:unknown,id:string){
  const result=schema.safeParse(data)
  if(!result.success)throw Error('请检查格式或链接（'+result.error.issues[0].path.join('.')+'）')
  return {...result.data,profileId:id}
}
export const repo:ProfileRepository={
  async load(id){
    if(!local)return original(id)
    const meta=localStorage.getItem(key(id))
    if(!meta)return original(id)
    const {revision,inline}=JSON.parse(meta)
    return check(revision?await get(revision):inline,id)
  },
  async save(p){
    if(!local)throw Error('仅支持本机编辑')
    const data=check(p,p.profileId),name=key(p.profileId)
    const previous=JSON.parse(localStorage.getItem(name)||'{}').revision
    // 先写新版本，再切换索引。配额不足时保留原资料。
    const json=JSON.stringify(data)
    if(json.length>48000||json.includes('data:image/')){
      const revision=name+':'+crypto.randomUUID()
      await set(revision,data)
      try{localStorage.setItem(name,JSON.stringify({revision}))}
      catch(e){await del(revision);throw e}
    }else localStorage.setItem(name,JSON.stringify({inline:data}))
    if(previous)void del(previous).catch(()=>{})
  },
  async backup(p){if(local)await set(key(p.profileId)+':backup',check(p,p.profileId))},
  async restore(id){
    const data=await get(key(id)+':backup')
    if(!data)throw Error('这个主页还没有备份')
    return check(data,id)
  }
}
