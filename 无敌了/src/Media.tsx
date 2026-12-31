import {audio} from './audio/mixer'
import {createContext,useContext,useEffect,useState} from 'react'
export const Session=createContext('')
export async function upload(file:File,token:string){
 if(file.size>16*1024*1024)throw Error('视频不能超过 16 MB')
 const res=await fetch('/api/v1/me/assets',{method:'POST',headers:{'X-CSRF-Token':token,'X-World-Request':'1','Content-Type':file.type},body:file})
 const result=await res.json()
 if(!res.ok)throw Error(result.detail)
 return result.id as string
}
export function Clip({id,page}:{id:string;page?:string}){
 const csrf=useContext(Session)
 const [url,set]=useState('')
 useEffect(()=>{
  const controller=new AbortController()
  let src=''
  set('')
  const path=page?'pages/'+encodeURIComponent(page):'me/assets'
  fetch('/api/v1/'+path+'/'+id,{signal:controller.signal,headers:{'X-CSRF-Token':csrf,'X-Share':page?location.hash.slice(1):''}})
   .then(r=>{if(!r.ok)throw Error();return r.blob()}).then(b=>{if(!controller.signal.aborted)set(src=URL.createObjectURL(b))})
   .catch(()=>{if(!controller.signal.aborted)set('error')})
  return ()=>{controller.abort();if(src)URL.revokeObjectURL(src)}
 },[id,page,csrf])
 return url==='error'?<p>视频不可用</p>:url?<video ref={v=>{if(v)return ()=>audio.clip(v,false)}} onPlay={e=>audio.clip(e.currentTarget,true)} onPause={e=>audio.clip(e.currentTarget,false)} style={{width:'100%',maxHeight:'45vh'}} controls src={url}/>:<p>正在加载视频…</p>
}
