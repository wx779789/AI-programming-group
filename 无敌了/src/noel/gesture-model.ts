import {GestureRecognizer} from '@mediapipe/tasks-vision'

type Assets={loader:string,wasm:string,task:string}
export async function recognizer(files:Assets){
 const response=await fetch(files.task)
 if(!response.ok)throw Error('Cannot open local gesture model')
 return GestureRecognizer.createFromOptions({
  wasmLoaderPath:files.loader,wasmBinaryPath:files.wasm
 },{baseOptions:{modelAssetBuffer:new Uint8Array(await response.arrayBuffer()),delegate:'CPU'},
  numHands:1,runningMode:'VIDEO',minHandDetectionConfidence:.50,minHandPresenceConfidence:.49,minTrackingConfidence:.48})
}
export function predict(engine:GestureRecognizer,frame:HTMLVideoElement|ImageBitmap,time:number){
 const v=engine.recognizeForVideo(frame,time)
 return {hand:v.landmarks[0],side:(v.handedness??v.handednesses)?.[0]?.[0]?.categoryName,pose:v.gestures[0]?.[0],time}
}
