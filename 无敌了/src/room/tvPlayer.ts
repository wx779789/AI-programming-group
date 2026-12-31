import {audio} from '../audio/mixer'
import * as T from 'three'
import {createElement,Play,Pause,Volume2,VolumeX,Maximize,Minimize,Power} from 'lucide'
import './tv.css'

function still(){
 const c=document.createElement('canvas')
 c.width=1600;c.height=900
 const g=c.getContext('2d')!
 const sky=g.createLinearGradient(0,0,0,900)
 ;['#111a30','#394362','#c78872','#ffc582'].forEach((color,i)=>sky.addColorStop(i*.25,color))
 g.fillStyle=sky;g.fillRect(0,0,1600,900)
 for(let i=0;i<96;i++){
  g.fillStyle='rgba(255,237,196,'+(.25+.25*Math.cos(i))+')'
  g.beginPath();g.arc(i*317%1600,i*i*13%420,1+i%3*.4,0,7);g.fill()
 }
 g.fillStyle='#ffe3ac';g.beginPath();g.arc(1205,283,77,0,7);g.fill()
 ;['#975f60','#694858','#373348','#1a2032'].forEach((color,i)=>{
  g.fillStyle=color;g.beginPath();g.moveTo(0,900)
  for(let x=0;x<=1600;x+=4)g.lineTo(x,571+i*77+70*Math.cos(x/221+i*2)+24*Math.sin(x/76+i)+7*Math.cos(x/19))
  g.lineTo(1600,900);g.fill()
 })
 g.fillStyle='#fff2d5';g.font='500 23px sans-serif';g.fillText('L I V I N G    R O O M     /     C I N E M A',146,237)
 g.font='600 82px serif';g.fillText('客厅影院',140,355)
 g.font='31px sans-serif';g.fillText('影片准备中',146,428)
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace
 return map
}
const stamp=(s:number)=>Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0')
export function tvPlayer(signal:AbortSignal,start:()=>void,exit:()=>void){
 const video=document.createElement('video')
 video.playsInline=true;video.preload='metadata'
 const body=document.body,ui=document.createElement('div')
 ui.id='home-tv'
 ui.innerHTML=`<div class="tv-hints"><button><kbd>Space</kbd> 打开电视</button><button><kbd>E</kbd> 起身</button></div>
 <div class="tv-mask"></div><div class="tv-controls"><button title="播放 / 暂停"></button><span>0:00</span>
 <input aria-label="进度" type="range" min="0" step=".1" value="0"><span>0:00</span>
 <button title="静音"></button><input aria-label="音量" type="range" min="0" max="1" step=".01" value=".8">
 <button title="全屏"></button><button title="退出观影"></button></div>`
 body.append(ui)
 const bar=ui.querySelector<HTMLElement>('.tv-controls')!,mask=ui.querySelector<HTMLElement>('.tv-mask')!
 const [play,mute,full,close]=Array.from(bar.querySelectorAll('button'))
 const [seek,volume]=Array.from(bar.querySelectorAll('input'))
 const [now,end]=Array.from(bar.querySelectorAll('span'))
 const [on,up]=Array.from(ui.querySelectorAll<HTMLButtonElement>('.tv-hints button'))
 on.onclick=start;up.onclick=()=>window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyE'}))
 const texture=new T.VideoTexture(video);texture.colorSpace=T.SRGBColorSpace
 let idle:T.CanvasTexture|undefined,active=false,key='',ready=false,timer=0,last=-1,level=.8
 let wanted=false,volumeFade=0,run=0,visible=false
 let available=true
 function prepare(){
  void fetch('/api/tv',{signal,cache:'no-store'}).then(r=>r.json()).then(s=>{
   available=s.available!==false
  }).catch(()=>{available=true})
 }
 function icons(){
  play.replaceChildren(createElement(video.paused?Play:Pause))
  mute.replaceChildren(createElement(video.muted||!level?VolumeX:Volume2))
  full.replaceChildren(createElement(wanted?Minimize:Maximize))
  close.replaceChildren(createElement(Power))
  play.disabled=seek.disabled=!ready
 }
 function wake(){
  if(!active)return
  bar.classList.add('awake');clearTimeout(timer)
  timer=window.setTimeout(()=>bar.classList.remove('awake'),3000)
 }
 function save(){
  if(key&&ready)try{localStorage.setItem(key,String(video.ended?0:video.currentTime))}catch{}
 }
 function toggle(){if(ready){if(video.paused)void video.play().catch(wake);else video.pause()}}
 function zoom(){wanted=!wanted;icons()}
 function sound(v:number){level=T.MathUtils.clamp(v,0,1);volume.value=String(level);video.muted=false;audio.save({video:Math.round(level*100)});video.volume=volumeFade;icons()}
 function skip(n:number){if(ready)video.currentTime=T.MathUtils.clamp(n,0,video.duration)}
 play.onclick=toggle;mute.onclick=()=>{video.muted=!video.muted;icons()}
 close.onclick=exit;full.onclick=zoom;volume.oninput=()=>sound(+volume.value);seek.oninput=()=>skip(+seek.value)
 video.onplay=icons;video.onpause=icons
 video.onended=()=>{save();exit()}
 video.ontimeupdate=()=>{
  now.textContent=stamp(video.currentTime);seek.value=String(video.currentTime)
  if(Math.floor(video.currentTime)!==last){last=Math.floor(video.currentTime);save()}
 }
 video.onloadedmetadata=()=>{
  if(!active||!Number.isFinite(video.duration))return
  ready=true;seek.max=String(video.duration);end.textContent=stamp(video.duration)
  try{if(key){const time=Number(localStorage.getItem(key));if(time>0&&time<video.duration)skip(time)}}catch{}
  icons()
 }
 video.onerror=()=>{ready=false;icons()}
 window.addEventListener('pointermove',wake,{signal})
 window.addEventListener('pointerdown',wake,{signal})
 window.addEventListener('pagehide',()=>{save();video.pause()},{signal})
 document.addEventListener('visibilitychange',()=>{if(document.hidden){save();video.pause()}},{signal})
 function open(){
  audio.television(video);level=audio.prefs.video/100;volume.value=String(level)
  active=true;wanted=false;visible=false;ready=false;last=-1
  key=body.dataset.viewer?'room.tv.v1.'+body.dataset.viewer:''
  volumeFade=video.volume=0;end.textContent=now.textContent='0:00';seek.value='0'
  idle??=still();icons()
  // Start in the user activation event. Hold the first decoded frame until power-on.
  const id=++run
  if(!available)return
  video.src='/videos/tv.mp4'
  void video.play().then(()=>{if(id===run&&!visible){video.pause();if(!key)video.currentTime=0}}).catch(()=>{if(id===run)wake()})
 }
 function stop(){
  audio.television();save();run++;active=false;wanted=false;video.pause();video.removeAttribute('src');video.load()
  ready=false;bar.classList.remove('awake');clearTimeout(timer);mask.style.opacity='0'
 }
 function keydown(e:KeyboardEvent){
  if(e.repeat&&!e.code.startsWith('Arrow'))return
  wake()
  switch(e.code){
   case 'Escape':if(wanted)zoom();else exit();break
   case 'Space':toggle();break
   case 'KeyM':mute.click();break
   case 'KeyF':zoom();break
   case 'ArrowLeft':skip(video.currentTime-5);break
   case 'ArrowRight':skip(video.currentTime+5);break
   case 'ArrowUp':sound(level+.05);break
   case 'ArrowDown':sound(level-.05);break
  }
 }
 const sample=document.createElement('canvas');sample.width=8;sample.height=5
 const ctx=sample.getContext('2d',{willReadFrequently:true})!
 let next=0
 const color=new T.Color('#ffd2a2')
 function update(power:number,closing:boolean,zoom:number,dt:number){
  if(!visible&&power>.03&&!closing){
   visible=true;if(available)void video.play().catch(()=>{if(active)wake()});wake()
  }
  volumeFade=closing?Math.max(0,volumeFade-dt*2):power
  video.volume=volumeFade
  if(closing&&!volumeFade&&!video.paused)video.pause()
  const playing=ready&&video.readyState>=2&&video.videoWidth>0&&video.videoHeight>0
  if(playing&&performance.now()>next){
   next=performance.now()+160;ctx.drawImage(video,0,0,8,5)
   const bytes=ctx.getImageData(0,0,8,5).data
   let r=0,g=0,b=0
   for(let i=0;i<bytes.length;i+=4){r+=bytes[i];g+=bytes[i+1];b+=bytes[i+2]}
   color.setRGB(r/10200,g/10200,b/10200,T.SRGBColorSpace)
  }else if(!playing)color.set('#ffd2a2')
  const aspect=playing?video.videoWidth/video.videoHeight:16/9
  // The original VideoTexture remains in the render pass even at viewport fill.
  mask.style.opacity=String(T.MathUtils.smoothstep(zoom,.76,1))
  mask.style.setProperty('--aspect',String(aspect))
  return {map:playing?texture:idle!,aspect,color}
 }
 return {open,stop,update,keydown,wake,prepare,get zoom(){return wanted},unzoom(){wanted=false;icons()},
  dispose(){stop();ui.remove();texture.dispose();idle?.dispose()}}
}
