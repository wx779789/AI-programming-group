import {root,ui} from './scope'
import Vision from './vision.worker?worker&inline'
import {asset} from './album'
import {recognizer,predict} from './gesture-model'
import {mobile} from './device'
import type {Mode} from './world'
type Dot={x:number,y:number,z:number}
type Actions={activate:()=>void,mode:()=>Mode,fire:(id:string,x:number,y:number)=>void,turn:(v:number)=>void,hover:(x:number,y:number)=>void,fail:(message:string)=>void}
const node=<T extends HTMLElement=HTMLElement>(s:string)=>root.querySelector<T>(s)!
const panel=node('#camera'),button=node<HTMLButtonElement>('#toggle'),label=node('#toggle span'),status=node('#feedback'),cursor=node('#cursor')
const video=node<HTMLVideoElement>('#live video'),device=node<HTMLSelectElement>('#device'),cv=node<HTMLCanvasElement>('#skeleton')
const pen=cv.getContext('2d')!
const chains=[[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[17,0]]
function draw(hand?:Dot[]){
 const w=cv.width,h=cv.height
 pen.clearRect(0,0,w,h)
 if(!hand)return
 pen.strokeStyle='#ffedabac';pen.lineWidth=3;pen.fillStyle='#fff5bb'
 for(const chain of chains){
  pen.beginPath()
  for(const i of chain)pen.lineTo(hand[i].x*w,hand[i].y*h)
  pen.stroke()
 }
 for(const p of hand){pen.beginPath();pen.arc(p.x*w,p.y*h,5,0,6.29);pen.fill()}
}
const poseNames:Record<string,string>={open:'张开手掌',fist:'握拳',back:'手背旋转',pinch:'捏合',peace:'胜利手势',swipe:'左右挥动'}
export function camera(api:Actions){
 let stream:MediaStream|undefined,engine:Worker|undefined,epoch=0,on=false,busy=false,timeout=0
 let reverse=1,rear=false
 const lens=node('#lens')
 let direct:Awaited<ReturnType<typeof recognizer>>|undefined
 function videoSize(){
  if(!video.videoWidth||!video.videoHeight)return
  cv.width=video.videoWidth;cv.height=video.videoHeight
  node('#live').style.aspectRatio=cv.width+'/'+cv.height
  tracked=false;trail=[];lastAim.t=-1000
 }
 video.addEventListener('resize',videoSize)
 let lit:HTMLElement|null=null,tracked=false,framesInPose=0
 let lastAim={x:0,y:0,t:-1000}
 function light(type:string){
  if(lit?.dataset.tip===type)return
  lit?.classList.remove('lit')
  lit=type?root.querySelector<HTMLElement>('#tips [data-tip="'+type+'"]'):null
  lit?.classList.add('lit')
 }
 node('#flip').onclick=()=>{
  reverse*=-1;status.textContent='已切换手掌方向';active=done=''
  node('#flip').setAttribute('aria-pressed',String(reverse<0))
 }
 let active='',since=0,done='',lastFire=-1000,lastSeen=-1000,prev=.5,pointX=.5,pointY=.5,swiped=-1000
 let trail:{x:number,y:number,t:number}[]=[]
 let assets:{loader:string,wasm:string,task:string}|undefined
 function clear(){
  if(!cursor.hidden){cursor.hidden=true;api.hover(-2000,-2000)}
  light('')
 }
 function result(hand:Dot[]|undefined,side:string,pose:{categoryName:string,score:number}|undefined,t:number){
  draw(hand)
  if(!hand||node<HTMLDialogElement>('#modal').open||ui.classList.contains('opening')){
   clear()
   const hint=hand?'操作暂停':'请将一只手放入画面'
   if(status.textContent!==hint)status.textContent=hint
   if(t-lastSeen>125||hand){active=done='';trail=[];tracked=false;lastAim.t=-1000}
   return
  }
  const w=cv.width/cv.height,dist=(i:number,j:number)=>Math.hypot((hand[i].x-hand[j].x)*w,hand[i].y-hand[j].y)
  const span=Math.max(.045,dist(0,9)),dx=rear?hand[9].x:1-hand[9].x,dy=hand[9].y
  const gap=t-lastSeen
  if(gap>240){tracked=false;trail=[];active=done=''}
  const delta=tracked?dx-prev:0;prev=dx;lastSeen=t
  const stretched=[8,12,16,20].map(i=>dist(i,0)>dist(i-2,0)*1.135)
  const n=stretched.filter(Boolean).length,model=pose&&pose.score>.43?pose.categoryName:''
  const cross=(hand[5].x-hand[0].x)*(hand[17].y-hand[0].y)-(hand[5].y-hand[0].y)*(hand[17].x-hand[0].x)
  const back=cross*reverse*(side==='Right'?1:-1)>.1*span*span/w
  const pinch=dist(4,8)/span<(active==='pinch' ? .465 : .355)&&dist(8,0)>span*.91
  let type=''
  if((model==='Closed_Fist'&&n<2)||n===0&&dist(8,0)<span*1.065)type='fist'
  else if(pinch)type='pinch'
  else if(model==='Victory'||(stretched[0]&&stretched[1]&&n===2&&dist(8,12)>.29*span))type='peace'
  else if(n>=3||model==='Open_Palm')type=back?'back':'open'
  const current=api.mode()
  const aim=(v:number)=>Math.max(.018,Math.min(.982,(v-.5)*1.56+.5))
  const tx=aim(rear?hand[8].x:1-hand[8].x),ty=aim(hand[8].y)
  const speed=Math.hypot(tx-pointX,ty-pointY)
  // Keep a stationary fingertip steady but follow a quick reach on this frame.
  const gain=tracked?Math.min(.94,.41+speed*6.8+Math.max(0,gap-34)*.006):1
  pointX+=gain*(tx-pointX);pointY+=gain*(ty-pointY);tracked=true
  let x=pointX*innerWidth,y=pointY*innerHeight
  if(type==='pinch'&&t-lastAim.t<155){
   // Closing the fingertips pulls the index finger away from the chosen picture.
   x=lastAim.x;y=lastAim.y
  }else if(type!=='pinch')lastAim={x,y,t}
  const tree=current==='tree'||current==='galaxy'
  if(tree&&(type==='pinch'||type===''||type==='open')){
   cursor.hidden=false;cursor.style.left=x+'px';cursor.style.top=y+'px';api.hover(x,y)
  }else if(!cursor.hidden){cursor.hidden=true;api.hover(-2000,-2000)}
  if(type==='back'&&tree&&Math.abs(delta)>.0014)api.turn(Math.max(-.76,Math.min(.76,delta*8.1)))
  if(tree||type==='fist'||type==='pinch')trail=[]
  else trail.push({x:dx,y:dy,t})
  trail=trail.filter(p=>t-p.t<245)
  if(!tree&&trail.length>=2&&t-swiped>320){
   const first=trail[0],movement=dx-first.x
   if(Math.abs(movement)>.118&&Math.abs(first.y-dy)<Math.abs(movement)*.89&&t-first.t>=28){
    swiped=t;trail=[];api.fire(movement<0?'left':'right',x,y)
   }
  }
  if(type!==active){active=type;since=t;framesInPose=1;done=''}
  else framesInPose++
  if(t-swiped<180&&type!=='fist')type='swipe'
  const text=poseNames[type]||'已检测到手'
  if(status.textContent!==text)status.textContent=text
  light(type)
  if(!type||type==='back'||type==='swipe'||done===type)return
  if(!tree&&(type==='open'||type==='pinch'))return
  const hold=type==='pinch'?48:type==='peace'?112:82
  if(framesInPose>=2&&t-since>=hold&&t-lastFire>=170){
   done=type;lastFire=t;api.fire(type,x,y)
  }
 }
 function stop(){
  epoch++;on=false;busy=false;clearTimeout(timeout);clear()
  engine?.terminate();engine=undefined;direct?.close();direct=undefined;lens.hidden=true
  stream?.getTracks().forEach(t=>t.stop());stream=undefined
  video.srcObject=null;panel.hidden=true;device.hidden=true;draw()
  label.textContent='开启手势';button.setAttribute('aria-pressed','false')
  active=done='';trail=[];tracked=false;lastSeen=lastAim.t=lastFire=swiped=-1000
 }
 function failure(msg:string){stop();api.fail(msg)}
 async function devices(){
  if(!stream)return
  const current=stream,now=current.getVideoTracks()[0].getSettings().deviceId
  const cams=(await navigator.mediaDevices.enumerateDevices()).filter(c=>c.kind==='videoinput')
  if(current!==stream)return
  device.replaceChildren(...cams.map((c,i)=>new Option(c.label||'摄像头 '+(i+1),c.deviceId,false,c.deviceId===now)))
  device.hidden=mobile||cams.length<2
  lens.hidden=!mobile||cams.length<2
 }
 async function start(id='',facing='user'){
  api.activate();stop();on=true
  const seq=epoch
  if(!isSecureContext||!navigator.mediaDevices?.getUserMedia)return failure('请用 iPhone 的 Safari 或安卓的 Chrome 打开 HTTPS 网址。请从聊天软件内切换到系统浏览器。电脑也可使用本机地址。')
  panel.hidden=false;label.textContent='关闭手势';status.textContent='等待摄像头授权…';button.setAttribute('aria-pressed','true')
  try{
   video.playsInline=true;video.muted=true;video.setAttribute('webkit-playsinline','')
   const input=await navigator.mediaDevices.getUserMedia({audio:false,video:{
    width:{ideal:640},height:{ideal:480},frameRate:{ideal:mobile?30:60},
    ...(id?{deviceId:{exact:id}}:{facingMode:{ideal:facing}})
   }})
   if(epoch!==seq){input.getTracks().forEach(t=>t.stop());return}
   stream=input;video.srcObject=input;await video.play()
   if(epoch!==seq)return
   stream.getVideoTracks()[0].onended=()=>{if(epoch===seq)failure('摄像头已断开。请重新连接设备。')}
   rear=(stream.getVideoTracks()[0].getSettings().facingMode||facing)==='environment'
   node('#live').classList.toggle('rear',rear)
   lens.hidden=!mobile
   lens.title=rear?'切换到前置镜头':'切换到后置镜头'
   lens.setAttribute('aria-label',lens.title)
   videoSize()
   devices().catch(()=>{});status.textContent='加载本地手势模型…'
   await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()))
   if(epoch!==seq)return
   assets??={loader:asset('vision/vision_wasm_internal.js','text/javascript'),wasm:asset('vision/vision_wasm_internal.wasm','application/wasm'),task:asset('vision/gesture_recognizer.task','application/octet-stream')}
   let sampled=-1,fresh=false,scheduled=false,usingMain=false,lastCapture=-1000
   const current=()=>epoch===seq
   const error=()=>{if(current())failure('手势识别未能启动，请检查网络并用最新版 Safari、Chrome 或 Edge 重新打开。')}
   function schedule(){
    if(!current()||scheduled)return
    scheduled=true
    if(typeof video.requestVideoFrameCallback==='function')video.requestVideoFrameCallback(frame)
    else requestAnimationFrame(frame)
   }
   function ready(){
    clearTimeout(timeout)
    status.textContent='请将一只手放入画面'
    busy=false;schedule()
   }
   async function fallback(){
    if(!current()||usingMain)return
    usingMain=true;busy=true
    engine?.terminate();engine=undefined
    clearTimeout(timeout)
    timeout=window.setTimeout(error,35000)
    status.textContent='正在启用兼容识别…'
    try{
     const local=await recognizer(assets!)
     if(!current()){local.close();return}
     direct=local;ready()
    }catch{error()}
   }
   function frame(){
    scheduled=false
    if(!current())return
    schedule()
    if(document.hidden||video.readyState<2||sampled===video.currentTime)return
    if(usingMain&&performance.now()-lastCapture<32)return
    sampled=video.currentTime;fresh=true
    if(!busy)void inferLatest()
   }
   async function inferLatest(){
    // The next inference always starts from the live camera, never from a queue.
    if(!current()||!fresh||document.hidden)return
    fresh=false;busy=true
    const time=lastCapture=performance.now()
    if(direct){
     try{
      const d=predict(direct,video,time)
      result(d.hand,d.side,d.pose,d.time)
     }catch{error()}finally{busy=false}
     return
    }
    try{
     const bitmap=await createImageBitmap(video)
     if(!current()||usingMain||!engine){bitmap.close();return}
     engine.postMessage({bitmap,time},[bitmap])
    }catch{void fallback()}
   }
   if(typeof Worker==='undefined'||typeof createImageBitmap!=='function'||typeof OffscreenCanvas==='undefined'){
    void fallback();return
   }
   try{
    const worker=engine=new Vision()
    worker.onerror=e=>{e.preventDefault();void fallback()}
    worker.onmessage=e=>{
     if(!current()||usingMain)return
     const d=e.data
     if(d.error){void fallback();return}
     if(d.ready)ready()
     else{
      busy=false
      if(fresh)void inferLatest()
      result(d.hand,d.side,d.pose,d.time)
     }
    }
    timeout=window.setTimeout(()=>void fallback(),35000)
    worker.postMessage({files:assets})
   }catch{void fallback()}
  }catch(e){
   if(epoch!==seq)return
   const name=(e as Error).name
   failure(name==='NotAllowedError'?(mobile?'请允许网站使用摄像头，并在系统设置中开启 Safari 或 Chrome 的相机权限。':'请允许浏览器访问摄像头，并检查网站权限。'):name==='NotFoundError'||name==='OverconstrainedError'?'没有找到可用的摄像头，请连接内置或 USB 摄像头后重试。':'摄像头可能正在被其他程序占用。请先关闭视频通话，再重新连接。')
  }
 }
 button.onclick=()=>on?stop():void start()
 node('#stop').onclick=stop
 node('#retry').onclick=()=>{node<HTMLDialogElement>('#modal').close();start()}
 lens.onclick=()=>start('',rear?'user':'environment')
 device.onchange=()=>start(device.value)
 document.addEventListener('visibilitychange',()=>{
  if(!on||document.hidden||!stream)return
  if(stream.getVideoTracks()[0]?.readyState==='ended'){stop();return}
  if(video.paused)video.play().catch(()=>{if(on)stop()})
 })
 navigator.mediaDevices?.addEventListener?.('devicechange',()=>{devices().catch(()=>{})})
 addEventListener('pagehide',stop)
}


