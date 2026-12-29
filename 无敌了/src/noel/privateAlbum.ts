import {get,set,createStore} from 'idb-keyval'
const store=createStore('winter-v2','albums')
const owner=(async()=>{
 if(!document.querySelector('.portrait-chip'))return null
 const res=await fetch('/api/v1/me/local-album',{cache:'no-store'})
 if(!res.ok)return null
 const {bucket,key}=await res.json()
 const bytes=Uint8Array.from(key.match(/../g),(s:string)=>parseInt(s,16))
 const cipher=await crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['encrypt','decrypt'])
 return {bucket,cipher}
})().catch(()=>null)
type Box={iv:Uint8Array<ArrayBuffer>,data:ArrayBuffer}
type RecordSet={json:Box,files:Box[]}
let writes=Promise.resolve()
export function save(key:string,value:unknown){
 const files:Blob[]=[]
 const json=JSON.stringify(value,(_,v)=>v instanceof Blob?{fileIndex:files.push(v)-1,mime:v.type}:v)
 const write=async()=>{
  const user=await owner
  if(!user)throw Error('Guest session')
  async function seal(data:ArrayBuffer):Promise<Box>{
   const iv=crypto.getRandomValues(new Uint8Array(12))
   return {iv,data:await crypto.subtle.encrypt({name:'AES-GCM',iv},user!.cipher,data)}
  }
  const sealed:RecordSet={json:await seal(new TextEncoder().encode(json).buffer),files:[]}
  for(const blob of files)sealed.files.push(await seal(await blob.arrayBuffer()))
  await set(user.bucket+key,sealed,store)
 }
 writes=writes.catch(()=>{}).then(write)
 return writes
}
export async function load<T>(key:string,fallback:T):Promise<T>{
 try{
  const user=await owner
  if(!user)return fallback
  const data=await get<RecordSet>(user.bucket+key,store)
  if(!data)return fallback
  const open=(b:Box)=>crypto.subtle.decrypt({name:'AES-GCM',iv:b.iv},user.cipher,b.data)
  const files=await Promise.all(data.files.map(open))
  return JSON.parse(new TextDecoder().decode(await open(data.json)),(_,v)=>
    Number.isInteger(v?.fileIndex)?new Blob([files[v.fileIndex]],{type:v.mime}):v)
 }catch{return fallback}
}
