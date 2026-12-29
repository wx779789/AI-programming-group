import {recognizer,predict} from './gesture-model'
let engine:Awaited<ReturnType<typeof recognizer>>
self.onmessage=async e=>{
 const {files,bitmap,time}=e.data
 try{
  if(files){
   engine=await recognizer(files)
   self.postMessage({ready:true})
  }else self.postMessage(predict(engine,bitmap,time))
 }catch(error){self.postMessage({error:String(error)})}
 finally{bitmap?.close()}
}
